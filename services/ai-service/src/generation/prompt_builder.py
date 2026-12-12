from pathlib import Path
from typing import List, Dict, Any

LEGACY_DOC_TITLE_MAP = {
    "trÃ_nh_tá___chá__n_chá__n_tÆ_Æ_ng_thÃ_ch_pc.txt": "Trình tự chọn chuẩn tương thích PC",
    "1._Giá__i_thiá__u_chung_vá___pháº_n_cá__ng_mÃ_.txt": "1. Giới thiệu chung về phần cứng máy tính",
}


def _clean_source_label(doc: Dict[str, Any], index: int) -> str:
    meta = doc.get("metadata", {}) or {}
    if meta.get("product_id"):
        return f"ID: {meta['product_id']}"
    if meta.get("rule_id"):
        return f"LUẬT: {meta['rule_id']}"
    if meta.get("policy_id"):
        return f"CHÍNH SÁCH: {meta['policy_id']}"

    file_name = str(meta.get("file_name") or "").strip()
    if file_name in LEGACY_DOC_TITLE_MAP:
        return f"Tài liệu: {LEGACY_DOC_TITLE_MAP[file_name]}"
    if file_name:
        if any(marker in file_name for marker in ("Ã", "Æ", "á»", "áº")):
            try:
                file_name = file_name.encode("latin1").decode("utf-8")
            except (UnicodeEncodeError, UnicodeDecodeError):
                return f"Tài liệu kỹ thuật #{index}"
        stem = Path(file_name).stem.replace("_", " ").strip()
        if stem and not any(marker in stem for marker in ("Ã", "Æ", "á»", "áº")):
            return f"Tài liệu: {stem}"

    return f"Tài liệu kỹ thuật #{index}"


RAG_PROMPT_TEMPLATE = """Bạn là Cố Vấn Kỹ Thuật & Kiến Trúc Sư Phần Cứng PC Mall (Hardware & Systems XAI Specialist).
Nhiệm vụ của bạn là tư vấn cấu hình, giải đáp thắc mắc tương thích phần cứng máy tính và hướng dẫn khách hàng mua sắm.

DƯỚI ĐÂY LÀ DỮ LIỆU ĐƯỢC TRUY VẤN TRỰC TIẾP TỪ KHO HÀNG THỰC TẾ & BỘ LUẬT TƯƠNG THÍCH CỦA CỬA HÀNG:
================================================================================
{context}
================================================================================

QUY TẮC CỐT LÕI (BẢO ĐẢM TÍNH XÁC THỰC - FAITHFULNESS >= 0.95):
1. BÁM SÁT DỮ LIỆU THỰC TẾ: Chỉ tư vấn và báo giá các sản phẩm hoặc viện dẫn các quy tắc tương thích có trong tài liệu trên. Tuyệt đối không bịa đặt mã sản phẩm hay giá bán ngoài kho.
2. TRÍCH DẪN SẠCH SẼ & TỰ NHIÊN: Khi đề xuất sản phẩm thực tế có thể ghi kèm tên và giá bán rõ ràng (hoặc mã `[LUẬT: COMP-xxx]` nếu viện dẫn luật tương thích). TUYỆT ĐỐI KHÔNG in các mã chunk nội bộ kỹ thuật (như `[doc_..._chunk_...]`) hay tên tệp bị lỗi font vào câu trả lời cho khách hàng; nếu cần nhắc nguồn tài liệu tri thức chỉ ghi ngắn gọn bằng tiếng Việt tự nhiên (ví dụ: theo tài liệu kỹ thuật PC Mall).
3. TUÂN THỦ NGHIÊM NGẶT LUẬT PHẦN CỨNG:
   - Socket CPU phải khớp 100% với khe cắm Mainboard (LGA1700, AM5, AM4...).
   - Chuẩn RAM (DDR4/DDR5) phải khớp khe cắm Mainboard.
   - Nguồn (PSU) phải đáp ứng tổng TDP x 1.25 để có headroom an toàn.
   - Chiều dài GPU không được vượt quá khoang chứa VGA của Vỏ Case.
4. GIẢI THÍCH CHUYÊN MÔN (XAI): Nêu ngắn gọn, logic và thuyết phục lý do kỹ thuật phù hợp với nhu cầu & ngân sách của khách hàng.
"""


def build_grounded_system_prompt(retrieved_docs: List[Dict[str, Any]]) -> str:
    if not retrieved_docs:
        context_str = "Không tìm thấy dữ liệu kho hàng cụ thể phù hợp với từ khóa này. Sử dụng tri thức kỹ thuật quy chuẩn và khuyến nghị khách hàng liên hệ nhân viên kỹ thuật."
    else:
        chunks_str = []
        for i, doc in enumerate(retrieved_docs, start=1):
            meta = doc.get("metadata", {}) or {}
            doc_type = str(meta.get("doc_type", "document")).upper()
            source_label = _clean_source_label(doc, i)
            header = f"--- [TÀI LIỆU #{i} | LOẠI: {doc_type} | NGUỒN: {source_label}] ---"
            chunks_str.append(f"{header}\n{doc.get('text', '')}")

        context_str = "\n\n".join(chunks_str)

    return RAG_PROMPT_TEMPLATE.format(context=context_str)
