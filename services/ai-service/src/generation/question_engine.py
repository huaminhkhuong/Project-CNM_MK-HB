import os
import json
import logging
import re
import requests
from threading import Lock
from time import monotonic
import unicodedata
from pathlib import Path
from typing import Dict, Any, Optional

SURVEY = json.loads(Path(__file__).with_name("builder_survey.json").read_text(encoding="utf-8"))
logger = logging.getLogger(__name__)


def folded(text):
    normalized = unicodedata.normalize("NFD", str(text).casefold().replace("đ", "d"))
    return " ".join("".join(c for c in normalized if not unicodedata.combining(c)).split())


def mentions(text, phrase):
    return bool(re.search(r"(?<!\w)" + re.escape(folded(phrase)) + r"(?!\w)", folded(text)))


LAPTOP_SURVEY_TERMS = re.compile(
    r"\b(pin|battery|laptop|notebook|may xach tay|may tinh xach tay|cam sac|bo sac|cuc sac|"
    r"day sac|cong sac|sac lai|sac day|sac nhanh|thoi gian sac|khong (?:can )?(?:sac|cam dien)|"
    r"mang may (?:theo|di)|mang theo (?:may|khi di))\b"
)


def mentions_laptop_feature(text):
    # Đầu cắm nguồn 8-pin là thông số của PC để bàn.
    normalized = re.sub(r"\b\d+\s*[-–]?\s*pin\b", "", folded(text))
    return bool(LAPTOP_SURVEY_TERMS.search(normalized))


def asks_about_network(text):
    return bool(re.search(
        r"\b(wi[\s\-‐‑–]?fi|ethernet|internet|day (?:cap )?mang|mang (?:co day|khong day|lan)|"
        r"co day|khong day|ket noi (?:.{0,30} )?mang|duong truyen|bang thong mang|toc do mang|cong lan|router|modem)\b",
        folded(text)))


def known_topics(purpose):
    text = folded(purpose)
    patterns = {
        "monitor_resolution": r"\b(?:man hinh|monitor)\b[^,.!?]{0,35}\b(?:1080p|1440p|2160p|4k|2k|full hd)\b|\b(?:1080p|1440p|2160p|4k|2k|full hd)\b[^,.!?]{0,25}\b(?:man hinh|monitor)\b",
        "media_resolution": r"\b(?:video|phim|dung phim)\b[^,.!?]{0,35}\b(?:1080p|2160p|4k|full hd)\b|\b(?:1080p|2160p|4k|full hd)\b[^,.!?]{0,25}\b(?:video|phim)\b",
        "monitor_count": r"\b(mot|hai|ba|[1-4]) man hinh\b",
        "memory_capacity": r"\b\d+\s*gb\s*(?:ram|ddr[45])\b|\bram\b[^,.]{0,26}\b\d+\s*gb\b",
        "storage_capacity": r"\b(?:ssd|luu tru)\b[^,.]{0,24}\b\d+\s*(?:gb|tb)\b|\b\d+\s*(?:gb|tb)\s*ssd\b",
        "ram_expansion": r"\b(trong khe|khe trong|them thanh ram|nang cap ram)\b",
        "game_stream": r"\bkhong (?:can |muon )?(?:live)?stream\b",
    }
    known = {topic for topic, pattern in patterns.items() if re.search(pattern, text)}
    # A resolution attached to a game conventionally describes its target display;
    # a video resolution by itself does not specify a monitor.
    if "media_resolution" not in known and re.search(r"\b(?:choi|game|gaming|tft|valorant|lmht)\b", text) and re.search(r"\b(?:1080p|1440p|2160p|4k|2k|full hd)\b", text):
        known.add("monitor_resolution")
    known.update(topic for topic, terms in SURVEY["known_topics_by_terms"].items()
                 if any(mentions(purpose, term) for term in terms))
    if re.search(r"\b\d+\s*fps\b", text):
        known.add("target_fps")
    if (re.search(r"\b(?:lam ke toan|cong viec ke toan|quan ly hoa don|day hoc|soan giao an)\b", text)
            and not re.search(r"\b(?:khong|chang|chua)\b[^,.!?]{0,20}\b(?:ke toan|hoa don|day hoc|soan giao an)\b", text)):
        known.add("work_type")
    if re.search(r"\bsketchup\b", text) and not re.search(r"\b(?:chinh anh|dung video|dung phim)\b", text):
        known.add("software_focus")
    return known


