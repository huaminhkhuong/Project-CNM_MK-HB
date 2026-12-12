import os
import sys
import re
import hmac
import json
import shutil
from threading import Lock
from uuid import uuid4
from pathlib import Path
from typing import List, Dict, Any, Optional
from datetime import datetime
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, BackgroundTasks, UploadFile, File, Form, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

def verify_internal_key(x_internal_key: Optional[str] = Header(default=None)):
    expected = (os.environ.get("AI_SERVICE_INTERNAL_KEY") or "").strip()
    is_prod = (os.environ.get("APP_ENV") or os.environ.get("NODE_ENV") or "").strip().lower() == "production"
    if not expected:
        if is_prod:
            raise HTTPException(status_code=503, detail="AI_SERVICE_INTERNAL_KEY is not configured in production.")
        return
    provided = (x_internal_key or "").strip()
    if not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Unauthorized internal AI service request.")

# Thiết lập sys.path
BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.data import document_library as library
from src.data.indexer import HardwareDataIndexer
from src.data.document_processor import DocumentProcessor
from src.vector_store.chroma_manager import ChromaKnowledgeStore
from src.retrieval.hybrid_engine import HybridRAGEngine
from src.generation.prompt_builder import build_grounded_system_prompt
from src.generation.question_engine import generate_dynamic_questions

DOCS_DIR = library.DOCS_DIR
DOCS_DIR.mkdir(parents=True, exist_ok=True)

# Biến global lưu trữ service singletons
indexer = None
chroma_store = None
hybrid_engine = None
all_cached_docs = []

library_lock = Lock()

@asynccontextmanager
async def lifespan(app: FastAPI):
    global indexer, chroma_store, hybrid_engine, all_cached_docs
    print("🚀 [AI-Service] Đang khởi động RAG Microservice cho PC Mall...")
    indexer = HardwareDataIndexer()
    chroma_store = ChromaKnowledgeStore()
    
    for detached in (DOCS_DIR / ".library" / ".trash").glob("*"):
        if re.fullmatch(r"[0-9a-f]{32}", detached.name) and detached.is_dir():
            library.reclaim(detached)
    for record in library.manifests(DOCS_DIR):
        if record["status"] == "processing":
            record.update(status="error", error="Tiến trình bị gián đoạn. Có thể lập chỉ mục lại.")
            library.write_manifest(DOCS_DIR, record)
    # Load tài liệu
    all_cached_docs = indexer.load_all_documents()
    
    # Tự động index vào ChromaDB nếu chưa có bất kỳ dữ liệu nào
    if not chroma_store.is_indexed():
        print(f"📦 ChromaDB cần lập chỉ mục ban đầu...")
        chroma_store.index_documents(all_cached_docs, batch_size=150)
    else:
        print(f"✅ ChromaDB đã có sẵn vectors ({chroma_store.collection.count()} trong {chroma_store.collection_name}).")

    # Khởi tạo Hybrid RRF Engine
    hybrid_engine = HybridRAGEngine(chroma_store, all_cached_docs, rrf_k=60)

    # Warmup Local ONNX embedding model (all-MiniLM-L6-v2) lúc khởi động
    try:
        print("🔥 [AI-Service] Đang warmup mô hình Local ONNX (all-MiniLM-L6-v2)...")
        if chroma_store and getattr(chroma_store, "local_collection", None) is not None:
            if chroma_store.local_collection.count() > 0:
                chroma_store.local_collection.query(query_texts=["warmup pc mall hardware"], n_results=1)
            else:
                embed_fn = getattr(chroma_store.local_collection, "_embedding_function", None)
                if callable(embed_fn):
                    embed_fn(["warmup pc mall hardware"])
        print("✅ [AI-Service] Local ONNX embedding model đã sẵn sàng trong bộ nhớ!")
    except Exception as warmup_err:
        print(f"⚠️ [AI-Service] Warmup Local ONNX không hoàn tất (sẽ tự tải khi cần): {warmup_err}")

    print("🎉 [AI-Service] RAG Microservice đã sẵn sàng phục vụ tại cổng 5001!")
    yield
    print("🛑 [AI-Service] Đang tắt service...")

