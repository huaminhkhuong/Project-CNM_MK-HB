import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from fastapi import HTTPException, UploadFile

import main
from src.data import document_library as library


class DocumentLibraryTest(unittest.TestCase):
    def test_failure_preserves_active_revision_and_retry_publishes_once(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            store = Mock()
            store.upsert_chunks.side_effect = len
            with patch.multiple(main, DOCS_DIR=root, chroma_store=store, all_cached_docs=[], hybrid_engine=None):
                def upload(name, text):
                    return main.upload_document(UploadFile(io.BytesIO(text.encode()), filename=name), "pc_builder")["file"]

                first = upload("Guide.md", "CPU socket AM5")
                sibling = upload("Guide.txt", "GPU length 300 mm")
                initial_ids = {c["id"] for c in main.all_cached_docs}
                self.assertEqual(len(initial_ids), 2)
                self.assertNotEqual(first["documentId"], sibling["documentId"])
                store.upsert_chunks.side_effect = RuntimeError("offline")
                with self.assertRaises(HTTPException):
                    upload("Guide.md", "RAM DDR5 only")
                record = library.read_manifest(root, "Guide.md")
                self.assertEqual(record["status"], "error")
                self.assertEqual(record["active"], first["version"])
                self.assertEqual({c["id"] for c in main.all_cached_docs}, initial_ids)
                self.assertIn("AM5", library.chunks_for(root, record, active=True)[0]["text"])
                self.assertIn("DDR5", main.preview_document_chunks("Guide.md")["chunks"][0]["text"])
                store.upsert_chunks.side_effect = len
                result = main.reindex_document("Guide.md")["file"]
                self.assertEqual(result["indexStatus"], "ready")
                self.assertEqual(result["documentId"], first["documentId"])
                self.assertNotEqual(result["version"], first["version"])
                main.reindex_document("Guide.md")
                self.assertEqual(len(main.all_cached_docs), 2)
                self.assertIn("DDR5", library.chunks_for(root, library.read_manifest(root, "Guide.md"), active=True)[0]["text"])