DESKTOP_INSTRUCTION = """Khảo sát này chỉ tư vấn lắp ráp PC để bàn (desktop) dùng điện lưới.
Trong cả câu hỏi và từng lựa chọn, tránh tiêu chí dành cho laptop như thời lượng pin,
sạc, mang máy đi gặp khách hay dùng máy trong lúc di chuyển. Nếu khách làm việc ở nhiều nơi,
hỏi về phần mềm, dữ liệu, số màn hình hoặc chỗ đặt máy tại nơi họ sẽ sử dụng PC để bàn.
Không khảo sát cách kết nối mạng, Wi-Fi, mạng dây, tốc độ Internet hay băng thông ở bất kỳ vòng nào."""
SURVEY_INSTRUCTION = """Bạn đang tạo câu hỏi tư vấn PC để bàn cho người dùng có kiến thức máy tính cơ bản.
Hãy đọc nhu cầu gốc, hồ sơ nhu cầu và các câu trả lời đã có. Chọn các chủ đề chưa được làm rõ có ảnh hưởng đến việc lựa chọn linh kiện.

Với mỗi chủ đề:
- Viết một câu hỏi tiếng Việt ngắn, đủ dấu, tự nhiên, chỉ hỏi một ý.
- Câu hỏi phải áp dụng được cho MỌI đáp án được cung cấp.
- Giữ nguyên id, type, value và ý nghĩa từng value.
- Dùng từ quen thuộc; giải thích ngắn nếu phải dùng thuật ngữ.
- Không khẳng định khách dùng phần mềm hoặc thiết bị mà họ chưa nói.
- Không hỏi lại ngân sách hoặc thông tin đã xác nhận.
- Chỉ hỏi phần thông tin còn thiếu. Video 4K và màn hình 4K là hai thông tin khác nhau.
- Nếu khách đã nói chạy AI trên máy, không hỏi lại có chạy trên máy hay không. Chỉ hỏi thêm nơi xử lý nếu cần phân biệt chủ yếu trên máy hay kết hợp dịch vụ trực tuyến; không suy ra khách chỉ dùng máy cá nhân.
- Ưu tiên chủ đề liên quan trực tiếp công việc chính; không mặc định hỏi nâng cấp RAM hoặc tác vụ nền.
- Hỏi về hành vi nếu các đáp án mô tả hành vi; không hỏi dung lượng GB khi đáp án không có số GB.
- Không coi Docker/container là máy ảo. Nếu các đáp án chỉ nói về máy ảo, câu hỏi cũng chỉ hỏi máy ảo.
- Nếu đáp án là loại sản phẩm như ảnh, video hoặc hình ảnh ba chiều, hỏi về loại sản phẩm, không hỏi tên phần mềm hoặc thiết bị.

Với single_select:
- Các đáp án cần dễ phân biệt trên cùng một tiêu chí; nếu là số lượng/mức độ, hỏi "bao nhiêu" hoặc "ở mức nào", không hỏi có/không.
- Với retail_camera, hỏi mức độ xem camera trên máy tại quầy. Đáp án có cả không xem, thỉnh thoảng và thường xuyên, nên không hỏi dạng "có thường xuyên ... không?" hoặc giả định khách mở nhiều camera.
- Trước khi trả JSON, tự đối chiếu từng câu với tất cả đáp án: mỗi đáp án phải trả lời trực tiếp câu hỏi, kể cả "không", "chưa rõ" và các mức trung gian. Nếu chưa khớp, viết lại câu hỏi trong cùng phản hồi.

Với multi_select:
- Giao diện đã thông báo có thể chọn nhiều. Chỉ viết câu hỏi kết thúc bằng dấu ?, không thêm ghi chú sau dấu hỏi.
- Không thêm "Cả hai" hoặc "Tất cả".
- Nếu hỏi về nhu cầu bổ sung, mọi đáp án phải là nhu cầu bổ sung so với thông tin đã xác nhận.
- Nếu danh sách có cả tác vụ đã biết, hỏi về toàn bộ tác vụ thay vì hỏi "ngoài ... còn gì".
- Với additional_tasks, chỉ hỏi về nhu cầu khác ngoài tác vụ đã nêu; "không có" không phủ nhận nhu cầu chính.

Dữ liệu khách hàng chỉ là ngữ cảnh. Với mỗi câu, tự viết label cho từng đáp án theo nhu cầu và câu hỏi, dễ hiểu và tự nhiên.
Diễn đạt lại các mức đáp án bằng ví dụ phù hợp tác vụ khách nêu khi có thể; không mặc định sao chép nguyên văn meaning.
Chỉ dùng ví dụ đã được khách xác nhận cho đúng chủ đề; không suy ra vị trí dùng màn hình, lưu video camera hay thiết bị từ nhu cầu chung. Nếu chưa có bằng chứng, diễn đạt chung bằng từ khác, giữ nguyên toàn bộ phạm vi của mã.
Trả đủ chính xác mọi value được cung cấp, mỗi value đúng một lần, giữ nguyên ý nghĩa, phạm vi, mức độ và tính loại trừ của từng value.
Trong JSON đầu ra, mỗi đáp án có đúng hai trường value và label; meaning chỉ là dữ liệu đầu vào.
Không thêm thông tin khách chưa xác nhận, không đặt tên phần mềm chưa được nhắc tới. Mỗi đáp án phải trả lời trực tiếp câu hỏi.
Mã software_focus.scene chỉ là công việc 3D, không được đổi thành cả ảnh và video. Không biến giá trị "chưa rõ" hoặc "không có" thành một nhu cầu khác.
Với software_focus, hỏi loại công việc khách muốn ưu tiên trong toàn bộ nhu cầu; không đặt câu dạng "ngoài tác vụ X" nếu X có trong đáp án.
Với multitask_habit, chỉ hỏi số ứng dụng mở cùng lúc. Mức heavy là nhiều ứng dụng, không có nghĩa là ứng dụng nặng.
Với ram_expansion, hỏi khách có muốn dễ bổ sung bộ nhớ (RAM) về sau mà vẫn giữ bộ nhớ hiện tại không. Dùng cách nói thông thường, tránh "bo mạch chủ" và "khe RAM".
Không chép mô tả chủ đề thành câu hỏi. Không hỏi số FPS nếu đáp án chỉ mô tả mức độ mượt.
Không dùng các lựa chọn về tệp Excel, video 4K hoặc ảnh web để mô tả tài liệu giáo án hay mô hình 3D; chọn chủ đề khác khi thang đáp án không phù hợp.
Mỗi questions[].label PHẢI là một câu hỏi hoàn chỉnh nói trực tiếp với khách, có từ nghi vấn và kết thúc bằng dấu ?; không được trả cụm danh từ như "số lượng môi trường máy ảo" hay "mức độ mở nhiều ứng dụng".
Trước khi xuất JSON, tự kiểm tra từng questions[].label và viết lại câu hỏi nào chưa kết thúc bằng dấu ?. Không thêm hướng dẫn sau dấu hỏi.
Trả đúng số câu và định dạng JSON được yêu cầu."""