app = FastAPI(
    title="PC Mall AI Service - Hybrid RAG Engine",
    version="2.2.0",
    description="Microservice chuyên biệt cung cấp Hybrid Semantic Search, Quản lý tài liệu RAG, RRF Fusion và Dynamic Hardware Consultation cho Chatbot & PC Builder.",
    lifespan=lifespan
)

_raw_origins = (os.environ.get("AI_ALLOWED_ORIGINS") or os.environ.get("ALLOWED_ORIGINS") or "").strip()
_allowed_origins = (
    [o.strip() for o in _raw_origins.split(",") if o.strip()]
    if _raw_origins
    else ["http://localhost:4000", "http://127.0.0.1:4000", "http://localhost:5173", "http://127.0.0.1:5173"]
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Internal-Key"],
)

# ----------------- SCHEMAS -----------------

class RetrieveRequest(BaseModel):
    query: str
    file_name: Optional[str] = None
    top_k: Optional[int] = 5
    doc_type: Optional[str] = None # 'product', 'compatibility_rule', 'budget_rule', 'store_policy', 'custom_document'
    target_service: Optional[str] = None # 'chatbot', 'pc_builder', 'all'

class DocumentResult(BaseModel):
    id: str
    text: str
    metadata: Dict[str, Any]
    score_note: Optional[str] = None

class RetrieveResponse(BaseModel):
    query: str
    grounded_system_prompt: str
    results_count: int
    documents: List[DocumentResult]

class QuestionRequest(BaseModel):
    purpose: str = "gaming"
    budget: Optional[int] = 20000000
    step: Optional[int] = 1
    previous_answers: Optional[Dict[str, Any]] = None
    previous_domain: Optional[str] = None
    need_profile: Optional[Dict[str, Any]] = None
    personalized: bool = False

class BuildRecommendRequest(BaseModel):
    purpose: str
    budget: float
    answers: Dict[str, Any]
    exclude_monitor: Optional[bool] = False

# ----------------- CORE ENDPOINTS -----------------

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "pcmall-ai-rag-service",
        "scope": "Exclusively serves Chatbot and Smart PC Builder",
        "total_documents_cached": len(all_cached_docs),
        "chroma_vectors_count": chroma_store.writable_collection().count() if chroma_store else 0,
        "features": [
            "Admin Document Management (Upload PDF/MD/TXT, Recursive Chunking)",
            "Hybrid Search (Dense Cosine + Sparse BM25Okapi)",
            "Reciprocal Rank Fusion (RRF, k=60)",
            "Vietnamese Word Tokenization (Underthesea)",
            "Hardware Rules Vectorization (COMP-001..COMP-010)",
            "Progressive Questioning PC Builder Engine"
        ]
    }

@app.post("/v1/rag/retrieve", response_model=RetrieveResponse, dependencies=[Depends(verify_internal_key)])
def retrieve(req: RetrieveRequest):
    if not hybrid_engine:
        raise HTTPException(status_code=503, detail="Hệ thống AI Service đang khởi tạo, vui lòng thử lại sau giây lát.")

    query = req.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="Câu hỏi không được để trống.")

    # Thực thi Hybrid Search + RRF + U-shaped
    top_docs = hybrid_engine.search(
        query=query, 
        top_k=req.top_k, 
        doc_type_filter=req.doc_type,
        target_service=req.target_service, file_name=req.file_name
    )

    grounded_prompt = build_grounded_system_prompt(top_docs)

    doc_results = [
        DocumentResult(
            id=d["id"],
            text=d["text"],
            metadata=d.get("metadata", {})
        )
        for d in top_docs
    ]

    return RetrieveResponse(
        query=query,
        grounded_system_prompt=grounded_prompt,
        results_count=len(doc_results),
        documents=doc_results
    )

reindex_status = {
    "is_running": False,
    "progress": 0,
    "total": 0,
    "message": "Hệ thống sẵn sàng",
    "updated_at": None
}

