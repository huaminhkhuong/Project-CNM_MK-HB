import json
import unittest
from unittest.mock import patch

from src.generation import question_engine as survey


class BuilderQuestionsTest(unittest.TestCase):
    def setUp(self):
        self.addCleanup(patch.stopall)
        patch.dict(survey.os.environ, {"GEMINI_API_KEY": "test", "LLM_MODEL": "one", "LLM_FALLBACK_MODEL": "two"}).start()
        patch.dict(survey.os.environ, {"SURVEY_GEMINI_MODEL": "", "SURVEY_GEMINI_ALTERNATE_MODEL": ""}).start()
        patch.object(survey, "_survey_model_cooldowns", {}).start()
        self.post = patch.object(survey.requests, "post").start()

    def model(self, result):
        from unittest.mock import Mock
        for question in result.get("questions", []):
            topic = survey.SURVEY["questions"].get(question.get("id"))
            if topic and "options" not in question:
                options = topic["options"]
                if question.get("id") == "additional_tasks":
                    options = [option for option in options if option["value"] != "gaming"]
                question["options"] = [{"value": option["value"], "label": option["label"]} for option in options]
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
        self.assertNotIn("work_type", self.sent(0)["chu_de_theo_nhom"]["office"])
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
            self.assertEqual(result["error_code"], "provider_timeout")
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
        self.assertEqual(failure["error_code"], "provider_timeout")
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
        self.assertEqual(len(qs),0)
        self.assertTrue({"connection","work_scale","peak_load"}.isdisjoint(q["id"] for q in qs))
        self.post.assert_called_once()

    def test_wording_keeps_question_and_answer_scale_aligned(self):
        for label in ("Ban thuong mo bao nhieu ung dung?", "Bạn muốn mở thêm ứng dụng và lưu trữ bao nhiêu tệp?",
                      "Bạn có thường mở thêm ứng dụng không?"):
            self.assertFalse(survey.valid_wording(label,"multitask_habit",{}))
        self.assertTrue(survey.valid_wording("Bạn thường mở thêm bao nhiêu ứng dụng ngoài Excel?","multitask_habit",{}))
        self.assertFalse(survey.valid_wording("Bạn cần lưu trữ lượng dữ liệu công việc trong bao lâu?","storage_capacity",{}))

    def test_backend_returns_generated_options_with_approved_codes_without_extra_call(self):
        variants = [{"value": "light", "label": "Chỉ mở Excel"}, {"value": "medium", "label": "Mở Excel và vài tab nhẹ"}, {"value": "heavy", "label": "Chạy Excel cùng nhiều ứng dụng"}]
        questions = [{"id": k, "label": survey.SURVEY["questions"][k]["label"]} for k in
                     ["multitask_habit", "storage_capacity", "work_scale", "peak_load"]]
        questions[0]["options"] = variants
        self.post.return_value = self.model({"need_profile": {"domain": "office"}, "questions": questions})
        result = survey.generate_dynamic_questions("Dùng Excel")
        self.post.assert_called_once()
        options = result["questions"][0]["options"]
        self.assertEqual(options, variants)

    def test_returned_question_and_options_come_from_model_response(self):
        questions = [{"id": key, "label": survey.SURVEY["questions"][key]["label"]} for key in
                     ["multitask_habit", "storage_capacity", "work_scale", "peak_load"]]
        questions[0]["label"] = "Khi xử lý báo cáo, bạn mở thêm bao nhiêu ứng dụng?"
        questions[0]["options"] = [{"value": "light", "label": "Chỉ mở bảng báo cáo"},
            {"value": "medium", "label": "Thêm vài ứng dụng nhẹ"},
            {"value": "heavy", "label": "Mở nhiều ứng dụng cùng lúc"}]
        self.post.return_value = self.model({"need_profile": {"domain": "office"}, "questions": questions})
        result = survey.generate_dynamic_questions("Xử lý báo cáo")
        self.assertTrue(result["is_valid"])
        self.assertEqual(result["provider"], "gemini")
        self.assertEqual(result["questions"][0]["label"], questions[0]["label"])
        self.assertEqual(result["questions"][0]["options"], questions[0]["options"])
        self.assertEqual(result["wording_fallback_count"], 0)
        self.post.assert_called_once()

    def test_model_response_without_options_is_not_filled_from_catalog(self):
        from unittest.mock import Mock
        result = {"need_profile": {"domain": "office"}, "questions": [
            {"id": key, "label": survey.SURVEY["questions"][key]["label"]} for key in
            ["multitask_habit", "storage_capacity", "work_scale", "peak_load"]]}
        response = Mock()
        response.json.return_value = {"candidates": [{"content": {"parts": [{"text": json.dumps(result)}]}}]}
        self.post.return_value = response
        actual = survey.generate_dynamic_questions("Xử lý báo cáo")
        self.assertFalse(actual["is_valid"])
        self.assertEqual(actual["questions"], [])
        self.assertEqual(actual["rejected_reasons"]["multitask_habit"], "missing_generated_options")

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

    def test_video_resolution_is_not_confirmed_as_monitor_resolution(self):
        profile = survey.build_need_profile("Dựng video 4K", {"domain": "editing", "facts": [
            {"key": "monitor_resolution", "value": "4k", "state": "confirmed", "evidence": "video 4K"}
        ]}, survey.SURVEY["questions"])
        self.assertFalse(any(f["key"] == "monitor_resolution" and f["state"] == "confirmed" for f in profile["facts"]))

    def test_rate_limit_is_reported_without_retry_or_fallback(self):
        from unittest.mock import Mock
        response = Mock(status_code=429)
        self.post.side_effect = survey.requests.HTTPError(response=response)
        result = survey.generate_dynamic_questions("Dựng video", step=1)
        self.assertEqual(result["error_code"], "provider_rate_limited")
        self.assertEqual(result["questions"], [])
        self.post.assert_called_once()

    def test_multi_select_hint_after_question_does_not_trigger_fallback(self):
        self.post.return_value = self.model({"need_profile": {"domain": "gaming"}, "questions": [
            {"id": "additional_tasks", "type": "multi_select", "label": "Ngoài chơi game, bạn còn dùng máy làm gì? (Có thể chọn nhiều đáp án)"},
            *[{"id": key, "label": survey.SURVEY["questions"][key]["label"]} for key in
              ("monitor_resolution", "target_fps", "game_stream")]
        ]})
        result = survey.generate_dynamic_questions("Chơi Valorant", step=1)
        question = next(q for q in result["questions"] if q["id"] == "additional_tasks")
        self.assertEqual(question["label"], "Ngoài chơi game, bạn còn dùng máy làm gì?")
        self.assertEqual(result["wording_fallback_count"], 0)

    def test_rejects_changed_or_missing_option_codes_without_fallback(self):
        questions = [{"id": key, "label": survey.SURVEY["questions"][key]["label"]} for key in
                     ("work_scale", "monitor_count", "multitask_habit", "storage_capacity")]
        questions[2]["options"] = [{"value": "light", "label": "Một ứng dụng"},
                                   {"value": "medium", "label": "Vài ứng dụng"},
                                   {"value": "invented", "label": "Nhiều ứng dụng"}]
        self.post.return_value = self.model({"need_profile": {"domain": "office"}, "questions": questions})
        result = survey.generate_dynamic_questions("Làm kế toán")
        self.assertFalse(result["is_valid"])
        self.assertEqual(result["rejected_reasons"]["multitask_habit"], "invalid_or_duplicate_option_values")
        self.post.assert_called_once()

    def test_rejects_3d_code_relabelled_as_both_photo_and_video(self):
        questions = [{"id": key, "label": survey.SURVEY["questions"][key]["label"]} for key in
                     ("software_focus", "project_size", "export_frequency", "editing_effects")]
        questions[0]["options"] = [{"value": "photo", "label": "Chỉnh ảnh"},
            {"value": "video", "label": "Dựng video"}, {"value": "scene", "label": "Cả hai"}]
        self.post.return_value = self.model({"need_profile": {"domain": "editing"}, "questions": questions})
        result = survey.generate_dynamic_questions("Sáng tạo nội dung ảnh, video và mô hình 3D")
        self.assertFalse(result["is_valid"])
        self.assertEqual(result["rejected_reasons"]["software_focus"], "invalid_or_duplicate_option_values")

    def test_peak_load_does_not_turn_light_usage_into_short_gaming(self):
        questions = [{"id": key, "label": survey.SURVEY["questions"][key]["label"]} for key in
                     ("work_scale", "monitor_count", "multitask_habit", "peak_load")]
        questions[-1]["options"] = [{"value": "light", "label": "Chỉ chơi trong thời gian ngắn"},
            {"value": "short", "label": "Từng đợt ngắn, khoảng vài phút"},
            {"value": "sustained", "label": "Thường chạy liên tục hàng chục phút hoặc lâu hơn"}]
        self.post.return_value = self.model({"need_profile": {"domain": "office"}, "questions": questions})
        result = survey.generate_dynamic_questions("Làm kế toán")
        self.assertFalse(result["is_valid"])
        self.assertEqual(result["rejected_reasons"]["peak_load"], "option_meaning_mismatch")

    def test_multitasking_heavy_means_many_apps_not_heavy_apps(self):
        questions = [{"id": key, "label": survey.SURVEY["questions"][key]["label"]} for key in
                     ("work_scale", "monitor_count", "multitask_habit", "peak_load")]
        questions[2]["options"] = [{"value": "light", "label": "Chỉ dùng ứng dụng chính"},
            {"value": "medium", "label": "Mở thêm vài ứng dụng nhẹ"},
            {"value": "heavy", "label": "Mở nhiều ứng dụng nặng cùng lúc"}]
        self.post.return_value = self.model({"need_profile": {"domain": "office"}, "questions": questions})
        result = survey.generate_dynamic_questions("Làm kế toán")
        self.assertFalse(result["is_valid"])
        self.assertEqual(result["rejected_reasons"]["multitask_habit"], "option_meaning_mismatch")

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

    def test_unrelated_negation_does_not_remove_confirmed_gaming(self):
        self.post.return_value = self.plan("monitor_resolution", "target_fps", "game_stream", "multitask_habit", profile="gaming")
        survey.generate_dynamic_questions("Chơi Valorant trên màn hình 2K không stream", step=1)
        options = self.sent(0)["chu_de"]["additional_tasks"]["dap_an"]
        self.assertNotIn("gaming", [option["value"] for option in options])

    def test_virtual_machine_question_does_not_claim_docker_is_a_vm(self):
        self.assertFalse(survey.valid_wording("Bạn chạy bao nhiêu máy ảo hoặc Docker?", "dev_platform_env", {}))
        self.assertTrue(survey.valid_wording("Bạn chạy bao nhiêu máy ảo cùng lúc?", "dev_platform_env", {}))

    def test_mixed_editing_allows_balanced_priority_but_forbids_outside_scope_question(self):
        self.post.return_value = self.plan(profile="editing")
        survey.generate_dynamic_questions("Chỉnh sửa ảnh và dựng video")
        options = self.sent(0)["chu_de"]["software_focus"]["dap_an"]
        self.assertEqual([option["value"] for option in options], ["photo", "video", "photo_video_balanced"])
        self.assertIn("work_type", survey.known_topics("Dạy học trực tuyến và soạn giáo án"))
        self.assertFalse(survey.valid_wording("Ngoài thiết kế 3D, bạn có làm thêm ảnh không?", "software_focus", {}))

    def test_provider_503_routes_a_later_round_attempt_to_alternate_gemini(self):
        response = survey.requests.Response()
        response.status_code = 503
        self.post.side_effect = [response, self.plan("peak_load", "storage_growth", "ram_expansion")]
        previous = {"retail_camera": {"topic": "retail_camera", "value": "continuous"}}
        params = {"step": 2, "previous_answers": previous, "need_profile": {"version": 1, "domain": "retail"}}
        result = survey.generate_dynamic_questions("Quản lý quán cà phê", **params)
        self.assertEqual(result["error_code"], "provider_overloaded")
        self.assertEqual(result["questions"], [])
        self.post.assert_called_once()
        self.assertIn("/one:generateContent", self.post.call_args.args[0])
        recovered = survey.generate_dynamic_questions("Quản lý quán cà phê", **params)
        self.assertTrue(recovered["is_valid"])
        self.assertEqual(recovered["provider"], "gemini")
        self.assertEqual(self.post.call_count, 2)
        self.assertIn("/two:generateContent", self.post.call_args.args[0])
        self.assertEqual(self.sent(0), self.sent(1))

    def test_both_models_cooling_off_then_primary_recovers(self):
        response = survey.requests.Response()
        response.status_code = 503
        response.headers["Retry-After"] = "30"
        self.post.side_effect = [response, response, self.plan("work_scale", profile="office")]
        with patch.object(survey, "monotonic", return_value=100) as now:
            for _ in range(3):
                result = survey.generate_dynamic_questions("Làm kế toán")
                self.assertEqual(result["error_code"], "provider_overloaded")
            self.assertEqual(self.post.call_count, 2)
            now.return_value = 131
            survey.generate_dynamic_questions("Làm kế toán")
            self.assertIn("/one:generateContent", self.post.call_args.args[0])
            self.assertEqual(self.post.call_count, 3)

    def test_extra_model_questions_keep_single_call_and_display_limit(self):
        questions = [{"id": key, "label": survey.SURVEY["questions"][key]["label"]} for key in
                     ("retail_camera", "retail_reports", "monitor_count", "multitask_habit", "storage_capacity", "ram_expansion")]
        questions[0]["label"] = "Bạn có thường xem camera không?"
        self.post.return_value = self.model({"need_profile": {"domain": "retail"}, "questions": questions})
        result = survey.generate_dynamic_questions("Máy tính tiền cho quán cà phê")
        self.assertTrue(result["is_valid"])
        self.assertEqual(len(result["questions"]), 5)
        self.assertEqual(result["rejected_reasons"]["retail_camera"], "invalid_wording")
        self.post.assert_called_once()

    def test_extra_candidates_survive_two_invalid_questions_without_fallback(self):
        questions = [{"id": key, "label": survey.SURVEY["questions"][key]["label"]} for key in
                     ("retail_camera", "retail_reports", "monitor_count", "multitask_habit", "storage_capacity", "ram_expansion")]
        questions[0]["label"] = "Bạn có thường xem camera không?"
        questions[1]["label"] = "Báo cáo"
        self.post.return_value = self.model({"need_profile": {"domain": "retail"}, "questions": questions})
        result = survey.generate_dynamic_questions("Máy tính tiền cho quán cà phê")
        self.assertTrue(result["is_valid"])
        self.assertEqual(len(result["questions"]), 4)
        self.assertEqual(result["wording_fallback_count"], 0)
        self.assertTrue(all(q["label"] in [item["label"] for item in questions[2:]] for q in result["questions"]))
        schema = self.post.call_args.kwargs["json"]["generationConfig"]["responseJsonSchema"]
        outside_scope, valid = schema["anyOf"]
        self.assertEqual(valid["properties"]["questions"]["minItems"], 6)
        self.assertEqual(valid["properties"]["questions"]["maxItems"], 6)
        self.assertIn("retail", valid["properties"]["need_profile"]["properties"]["domain"]["enum"])
        self.assertEqual(outside_scope["properties"]["questions"]["maxItems"], 0)
        self.post.assert_called_once()

    def test_in_request_failover_recovers_from_503_to_alternate_gemini_in_same_call(self):
        overloaded = survey.requests.Response()
        overloaded.status_code = 503
        self.post.side_effect = [overloaded, self.plan("peak_load", "storage_growth", "ram_expansion")]
        previous = {"retail_camera": {"topic": "retail_camera", "value": "continuous"}}
        params = {"step": 2, "previous_answers": previous, "need_profile": {"version": 1, "domain": "retail"}}
        with patch.dict(survey.os.environ, {"AI_SURVEY_IN_REQUEST_FAILOVER": "true", "GROQ_API_KEY": ""}):
            result = survey.generate_dynamic_questions("Quản lý quán cà phê", **params)
        self.assertTrue(result["is_valid"])
        self.assertEqual(len(result["questions"]), 3)
        self.assertEqual(self.post.call_count, 2)
        self.assertIn("/one:generateContent", self.post.call_args_list[0].args[0])
        self.assertIn("/two:generateContent", self.post.call_args_list[1].args[0])

    def test_in_request_failover_falls_back_to_groq_when_all_gemini_models_503(self):
        from unittest.mock import Mock
        overloaded = survey.requests.Response()
        overloaded.status_code = 503
        groq_payload = {
            "need_profile": {"domain": "gaming", "tags": ["esports_gaming"], "facts": []},
            "questions": [
                {
                    "id": key,
                    "type": survey.SURVEY["questions"][key].get("type", "single_select"),
                    "label": survey.SURVEY["questions"][key]["label"],
                    "options": [{"value": o["value"], "label": o["label"]} for o in survey.SURVEY["questions"][key]["options"]],
                }
                for key in ("target_fps", "game_stream", "multitask_habit", "storage_capacity")
            ],
        }
        groq_resp = Mock()
        groq_resp.json.return_value = {
            "choices": [{"message": {"content": json.dumps(groq_payload, ensure_ascii=False)}}]
        }
        self.post.side_effect = [overloaded, overloaded, overloaded, groq_resp]
        with patch.dict(
            survey.os.environ,
            {
                "AI_SURVEY_IN_REQUEST_FAILOVER": "true",
                "SURVEY_GEMINI_THIRD_MODEL": "three",
                "GROQ_API_KEY": "gsk_test_key",
                "SURVEY_GROQ_MODEL": "qwen/qwen3.8-27b",
            },
        ):
            result = survey.generate_dynamic_questions("Chơi game Valorant 1080p", step=1)
        self.assertTrue(result["is_valid"])
        self.assertEqual(result["domain"], "gaming")
        self.assertGreaterEqual(len(result["questions"]), 3)
        self.assertEqual(self.post.call_count, 4)
        self.assertEqual(self.post.call_args_list[3].args[0], "https://api.groq.com/openai/v1/chat/completions")

if __name__ == "__main__":
    unittest.main()
