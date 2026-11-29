import os
import re
import unicodedata
from pathlib import Path
from typing import List, Dict, Any, Tuple
from datetime import datetime

from .clean_vietnamese import clean_vietnamese_text

class DocumentProcessor:
    """
    Quy trình xử lý tài liệu RAG toàn diện (Document Processing Pipeline)
    theo chuẩn giáo trình AI VIET NAM (AIO2026):
    1. Identification & Extraction: Nhận diện định dạng (.pdf, .md, .txt), trích xuất văn bản thô.
    2. Cleaning & Normalization: Chuẩn hóa Unicode NFC, giữ nguyên thuật ngữ phần cứng.
    3. Smart Semantic / Recursive Chunking: Phân đoạn theo tiêu đề và ngữ cảnh, bảo toàn liên kết đoạn.
    4. Metadata Enrichment: Gắn thông tin mục tiêu (chatbot, pc_builder), thứ tự chunk, nguồn gốc.
    """

    def __init__(self, chunk_size: int = 800, chunk_overlap: int = 150):
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap

    def extract_text(self, file_path: Path) -> Tuple[str, str]:
        """
        Trích xuất văn bản từ file.
        Trả về (text, doc_type)
        """
        suffix = file_path.suffix.lower()
        if suffix in [".md", ".txt"]:
            with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()
            doc_type = "markdown" if suffix == ".md" else "text"
            return content, doc_type

        elif suffix == ".pdf":
            try:
                import pypdf
                reader = pypdf.PdfReader(str(file_path))
                extracted_pages = []
                for idx, page in enumerate(reader.pages):
                    page_content = page.extract_text() or ""
                    if page_content.strip():
                        extracted_pages.append(f"--- [Trang {idx + 1}] ---\n{page_content}")
                full_text = "\n\n".join(extracted_pages)
                return full_text, "pdf"
            except Exception as e:
                raise ValueError(f"Không thể giải mã file PDF {file_path.name}: {str(e)}")

        else:
            raise ValueError(f"Định dạng {suffix} không được hỗ trợ. Chỉ hỗ trợ .pdf, .md, .txt")

    def clean_and_normalize(self, raw_text: str) -> str:
        """
        Làm sạch và chuẩn hóa văn bản:
        - Chuẩn hóa Unicode NFC
        - Loại bỏ ký tự điều khiển lạ nhưng bảo toàn ký hiệu kỹ thuật phần cứng (GHz, MHz, W, GB, Socket LGA...)
        - Chuẩn hóa ngắt dòng và khoảng trắng
        """
        if not raw_text:
            return ""
        
        # 1. NFC Normalization
        text = unicodedata.normalize("NFC", raw_text)
        
        # 2. Xóa ký tự điều khiển rác ngoại trừ \n, \t
        text = "".join(
            ch for ch in text 
            if not unicodedata.category(ch).startswith("C") or ch in "\n\t"
        )
        
        # 3. Chuẩn hóa xuống dòng Windows \r\n -> \n
        text = text.replace("\r\n", "\n").replace("\r", "\n")
        
        # 4. Gộp các khoảng trắng ngang thừa
        text = re.sub(r"[ \t]+", " ", text)
        
        # 5. Gộp dòng trống thừa (tối đa 2 dòng trống liên tiếp)
        text = re.sub(r"\n{3,}", "\n\n", text)
        
        return text.strip()

    def _is_table_block(self, text: str) -> bool:
        """Kiểm tra xem một khối văn bản có phải là bảng Markdown hay không."""
        lines = [line.strip() for line in text.strip().split("\n") if line.strip()]
        if len(lines) < 2:
            return False
        pipe_lines = sum(1 for line in lines if line.startswith("|") and line.endswith("|"))
        has_delimiter = any(re.match(r"^\|?\s*[-:]+[-| :]*\|?$", line) for line in lines)
        return pipe_lines >= 2 or has_delimiter

    def recursive_split_text(self, text: str, parent_header: str = "") -> List[str]:
        """
        Chia nhỏ văn bản đệ quy có bảo toàn ngữ cảnh:
        Tách theo Heading (#, ##, ###) -> Đoạn văn (\n\n) -> Câu (. , ? , !) -> Ngắt từ
        """
        if len(text) <= self.chunk_size:
            return [text.strip()] if text.strip() else []

        # Thử tách theo tiêu đề Markdown (# hoặc ##)
        header_pattern = r"(?=(?:^|\n)#{1,3}\s+[^\n]+)"
        sections = re.split(header_pattern, text)
        if len(sections) > 1:
            chunks = []
            for sec in sections:
                sec = sec.strip()
                if not sec:
                    continue
                # Trích xuất tiêu đề nếu có
                first_line = sec.split("\n")[0]
                current_header = first_line if first_line.startswith("#") else parent_header
                if len(sec) <= self.chunk_size:
                    chunks.append(sec)
                else:
                    sub_chunks = self._split_by_paragraphs(sec, current_header)
                    chunks.extend(sub_chunks)
            return chunks

        return self._split_by_paragraphs(text, parent_header)

    def _split_by_paragraphs(self, text: str, header_context: str = "") -> List[str]:
        """Tách đoạn theo \n\n, nhận diện bảng và giữ nguyên vẹn bảng thông số kỹ thuật (Table-Aware)."""
        paragraphs = text.split("\n\n")
        chunks = []
        current_chunk = ""

        for p in paragraphs:
            p = p.strip()
            if not p:
                continue

            # Nếu đoạn p là một khối bảng biểu Markdown hoàn chỉnh
            if self._is_table_block(p):
                if current_chunk:
                    chunks.append(current_chunk)
                    current_chunk = ""
                # Giữ nguyên vẹn cả bảng trong 1 chunk riêng biệt kèm tiêu đề ngữ cảnh
                if header_context and not p.startswith("#") and header_context not in p:
                    chunks.append(f"[{header_context.strip('# ')}]\n{p}")
                else:
                    chunks.append(p)
                continue

            # Nếu thêm đoạn này vẫn trong giới hạn chunk_size
            if len(current_chunk) + len(p) + 2 <= self.chunk_size:
                current_chunk = (current_chunk + "\n\n" + p).strip() if current_chunk else p
            else:
                if current_chunk:
                    chunks.append(current_chunk)
                    # Lấy đoạn overlap từ cuối chunk hiện tại
                    overlap_text = current_chunk[-self.chunk_overlap:] if len(current_chunk) > self.chunk_overlap else ""
                    # Tìm điểm cắt câu gần nhất trong overlap để không bị chém ngang chữ
                    last_space = overlap_text.rfind(" ")
                    if last_space > 0:
                        overlap_text = overlap_text[last_space:].strip()
                    current_chunk = (overlap_text + "\n\n" + p).strip() if overlap_text else p
                else:
                    # Đoạn p quá dài, tự nó vượt chunk_size -> chém theo câu
                    sentence_chunks = self._split_by_sentences(p)
                    chunks.extend(sentence_chunks)
                    current_chunk = ""

        if current_chunk:
            chunks.append(current_chunk)

        # Gắn thêm Header context vào đầu mỗi chunk nếu chưa có
        if header_context:
            formatted_chunks = []
            for c in chunks:
                if not c.startswith("#") and not c.startswith("[") and header_context not in c:
                    formatted_chunks.append(f"[{header_context.strip('# ')}]\n{c}")
                else:
                    formatted_chunks.append(c)
            return formatted_chunks

        return chunks

    def _split_by_sentences(self, text: str) -> List[str]:
        """Tách câu dựa trên dấu chấm, hỏi, than và giới hạn kích thước."""
        sentences = re.split(r"(?<=[.!?])\s+", text)
        chunks = []
        current = ""
        for s in sentences:
            if len(current) + len(s) + 1 <= self.chunk_size:
                current = (current + " " + s).strip() if current else s
            else:
                if current:
                    chunks.append(current)
                current = s
        if current:
            chunks.append(current)
        return chunks

    def process_file(
        self, 
        file_path: Path, 
        target_service: str = "all" # 'all' | 'chatbot' | 'pc_builder'
    ) -> List[Dict[str, Any]]:
        """
        Thực hiện toàn bộ pipeline từ trích xuất, chuẩn hóa, phân đoạn đến tạo cấu trúc Chunk.
        """
        raw_text, doc_format = self.extract_text(file_path)
        cleaned_text = self.clean_and_normalize(raw_text)
        
        if not cleaned_text:
            return []

        chunks_text = self.recursive_split_text(cleaned_text)
        file_name = file_path.name
        file_stat = file_path.stat()
        file_size_kb = round(file_stat.st_size / 1024, 2)
        base_id = file_path.stem

        processed_chunks = []
        total_chunks = len(chunks_text)

        for idx, chunk_content in enumerate(chunks_text):
            chunk_id = f"doc_{base_id}_chunk_{idx + 1}"
            processed_chunks.append({
                "id": chunk_id,
                "text": chunk_content,
                "metadata": {
                    "doc_type": "custom_document",
                    "format": doc_format,
                    "file_name": file_name,
                    "title": base_id.replace("-", " ").replace("_", " ").title(),
                    "chunk_index": idx + 1,
                    "total_chunks": total_chunks,
                    "file_size_kb": file_size_kb,
                    "target_service": target_service,
                    "created_at": datetime.fromtimestamp(file_stat.st_mtime).isoformat()
                }
            })

        return processed_chunks