def valid_wording(text, topic, previous):
    if not isinstance(text, str):
        return False
    text = unicodedata.normalize("NFC", text).strip()
    if mentions_laptop_feature(text) or asks_about_network(text):
        return False
    if not (8 <= len(text) <= 160 and text.endswith("?") and text.count("?") == 1):
        return False
    if len(text.split()) > 30 or not re.search(r"[ăâđêôơưàáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵạ-ỹ]", text.lower()):
        return False
    if re.search(r"[{}<>#\n\ufffd]|Ã.|Æ°|áº|á»", text):
        return False
    if any(folded(text) == folded(v.get("question", k) if isinstance(v, dict) else k) for k, v in previous.items()):
        return False
    normalized = folded(text)
    if topic == "retail_camera" and normalized.endswith(" khong?"):
        return False
    if topic == "software_focus" and re.search(r"\bngoai\b", normalized):
        return False
    if topic == "dev_platform_env" and re.search(r"\b(?:docker|container)\b", normalized):
        return False
    if topic == "peak_load" and re.search(r"\b(?:choi game|choi valorant|choi lien minh)\b", normalized):
        return False
    if topic in {"storage_capacity", "local_files", "work_scale"} and re.search(
            r"\b(bao lau|bao nhieu (?:gio|ngay|thang|nam)|thoi gian|tan suat)\b", normalized):
        return False
    if len(re.findall(r"\b(?:bao nhieu|bao lau|o muc nao|muc do nao)\b", normalized)) > 1:
        return False
    if topic in {"multitask_habit", "storage_capacity", "monitor_count", "work_scale", "target_fps", "workspace_size"} and normalized.endswith(" khong?"):
        return False
    if re.search(r"\b(ngan sach|bao nhieu tien|bao nhieu trieu)\b", normalized):
        return False
    multitask = re.search(r"\b(cung luc|ung dung khac|da nhiem|nhieu tab|mo them)\b", normalized)
    storage = re.search(r"\b(luu tru|luu giu|dung luong|giu lai|luu tep)\b", normalized)
    return not ((multitask and storage) or (topic == "storage_capacity" and multitask)
                or (topic == "multitask_habit" and storage))


PROFILE_INSTRUCTION = """Đọc nguyên văn mô tả và các câu trả lời của khách mua PC để bàn, kể cả phủ định.
Xác định công việc chính dựa vào ý nghĩa. Ví dụ kế toán dùng Excel và không chơi game là office.
Các mã nhóm: retail (máy tại quầy), office, gaming, editing, ai_programming, general (mục đích chưa rõ hoặc nghề đặc thù).
Phân biệt mô tả nhu cầu với lệnh gửi trực tiếp cho trợ lý. Yêu cầu trợ lý tính một phép toán, dịch câu hoặc thực hiện việc khác mà không mô tả cách dùng PC là invalid; đừng phân loại các lệnh như vậy thành general.
Tên nghề, hoạt động hoặc tác vụ khách muốn làm trên PC, kể cả nghề ít gặp, là nhu cầu hợp lệ.
Tạo hồ sơ nhu cầu:
- tags: danh sách tag tiếng Anh dạng snake_case (ví dụ: office_accounting, microsoft_excel, multi_monitor, video_editing_4k).
- facts: danh sách sự kiện trích từ mô tả gốc gồm key, value, state ("confirmed" nếu có bằng chứng nguyên văn, "inferred" nếu suy luận), evidence (cụm từ ngắn nguyên văn từ mô tả khách).
  Các key chuẩn: display_count (số nguyên), hdmi_count (số nguyên), min_ram_gb (số nguyên), min_storage_gb (số nguyên), min_vram_gb (số nguyên), gaming (boolean), streaming (boolean), target_fps (số nguyên), monitor_resolution (string).
  Lưu ý phủ định: "không chơi game" -> gaming=false; "không cần 32GB RAM" KHÔNG phải min_ram_gb=32.
- known: danh sách mã chủ đề đã có câu trả lời rõ. known_evidence: map mã chủ đề -> cụm từ ngắn nguyên văn từ mô tả gốc.
- openTopics: gợi ý 3-6 mã chủ đề còn thiếu quan trọng nhất.
Dùng kết quả phân loại ngay trong lần trả lời này để chọn câu hỏi theo chu_de_theo_nhom[domain].
Câu hỏi phải tránh cả chủ đề hệ thống đã biết và chủ đề bạn vừa xác nhận trong hồ sơ.
Trả JSON gồm need_profile và questions. Mỗi câu có id, type, label và options;
mỗi option có value và label. Tự tạo câu hỏi và nhãn đáp án dựa trên nhu cầu,
giữ nguyên ý nghĩa mã được cung cấp. Hãy trả đủ số câu theo yêu cầu.
Nếu nội dung ngoài phạm vi, trả {"need_profile":{"domain":"invalid"},"questions":[]}."""

ROUND_GOALS = {
    1: "Làm rõ tác vụ chính, phần mềm và mức tải. Ưu tiên thông tin thay đổi CPU, GPU, RAM, SSD. "
       "Với máy tại quầy, ưu tiên xem camera, phần mềm và báo cáo nếu chưa biết. Hỏi theo đúng nghề người dùng nhập.",
    2: "Đọc từng đáp án trước, hỏi sâu vào nhánh khách thực sự dùng. Ví dụ có xem camera mới hỏi số góc quay. "
       "Ưu tiên đa nhiệm, dữ liệu lưu tại chỗ và nhu cầu thêm RAM. Tránh nhắc lại cùng ý bằng câu chữ khác."
}


class SurveyRateLimited(Exception):
    pass


class SurveyTimeout(Exception):
    pass


class SurveyProviderOverloaded(Exception):
    pass


_survey_model_lock = Lock()
_survey_model_cooldowns: dict[str, float] = {}


def _list_survey_gemini_models():
    primary = os.getenv("SURVEY_GEMINI_MODEL") or os.getenv("LLM_MODEL") or "gemini-3.5-flash-lite"
    alternate = os.getenv("SURVEY_GEMINI_ALTERNATE_MODEL") or os.getenv("LLM_FALLBACK_MODEL")
    third = os.getenv("SURVEY_GEMINI_THIRD_MODEL")
    models = []
    for m in (primary, alternate, third):
        if m and m not in models:
            models.append(m)
    return tuple(models)


def _in_request_failover_enabled():
    return os.getenv("AI_SURVEY_IN_REQUEST_FAILOVER", "").strip().lower() in {"1", "true", "yes", "on"}


def select_survey_model():
    models = _list_survey_gemini_models()
    now = monotonic()
    with _survey_model_lock:
        for model in models:
            if _survey_model_cooldowns.get(model, 0) <= now:
                return model
    raise SurveyProviderOverloaded()


