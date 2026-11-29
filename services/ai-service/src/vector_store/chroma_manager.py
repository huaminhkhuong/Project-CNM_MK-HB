import os
import chromadb
from pathlib import Path
from typing import List, Dict, Any, Optional

from .gemini_embedding import GeminiEmbeddingFunction

def load_ai_env():
    """Tự động nạp cấu hình từ .env của ai-service hoặc api."""
    base = Path(__file__).resolve().parents[2]
    paths = [base / ".env", base.parent / "api" / ".env", base.parent.parent / ".env"]
    for p in paths:
        if p.exists():
            with open(p, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        k = k.strip()
                        v = v.strip().strip("'\"")
                        if k not in os.environ:
                            os.environ[k] = v

load_ai_env()

class ChromaKnowledgeStore:
    """
    Quản lý Vector Database ChromaDB với kiến trúc Fault-Tolerant Hybrid:
    - Primary: Google Gemini Embedding API (models/gemini-embedding-001, 3072 dims)
    - Fallback: Local ONNX Runtime (all-MiniLM-L6-v2, 384 dims, 100% offline, 0 cost, 0 quota limit)
    """
    def __init__(self, persist_dir: Optional[str] = None):
        if not persist_dir:
            persist_dir = str(Path(__file__).resolve().parents[2] / "data_store" / "chroma_db")
        self.persist_dir = persist_dir
        os.makedirs(self.persist_dir, exist_ok=True)
        
        self.client = chromadb.PersistentClient(path=self.persist_dir)
        
        self.gemini_api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("LLM_API_KEY", "")
        self.embedding_model = os.environ.get("AI_RAG_EMBEDDING_MODEL") or "models/gemini-embedding-001"
        self.embedding_provider = os.environ.get("EMBEDDING_PROVIDER", "gemini").lower()

        # Luôn chuẩn bị sẵn collection local ONNX làm lá chắn bảo vệ
        self.local_collection = self.client.get_or_create_collection(
            name="pcmall_knowledge",
            metadata={"hnsw:space": "cosine"}
        )

        self.is_using_gemini = False
        self.collection = self.local_collection
        self.collection_name = "pcmall_knowledge"

        if self.gemini_api_key and ("gemini" in self.embedding_provider or "001" in self.embedding_model):
            try:
                print(f"✨ [ChromaDB] Đang cấu hình mô hình Google Embedding: {self.embedding_model} (3072 dims)...")
                self.gemini_fn = GeminiEmbeddingFunction(
                    api_key=self.gemini_api_key,
                    model_name=self.embedding_model
                )
                self.gemini_collection = self.client.get_or_create_collection(
                    name="pcmall_gemini_knowledge",
                    embedding_function=self.gemini_fn,
                    metadata={"hnsw:space": "cosine"}
                )
                self.is_using_gemini = True
                self.collection = self.gemini_collection
                self.collection_name = "pcmall_gemini_knowledge"
                print("✅ [ChromaDB] Đã kích hoạt Google Gemini Embedding Collection!")
            except Exception as e:
                print(f"⚠️ [ChromaDB] Không thể khởi tạo Gemini collection ({e}). Tự động fallback về Local ONNX.")
                self.is_using_gemini = False
                self.collection = self.local_collection
                self.collection_name = "pcmall_knowledge"

    def is_indexed(self) -> bool:
        """Kiểm tra xem Vector Database đã có dữ liệu chưa."""
        return self.collection.count() > 0 or self.local_collection.count() > 0

    def index_documents(self, documents: List[Dict[str, Any]], batch_size: int = 40):
        """Index toàn bộ danh sách tài liệu vào ChromaDB theo batch."""
        target = self.writable_collection()
        self.upsert_chunks(documents, batch_size)
        keep = {doc["id"] for doc in documents}
        stale = [key for key in target.get(include=[])["ids"] if key not in keep]
        for i in range(0, len(stale), 200):
            target.delete(ids=stale[i:i+200])

    def writable_collection(self):
        if self.is_using_gemini and not self.collection.count() and self.local_collection.count():
            return self.local_collection
        return self.collection

    def upsert_chunks(self, chunks, batch_size=40):
        target = self.writable_collection()
        for i in range(0, len(chunks), batch_size):
            batch = chunks[i:i+batch_size]
            target.upsert(ids=[doc["id"] for doc in batch], documents=[doc["text"] for doc in batch],
                          metadatas=[{k: v if isinstance(v, (str, bool, float, int)) else str(v or "")
                                      for k, v in doc["metadata"].items()} for doc in batch])
        return len(chunks)

    def delete_chunks_by_file(self, file_name, keep=()):
        keep = set(keep)
        collections = [self.collection]
        if self.collection.name != self.local_collection.name:
            collections.append(self.local_collection)
        for collection in collections:
            ids = collection.get(where={"file_name": file_name}, include=[])["ids"]
            stale = [key for key in ids if key not in keep]
            for i in range(0, len(stale), 200):
                collection.delete(ids=stale[i:i+200])

    def search(self, query: str, top_k: int = 5, where: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        """Tìm kiếm ngữ nghĩa Dense Vector Search bằng Cosine Similarity."""
        target_col = self.collection if self.collection.count() > 0 else self.local_collection
        
        try:
            results = target_col.query(
                query_texts=[query],
                n_results=top_k,
                where=where
            )
        except Exception as e:
            # Fallback sang local nếu query qua Gemini gặp lỗi mạng hoặc 429
            print(f"⚠️ [ChromaDB Search] Query với {self.collection_name} gặp lỗi ({e}). Fallback sang local ONNX...")
            results = self.local_collection.query(
                query_texts=[query],
                n_results=top_k,
                where=where
            )

        matched_docs = []
        if results and "documents" in results and results["documents"]:
            docs = results["documents"][0]
            ids = results["ids"][0]
            metadatas = results["metadatas"][0] if "metadatas" in results and results["metadatas"] else [{}] * len(docs)
            distances = results["distances"][0] if "distances" in results and results["distances"] else [0.0] * len(docs)

            for idx, text in enumerate(docs):
                matched_docs.append({
                    "id": ids[idx],
                    "text": text,
                    "metadata": metadatas[idx],
                    "distance": distances[idx],
                    "cosine_similarity": round(1.0 - distances[idx], 4)
                })

        return matched_docs