def do_reindex_task():
    with library_lock:
        rebuild_library()


def rebuild_library():
    global all_cached_docs, hybrid_engine, reindex_status
    try:
        reindex_status["is_running"] = True
        reindex_status["message"] = "Đang nạp lại dữ liệu phần cứng..."
        print("🔄 [Reindex] Bắt đầu nạp lại toàn bộ tri thức trong background...")
        docs = indexer.load_all_documents()
        total = len(docs)
        reindex_status["total"] = total
        reindex_status["message"] = f"Đang vector hóa {total} tài liệu vào ChromaDB..."
        
        engine = HybridRAGEngine(chroma_store, docs, rrf_k=60)
        chroma_store.index_documents(docs, batch_size=150)
        all_cached_docs, hybrid_engine = docs, engine
        for record in library.manifests(DOCS_DIR):
            if record["status"] == "unverified":
                count = sum(doc["metadata"].get("file_name") == record["name"] for doc in docs)
                record.update(count=count, status="ready" if count else "error",
                              error=None if count else "Không trích xuất được nội dung.")
                library.write_manifest(DOCS_DIR, record)

        reindex_status["is_running"] = False
        reindex_status["progress"] = total
        reindex_status["message"] = f"Hoàn tất tái lập chỉ mục {total} tài liệu vào ChromaDB & BM25."
        reindex_status["updated_at"] = datetime.now().isoformat()
        print(f"🎉 [Reindex] Hoàn tất tái vector hóa {total} tài liệu!")
    except Exception as e:
        reindex_status["is_running"] = False
        reindex_status["message"] = f"Lỗi tái lập chỉ mục: {str(e)}"
        print(f"❌ [Reindex Error] {e}")

@app.post("/v1/rag/reindex", dependencies=[Depends(verify_internal_key)])
def trigger_reindex(background_tasks: BackgroundTasks):
    """Đồng bộ và vector hóa lại toàn bộ tài liệu trong background task để tránh timeout."""
    global reindex_status
    if reindex_status["is_running"]:
        return {
            "success": True,
            "message": "Tiến trình tái lập chỉ mục đang được xử lý ngầm trong nền...",
            "status": "running",
            "reindex_status": reindex_status
        }
    
    reindex_status["is_running"] = True
    background_tasks.add_task(do_reindex_task)
    return {
        "success": True,
        "message": "Đã kích hoạt tái lập chỉ mục Vector DB trong nền. Quá trình diễn ra an toàn và không làm nghẽn hệ thống!",
        "status": "started",
        "total_documents": len(all_cached_docs),
        "chroma_vectors": chroma_store.writable_collection().count() if chroma_store else 0
    }

@app.get("/v1/rag/reindex/status", dependencies=[Depends(verify_internal_key)])
@app.get("/v1/rag/reindex-status", dependencies=[Depends(verify_internal_key)])
def get_reindex_status():
    global reindex_status
    return {
        "success": True,
        "status": reindex_status,
        "total_documents": len(all_cached_docs),
        "chroma_vectors": chroma_store.writable_collection().count() if chroma_store else 0
    }

# ----------------- ADMIN DOCUMENT MANAGEMENT ENDPOINTS -----------------

def checked_name(filename):
    name = (filename or "").strip()
    if not name or "/" in name or chr(92) in name or ":" in name or Path(name).suffix.lower() not in library.FORMATS:
        raise HTTPException(400, "Tên hoặc định dạng tài liệu không hợp lệ.")
    return name


def record_for(name):
    record = library.read_manifest(DOCS_DIR, checked_name(name))
    if not record or record["status"] == "deleted":
        raise HTTPException(404, "Không tìm thấy tài liệu.")
    return record


LEGACY_DOC_DISPLAY_MAP = {
    "trÃ_nh_tá___chá__n_chá__n_tÆ_Æ_ng_thÃ_ch_pc.txt": (
        "Trình tự chọn chuẩn tương thích PC",
        "trinh-tu-chon-chuan-tuong-thich-pc.txt",
    ),
    "1._Giá__i_thiá__u_chung_vá___pháº_n_cá__ng_mÃ_.txt": (
        "1. Giới thiệu chung về phần cứng máy tính",
        "1-gioi-thieu-chung-ve-phan-cung-may-tinh.txt",
    ),
}