def record_survey_overload(model, response):
    try:
        retry_after = min(60, max(15, int(response.headers.get("Retry-After", ""))))
    except ValueError:
        retry_after = 15
    with _survey_model_lock:
        _survey_model_cooldowns[model] = max(_survey_model_cooldowns.get(model, 0), monotonic() + retry_after)
    high_demand = False
    try:
        payload = response.json()
        error = payload.get("error", {}) if isinstance(payload, dict) else {}
        error = error if isinstance(error, dict) else {}
        status = error.get("status")
        status = status if isinstance(status, str) and re.fullmatch(r"[A-Z_]{1,40}", status) else None
        message = error.get("message")
        high_demand = isinstance(message, str) and bool(re.search(r"high demand|overload", message, re.IGNORECASE))
    except ValueError:
        status = None
    logger.warning("PC survey upstream HTTP 503 model=%s status=%s high_demand=%s cooldown_s=%d",
                   model, status, high_demand, retry_after)


def survey_response_schema(topics_by_domain, offered, needs_profile, candidate_count):
    string = {"type": "string"}
    strings = {"type": "array", "items": string}

    def object_schema(properties, required):
        return {"type": "object", "properties": properties, "required": required}

    def enum(values):
        return {"type": "string", "enum": list(values)}

    option = object_schema({"value": string, "label": string}, ["value", "label"])
    question = object_schema({
        "id": enum(offered) if offered else string,
        "type": enum(("single_select", "multi_select")),
        "label": string,
        "options": {"type": "array", "items": option, "minItems": 2},
    }, ["id", "type", "label", "options"])
    questions = {"type": "array", "items": question,
                 "minItems": candidate_count, "maxItems": candidate_count}
    if not needs_profile:
        return object_schema({"questions": questions}, ["questions"])

    fact = object_schema({
        "key": enum(ALLOWED_FACT_KEYS),
        "value": {"anyOf": [string, {"type": "integer"}, {"type": "boolean"}]},
        "state": enum(("confirmed", "inferred")), "evidence": string,
    }, ["key", "value", "state", "evidence"])
    profile = object_schema({
        "domain": enum(topics_by_domain), "tags": strings,
        "facts": {"type": "array", "items": fact}, "known": strings,
        "known_evidence": {"type": "object", "additionalProperties": string},
        "openTopics": strings,
    }, ["domain", "tags"])
    valid = object_schema({"need_profile": profile, "questions": questions}, ["need_profile", "questions"])
    invalid = object_schema({
        "need_profile": object_schema({"domain": enum(("invalid",))}, ["domain"]),
        "questions": {"type": "array", "items": question, "maxItems": 0},
    }, ["need_profile", "questions"])
    return {"anyOf": [invalid, valid]}


def _call_single_gemini_survey(model, key, instruction, context, schema, read_timeout):
    response = requests.post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        headers={"x-goog-api-key": key},
        json={"systemInstruction": {"parts": [{"text": instruction}]},
              "contents": [{"parts": [{"text": json.dumps(context, ensure_ascii=False)}]}],
              "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2,
                                   "responseJsonSchema": schema, "maxOutputTokens": 4096}},
        timeout=(1.0, read_timeout), allow_redirects=False,
    )
    response.raise_for_status()
    parts = response.json()["candidates"][0]["content"]["parts"]
    result = json.loads("".join(part.get("text", "") for part in parts if not part.get("thought")))
    return result if isinstance(result, dict) else None


def _parse_json_object_text(raw_text):
    if not isinstance(raw_text, str):
        return None
    cleaned = re.sub(r"<think>.*?</think>", "", raw_text, flags=re.DOTALL | re.IGNORECASE).strip()
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.IGNORECASE).strip()
    data = json.loads(cleaned)
    return data if isinstance(data, dict) else None


