import json
import unittest
from unittest.mock import patch

from src.generation import question_engine as survey


class BuilderQuestionsTest(unittest.TestCase):
    def setUp(self):
        self.addCleanup(patch.stopall)
        patch.dict(survey.os.environ, {"GEMINI_API_KEY": "test", "LLM_MODEL": "one", "LLM_FALLBACK_MODEL": "two"}).start()
        self.post = patch.object(survey.requests, "post").start()

    def model(self, result):
        from unittest.mock import Mock
        response = Mock()
        response.json.return_value = {"candidates": [{"content": {"parts": [{"text": json.dumps(result, ensure_ascii=False)}]}}]}
        return response

    def plan(self, *keys, profile=None):
        result = {"questions": [{"id": k, "label": survey.SURVEY["questions"][k]["label"]} for k in keys]}
        if profile is not None:
            result["need_profile"] = profile if isinstance(profile, dict) else {"domain": profile}
        return self.model(result)

    def sent(self, index):
        return json.loads(self.post.call_args_list[index].kwargs["json"]["contents"][0]["parts"][0]["text"])

    def test_both_rounds_make_zero_rag_calls_and_reuse_need_profile(self):
        self.post.side_effect = [
            self.plan("retail_camera", "monitor_count", "retail_reports", "multitask_habit", profile={
                "domain": "retail",
                "tags": ["retail_pos", "Cafe Shop"],
                "facts": [{"key": "gaming", "value": False, "state": "confirmed", "evidence": "không chơi game"}],
                "known": ["retail_software"],
                "known_evidence": {"retail_software": "dùng KiotViet"},
            }),
            self.plan("camera_count", "peak_load", "storage_growth"),
        ]
        r1 = survey.generate_dynamic_questions("Máy thu ngân dùng KiotViet, không chơi game", step=1)
        self.assertTrue(r1["is_valid"])
        self.assertEqual(r1["need_profile"]["version"], 1)
        self.assertEqual(r1["need_profile"]["domain"], "retail")
        self.assertIn("retail_pos", r1["need_profile"]["tags"])
        self.assertEqual(r1["need_profile"]["knownEvidence"], {"retail_software": "dùng KiotViet"})
        self.post.assert_called_once()
        self.assertNotIn("tai_lieu", self.sent(0))

        previous = {"retail_camera": {"topic": "retail_camera", "question": "Bạn có xem camera?", "answer": "Có, cả ngày", "value": "continuous"}}
        r2 = survey.generate_dynamic_questions(
            "Máy thu ngân dùng KiotViet, không chơi game",
            previous_answers=previous,
            step=2,
            need_profile=r1["need_profile"],
        )
        self.assertTrue(r2["is_valid"])
        self.assertEqual(self.post.call_count, 2)
        self.assertNotIn("tai_lieu", self.sent(1))
        self.assertEqual(self.sent(1)["ho_so"], r1["need_profile"])
        self.assertNotIn("retail_software", self.sent(1)["chu_de"])

    def test_unverified_evidence_and_rare_profession_in_need_profile(self):
        purpose = "Làm nghề điêu khắc gỗ 3D, cần màn hình chuẩn màu."
        self.post.return_value = self.plan("monitor_count", "multitask_habit", "storage_capacity", "task_priority", profile={
                "domain": "general",
                "tags": ["wood_sculpture_3d", "Invalid Tag!"],
                "facts": [
                    {"key": "min_ram_gb", "value": 64, "state": "confirmed", "evidence": "cụm từ bịa đặt không có"},
                    {"key": "display_count", "value": 2, "state": "inferred", "evidence": ""},
                ],
                "known": ["primary_purpose"],
                "known_evidence": {"primary_purpose": "nghề điêu khắc gỗ 3D"},
            })
        result = survey.generate_dynamic_questions(purpose, personalized=True)
        self.assertTrue(result["is_valid"])
        self.assertEqual(result["domain"], "general")
        facts = result["need_profile"]["facts"]
        self.assertFalse(any(f["key"] == "min_ram_gb" and f["state"] == "confirmed" for f in facts))
        self.assertTrue(any(f["key"] == "display_count" and f["state"] == "inferred" for f in facts))

    def test_round_one_classifies_exact_input_and_filters_its_questions_in_one_call(self):
        purpose = "  Tôi làm kế toán trên Excel,\nkhông chơi game.  "
        self.post.return_value = self.plan(
            "work_type", "game_genre", "work_scale", "multitask_habit", "storage_capacity", "task_priority",
            profile={"domain": "office", "known": ["work_type"],
                     "known_evidence": {"work_type": "làm kế toán trên Excel"}},
        )
        result = survey.generate_dynamic_questions(purpose, personalized=True)
        self.assertEqual(result["domain"], "office")
        self.assertEqual(len(result["questions"]), 4)
        self.assertEqual(self.sent(0)["nhu_cau"], purpose)
        self.assertNotIn("nhom", self.sent(0))
        self.assertIn("work_type", self.sent(0)["chu_de_theo_nhom"]["office"])
        self.assertTrue({"work_type", "game_genre", "primary_purpose"}.isdisjoint(q["id"] for q in result["questions"]))
        self.post.assert_called_once()

    def test_retail_round_two_keeps_camera_answer_and_skips_rag(self):
        purpose = "Quản lý quán cà phê bằng KiotViet"
        previous = {"retail_camera": {"topic": "retail_camera", "question": "Bạn xem camera lúc nào?",
                                      "value": "continuous", "answer": "Xem liên tục khi thu ngân"}}
        self.post.return_value = self.plan("retail_camera", "peak_load", "storage_growth", "ram_expansion", profile="retail")
        result = survey.generate_dynamic_questions(purpose, previous_answers=previous, step=2,
                                                   personalized=True)
        self.post.assert_called_once()
        self.assertEqual(self.sent(0)["tra_loi_truoc"], previous)
        self.assertNotIn("tai_lieu", self.sent(0))
        self.assertEqual(result["source"], "llm")
        self.assertEqual({q["id"] for q in result["questions"]}, {"peak_load", "storage_growth", "ram_expansion"})

    def test_negative_and_positive_camera_answers_select_different_branches(self):
        for value in ("none","continuous"):
            previous = {"retail_camera":{"topic":"retail_camera","question":"Bạn có xem camera?","value":value,"answer":value}}
            self.post.reset_mock()
            self.post.return_value = self.plan("camera_count", "ram_expansion", "storage_capacity", "multitask_habit",
                                               profile={"domain": "retail", "openTopics": ["camera_count"]})
            result = survey.generate_dynamic_questions("Tại quầy dùng KiotViet", previous_answers=previous, step=2)
            self.assertEqual(result["source"],"llm")
            self.post.assert_called_once()
            self.assertEqual(self.sent(-1)["tra_loi_truoc"], previous)
            self.assertEqual("camera_count" in self.sent(-1)["chu_de"],value=="continuous")
            self.assertNotIn("retail_camera", self.sent(-1)["chu_de"])
            self.assertNotIn("retail_software", self.sent(-1)["chu_de"])

    def test_model_unavailable_never_returns_reviewed_survey(self):
        self.post.side_effect = survey.requests.Timeout()
        for step in (1, 2):
            self.post.reset_mock()
            result = survey.generate_dynamic_questions("Chơi TFT", step=step)
            self.assertFalse(result["is_valid"])
            self.assertEqual(result["questions"], [])
            self.assertEqual(result["error_code"], "provider_unavailable")
            self.post.assert_called_once()
            self.assertIn("/one:generateContent", self.post.call_args.args[0])

    def test_round_one_invalid_json_uses_only_one_request(self):
        self.post.return_value = self.model({})
        self.post.return_value.json.return_value = {"candidates": [{"content": {"parts": [{"text": "{"}]}}]}
        result = survey.generate_dynamic_questions("Dùng Excel")
        self.assertEqual(result["error_code"], "provider_unavailable")
        self.post.assert_called_once()

    def test_partial_round_preserves_profile_without_padding_or_retry(self):
        self.post.return_value = self.plan("work_scale", profile="office")
        result = survey.generate_dynamic_questions("Dùng Excel")
        self.assertFalse(result["is_valid"])
        self.assertEqual(result["questions"], [])
        self.assertEqual(result["need_profile"]["domain"], "office")
        self.assertIn("chưa tạo đủ câu hỏi cho vòng 1", result["error"])
        self.assertIn("Mô tả nhu cầu và ngân sách", result["error"])
        self.post.assert_called_once()

    def test_bad_classification_stops_without_another_model_call(self):
        for profile in ({"domain": []}, {"domain": "invented"}, {}):
            with self.subTest(profile=profile):
                self.post.reset_mock()
                self.post.return_value = self.plan("work_scale", profile=profile)
                result = survey.generate_dynamic_questions("Làm BA")
                self.assertEqual(result["error_code"], "invalid_profile")
                self.assertEqual(result["questions"], [])
                self.post.assert_called_once()

    def test_editing_round_accepts_valid_classification_without_known_topics(self):
        self.post.return_value = self.plan("software_focus", "project_size", "media_resolution", "editing_effects", profile="editing")
        result = survey.generate_dynamic_questions("sử dụng edit video chuyên nghiệp", budget=35000000, personalized=True)
        self.assertTrue(result["is_valid"])
        self.assertEqual(result["source"], "llm")
        self.assertEqual(len(result["questions"]), 4)
        self.post.assert_called_once()

    def test_editing_round_two_uses_classification_from_round_one(self):
        previous = {"project_size": {"value": "large", "answer": "Dự án lớn"}}
        self.post.side_effect = [self.plan("media_resolution", "editing_effects", "storage_capacity")]
        result = survey.generate_dynamic_questions("sử dụng edit video chuyên nghiệp", budget=35000000,
                                                   step=2, previous_answers=previous, previous_domain="editing")
        self.assertEqual(result["source"], "llm")
        self.assertEqual(len(result["questions"]), 3)
        self.assertEqual(self.sent(0)["tra_loi_truoc"], previous)
        self.post.assert_called_once()

    def test_invalid_input_is_reviewed_by_model(self):
        self.post.return_value = self.plan(profile="invalid")
        self.assertFalse(survey.generate_dynamic_questions("viết thơ tình")["is_valid"])
        self.post.assert_called_once()

    def test_round_two_recovers_when_customer_retries_with_same_profile_and_answers(self):
        self.post.side_effect = [survey.requests.Timeout(), self.plan("peak_load", "storage_growth", "ram_expansion")]
        previous = {"retail_camera": {"topic": "retail_camera", "value": "continuous", "answer": "Có, cả ngày"}}
        params = {"previous_answers": previous, "step": 2, "need_profile": {"version": 1, "domain": "retail"}}
        failure = survey.generate_dynamic_questions("Quản lý quán cà phê", **params)
        self.assertEqual(failure["error_code"], "provider_unavailable")
        self.post.assert_called_once()
        result = survey.generate_dynamic_questions("Quản lý quán cà phê", **params)
        self.assertEqual(result["source"], "llm")
        self.assertEqual(len(result["questions"]), 3)
        self.assertEqual(self.post.call_count, 2)
        self.assertEqual(self.sent(-1)["tra_loi_truoc"], previous)
        self.assertEqual(self.sent(0)["ho_so"], self.sent(1)["ho_so"])

    def test_retail_round_two_can_ask_about_the_second_display_in_one_response(self):
        previous = {"monitor_count": {"value": "two", "answer": "Hai màn hình"}}
        self.post.return_value = self.plan("retail_report_exports", "retail_secondary_display", "peak_load", profile="retail")
        result = survey.generate_dynamic_questions("Quản lý quán cà phê", previous_answers=previous, step=2)
        self.assertEqual(result["source"], "llm")
        self.assertEqual({q["id"] for q in result["questions"]},
                         {"retail_report_exports", "retail_secondary_display", "peak_load"})
        self.assertIn("retail_secondary_display", self.sent(0)["chu_de_theo_nhom"]["retail"])
        self.post.assert_called_once()

    def test_empty_input_cannot_start_survey(self):
        self.assertFalse(survey.generate_dynamic_questions(" ")["is_valid"])
        self.post.assert_not_called()

    def test_preserves_known_game_settings_and_five_question_limit(self):
        self.post.return_value = self.plan("target_fps", "game_genre", "monitor_resolution", "game_stream", "other_games",
                                           "local_files", "multitask_habit", "storage_capacity", "task_priority", "peak_load", profile="gaming")
        result=survey.generate_dynamic_questions("Chơi TFT 1080p 60 FPS, không stream",personalized=True)
        self.assertEqual(len(result["questions"]),5)
        self.assertTrue({"target_fps","game_genre","monitor_resolution","game_stream"}.isdisjoint(self.sent(-1)["chu_de"]))
        self.post.assert_called_once()

    def test_model_cannot_replace_approved_answers_or_introduce_network_topic(self):
        self.post.return_value = self.model({"need_profile": {"domain": "office"}, "questions": [
            {"id":"connection","label":"Bạn kết nối theo cách nào?"},
            {"id":"work_scale","label":"Bạn muốn dùng Wi-Fi khi mở tệp không?"},
            {"id":"peak_load","label":"Bạn cần pin hoạt động bao lâu?"},
            {"id":"multitask_habit","label":"Bạn thường mở thêm bao nhiêu ứng dụng?", "options":["Intel","AMD"]},
            *[{"id": key, "label": survey.SURVEY["questions"][key]["label"]}
              for key in ("local_files", "storage_capacity", "task_priority")],
        ]})
        qs=survey.generate_dynamic_questions("Làm kế toán")["questions"]
        self.assertEqual(len(qs),4)
        self.assertEqual(qs[0]["options"], [{"value": o["value"], "label": o["label"]} for o in survey.SURVEY["questions"]["multitask_habit"]["options"]])
        self.assertTrue({"connection","work_scale","peak_load"}.isdisjoint(q["id"] for q in qs))
        self.post.assert_called_once()

    def test_wording_keeps_question_and_answer_scale_aligned(self):
        for label in ("Ban thuong mo bao nhieu ung dung?", "Bạn muốn mở thêm ứng dụng và lưu trữ bao nhiêu tệp?",
                      "Bạn có thường mở thêm ứng dụng không?"):
            self.assertFalse(survey.valid_wording(label,"multitask_habit",{}))
        self.assertTrue(survey.valid_wording("Bạn thường mở thêm bao nhiêu ứng dụng ngoài Excel?","multitask_habit",{}))
        self.assertFalse(survey.valid_wording("Bạn cần lưu trữ lượng dữ liệu công việc trong bao lâu?","storage_capacity",{}))

    def test_backend_always_attaches_approved_options_without_extra_review_call(self):
        variants = {"light": "Chỉ mở Excel", "medium": "Mở Excel và vài tab nhẹ", "heavy": "Chạy Excel cùng nhiều ứng dụng"}
        questions = [{"id": k, "label": survey.SURVEY["questions"][k]["label"]} for k in
                     ["multitask_habit", "storage_capacity", "work_scale", "peak_load"]]
        questions[0]["options"] = variants
        self.post.return_value = self.model({"need_profile": {"domain": "office"}, "questions": questions})
        result = survey.generate_dynamic_questions("Dùng Excel")
        self.post.assert_called_once()
        options = result["questions"][0]["options"]
        self.assertEqual(options, [{"value": o["value"], "label": o["label"]} for o in survey.SURVEY["questions"]["multitask_habit"]["options"]])

    def test_reviewed_answers_never_ask_about_network_or_laptop(self):
        for entry in survey.SURVEY["questions"].values():
            for text in [entry["label"], *(o["label"] for o in entry["options"])]:
                self.assertFalse(survey.mentions_laptop_feature(text) or survey.asks_about_network(text),text)
        for text in ("Có dây", "Không dây", "Wi‑Fi", "Dùng dây mạng"):
            self.assertTrue(survey.asks_about_network(text))
        for text in ("Đầu cắm 8-pin","Vỏ máy nhỏ gọn"):
            self.assertFalse(survey.mentions_laptop_feature(text))

    def test_multi_select_topic_validates_type_and_forwards_array_answers_to_round_two(self):
        self.post.side_effect = [
            self.model({
                "need_profile": {"domain": "gaming", "tags": ["esports_gaming"], "facts": []},
                "questions": [
                    {"id": "additional_tasks", "type": "multi_select", "label": "Bạn dự định dùng máy cho những nhóm việc nào?"},
                    {"id": "monitor_resolution", "type": "single_select", "label": "Bạn dùng màn hình độ phân giải nào?"},
                    {"id": "target_fps", "type": "single_select", "label": "Bạn cần tốc độ khung hình khoảng bao nhiêu?"},
                    {"id": "game_stream", "type": "single_select", "label": "Bạn có vừa chơi game vừa phát trực tiếp không?"}
                ]
            }),
            self.model({
                "questions": [
                    {"id": "multitask_habit", "type": "single_select", "label": "Bạn thường mở thêm bao nhiêu ứng dụng?"},
                    {"id": "storage_capacity", "type": "single_select", "label": "Bạn cần lưu trữ ở mức nào?"},
                    {"id": "ram_expansion", "type": "single_select", "label": "Bạn có muốn chừa khe để thêm RAM sau này không?"}
                ]
            })
        ]
        r1 = survey.generate_dynamic_questions("Chơi Valorant", step=1)
        self.assertTrue(r1["is_valid"])
        multi_q = next(q for q in r1["questions"] if q["id"] == "additional_tasks")
        self.assertEqual(multi_q["type"], "multi_select")
        self.assertEqual(set(multi_q["exclusive_values"]), {"none", "unknown"})
        # Verify prompt sent semantic y_nghia, type, and dap_an meanings
        sent_topic = self.sent(0)["chu_de"]["additional_tasks"]
        self.assertEqual(sent_topic["type"], "multi_select")
        self.assertIn("meaning", sent_topic["dap_an"][0])

        previous = {
            "additional_tasks": {
                "topic": "additional_tasks",
                "question": multi_q["label"],
                "value": ["gaming", "photo_video"],
                "answer": ["Chơi game", "Chỉnh ảnh hoặc dựng video"]
            }
        }
        r2 = survey.generate_dynamic_questions("Chơi Valorant", previous_answers=previous, step=2, need_profile=r1["need_profile"])
        self.assertTrue(r2["is_valid"])
        self.assertEqual(self.sent(1)["tra_loi_truoc"], previous)

    def test_rejects_mismatched_question_type_or_invalid_multi_select_options(self):
        self.post.return_value = self.model({
            "need_profile": {"domain": "office"},
            "questions": [
                {"id": "additional_tasks", "type": "single_select", "label": "Bạn dự định dùng máy cho những nhóm việc nào?"},
                {"id": "multitask_habit", "type": "multi_select", "label": "Bạn thường mở thêm bao nhiêu ứng dụng?"},
                {"id": "main_apps", "type": "multi_select", "label": "Bạn hay mở thêm nhóm ứng dụng nào?",
                 "options": [{"value": "invented_val", "label": "Lạ"}]},
                {"id": "work_scale", "type": "single_select", "label": survey.SURVEY["questions"]["work_scale"]["label"]},
                {"id": "storage_capacity", "type": "single_select", "label": survey.SURVEY["questions"]["storage_capacity"]["label"]},
                {"id": "ram_expansion", "type": "single_select", "label": survey.SURVEY["questions"]["ram_expansion"]["label"]}
            ]
        })
        result = survey.generate_dynamic_questions("Làm Excel", step=1)
        self.assertFalse(result["is_valid"])
        self.assertEqual(result["error_code"], "insufficient_questions")
        self.assertIn("additional_tasks", result["rejected_reasons"])
        self.assertIn("multitask_habit", result["rejected_reasons"])
        self.assertIn("main_apps", result["rejected_reasons"])

    def test_media_resolution_is_distinct_from_monitor_resolution(self):
        self.assertIn("media_resolution", survey.known_topics("Dựng video 4K"))
        self.assertNotIn("monitor_resolution", survey.known_topics("Dựng video 4K"))
        self.assertIn("monitor_resolution", survey.known_topics("Dùng màn hình 2K"))
        self.assertNotIn("media_resolution", survey.known_topics("Dùng màn hình 2K"))

    def test_additional_tasks_excludes_confirmed_tasks_from_prompt_and_response(self):
        self.post.return_value = self.model({
            "need_profile": {"domain": "gaming"},
            "questions": [{"id": "additional_tasks", "type": "multi_select", "label": "Ngoài chơi game, bạn còn dùng máy cho những việc nào?"},
                *[{"id": key, "label": survey.SURVEY["questions"][key]["label"]} for key in
                  ("monitor_resolution", "target_fps", "game_stream")]]
        })
        result = survey.generate_dynamic_questions("Chơi Valorant", step=1)
        self.assertTrue(result["is_valid"])
        question = next(q for q in result["questions"] if q["id"] == "additional_tasks")
        self.assertNotIn("gaming", [o["value"] for o in question["options"]])
        self.assertNotIn("gaming", [o["value"] for o in self.sent(0)["chu_de"]["additional_tasks"]["dap_an"]])
        self.assertIn("none", [o["value"] for o in question["options"]])

if __name__ == "__main__":
    unittest.main()