def format_document_display(name: str):
    if name in LEGACY_DOC_DISPLAY_MAP:
        return LEGACY_DOC_DISPLAY_MAP[name]
    stem = Path(name).stem
    display_name = name
    if any(marker in name for marker in ("Ã", "Æ", "á»", "áº")):
        try:
            repaired = name.encode("latin1").decode("utf-8")
            display_name = repaired
            stem = Path(repaired).stem
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
    return stem, display_name


def document_info(record):
    name = record["name"]
    source = library.source_path(DOCS_DIR, name, record["version"])
    try:
        size = round(source.stat().st_size / 1024, 2)
    except FileNotFoundError:
        size = None
        record = dict(record, status="error", error="Thiếu tệp nguồn. Hãy tải lại tài liệu.")
    title, display_file_name = format_document_display(name)
    return {"documentId": record["id"], "fileName": name, "displayFileName": display_file_name, "title": title,
            "version": record["version"], "activeVersion": record["active"], "indexStatus": record["status"],
            "indexError": record.get("error"), "targetService": record["scope"], "chunkCount": record.get("count"),
            "format": Path(name).suffix[1:].upper(), "fileSizeKb": size,
            "uploadedAt": record["uploadedAt"]}


@app.get("/v1/rag/documents", dependencies=[Depends(verify_internal_key)])
def list_documents():
    documents = [document_info(record) for record in library.manifests(DOCS_DIR)]
    return {"success": True, "total": len(documents), "documents": sorted(documents, key=lambda d: d["uploadedAt"], reverse=True)}


def index_version(record):
    global all_cached_docs, hybrid_engine
    record.update(status="processing", error=None)
    library.write_manifest(DOCS_DIR, record)
    try:
        chunks = library.chunks_for(DOCS_DIR, record)
        if not chunks:
            raise ValueError("Tài liệu không có nội dung văn bản để lập chỉ mục.")
        remaining = [doc for doc in all_cached_docs if doc["metadata"].get("file_name") != record["name"]]
        docs = remaining + chunks
        engine = HybridRAGEngine(chroma_store, docs, rrf_k=60)
        if chroma_store.upsert_chunks(chunks) != len(chunks):
            raise ValueError("Chưa ghi đủ phân đoạn vào chỉ mục vector.")
    except Exception as exc:
        record.update(status="error", error=str(exc) if isinstance(exc, ValueError) else "Không thể cập nhật chỉ mục. Vui lòng thử lại.")
        library.write_manifest(DOCS_DIR, record)
        raise HTTPException(422, record["error"]) from exc
    record.update(active=record["version"], activeScope=record["scope"], count=len(chunks), status="ready")
    library.write_manifest(DOCS_DIR, record)
    all_cached_docs, hybrid_engine = docs, engine
    # Only prune after publication so the previous good version survives a failed write.
    try:
        chroma_store.delete_chunks_by_file(record["name"], keep=[chunk["id"] for chunk in chunks])
    except Exception as exc:
        print(f"[RAG] Chưa dọn được vector cũ ({type(exc).__name__}).")
    return {"success": True, "message": f"Đã lập chỉ mục {len(chunks)} phân đoạn.", "file": document_info(record)}


@app.post("/v1/rag/documents/upload", dependencies=[Depends(verify_internal_key)])
def upload_document(file: UploadFile = File(...), target_service: str = Form("all")):
    name = checked_name(file.filename)
    if target_service not in ("all", "chatbot", "pc_builder"):
        raise HTTPException(400, "Phạm vi tài liệu không hợp lệ.")
    with library_lock:
        record = library.read_manifest(DOCS_DIR, name) or {"id": library.document_id(name), "name": name, "active": None}
        record.update(version=uuid4().hex, scope=target_service, uploadedAt=datetime.now().isoformat(), count=None)
        source = library.source_path(DOCS_DIR, name, record["version"])
        source.parent.mkdir(parents=True, exist_ok=True)
        with source.open("xb") as target:
            shutil.copyfileobj(file.file, target)
        return index_version(record)