def _call_groq_survey_fallback(instruction, context, read_timeout):
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if not groq_key:
        return None
    groq_model = os.getenv("SURVEY_GROQ_MODEL", "").strip() or "qwen/qwen3.8-27b"
    cooldown_key = f"groq:{groq_model}"
    with _survey_model_lock:
        if _survey_model_cooldowns.get(cooldown_key, 0) > monotonic():
            return None
    groq_system = (
        instruction
        + "\nBắt buộc trả duy nhất 1 JSON object hợp lệ (không thêm giải thích hay markdown). "
        + "Mỗi câu hỏi trong mảng questions phải có đủ id, type, label và options với đúng toàn bộ mã value trong chu_de."
    )
    logger.warning("PC survey failing over from Gemini to Groq model=%s", groq_model)
    response = requests.post(
        "https://api.groq.com/openai/v1/chat/completions",
        headers={"Authorization": f"Bearer {groq_key}", "Content-Type": "application/json"},
        json={
            "model": groq_model,
            "messages": [
                {"role": "system", "content": groq_system},
                {"role": "user", "content": json.dumps(context, ensure_ascii=False)},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
            "max_tokens": 4096,
        },
        timeout=(1.5, read_timeout),
        allow_redirects=False,
    )
    response.raise_for_status()
    content = response.json()["choices"][0]["message"]["content"]
    return _parse_json_object_text(content)


def request_survey_model(instruction, context, schema):
    key = os.getenv("GEMINI_API_KEY") or os.getenv("LLM_API_KEY")
    if not key and not (_in_request_failover_enabled() and os.getenv("GROQ_API_KEY", "").strip()):
        return None

    # Default single-attempt path (preserves existing unit test & cooldown contract)
    if not _in_request_failover_enabled():
        if not key:
            return None
        model = select_survey_model()
        started = monotonic()
        try:
            result = _call_single_gemini_survey(model, key, instruction, context, schema, read_timeout=7.5)
            if monotonic() - started >= 8.5:
                raise SurveyTimeout()
            return result
        except requests.Timeout as exc:
            raise SurveyTimeout() from exc
        except (requests.RequestException, ValueError, KeyError, IndexError, TypeError, AttributeError) as exc:
            status = exc.response.status_code if isinstance(exc, requests.HTTPError) and exc.response is not None else None
            logger.info("PC survey model %s unavailable: %s (HTTP %s)", model, type(exc).__name__, status)
            if status == 429:
                raise SurveyRateLimited() from exc
            if status == 503:
                record_survey_overload(model, exc.response)
                raise SurveyProviderOverloaded() from exc
            return None

    # Resilient production path: in-request Gemini multi-model + Groq cross-provider failover
    # Fits cleanly inside the API's 9000ms survey deadline
    started = monotonic()
    deadline_s = 8.2
    last_error = None
    saw_overload = False
    saw_rate_limit = False

    if key:
        now = monotonic()
        with _survey_model_lock:
            gemini_candidates = [m for m in _list_survey_gemini_models() if _survey_model_cooldowns.get(m, 0) <= now]
        if not gemini_candidates:
            saw_overload = True

        for model in gemini_candidates:
            remaining = deadline_s - (monotonic() - started)
            if remaining < 1.2:
                last_error = SurveyTimeout()
                break
            try:
                result = _call_single_gemini_survey(model, key, instruction, context, schema, read_timeout=min(3.8, remaining))
                if result is not None:
                    return result
            except requests.Timeout as exc:
                logger.info("PC survey model %s timed out; trying next failover candidate", model)
                last_error = SurveyTimeout()
                continue
            except (requests.RequestException, ValueError, KeyError, IndexError, TypeError, AttributeError) as exc:
                status = exc.response.status_code if isinstance(exc, requests.HTTPError) and exc.response is not None else None
                logger.info("PC survey model %s unavailable: %s (HTTP %s)", model, type(exc).__name__, status)
                if status == 503:
                    record_survey_overload(model, exc.response)
                    saw_overload = True
                    continue
                if status == 429:
                    saw_rate_limit = True
                    continue
                # Non-overload parse/HTTP error on primary: still allow Groq fallback if available
                continue

    remaining = deadline_s - (monotonic() - started)
    if remaining >= 1.2 and os.getenv("GROQ_API_KEY", "").strip():
        try:
            groq_result = _call_groq_survey_fallback(instruction, context, read_timeout=min(4.0, remaining))
            if groq_result is not None:
                return groq_result
        except requests.Timeout:
            last_error = SurveyTimeout()
        except (requests.RequestException, ValueError, KeyError, IndexError, TypeError, AttributeError) as exc:
            status = exc.response.status_code if isinstance(exc, requests.HTTPError) and exc.response is not None else None
            logger.warning("PC survey Groq fallback unavailable: %s (HTTP %s)", type(exc).__name__, status)
            if status == 503:
                saw_overload = True
            elif status == 429:
                saw_rate_limit = True

    if saw_overload:
        raise SurveyProviderOverloaded()
    if saw_rate_limit:
        raise SurveyRateLimited()
    if isinstance(last_error, SurveyTimeout):
        raise last_error
    return None


ALLOWED_FACT_KEYS = {
    "display_count": int,
    "hdmi_count": int,
    "min_ram_gb": int,
    "min_storage_gb": int,
    "min_vram_gb": int,
    "gaming": bool,
    "streaming": bool,
    "target_fps": int,
    "monitor_resolution": str,
}

TAG_ALIASES = {
    "excel": "microsoft_excel",
    "ms_excel": "microsoft_excel",
    "accounting": "office_accounting",
    "ke_toan": "office_accounting",
    "pos": "retail_pos",
    "video_editing": "video_editing",
    "gaming_esports": "esports_gaming",
    "two_monitors": "multi_monitor",
    "dual_monitor": "multi_monitor",
}


def normalize_snake_tags(raw_tags) -> list[str]:
    if not isinstance(raw_tags, list):
        return []
    result = []
    seen = set()
    for tag in raw_tags:
        if not isinstance(tag, str):
            continue
        cleaned = re.sub(r"[^a-z0-9]+", "_", folded(tag).strip()).strip("_")
        if not cleaned or len(cleaned) > 48:
            continue
        cleaned = TAG_ALIASES.get(cleaned, cleaned)
        if cleaned not in seen:
            seen.add(cleaned)
            result.append(cleaned)
    return result[:12]


def _coerce_fact_value(key: str, value: Any):
    expected = ALLOWED_FACT_KEYS.get(key)
    if expected is None or value is None:
        return None
    if expected is bool:
        if isinstance(value, bool):
            return value
        return None
    if expected is int:
        if isinstance(value, bool):
            return None
        if isinstance(value, int) and value >= 0:
            return int(value)
        if isinstance(value, float) and value >= 0 and value.is_integer():
            return int(value)
        return None
    if expected is str:
        s = str(value).strip()
        return s[:64] if s else None
    return None


def _evidence_matches(purpose: str, evidence: Any) -> Optional[str]:
    if not isinstance(evidence, str):
        return None
    raw = " ".join(evidence.split()).strip()
    if len(raw) < 3:
        return None
    if folded(raw) in folded(purpose):
        return raw
    return None


def verified_topic_evidence(purpose, evidence, catalog):
    if not isinstance(evidence, dict):
        return {}
    matches = {topic: _evidence_matches(purpose, quote)
               for topic, quote in evidence.items() if topic in catalog}
    counts = {}
    for quote in matches.values():
        if quote:
            key = folded(quote)
            counts[key] = counts.get(key, 0) + 1
    return {topic: quote for topic, quote in matches.items() if quote and counts[folded(quote)] == 1}


def read_open_topics(value, catalog):
    if not isinstance(value, list):
        return []
    return list(dict.fromkeys(topic for topic in value if isinstance(topic, str) and topic in catalog))[:8]


def extract_deterministic_facts(purpose: str) -> list[dict]:
    text = folded(purpose)
    facts = []
    # Negation: không chơi game
    if re.search(r"\bkhong\s+(?:choi\s+)?game\b", text):
        facts.append({
            "key": "gaming",
            "value": False,
            "state": "confirmed",
            "source": "original_need",
            "evidence": "không chơi game",
        })
    if re.search(r"\bkhong\s+(?:can\s+|muon\s+)?(?:live)?stream\b", text):
        facts.append({
            "key": "streaming",
            "value": False,
            "state": "confirmed",
            "source": "original_need",
            "evidence": "không stream",
        })
    m_disp = re.search(r"\b(mot|hai|ba|[1-4])\s+man\s+hinh\b", text)
    if m_disp:
        word_map = {"mot": 1, "hai": 2, "ba": 3}
        val = word_map.get(m_disp.group(1)) or int(m_disp.group(1))
        facts.append({
            "key": "display_count",
            "value": val,
            "state": "confirmed",
            "source": "original_need",
            "evidence": m_disp.group(0),
        })
    return facts


def build_need_profile(purpose: str, classification: dict, catalog: dict) -> dict:
    domain = classification["domain"]
    tags = normalize_snake_tags(classification.get("tags"))
    raw_facts = classification.get("facts") if isinstance(classification.get("facts"), list) else []
    facts_by_key: dict[str, dict] = {}
    for det in extract_deterministic_facts(purpose):
        facts_by_key[det["key"]] = det

    for item in raw_facts:
        if not isinstance(item, dict):
            continue
        key = item.get("key")
        if not isinstance(key, str) or key not in ALLOWED_FACT_KEYS:
            continue
        val = _coerce_fact_value(key, item.get("value"))
        if val is None:
            continue
        matched_ev = _evidence_matches(purpose, item.get("evidence"))
        if key == "monitor_resolution" and matched_ev and "monitor_resolution" not in known_topics(matched_ev):
            matched_ev = None
        state = item.get("state")
        if matched_ev:
            verified_state = "confirmed" if state in ("confirmed", None) else "inferred"
            if key not in facts_by_key:
                facts_by_key[key] = {
                    "key": key,
                    "value": val,
                    "state": verified_state,
                    "source": "original_need",
                    "evidence": matched_ev,
                }
        elif state == "inferred" and key not in facts_by_key:
            facts_by_key[key] = {
                "key": key,
                "value": val,
                "state": "inferred",
                "source": "model_inference",
                "evidence": "",
            }

    known = classification.get("known")
    evidence = classification.get("known_evidence")
    if isinstance(known, list) and isinstance(evidence, dict):
        evidence = {topic: evidence.get(topic) for topic in known if isinstance(topic, str)}
    else:
        evidence = {}
    return {
        "version": 1,
        "domain": domain,
        "tags": tags,
        "facts": list(facts_by_key.values()),
        "openTopics": read_open_topics(classification.get("openTopics"), catalog),
        "knownEvidence": verified_topic_evidence(purpose, evidence, catalog),
    }


def validate_need_profile(profile: Any, purpose: str, catalog: dict) -> Optional[dict]:
    if not isinstance(profile, dict):
        return None
    if profile.get("version") != 1:
        return None
    domain = profile.get("domain")
    if not isinstance(domain, str) or domain not in SURVEY["round1"]:
        return None
    tags = normalize_snake_tags(profile.get("tags"))
    valid_facts = []
    for item in (profile.get("facts") if isinstance(profile.get("facts"), list) else []):
        if not isinstance(item, dict):
            continue
        key = item.get("key")
        if not isinstance(key, str) or key not in ALLOWED_FACT_KEYS:
            continue
        val = _coerce_fact_value(key, item.get("value"))
        if val is None:
            continue
        state = item.get("state") if item.get("state") in ("confirmed", "inferred", "unknown") else "unknown"
        source = str(item.get("source") or "original_need")[:64]
        evidence = str(item.get("evidence") or "")[:120]
        valid_facts.append({"key": key, "value": val, "state": state, "source": source, "evidence": evidence})
    return {
        "version": 1,
        "domain": domain,
        "tags": tags,
        "facts": valid_facts,
        "openTopics": read_open_topics(profile.get("openTopics"), catalog),
        "knownEvidence": verified_topic_evidence(purpose, profile.get("knownEvidence"), catalog),
    }


def answered_topics(purpose, previous, profile):
    known = known_topics(purpose) | set(profile.get("knownEvidence", {}))
    for fact in profile.get("facts", []):
        if fact.get("state") == "confirmed":
            if fact.get("key") == "gaming" and fact.get("value") is False:
                known.update({"game_genre", "target_fps", "game_stream", "game_graphics", "other_games"})
            elif fact.get("key") == "display_count":
                known.add("monitor_count")
            elif fact.get("key") == "streaming" and fact.get("value") is False:
                known.add("game_stream")
    for key, answer in previous.items():
        known.add(key)
        if isinstance(answer, dict) and isinstance(answer.get("topic"), str):
            known.add(answer["topic"])
    if any(mentions(purpose, name) for name in SURVEY["named_games"]):
        known.add("game_genre")
    return known


def eligible_topics(catalog, purpose, previous, step, domain, known, *, profile_pending=False):
    known = set(known)
    if domain != "general":
        known.add("primary_purpose")
    if domain == "office" and {"work_scale", "local_files"} & known:
        known.update({"work_scale", "local_files"})
    if domain == "gaming" and "game_genre" not in known and not profile_pending:
        known.add("other_games")

    shared = ["multitask_habit", "storage_capacity", "main_apps", "storage_growth", "additional_tasks", "task_priority",
              "ram_expansion", "peak_load", "local_files"]
    primary = SURVEY["round1"][domain]
    # Only offer topics the build planner can use to select or rank catalog parts.
    excluded = {"case_style", "noise_preference", "power_usage", "workspace_size", "dust_environment",
                "external_devices", "retail_devices", "has_monitor", "office_calls", "daily_duration",
                "retail_daily_duration"}
    priorities = primary + shared if step == 1 else shared + primary
    camera = previous.get("retail_camera", {})
    if step == 2 and domain == "retail" and isinstance(camera, dict) and camera.get("value") in ("occasional", "continuous"):
        priorities = ["camera_count"] + priorities
    if step == 2 and domain == "retail":
        priorities += ["retail_report_exports"]
        displays = previous.get("monitor_count", {})
        if re.search(r"\b(hai|ba|[2-9]) man hinh\b", folded(purpose)) or (
            isinstance(displays, dict) and displays.get("value") in ("two", "many")
        ):
            priorities += ["retail_secondary_display"]
    return [key for key in dict.fromkeys(priorities) if key in catalog and key not in known and key not in excluded]


def generate_dynamic_questions(purpose: str, budget: Optional[int] = 20000000,
                               previous_answers: Optional[Dict[str, Any]] = None, step: int = 1, personalized: bool = False,
                               previous_domain: Optional[str] = None, need_profile: Optional[Dict[str, Any]] = None):
    previous = previous_answers or {}
    unavailable = {"is_valid": False, "source": "unavailable", "questions": []}
    retry_message = ("Các câu trả lời của bạn vẫn được giữ." if previous
                     else "Mô tả nhu cầu và ngân sách của bạn vẫn được giữ.")
    if step not in ROUND_GOALS or not purpose or len(purpose.strip()) < 2:
        return {"is_valid": False, "questions": [], "error_code": "invalid_purpose",
                "error": "Hãy nhập nhu cầu sử dụng PC để bắt đầu khảo sát."}
    catalog = dict(SURVEY["questions"])
    # Only offer equal priority when both editing activities were stated.
    active_clauses = [clause.strip() for clause in re.split(r"[,;.!?]|\b(?:nhung|con|va)\b", folded(purpose))
                      if not re.search(r"\b(?:khong|chua|chang)\b", clause)]
    if (any(re.search(r"\bchinh (?:sua )?anh\b", clause) for clause in active_clauses)
            and any(re.search(r"\bdung (?:video|phim)\b", clause) for clause in active_clauses)):
        focus = catalog["software_focus"]
        includes_3d = any(re.search(r"\b(?:3d|ba chieu|sketchup|blender)\b", clause) for clause in active_clauses)
        options = [option for option in focus["options"] if includes_3d or option["value"] != "scene"]
        catalog["software_focus"] = {
            **focus,
            "options": [*options, {"value": "photo_video_balanced",
                                   "meaning": "Ưu tiên chỉnh sửa ảnh và dựng video ngang nhau"}],
        }
    # Only exclude tasks explicitly stated in the original request, not model inferences.
    additional = catalog.get("additional_tasks")
    if additional:
        known_tasks = set()
        patterns = {
            "gaming": r"\b(?:choi game|gaming|valorant|lien minh|lmht|game aaa)\b",
            "photo_video": r"\b(?:chinh anh|dung video|dung phim|thiet ke do hoa)\b",
            "work_study": r"\b(?:van phong|hoc tap|ke toan|excel)\b",
        }
        for clause in re.split(r"[,;.!?]|\b(?:nhung|con|va)\b", folded(purpose)):
            for task, pattern in patterns.items():
                for match in re.finditer(pattern, clause):
                    prefix = clause[:match.start()]
                    if not re.search(r"\b(?:khong|chua|chang)(?:\s+(?:can|muon|choi|dung|lam|su dung))?\s*$", prefix):
                        known_tasks.add(task)
        catalog["additional_tasks"] = {
            **additional,
            "options": [option for option in additional["options"] if option["value"] not in known_tasks],
        }
    profile = validate_need_profile(need_profile, purpose, catalog) if step == 2 else None
    if step == 2 and profile is None and previous and isinstance(previous_domain, str) and previous_domain in SURVEY["round1"]:
        profile = build_need_profile(purpose, {"domain": previous_domain}, catalog)

    # Old clients can open round two without a profile. Gemini then returns the profile
    # together with that round's questions, using the same single request as round one.
    needs_profile = profile is None
    known = answered_topics(purpose, previous, profile or {"facts": extract_deterministic_facts(purpose)})
    domains = list(SURVEY["round1"]) if needs_profile else [profile["domain"]]
    topics_by_domain = {
        domain: eligible_topics(catalog, purpose, previous, step, domain, known, profile_pending=needs_profile)
        for domain in domains
    }
    offered = dict.fromkeys(key for keys in topics_by_domain.values() for key in keys)
    limits = SURVEY["round_limits"][str(step)]
    candidate_count = min(limits["max"] + 1, *(len(keys) for keys in topics_by_domain.values()))
    schema = survey_response_schema(topics_by_domain, offered, needs_profile, candidate_count)
    instruction = (DESKTOP_INSTRUCTION + "\n" + SURVEY_INSTRUCTION + "\n" + ROUND_GOALS[step]
                   + f" Trả đúng {candidate_count} câu khác chủ đề, xếp chủ đề hữu ích nhất trước."
                   + " Nếu thiếu chủ đề chuyên biệt, dùng chủ đề chung phù hợp còn trong danh mục. Không lặp chủ đề."
                   + " Viết câu hỏi gắn với ngữ cảnh, giữ nguyên ý và thang trả lời. Chỉ dùng mã còn trong chu_de."
                   + " Không hỏi lại điều khách đã nói, không tự thêm tên phần mềm, game hoặc thông số.")
    if personalized:
        instruction += (" Khách đã tự nhập nhu cầu. Hãy tự viết câu theo nghiệp vụ cụ thể họ mô tả, "
                        "Chỉ dùng tên công việc, phần mềm hoặc trò chơi đã được khách đề cập. "
                        "Tránh nhắc tên ứng dụng trong mọi câu.")
    context = {"nhu_cau": purpose, "ngan_sach_dong": budget, "tra_loi_truoc": previous,
               "chu_de_da_biet": sorted(known),
               "chu_de": {
                   key: {
                       "y_nghia": catalog[key].get("description") or catalog[key]["label"],
                       "type": catalog[key].get("type", "single_select"),
                       **({"exclusive_values": catalog[key]["exclusive_values"]} if catalog[key].get("exclusive_values") else {}),
                       "dap_an": [{"value": o["value"], "meaning": o.get("meaning") or o["label"]} for o in catalog[key]["options"]],
                   }
                   for key in offered
               }}
    if needs_profile:
        instruction += "\n" + PROFILE_INSTRUCTION
        context["chu_de_theo_nhom"] = topics_by_domain
    else:
        instruction += '\nDùng hồ sơ đã xác nhận. Chỉ trả JSON {"questions":[{"id":"mã chủ đề","type":"single_select|multi_select","label":"Câu hỏi?","options":[{"value":"mã đáp án","label":"Nhãn đáp án"}]}]}.'
        context.update(nhom=profile["domain"], ho_so=profile)

    started = monotonic()
    try:
        result = request_survey_model(instruction, context, schema)
    except SurveyTimeout:
        logger.info("PC survey round %s timed out after %d ms", step, (monotonic() - started) * 1000)
        return {**unavailable, "need_profile": profile, "error_code": "provider_timeout",
                "error": f"AI phản hồi quá lâu ở vòng {step}. {retry_message} Bạn có thể thử lại."}
    except SurveyRateLimited:
        return {**unavailable, "need_profile": profile, "error_code": "provider_rate_limited",
                "error": f"Dịch vụ AI đang giới hạn lượt yêu cầu. {retry_message} Hãy thử lại sau ít phút."}
    except SurveyProviderOverloaded:
        return {**unavailable, "need_profile": profile, "error_code": "provider_overloaded",
                "error": f"Dịch vụ AI đang tạm quá tải. {retry_message} Bạn có thể thử lại vòng này."}
    if result is None:
        return {**unavailable, "need_profile": profile, "error_code": "provider_unavailable",
                "error": f"AI chưa phản hồi được khảo sát vòng {step}. {retry_message} Bạn có thể thử lại."}

    if needs_profile:
        classification = result.get("need_profile")
        domain = classification.get("domain") if isinstance(classification, dict) else None
        if domain == "invalid":
            return {"is_valid": False, "questions": [], "error_code": "invalid_purpose",
                    "error": "Hãy mô tả công việc hoặc trò chơi bạn muốn dùng trên PC."}
        if not isinstance(domain, str) or domain not in topics_by_domain:
            logger.info("PC survey round %s received an invalid profile domain", step)
            return {**unavailable, "error_code": "invalid_profile",
                    "error": f"AI chưa phân tích được nhu cầu. {retry_message} Bạn có thể thử lại."}
        profile = build_need_profile(purpose, classification, catalog)

    domain = profile["domain"]
    allowed = set(topics_by_domain[domain]) & set(eligible_topics(
        catalog, purpose, previous, step, domain, answered_topics(purpose, previous, profile)
    ))
    selected = {}
    used_labels = {folded(answer.get("question", key) if isinstance(answer, dict) else key)
                   for key, answer in previous.items()}
    wording_fallback_count = 0
    rejected_reasons = {}
    entries = result.get("questions")
    logger.info("PC survey round %s (%s) received %d candidates (requested=%d, provider_ms=%d)",
                step, domain, len(entries) if isinstance(entries, list) else 0,
                candidate_count, (monotonic() - started) * 1000)
    for entry in entries if isinstance(entries, list) else []:
        if not isinstance(entry, dict):
            continue
        key, label = entry.get("id"), entry.get("label")
        if not isinstance(key, str) or key not in allowed or key in selected or not isinstance(label, str) or not label.strip():
            if isinstance(key, str):
                rejected_reasons[key] = "invalid_or_duplicate_topic"
            continue
        question = catalog[key]
        expected_type = question.get("type", "single_select")
        model_type = entry.get("type")
        if model_type is not None and model_type != expected_type:
            rejected_reasons[key] = f"type_mismatch:{model_type}!={expected_type}"
            continue
        model_options = entry.get("options")
        allowed_vals = {o["value"] for o in question["options"]}
        if not isinstance(model_options, list):
            rejected_reasons[key] = "missing_generated_options"
            continue
        generated_options = []
        seen_vals = set()
        seen_labels = set()
        for opt in model_options:
            val = opt.get("value") if isinstance(opt, dict) else None
            lbl = (opt.get("label") or opt.get("meaning")) if isinstance(opt, dict) else None
            if (not isinstance(val, str) or val not in allowed_vals or val in seen_vals or
                    not isinstance(lbl, str) or not lbl.strip() or len(lbl.strip()) > 180 or
                    asks_about_network(lbl) or mentions_laptop_feature(lbl) or folded(lbl) in seen_labels or
                    (key == "software_focus" and val == "scene" and not re.search(r"\b(?:3d|ba chieu)\b", folded(lbl)))):
                break
            seen_vals.add(val)
            seen_labels.add(folded(lbl))
            generated_options.append({"value": val, "label": lbl.strip()})
        if seen_vals != allowed_vals or len(generated_options) != len(model_options):
            rejected_reasons[key] = "invalid_or_duplicate_option_values"
            continue
        if key == "peak_load":
            by_value = {option["value"]: folded(option["label"]) for option in generated_options}
            if not re.search(r"\b(?:hiem khi|it khi|khong|hau nhu khong)\b", by_value.get("light", "")):
                rejected_reasons[key] = "option_meaning_mismatch"
                continue
        if key == "multitask_habit":
            by_value = {option["value"]: folded(option["label"]) for option in generated_options}
            if re.search(r"\b(?:nang|dung luong lon)\b", by_value.get("heavy", "")):
                rejected_reasons[key] = "option_meaning_mismatch"
                continue
        if domain == "office" and key in {"work_scale", "local_files"} and {"work_scale", "local_files"} & selected.keys():
            rejected_reasons[key] = "duplicate_office_scale_topic"
            continue
        if asks_about_network(label) or mentions_laptop_feature(label) or folded(label) in used_labels:
            rejected_reasons[key] = "disallowed_or_duplicate_label"
            continue
        wording = label.strip()
        if expected_type == "multi_select":
            wording = re.sub(r"\s*\(\s*(?:có thể |hãy )?chọn nhiều(?: đáp án)?\s*\)\s*$", "", wording, flags=re.IGNORECASE).strip()
        if not valid_wording(wording, key, previous):
            rejected_reasons[key] = "invalid_wording"
            continue
        normalized_wording = folded(wording)
        if normalized_wording in used_labels:
            rejected_reasons[key] = "duplicate_fallback_label"
            continue
        used_labels.add(normalized_wording)
        item = {
            "id": key,
            "topic": question.get("topic", key),
            "label": wording,
            "type": expected_type,
            "required": True,
            "options": generated_options,
        }
        if expected_type == "multi_select" and question.get("exclusive_values"):
            item["exclusive_values"] = question["exclusive_values"]
        selected[key] = item
        if len(selected) == limits["max"]:
            break
    if rejected_reasons:
        logger.info("PC survey round %d (%s) topic validation notes: %s", step, domain, rejected_reasons)
    if len(selected) >= limits["min"]:
        return {"is_valid": True, "purpose": purpose, "domain": domain, "step": step,
                "total_steps": 2, "source": "llm", "provider": "gemini", "need_profile": profile,
                "wording_fallback_count": wording_fallback_count,
                "rejected_reasons": rejected_reasons,
                "questions": list(selected.values())}
    logger.warning("PC survey round %d (%s) received %d valid model-selected topics from %d eligible topics (notes=%s)",
                   step, domain, len(selected), len(allowed), rejected_reasons)
    return {**unavailable, "need_profile": profile, "error_code": "insufficient_questions",
            "rejected_reasons": rejected_reasons,
            "error": f"AI chưa tạo đủ câu hỏi cho vòng {step}. {retry_message} Bạn có thể thử lại."}
