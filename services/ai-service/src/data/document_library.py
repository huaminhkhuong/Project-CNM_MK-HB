"""Versioned document manifests. Existing files stay readable until their first reindex."""
import json
import os
import shutil
from datetime import datetime
from pathlib import Path
from time import sleep
from uuid import NAMESPACE_URL, uuid4, uuid5

from .document_processor import DocumentProcessor

DOCS_DIR = Path(os.environ.get("RAG_DOCUMENT_DIR", Path(__file__).resolve().parents[2] / "data" / "docs"))
FORMATS = {".md", ".pdf", ".txt"}


def document_id(name):
    return uuid5(NAMESPACE_URL, "pcmall:documents/" + name).hex


def directory(root, name):
    return root / ".library" / document_id(name)


def read_manifest(root, name):
    path = directory(root, name) / "manifest.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    source = root / name
    if not source.is_file():
        return None
    sidecar = source.with_suffix(".json")
    previous = json.loads(sidecar.read_text(encoding="utf-8")) if sidecar.exists() else {}
    if previous.get("file_name", name) != name:
        previous = {}
    return {"name": name, "id": document_id(name), "status": "unverified",
            "active": "legacy", "version": "legacy", "scope": previous.get("target_service", "all"),
            "activeScope": previous.get("target_service", "all"), "count": previous.get("chunk_count"),
            "uploadedAt": previous.get("uploaded_at", datetime.fromtimestamp(source.stat().st_mtime).isoformat())}


def write_manifest(root, record):
    path = directory(root, record["name"]) / "manifest.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(uuid4().hex + ".tmp")
    temp.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
    try:
        for attempt in range(5):
            try:
                os.replace(temp, path)
                return
            except PermissionError:
                if attempt == 4:
                    raise
                sleep(0.05 * (attempt + 1))
    finally:
        temp.unlink(missing_ok=True)


def source_path(root, name, version):
    return root / name if version == "legacy" else directory(root, name) / version / name


def manifests(root):
    names = {entry.name for entry in root.iterdir() if entry.is_file() and entry.suffix.lower() in FORMATS}
    for path in (root / ".library").glob("*/manifest.json"):
        try:
            names.add(json.loads(path.read_text(encoding="utf-8"))["name"])
        except FileNotFoundError:
            continue
    records = [read_manifest(root, name) for name in sorted(names)]
    return [record for record in records if record and record["status"] != "deleted"]


def chunks_for(root, record, active=False):
    version = record["active"] if active else record["version"]
    if not version:
        return []
    path = source_path(root, record["name"], version)
    chunks = DocumentProcessor(chunk_size=600, chunk_overlap=120).process_file(
        path, target_service=record["activeScope"] if active else record["scope"])
    legacy_collision = version == "legacy" and sum(
        1 for f in root.iterdir() if f.stem.casefold() == path.stem.casefold() and f.suffix.lower() in FORMATS
    ) > 1
    for chunk in chunks:
        meta = chunk["metadata"]
        meta.update(document_id=record["id"], version=version)
        # Retain IDs of legacy indexed files until individually republished.
        if version != "legacy" or legacy_collision:
            chunk["id"] = f'{record["id"]}:{version}:{meta["chunk_index"]}'
    return chunks


def reclaim(folder):
    for attempt in range(5):
        try:
            shutil.rmtree(folder)
            return True
        except FileNotFoundError:
            return True
        except PermissionError:
            sleep(0.1 * (attempt + 1))
    return False
