from typing import List, Dict, Any, Optional
from collections import defaultdict
import numpy as np
from underthesea import word_tokenize

from src.vector_store.chroma_manager import ChromaKnowledgeStore
from src.data.indexer import HardwareDataIndexer

class HybridRAGEngine:
    """
    Triển khai chuẩn thực nghiệm AIO2026:
    - Dense Search: ChromaDB HNSW Cosine Similarity
    - Sparse Search: BM25Okapi với Tokenization tiếng Việt từ Underthesea
    - RRF Fusion: Reciprocal Rank Fusion với k=60
    - U-shaped Reordering: Đưa tài liệu quan trọng nhất ra đầu và cuối prompt
    """
    def __init__(self, chroma_store: ChromaKnowledgeStore, documents: List[Dict[str, Any]], rrf_k: int = 60):
        self.chroma_store = chroma_store
        self.documents = documents
        self.rrf_k = rrf_k
        self.doc_by_id = {d["id"]: d for d in documents}

        print("⚡ Đang lập chỉ mục BM25Okapi với Underthesea Word Tokenize...")
        self.tokenized_corpus = [
            word_tokenize(d["text"].lower())
            for d in documents
        ]
        from rank_bm25 import BM25Okapi
        self.bm25 = BM25Okapi(self.tokenized_corpus) if any(self.tokenized_corpus) else None
        print(f"✅ Đã sẵn sàng Hybrid Search cho {len(documents)} tài liệu.")

    def search(self, query: str, top_k: int = 5, doc_type_filter: Optional[str] = None,
               target_service: Optional[str] = None, file_name: Optional[str] = None) -> List[Dict[str, Any]]:
        query_clean = query.strip()
        if not query_clean or not self.documents:
            return []

        search_k = min(len(self.documents), top_k * 3)

        eligible = self.documents
        if target_service in ("pc_builder", "chatbot"):
            eligible = [doc for doc in eligible if doc["metadata"].get("target_service", "all") in ("all", target_service)]
        if doc_type_filter:
            eligible = [doc for doc in eligible if doc["metadata"].get("doc_type") == doc_type_filter]
        if file_name:
            eligible = [doc for doc in eligible if doc["metadata"].get("file_name") == file_name]
        if not eligible:
            return []

        allowed_ids = {doc["id"] for doc in eligible}
        filters = [{"doc_type": doc_type_filter}] if doc_type_filter else []
        if file_name:
            filters.append({"file_name": file_name})
        elif target_service in ("pc_builder", "chatbot"):
            # Legacy product and rule vectors have no target_service field.
            shared_types = sorted({doc["metadata"]["doc_type"] for doc in eligible
                                   if doc["metadata"].get("doc_type") and doc["metadata"]["doc_type"] != "custom_document"})
            names = sorted({doc["metadata"]["file_name"] for doc in eligible if doc["metadata"].get("file_name")})
            scopes = []
            if shared_types:
                scopes.append({"doc_type": {"$in": shared_types}})
            if names:
                scopes.append({"file_name": {"$in": names}})
            if scopes:
                filters.append(scopes[0] if len(scopes) == 1 else {"$or": scopes})
        where = {"$and": filters} if len(filters) > 1 else next(iter(filters), None)
        try:
            hits = self.chroma_store.search(query=query_clean, top_k=min(search_k, len(eligible)), where=where)
            vector_results = [hit for hit in hits if hit["id"] in allowed_ids]
        except Exception as exc:
            print(f"[RAG] Dense retrieval unavailable ({type(exc).__name__}), using BM25.")

            vector_results = []

        bm25_scores = self.bm25.get_scores(word_tokenize(query_clean.lower())) if self.bm25 else np.zeros(len(self.documents))
        bm25_results = [self.documents[idx] for idx in np.argsort(bm25_scores)[::-1]
                        if bm25_scores[idx] > 0 and self.documents[idx]["id"] in allowed_ids][:search_k]

        # 3. Thuật toán Hợp Nhất Xếp Hạng Nghịch Đảo (Reciprocal Rank Fusion - RRF)
        # Score(d) = sum( 1 / (k + rank_i) )
        rrf_scores = defaultdict(float)
        matched_map = {}

        # Chấm điểm từ luồng Vector
        for rank, item in enumerate(vector_results, start=1):
            d_id = item["id"]
            matched_map[d_id] = self.doc_by_id.get(d_id, item)
            rrf_scores[d_id] += 1.0 / (self.rrf_k + rank)

        # Chấm điểm từ luồng BM25
        for rank, doc in enumerate(bm25_results, start=1):
            d_id = doc["id"]
            if d_id not in matched_map:
                matched_map[d_id] = doc
            rrf_scores[d_id] += 1.0 / (self.rrf_k + rank)

        # Sắp xếp kết quả theo điểm RRF
        sorted_ranks = sorted(rrf_scores.items(), key=lambda x: x[1], reverse=True)
        top_candidates = [matched_map[d_id] for d_id, _ in sorted_ranks[:top_k]]

        # 4. Tối ưu thứ tự U-shaped (Lost in the Middle)
        final_docs = self._reorder_u_shape(top_candidates)
        return final_docs

    def _reorder_u_shape(self, docs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Sắp xếp [Doc1, Doc3, Doc5, ..., Doc4, Doc2] để tận dụng độ tập trung tối đa của LLM."""
        if len(docs) <= 2:
            return docs
        left = []
        right = []
        for i, d in enumerate(docs):
            if i % 2 == 0:
                left.append(d)
            else:
                right.append(d)
        return left + right[::-1]
