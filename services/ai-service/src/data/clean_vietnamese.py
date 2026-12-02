import re
import unicodedata

def clean_vietnamese_text(text: str) -> str:
    """
    Chuẩn hóa văn bản Tiếng Việt theo giáo trình AI VIET NAM AIO2026:
    - Chuẩn hóa Unicode về dạng NFC.
    - Loại bỏ các ký tự điều khiển lạ nhưng bảo toàn ký hiệu kỹ thuật phần cứng (W, GB, MHz, mm, socket, etc.).
    - Gộp khoảng trắng thừa và dòng trống.
    """
    if not text:
        return ""
    text = str(text)
    # Chuẩn hóa Unicode về dạng NFC cho tiếng Việt
    text = unicodedata.normalize('NFC', text)
    # Lọc ký tự hợp lệ
    chars = [
        char for char in text
        if not unicodedata.category(char).startswith('C') or char in '\n\t'
    ]
    text = "".join(chars)
    # Gộp khoảng trắng thừa
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r'\n\s*\n+', '\n', text)
    return text.strip()
