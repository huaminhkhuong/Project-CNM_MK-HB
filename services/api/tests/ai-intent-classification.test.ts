import test, { describe } from "node:test";
import assert from "node:assert/strict";
import { classifyAiQuestion, extractExcludedComponentTypes, sanitizeAiReply } from "../src/modules/ai/ai.service";

describe("AI Intent Classification (Component Advice vs Full PC Build)", () => {
  test("routes single-component & standard comparison questions with PC budget context to general_knowledge", () => {
    assert.equal(
      classifyAiQuestion("Tư vấn RAM DDR4 hay DDR5 cho bộ PC gaming 20 triệu?"),
      "general_knowledge"
    );
    assert.equal(
      classifyAiQuestion("RAM DDR4 vs DDR5"),
      "general_knowledge"
    );
    assert.equal(
      classifyAiQuestion("Nên chọn nguồn 650W hay 750W cho dàn PC gaming 25 triệu?"),
      "general_knowledge"
    );
    assert.equal(
      classifyAiQuestion("Nên dùng tản khí hay tản nước AIO cho bộ PC gaming?"),
      "general_knowledge"
    );
    assert.equal(
      classifyAiQuestion("Tư vấn SSD NVMe cho bộ PC 20 triệu"),
      "general_knowledge"
    );
    assert.equal(
      classifyAiQuestion("Màn hình chơi game FPS như Valorant nên lấy tấm nền IPS hay OLED, tần số quét bao nhiêu Hz là hợp lý?"),
      "general_knowledge"
    );
    assert.equal(
      classifyAiQuestion("Tư vấn chuột gaming chơi Valorant dưới 2 triệu"),
      "general_knowledge"
    );
    assert.equal(
      classifyAiQuestion("Nên mua tai nghe có dây hay không dây chơi CS2?"),
      "general_knowledge"
    );
    assert.equal(
      classifyAiQuestion("Bàn phím cơ chơi game nên chọn switch nào?"),
      "general_knowledge"
    );
  });

  test("routes head-to-head model comparison questions with PC budget context to comparison", () => {
    assert.equal(
      classifyAiQuestion("So sánh RTX 4060 vs RTX 5060 cho bộ PC gaming 20 triệu"),
      "comparison"
    );
    assert.equal(
      classifyAiQuestion("So sánh i5-12400F và Ryzen 5 5600X"),
      "comparison"
    );
  });

  test("still routes genuine full PC build requests to pc_build", () => {
    assert.equal(classifyAiQuestion("Build PC gaming 20 triệu"), "pc_build");
    assert.equal(classifyAiQuestion("Build PC chơi Dota 2 khoảng 15 triệu"), "pc_build");
    assert.equal(classifyAiQuestion("Tư vấn cấu hình PC gaming 20 triệu"), "pc_build");
    assert.equal(classifyAiQuestion("Lắp PC đồ họa 30 triệu"), "pc_build");
    assert.equal(classifyAiQuestion("Cần mua bộ PC gaming 20 triệu"), "pc_build");
  });

  test("preserves greeting, policy, and latest-tech intents", () => {
    assert.equal(classifyAiQuestion("Xin chào"), "greeting");
    assert.equal(classifyAiQuestion("Chính sách bảo hành tại PC Mall"), "policy");
    assert.equal(classifyAiQuestion("Tư vấn dòng CPU Intel mới nhất hiện nay"), "tech_recommendation");
  });

  test("sanitizeAiReply strips leaked internal mojibake chunk citations while keeping clean rule tags", () => {
    const dirty =
      "Cần cân nhắc độ tương thích với vỏ case [doc_trÀ_nh_tâ___châ__n_châ__n_tÆ_Æ_ng_thÁ_ch_pc_chunk_19]. Áp dụng [LUẬT: COMP-001].";
    const cleaned = sanitizeAiReply(dirty);
    assert.equal(cleaned, "Cần cân nhắc độ tương thích với vỏ case. Áp dụng [LUẬT: COMP-001].");
    assert.equal(cleaned.includes("doc_"), false);
  });

  test("extractExcludedComponentTypes accurately detects owned/excluded parts without false positives", () => {
    assert.deepEqual(
      extractExcludedComponentTypes("Tư vấn cấu hình PC gaming 20 triệu, mình đã có sẵn SSD ở nhà rồi"),
      ["storage"]
    );
    assert.deepEqual(
      extractExcludedComponentTypes("Build PC gaming 18tr không lấy SSD và vỏ case"),
      ["storage", "case"]
    );
    assert.deepEqual(
      extractExcludedComponentTypes("Lắp PC đồ họa 25 triệu, tận dụng lại card RTX 3060 cũ với nguồn 750W"),
      ["gpu", "psu"]
    );
    assert.deepEqual(
      extractExcludedComponentTypes("Build PC 20 triệu, bỏ tản nhiệt và ổ cứng"),
      ["cooling", "storage"]
    );
    assert.deepEqual(
      extractExcludedComponentTypes("Build PC 20tr RTX 4060, mình đã có sẵn SSD"),
      ["storage"]
    );
    // Không nhận nhầm "bộ PC", "lưu trữ", hay câu hỏi tồn kho cửa hàng
    assert.deepEqual(
      extractExcludedComponentTypes("Tư vấn bộ PC gaming 20 triệu có SSD lưu trữ 500GB"),
      []
    );
    assert.deepEqual(
      extractExcludedComponentTypes("Shop có sẵn SSD NVMe không, tư vấn bộ PC 20 triệu"),
      []
    );
  });
});