@app.post("/v1/rag/documents/{filename}/reindex", dependencies=[Depends(verify_internal_key)])
def reindex_document(filename: str):
    with library_lock:
        record = record_for(filename)
        if record["version"] == "legacy":
            record["version"] = uuid4().hex
            source = library.source_path(DOCS_DIR, filename, record["version"])
            source.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(DOCS_DIR / filename, source)
        return index_version(record)


@app.delete("/v1/rag/documents/{filename}", dependencies=[Depends(verify_internal_key)])
def delete_document(filename: str):
    global all_cached_docs, hybrid_engine
    with library_lock:
        record = library.read_manifest(DOCS_DIR, checked_name(filename))
        if not record:
            raise HTTPException(404, "Không tìm thấy tài liệu.")
        name = record["name"]
        docs = [doc for doc in all_cached_docs if doc["metadata"].get("file_name") != name]
        engine = HybridRAGEngine(chroma_store, docs, rrf_k=60)
        chroma_store.delete_chunks_by_file(name)
        record.update(status="deleted", active=None)
        library.write_manifest(DOCS_DIR, record)
        all_cached_docs, hybrid_engine = docs, engine
        (DOCS_DIR / name).unlink(missing_ok=True)
        (DOCS_DIR / (name + ".chunks.json")).unlink(missing_ok=True)
        legacy = (DOCS_DIR / name).with_suffix(".json")
        if legacy.exists() and json.loads(legacy.read_text(encoding="utf-8")).get("file_name") == name:
            legacy.unlink()
        folder = library.directory(DOCS_DIR, name)
        # Detach all revisions before reclaiming disk space. Readers enumerate only live manifests.
        trash = folder.parent / ".trash"
        trash.mkdir(exist_ok=True)
        detached = trash / uuid4().hex
        folder.rename(detached)
        reclaimed = library.reclaim(detached)
    message = "Đã xóa tài liệu và các phân đoạn." if reclaimed else "Đã gỡ tài liệu khỏi thư viện. Tệp đang bị khóa sẽ được dọn khi dịch vụ khởi động lại."
    return {"success": True, "cleanupPending": not reclaimed, "message": message}


@app.get("/v1/rag/documents/{filename}/chunks", dependencies=[Depends(verify_internal_key)])
def preview_document_chunks(filename: str):
    record = record_for(filename)
    chunks = library.chunks_for(DOCS_DIR, record)
    return {"success": True, "fileName": filename, "version": record["version"], "totalChunks": len(chunks),
            "chunks": [{"id": c["id"], "index": c["metadata"]["chunk_index"], "length": len(c["text"]),
                        "text": c["text"], "targetService": record["scope"]} for c in chunks]}


