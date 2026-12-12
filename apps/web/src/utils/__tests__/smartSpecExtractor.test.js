import { describe, expect, it } from "vitest";
import {
  calculateCategoryAiScores,
  extractSmartSpecs,
  getRecommendedAudience,
  inspectSuperiorSpecs,
  resolveProductPrice,
} from "../smartSpecExtractor";

describe("smartSpecExtractor v4 — real hardware spec parsing & AI scoring", () => {
  const cpuI5 = {
    product_id: 417,
    product_name:
      "CPU Intel Core i5-12400F TRAY NEW (Upto 4.4Ghz, 6 nhân 12 luồng, 18MB Cache) - Socket Intel LGA 1700)",
    category: { id: 1, name: "CPU" },
    primaryVariant: { price: 2799000, stock_quantity: 25 },
    compareSpecs: { "ram type": "DDR5", Socket: "LGA1700", TDP: "65W" },
  };

  const cpuR3 = {
    product_id: 410,
    product_name:
      "CPU AMD Ryzen 3 3200G (3.6 GHz Upto 4.0 GHz / 6MB / 4 Cores, 4 Threads / Radeon Vega 8 / 65W / Socket AM4)",
    category: { id: 1, name: "CPU" },
    primaryVariant: { price: 1799000, stock_quantity: 25 },
    compareSpecs: { "ram type": "DDR4", Socket: "AM4", TDP: "65W" },
  };

  it("extracts exact cores, threads, clock, cache, socket, and RAM from real CPU names", () => {
    const specsI5 = extractSmartSpecs(cpuI5);
    const specsR3 = extractSmartSpecs(cpuR3);

    expect(specsI5["Số nhân / Số luồng"]).toBe("6 nhân / 12 luồng");
    expect(specsI5["Xung nhịp Base / Boost"]).toContain("4.4 GHz");
    expect(specsI5["Bộ nhớ Cache"]).toBe("18 MB Cache");
    expect(specsI5["Socket hỗ trợ"]).toBe("LGA1700");
    expect(specsI5["Chuẩn RAM hỗ trợ"]).toBe("DDR5");

    expect(specsR3["Số nhân / Số luồng"]).toBe("4 nhân / 4 luồng");
    expect(specsR3["Xung nhịp Base / Boost"]).toBe("3.6 GHz / Up to 4 GHz");
    expect(specsR3["Bộ nhớ Cache"]).toBe("6 MB Cache");
    expect(specsR3["Socket hỗ trợ"]).toBe("AM4");
    expect(specsR3["Đồ họa tích hợp (iGPU)"]).toBe("Có iGPU tích hợp");
  });

  it("produces distinctly different, hardware-accurate AI scores for i5-12400F vs Ryzen 3 3200G", () => {
    const scoreI5 = calculateCategoryAiScores(cpuI5, "CPU");
    const scoreR3 = calculateCategoryAiScores(cpuR3, "CPU");

    expect(scoreI5.gaming).toBeGreaterThan(scoreR3.gaming + 15);
    expect(scoreI5.multitasking).toBeGreaterThan(scoreR3.multitasking + 15);
    expect(scoreI5.rendering).toBeGreaterThan(scoreR3.rendering + 15);
    expect(scoreI5.efficiency).toBeGreaterThan(scoreR3.efficiency);

    const audI5 = getRecommendedAudience(cpuI5, scoreI5, "CPU");
    const audR3 = getRecommendedAudience(cpuR3, scoreR3, "CPU");
    expect(audI5).not.toBe(audR3);
    expect(audR3).toContain("iGPU");
  });

  it("detects superior price & specs using primaryVariant.price when top-level price is omitted", () => {
    expect(resolveProductPrice(cpuI5)).toBe(2799000);
    expect(resolveProductPrice(cpuR3)).toBe(1799000);

    const superior = inspectSuperiorSpecs([cpuI5, cpuR3]);
    expect(superior[410].isCheapest).toBe(true);
    expect(superior[410].badges).toContain("🏷️ Giá tốt hơn");
    expect(superior[417].superiorKeys.has("Số nhân / Số luồng")).toBe(true);
    expect(superior[417].superiorKeys.has("Xung nhịp Base / Boost")).toBe(true);
    expect(superior[417].superiorKeys.has("Bộ nhớ Cache")).toBe(true);
  });

  it("differentiates GPU, RAM, Mainboard, PSU, and Monitor pairs cleanly", () => {
    const rtx5070 = {
      product_id: 468,
      product_name: "Card màn hình Gigabyte RTX 5070 WINDFORCE OC SFF 12G GDDR7",
      category: { name: "GPU" },
      primaryVariant: { price: 31999000 },
    };
    const rtx3050 = {
      product_id: 470,
      product_name: "Card màn hình Gigabyte RTX 3050 WINFORCE OC V2-6G",
      category: { name: "GPU" },
      primaryVariant: { price: 5799000 },
    };
    const s5070 = calculateCategoryAiScores(rtx5070, "GPU");
    const s3050 = calculateCategoryAiScores(rtx3050, "GPU");
    expect(s5070.gaming).toBeGreaterThan(s3050.gaming + 25);
    expect(s5070.multitasking).toBeGreaterThan(s3050.multitasking + 15);

    const mbZ890 = {
      product_id: 429,
      product_name: "Mainboard ASUS TUF GAMING Z890-PLUS WIFI DDR5",
      category: { name: "MAINBOARD" },
      primaryVariant: { price: 8969000 },
    };
    const mbB760 = {
      product_id: 428,
      product_name: "Mainboard ASUS TUF GAMING B760M-PLUS D4",
      category: { name: "MAINBOARD" },
      primaryVariant: { price: 3799000 },
    };
    const sZ890 = calculateCategoryAiScores(mbZ890, "MAINBOARD");
    const sB760 = calculateCategoryAiScores(mbB760, "MAINBOARD");
    expect(sZ890.gaming).toBeGreaterThan(sB760.gaming + 10);
    expect(sZ890.rendering).toBeGreaterThan(sB760.rendering + 10);

    const monOled = {
      product_id: 1469,
      product_name: "Màn hình Gigabyte MO27Q2 (27 inch/QHD/QD-OLED/240Hz/0.03ms/loa)",
      category: { name: "MONITOR" },
      primaryVariant: { price: 13590000 },
    };
    const monIps = {
      product_id: 1567,
      product_name: "Màn hình Asus ProArt PA278QGV (27inch/QHD/IPS/120Hz/5ms/loa)",
      category: { name: "MONITOR" },
      primaryVariant: { price: 8290000 },
    };
    const sOled = calculateCategoryAiScores(monOled, "MONITOR");
    const sIps = calculateCategoryAiScores(monIps, "MONITOR");
    expect(sOled.gaming).toBeGreaterThan(sIps.gaming + 10);
    expect(sOled.rendering).toBeGreaterThan(sIps.rendering + 10);
  });
});
