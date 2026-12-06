import os
import json
import glob
from pathlib import Path
from typing import List, Dict, Any

from .clean_vietnamese import clean_vietnamese_text
from . import document_library as library

class HardwareDataIndexer:
    """
    Trích xuất và chuẩn hóa toàn bộ tri thức của hệ thống PC Mall:
    1. 1,360+ Sản phẩm linh kiện và thông số kỹ thuật chi tiết
    2. 10 Quy tắc tương thích phần cứng cốt lõi (COMP-001..COMP-010) + Hồ sơ ngân sách Heuristic
    3. Quy chế & Chính sách bảo hành, đổi trả, thanh toán của cửa hàng
    """
    def __init__(self, workspace_root: str = None):
        if workspace_root:
            self.root = Path(workspace_root)
        else:
            # Tự động dò tìm thư mục gốc monorepo (T:\Khoa_luan)
            current = Path(__file__).resolve()
            # current is services/ai-service/src/data/indexer.py -> 5 levels up is root (parents[4])
            self.root = Path(os.environ.get("RAG_WORKSPACE_ROOT") or (current.parents[4] if len(current.parents) > 4 else current.parents[2]))

    def load_products(self) -> List[Dict[str, Any]]:
        """Đọc danh mục sản phẩm từ data/json/pc_components_all.json hoặc các file json theo category."""
        products_file = self.root / "data" / "json" / "pc_components_all.json"
        products = []
        if products_file.exists():
            with open(products_file, "r", encoding="utf-8") as f:
                products = json.load(f)
        else:
            # Fallback đọc từng file category
            json_dir = self.root / "data" / "json"
            for fpath in json_dir.glob("*.json"):
                if fpath.name != "rules.json":
                    try:
                        with open(fpath, "r", encoding="utf-8") as f:
                            data = json.load(f)
                            if isinstance(data, list):
                                products.extend(data)
                    except Exception as e:
                        print(f"Lỗi đọc {fpath.name}: {e}")

        tags_map_file = self.root / "data" / "json" / "product_tags_map.json"
        tags_map: Dict[str, List[str]] = {}
        if tags_map_file.exists():
            try:
                with open(tags_map_file, "r", encoding="utf-8") as f:
                    raw_map = json.load(f)
                    if isinstance(raw_map, dict):
                        tags_map = {str(k): [str(t) for t in v] for k, v in raw_map.items() if isinstance(v, list)}
            except Exception as e:
                print(f"Lỗi đọc product_tags_map.json: {e}")

        docs = []
        for p in products:
            p_id = str(p.get("id") or p.get("sku") or "")
            name = clean_vietnamese_text(p.get("name") or "")
            cat = str(p.get("category") or "hardware").lower()
            brand = str(p.get("brand") or "")
            price = float(p.get("price") or 0)
            formatted_price = f"{int(price):,}đ" if price > 0 else "Liên hệ"
            specs = p.get("specifications") or {}
            tags = tags_map.get(p_id) or [str(t) for t in (p.get("tags") or []) if t]
            tags_str = ", ".join(tags)

            spec_lines = []
            if isinstance(specs, dict):
                for k, v in list(specs.items())[:12]:
                    if v and str(v).strip():
                        spec_lines.append(f"  + {clean_vietnamese_text(k)}: {clean_vietnamese_text(str(v))}")
            elif isinstance(specs, list):
                for s in specs[:10]:
                    spec_lines.append(f"  + {clean_vietnamese_text(str(s))}")

            spec_text = "\n".join(spec_lines) if spec_lines else "  + Đang cập nhật thông số chi tiết"
            tags_line = f"\n- Nhóm nhu cầu (Tags): {tags_str}" if tags_str else ""

            doc_text = f"""[LINH KIỆN PHẦN CỨNG | MÃ: {p_id} | DANH MỤC: {cat.upper()}]
- Tên linh kiện: {name}
- Thương hiệu: {brand}
- Giá bán: {formatted_price}
- Danh mục: {cat}{tags_line}
- Thông số kỹ thuật chi tiết:
{spec_text}"""

            docs.append({
                "id": f"prod_{p_id}",
                "text": clean_vietnamese_text(doc_text),
                "metadata": {
                    "doc_type": "product",
                    "product_id": p_id,
                    "name": name,
                    "category": cat,
                    "brand": brand,
                    "price": price,
                    "tags": tags_str,
                }
            })
        print(f"📦 Đã trích xuất {len(docs)} tài liệu linh kiện phần cứng.")
        return docs

    def load_hardware_rules(self) -> List[Dict[str, Any]]:
        """Đọc và vector hóa toàn bộ quy tắc tương thích phần cứng từ rules.json."""
        rules_file = self.root / "data" / "rules.json"
        if not rules_file.exists():
            rules_file = self.root / "data" / "json" / "rules.json"

        docs = []
        if not rules_file.exists():
            print("⚠️ Không tìm thấy file rules.json")
            return docs

        with open(rules_file, "r", encoding="utf-8") as f:
            data = json.load(f)

        # 1. Trích xuất Core Compatibility Rules (COMP-001..COMP-010)
        core_rules = data.get("coreRules", [])
        for r in core_rules:
            r_id = r.get("ruleId", "")
            r_name = r.get("name", "")
            src_cat = r.get("sourceCategory", "")
            tgt_cat = r.get("targetCategory", "")
            attr = r.get("attributeKey", "")
            desc = r.get("description", "")
            templates = r.get("templates", {})
            remediation = templates.get("remediation", "")
            fail_desc = templates.get("failLong", "")

            doc_text = f"""[QUY TẮC TƯƠNG THÍCH PHẦN CỨNG | MÃ LUẬT: {r_id}]
- Tên quy tắc: {r_name}
- Ràng buộc: {src_cat} ↔ {tgt_cat} (Kiểm tra thuộc tính: {attr})
- Mức độ vi phạm: {r.get('severityOnFail', 'BLOCKER')}
- Nguyên lý kỹ thuật: {desc}
- Cảnh báo khi xung đột: {fail_desc}
- Hướng dẫn xử lý & khắc phục: {remediation}"""

            docs.append({
                "id": f"rule_{r_id}",
                "text": clean_vietnamese_text(doc_text),
                "metadata": {
                    "doc_type": "compatibility_rule",
                    "rule_id": r_id,
                    "name": r_name,
                    "source_category": src_cat,
                    "target_category": tgt_cat,
                    "severity": r.get("severityOnFail", "BLOCKER")
                }
            })

        # 2. Trích xuất Budget Profiles & Heuristics
        budget_profiles = data.get("budgetProfiles", {})
        for bp_key, bp_val in budget_profiles.items():
            label = bp_val.get("label", bp_key)
            desc = bp_val.get("description", "")
            weights = bp_val.get("weights", {})
            weight_desc = ", ".join([f"{k.upper()}: {int(v*100)}%" for k, v in weights.items()])

            doc_text = f"""[LUẬT PHÂN BỔ NGÂN SÁCH HEURISTIC | HỒ SƠ: {label.upper()}]
- Nhu cầu mục tiêu: {label} ({bp_key})
- Triết lý tối ưu: {desc}
- Tỷ lệ phân bổ vàng: {weight_desc}
- Ý nghĩa: Giúp dàn máy đạt hiệu năng tối đa trên giá tiền, triệt tiêu nghẽn cổ chai (Bottleneck)."""

            docs.append({
                "id": f"budget_rule_{bp_key}",
                "text": clean_vietnamese_text(doc_text),
                "metadata": {
                    "doc_type": "budget_rule",
                    "use_case": bp_key,
                    "label": label
                }
            })

        print(f"📐 Đã trích xuất {len(docs)} quy tắc tương thích & luật phân bổ ngân sách.")
        return docs

    def load_store_policies(self) -> List[Dict[str, Any]]:
        """Đọc và vector hóa các chính sách bán hàng, bảo hành từ ai-rules-store.json."""
        policy_file = self.root / "services" / "api" / "src" / "data" / "ai-rules-store.json"
        docs = []
        if not policy_file.exists():
            return docs

        with open(policy_file, "r", encoding="utf-8") as f:
            data = json.load(f)

        for item in data.get("rules", []):
            r_id = item.get("id", "")
            r_name = item.get("name", "")
            reply = item.get("directReply", "")
            pattern = item.get("pattern", "")

            if reply and item.get("isActive", True):
                doc_text = f"""[CHÍNH SÁCH CỬA HÀNG & DỊCH VỤ | MÃ: {r_id}]
- Chủ đề: {r_name}
- Từ khóa liên quan: {pattern}
- Nội dung quy định:
{reply}"""

                docs.append({
                    "id": f"policy_{r_id}",
                    "text": clean_vietnamese_text(doc_text),
                    "metadata": {
                        "doc_type": "store_policy",
                        "policy_id": r_id,
                        "title": r_name
                    }
                })

        print(f"📋 Đã trích xuất {len(docs)} chính sách & dịch vụ cửa hàng.")
        return docs

    def load_custom_docs(self) -> List[Dict[str, Any]]:
        """Đọc và trích xuất toàn bộ tài liệu mở rộng (PDF, Markdown, TXT) từ thư mục data/docs/ có chunking chuẩn."""
        docs_dir = library.DOCS_DIR
        docs = []
        if not docs_dir.exists():
            return docs

        records = library.manifests(docs_dir)
        for record in records:
            if record["active"] and library.source_path(docs_dir, record["name"], record["active"]).is_file():
                docs.extend(library.chunks_for(docs_dir, record, active=True))

        if docs:
            print(f"📚 Đã nạp thành công {len(docs)} chunks tri thức mở rộng từ data/docs/ ({len(records)} tài liệu).")
        return docs

    def load_all_documents(self) -> List[Dict[str, Any]]:
        """Gộp toàn bộ nguồn dữ liệu (Sản phẩm + Luật kết hợp + Chính sách + Tài liệu mở rộng)."""
        all_docs = []
        all_docs.extend(self.load_products())
        all_docs.extend(self.load_hardware_rules())
        all_docs.extend(self.load_store_policies())
        all_docs.extend(self.load_custom_docs())
        print(f"🎯 TỔNG CỘNG ĐÃ SẴN SÀNG VECTOR HÓA: {len(all_docs)} TÀI LIỆU TOÀN DIỆN.")
        return all_docs