@app.get("/v1/rag/models", dependencies=[Depends(verify_internal_key)])
def get_embedding_models_info():
    """
    Trả về thông tin chi tiết về các mô hình Vector Embedding và hồ sơ tài nguyên
    được tối ưu cho cấu hình máy chủ 4GB RAM + 2-4GB Swap.
    """
    active_collection = chroma_store.collection if chroma_store and chroma_store.collection.count() else chroma_store.local_collection if chroma_store else None
    uses_cloud = bool(chroma_store and chroma_store.is_using_gemini and active_collection is not chroma_store.local_collection)
    return {
        "currentModel": {
            "name": chroma_store.embedding_model if uses_cloud else "all-MiniLM-L6-v2 (ONNX)",
            "dimension": 3072 if uses_cloud else 384,
            "type": "Cloud API" if uses_cloud else "Local ONNX"
        },
        "availableModels": [
            {
                "id": "gemini_embedding_001",
                "name": "Google Gemini Embedding (models/gemini-embedding-001)",
                "dimension": 3072,
                "ramUsage": "0MB",
                "pros": "Không tốn RAM server, độ chính xác tiếng Việt đỉnh cao, 3072 chiều vector sâu sắc",
                "cons": "Phụ thuộc kết nối mạng Internet",
                "isRecommended": True,
                "suitabilityFor4GB": "Hoàn hảo nhất (0MB RAM máy chủ)"
            },
            {
                "id": "onnx_minilm_l6",
                "name": "sentence-transformers/all-MiniLM-L6-v2 (ONNX)",
                "dimension": 384,
                "ramUsage": "~150MB",
                "pros": "Chạy offline hoàn toàn, tốc độ siêu nhanh (5-15ms), dự phòng khi mất mạng",
                "cons": "Độ hiểu ngữ nghĩa tiếng Việt đa tầng kém hơn Google",
                "isRecommended": False,
                "suitabilityFor4GB": "Rất tốt (Dự phòng Offline)"
            },
            {
                "id": "fastembed_bge_small",
                "name": "BAAI/bge-small-en-v1.5 (FastEmbed)",
                "dimension": 384,
                "ramUsage": "~180MB",
                "pros": "Điểm benchmark MTEB retrieval cao, thời gian khởi động nhanh với Rust core",
                "cons": "Chủ yếu tối ưu tiếng Anh",
                "isRecommended": False,
                "suitabilityFor4GB": "Rất tốt (Chiếm < 5% RAM máy chủ)"
            },
            {
                "id": "paraphrase_multilingual_l12",
                "name": "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
                "dimension": 384,
                "ramUsage": "~380MB",
                "pros": "Hỗ trợ tiếng Việt tự nhiên và phong phú hơn rất nhiều",
                "cons": "Tiêu tốn gấp 2.5 lần RAM so với MiniLM-L6",
                "isRecommended": False,
                "suitabilityFor4GB": "Khả thi nếu có 2GB-4GB Swap RAM"
            },
        ],
        "serverProfileRecommendation": {
            "serverRam": "4GB Physical RAM + 2GB/4GB Swap RAM",
            "ramBreakdown": {
                "osAndBaseServices": "1.2GB (Ubuntu / Windows + System services)",
                "databaseMySql": "600MB (MySQL 8.0 buffer pool)",
                "nodeExpressApi": "180MB (Node.js runtime)",
                "pythonAiService": "280MB (FastAPI + ChromaDB + ONNX Runtime)",
                "freeRamHeadroom": "1.7GB (Dư dả, an toàn tuyệt đối)"
            },
            "bestChoiceRationale": "Chuẩn hóa sử dụng models/gemini-embedding-001 (3072 chiều) kết hợp Sparse Search BM25Okapi tiếng Việt. Mô hình chạy trên Cloud TPU Google nên tiêu tốn 0MB RAM máy chủ, hoàn toàn tối ưu cho server 4GB RAM + Swap. Khi mất kết nối Internet, hệ thống tự động fallback an toàn sang all-MiniLM-L6-v2."
        }
    }

# ----------------- DYNAMIC PC BUILDER QUESTIONNAIRE (100% LLM GENERATED) -----------------

@app.post("/v1/rag/pc-builder/questions", dependencies=[Depends(verify_internal_key)])
def post_builder_questions(req: QuestionRequest):
    """
    Mỗi vòng gọi Gemini một lần. Vòng đầu trả cả hồ sơ và bộ câu hỏi.
    """
    return generate_dynamic_questions(
        purpose=req.purpose,
        budget=req.budget,
        previous_answers=req.previous_answers,
        previous_domain=req.previous_domain,
        need_profile=req.need_profile,
        step=req.step or 1,
        personalized=req.personalized,
    )

@app.get("/v1/rag/pc-builder/questions", dependencies=[Depends(verify_internal_key)])
def get_builder_questions(purpose: str = "gaming", budget: int = 20000000, step: int = 1):
    """
    Endpoint tương thích ngược GET cho khảo sát nhanh.
    """
    return generate_dynamic_questions(
        purpose=purpose,
        budget=budget,
        previous_answers=None,
        step=step,
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=5001, reload=False)
