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

    def plan(self, *keys):
        return self.model({"questions": [{"id": k, "label": survey.SURVEY["questions"][k]["label"]} for k in keys]})

    def sent(self, index):
        return json.loads(self.post.call_args_list[index].kwargs["json"]["contents"][0]["parts"][0]["text"])

    def test_round_two_retrieves_with_answer_and_keeps_evidence_out_of_classification(self):
        from unittest.mock import Mock
        previous = {"retail_camera": {"question": "Bạn có xem camera trên máy?", "answer": "Có, cả ngày", "value": "continuous"}}
        evidence = [{"id": "pos", "text": "Đối chiếu tác vụ camera đồng thời tại quầy."}]
        retrieve = Mock(return_value=evidence)
        self.post.side_effect = [self.model({"domain":"retail","known":["retail_camera"]}),
                                 self.plan("peak_load","storage_growth","ram_expansion")]
        result = survey.generate_dynamic_questions("Máy thu ngân", previous_answers=previous, step=2, retrieve_context=retrieve)
        self.assertEqual(result["source"], "llm")
        self.assertIn("Có, cả ngày", retrieve.call_args.args[0])
        self.assertNotIn("tai_lieu", self.sent(0))
        self.assertEqual(self.sent(1)["tai_lieu"], evidence)

    def test_classifies_exact_input_before_selecting_questions(self):
        purpose = "  Tôi làm kế toán trên Excel,\nkhông chơi game.  "
        self.post.side_effect = [self.model({"domain":"office","known":["work_type"],
                                           "known_evidence":{"work_type":"làm kế toán trên Excel"}}),
                                 self.plan("work_scale","multitask_habit","storage_capacity","task_priority")]
        result = survey.generate_dynamic_questions(purpose, personalized=True)
        self.assertEqual(result["domain"], "office")
        self.assertEqual(len(result["questions"]), 4)
        self.assertEqual(self.sent(0)["nhu_cau"], purpose)
        self.assertNotIn("nhom", self.sent(0))
        self.assertEqual(self.sent(1)["nhu_cau"], purpose)
        self.assertTrue({"work_type","game_genre","primary_purpose"}.isdisjoint(self.sent(1)["chu_de"]))

    def test_retail_round_two_keeps_camera_answer_when_document_search_times_out(self):
        from unittest.mock import Mock
        purpose = "Quản lý quán cà phê bằng KiotViet"
        previous = {"retail_camera": {"topic": "retail_camera", "question": "Bạn xem camera lúc nào?",
                                      "value": "continuous", "answer": "Xem liên tục khi thu ngân"}}
        retrieve = Mock(side_effect=TimeoutError("QA: retrieval timeout"))
        self.post.side_effect = [
            self.model({"domain": "retail", "known": ["retail_camera"]}),
            self.plan("retail_camera", "peak_load", "storage_growth", "ram_expansion"),
        ]
        result = survey.generate_dynamic_questions(purpose, previous_answers=previous, step=2,
                                                   personalized=True, retrieve_context=retrieve)
        retrieve.assert_called_once()
        self.assertEqual(self.post.call_count, 2)
        self.assertEqual(self.sent(1)["tra_loi_truoc"], previous)
        self.assertEqual(self.sent(1)["tai_lieu"], [])
        self.assertEqual(result["source"], "llm")
        self.assertEqual({q["id"] for q in result["questions"]}, {"peak_load", "storage_growth", "ram_expansion"})

    def test_negative_and_positive_camera_answers_select_different_branches(self):
        for value in ("none","continuous"):
            previous = {"retail_camera":{"topic":"retail_camera","question":"Bạn có xem camera?","value":value,"answer":value}}
            self.post.side_effect = [self.model({"domain":"retail","known":[]}),
                                     self.plan("camera_count","ram_expansion","storage_capacity","multitask_habit")]
            result = survey.generate_dynamic_questions("Tại quầy dùng KiotViet", previous_answers=previous, step=2)
            self.assertEqual(result["source"],"llm")
            self.assertEqual(self.sent(-1)["tra_loi_truoc"], previous)
            self.assertEqual("camera_count" in self.sent(-1)["chu_de"],value=="continuous")
            self.assertNotIn("retail_camera", self.sent(-1)["chu_de"])
            self.assertNotIn("retail_software", self.sent(-1)["chu_de"])

    def test_model_unavailable_never_returns_reviewed_survey(self):
        self.post.side_effect = survey.requests.Timeout()
        for step in (1,2):
            result = survey.generate_dynamic_questions("Chơi TFT", step=step)
            self.assertFalse(result["is_valid"])
            self.assertEqual(result["questions"], [])

    def test_partial_round_retries_with_accepted_topics(self):
        self.post.side_effect = [self.model({"domain":"office","known":[]}), self.plan("work_scale"),
                                 self.plan("work_scale","storage_capacity","peak_load","ram_expansion")]
        result = survey.generate_dynamic_questions("Dùng Excel")
        self.assertEqual(len(result["questions"]),4)
        self.assertEqual(self.sent(-1)["cau_da_chon"],["work_scale"])
        self.assertEqual(self.sent(-1)["so_cau_can_bo_sung"],3)

    def test_partial_round_after_retry_is_not_padded(self):
        self.post.side_effect = [self.model({"domain":"office","known":[]}), self.plan("work_scale"),
                                 self.plan("work_scale"), self.plan("work_scale")]
        result = survey.generate_dynamic_questions("Dùng Excel")
        self.assertFalse(result["is_valid"])
        self.assertIn("chưa tạo đủ câu hỏi cho vòng 1", result["error"])
        self.assertIn("Mô tả nhu cầu và ngân sách", result["error"])

    def test_bad_classification_retries_before_showing_anything(self):
        self.post.side_effect = [
            self.model({"domain": []}), self.model({"domain": "invented"}), self.model({})
        ]
        result = survey.generate_dynamic_questions("Làm BA")
        self.assertEqual(result["source"], "unavailable")
        self.assertIn("chưa phân tích được nhu cầu", result["error"])

    def test_editing_round_accepts_valid_classification_without_known_topics(self):
        self.post.side_effect = [
            self.model({"domain": "editing"}),
            self.plan("software_focus", "project_size", "media_resolution", "editing_effects"),
        ]
        result = survey.generate_dynamic_questions("sử dụng edit video chuyên nghiệp", budget=35000000, personalized=True)
        self.assertTrue(result["is_valid"])
        self.assertEqual(result["source"], "llm")
        self.assertEqual(len(result["questions"]), 4)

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
        self.post.side_effect = [self.model({"domain":"invalid","known":[]})]
        self.assertFalse(survey.generate_dynamic_questions("viết thơ tình")["is_valid"])
        self.assertEqual(self.post.call_count,1)

    def test_round_two_recovers_from_transient_model_failures(self):
        self.post.side_effect = [
            self.model({"domain": "retail", "known": []}),
            survey.requests.Timeout("primary timed out"),
            survey.requests.ConnectionError("fallback disconnected"),
            self.plan("peak_load", "storage_growth", "ram_expansion"),
        ]
        previous = {"retail_camera": {"topic": "retail_camera", "value": "continuous", "answer": "Có, cả ngày"}}
        result = survey.generate_dynamic_questions("Quản lý quán cà phê", previous_answers=previous, step=2)
        self.assertEqual(result["source"], "llm")
        self.assertEqual(len(result["questions"]), 3)
        self.assertEqual(self.sent(-1)["tra_loi_truoc"], previous)

    def test_retail_round_two_can_ask_about_the_second_display_after_a_sparse_response(self):
        previous = {"monitor_count": {"value": "two", "answer": "Hai màn hình"}}
        self.post.side_effect = [
            self.model({"domain": "retail", "known": list(survey.SURVEY["questions"])}),
            self.plan("retail_report_exports"),
            self.plan("retail_report_exports"),
            self.plan("retail_secondary_display", "peak_load"),
        ]
        result = survey.generate_dynamic_questions("Quản lý quán cà phê", previous_answers=previous, step=2)
        self.assertEqual(result["source"], "llm")
        self.assertEqual({q["id"] for q in result["questions"]},
                         {"retail_report_exports", "retail_secondary_display", "peak_load"})
        self.assertEqual(self.sent(-1)["so_cau_can_bo_sung"], 2)

    def test_empty_input_cannot_start_survey(self):
        self.assertFalse(survey.generate_dynamic_questions(" ")["is_valid"])
        self.post.assert_not_called()

    def test_preserves_known_game_settings_and_five_question_limit(self):
        self.post.side_effect = [self.model({"domain":"gaming","known":[]}),
                                 self.plan("target_fps","game_genre","monitor_resolution","game_stream","other_games",
                                           "local_files","multitask_habit","storage_capacity","task_priority","peak_load")]
        result=survey.generate_dynamic_questions("Chơi TFT 1080p 60 FPS, không stream",personalized=True)
        self.assertEqual(len(result["questions"]),5)
        self.assertTrue({"target_fps","game_genre","monitor_resolution","game_stream"}.isdisjoint(self.sent(-1)["chu_de"]))

    def test_model_cannot_replace_approved_answers_or_introduce_network_topic(self):
        self.post.side_effect = [self.model({"domain":"office","known":[]}),self.model({"questions":[
            {"id":"connection","label":"Bạn kết nối theo cách nào?"},
            {"id":"work_scale","label":"Bạn muốn dùng Wi-Fi khi mở tệp không?"},
            {"id":"peak_load","label":"Bạn cần pin hoạt động bao lâu?"},
            {"id":"multitask_habit","label":"Bạn thường mở thêm bao nhiêu ứng dụng?", "options":["Intel","AMD"]}]}),
            self.plan("local_files","storage_capacity","task_priority")]
        qs=survey.generate_dynamic_questions("Làm kế toán")["questions"]
        self.assertEqual(len(qs),4)
        self.assertEqual(qs[0]["options"],survey.SURVEY["questions"]["multitask_habit"]["options"])
        self.assertTrue({"connection","work_scale","peak_load"}.isdisjoint(q["id"] for q in qs))

    def test_wording_keeps_question_and_answer_scale_aligned(self):
        for label in ("Ban thuong mo bao nhieu ung dung?", "Bạn muốn mở thêm ứng dụng và lưu trữ bao nhiêu tệp?",
                      "Bạn có thường mở thêm ứng dụng không?"):
            self.assertFalse(survey.valid_wording(label,"multitask_habit",{}))
        self.assertTrue(survey.valid_wording("Bạn thường mở thêm bao nhiêu ứng dụng ngoài Excel?","multitask_habit",{}))
        self.assertFalse(survey.valid_wording("Bạn cần lưu trữ lượng dữ liệu công việc trong bao lâu?","storage_capacity",{}))

    def test_reworded_options_need_independent_model_approval_and_keep_their_codes(self):
        for approved in ([], ["multitask_habit"]):
            variants = {"light":"Chỉ mở Excel", "medium":"Mở Excel và vài tab nhẹ", "heavy":"Chạy Excel cùng nhiều ứng dụng"}
            questions = [{"id":k,"label":survey.SURVEY["questions"][k]["label"]} for k in
                         ["multitask_habit","storage_capacity","work_scale","peak_load"]]
            questions[0]["options"] = variants
            self.post.side_effect = [self.model({"domain":"office","known":[]}),self.model({"questions":questions}),
                                     self.model({"approved":approved})]
            result = survey.generate_dynamic_questions("Dùng Excel")
            options = result["questions"][0]["options"]
            self.assertEqual(options[0]["value"],"light")
            self.assertEqual(options[0]["label"] == variants["light"], bool(approved))

    def test_reviewed_answers_never_ask_about_network_or_laptop(self):
        for entry in survey.SURVEY["questions"].values():
            for text in [entry["label"], *(o["label"] for o in entry["options"])]:
                self.assertFalse(survey.mentions_laptop_feature(text) or survey.asks_about_network(text),text)
        for text in ("Có dây", "Không dây", "Wi‑Fi", "Dùng dây mạng"):
            self.assertTrue(survey.asks_about_network(text))
        for text in ("Đầu cắm 8-pin","Vỏ máy nhỏ gọn"):
            self.assertFalse(survey.mentions_laptop_feature(text))

if __name__ == "__main__":
    unittest.main()
