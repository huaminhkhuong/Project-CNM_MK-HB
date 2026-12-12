import assert from "node:assert/strict";
import { test } from "node:test";
import { readBuildRequirements } from "../build-requirements";
import { cpuBiosCheck, gpuPowerConnection, modelSheet } from "../hardware-evidence";
import { CatalogPart, gpuMemoryGb, hasIntegratedGraphics, partCost, ramGeneration, requirementIssues, searchCatalog } from "../catalog-proposal";
import { synthesizeBuildRequirements } from "../build-requirements";
import { buildReferencePool } from "../proposal-pool";
import { runSelectionWithExpansion } from "../proposal-selector";

function part(id: number, categoryName: string, name: string, price: number, specs = {}): CatalogPart {
  return { id, skuId: id, variantId: id, productId: id, name, productName: name, price, categoryName, specs, stock: 2, imageUrl: null };
}

const editingPlan = { workload: "editing", resolution: "4k", graphics: "discrete", minRam: 32, minVram: 0,
  minStorage: 1000, preferredRam: 32, preferredStorage: 1000, ramType: "DDR5", keepRamSlot: true,
  priority: "balanced", reason: "Ưu tiên RAM cho tác vụ dựng phim." };

test("local AI training requires a discrete GPU even at 10 million and cannot fall back to integrated graphics", () => {
  const payload = { surveyDomain: "ai", usageDescription: "Train AI trên máy" };
  for (const budget of [10_000_000, 14_999_999, 15_000_000]) {
    assert.equal(synthesizeBuildRequirements(payload, budget).requirements.graphics, "discrete");
  }
  assert.equal(synthesizeBuildRequirements({ ...payload, clarifications: { graphics_mode: "integrated" } },
    10_000_000).requirements.graphics, "discrete");
  const { requirements } = readBuildRequirements(payload, 10_000_000,
    { ...editingPlan, workload: "ai", graphics: "either", minRam: 0, minStorage: 0, keepRamSlot: false });
  assert.equal(requirements.graphics, "discrete");
  const inventory = [
    part(1, "CPU", "AMD Ryzen 5 5600G", 3_000_000, { socket: "AM4" }),
    part(2, "MAINBOARD", "B550M", 2_000_000, { socket: "AM4", ram_type: "DDR4", ram_slots: "4" }),
    part(3, "RAM", "DDR4 1x16GB", 500_000), part(4, "SSD", "SSD 512GB", 900_000),
    part(5, "PSU", "PSU 550W", 800_000), part(6, "CASE", "Case mATX", 500_000),
    part(7, "COOLING", "Cooler", 400_000)
  ];
  const rules = { cpuSocket: (p: CatalogPart) => p.specs.socket, boardSocket: (p: CatalogPart) => p.specs.socket,
    boardRam: (p: CatalogPart) => p.specs.ram_type, fitsBoard: () => true, fitsCase: () => true,
    fitsCooler: () => true, fitsPower: () => true };
  // Control: the same inventory can build an office PC within budget.
  const office = searchCatalog(inventory, { ...requirements, workload: "office", graphics: "integrated" }, {}, rules);
  assert.ok(office.length);
  // Also reject stale requirements generated before the fix.
  const stale = { ...requirements, graphics: "either" as const };
  assert.ok(requirementIssues(office[0].parts, stale).includes("Cần card đồ họa rời."));
  assert.deepEqual(searchCatalog(inventory, stale, {}, rules), []);
  const withGpu = [...inventory, part(8, "GPU", "RTX 3060 12GB", 4_000_000)];
  assert.deepEqual(searchCatalog(withGpu, stale, {}, rules), []);
  const affordable = searchCatalog(withGpu, { ...stale, budget: 15_000_000 }, {}, rules);
  assert.ok(affordable.length);
  assert.ok(affordable.every(build => build.parts.gpu));
});

test("separates the vendor BIOS minimum from the version recorded for inventory", () => {
  const board = modelSheet("Mainboard ASROCK B550M PRO4")!.fields;
  const cpu = "CPU AMD Ryzen 7 5700G";
  const unrecorded = cpuBiosCheck(cpu, board);
  assert.equal(unrecorded.status, "unknown");
  assert.equal(unrecorded.minimum, "P1.80");
  assert.equal(cpuBiosCheck(cpu, { ...board, bios_version: "P1.70" }).status, "fail");
  assert.equal(cpuBiosCheck(cpu, { ...board, bios_version: "P1.80" }).status, "pass");
  assert.equal(cpuBiosCheck("CPU AMD Ryzen 5 4600G", board).status, "pass");
  assert.equal(cpuBiosCheck("CPU AMD Ryzen 7 5700G", {}).minimum, undefined);
});

test("explicit resolution, memory and storage survive sparse survey answers", () => {
  const { requirements } = readBuildRequirements({ useCase: "editing", resolution: "1080p",
    usageDescription: "Dựng Premiere 4K, cần RAM DDR5 từ 32 GB và SSD ít nhất 1 TB, để trống khe RAM." }, 35000000, editingPlan);
  assert.equal(requirements.resolution, "4k");
  assert.equal(requirements.ramType, "DDR5");
  assert.equal(requirements.minRam, 32);
  assert.equal(requirements.minStorage, 1000);
  assert.ok(requirements.keepRamSlot);
});

test("catalog search reserves the minimum, pairs the socket and counts both RAM units", () => {
  const inventory = [
    part(1, "CPU", "Intel Core i5-12400F", 3000000, { socket: "LGA1700" }),
    part(2, "CPU", "Intel Core Ultra 5 245K", 4000000, { socket: "LGA1851" }),
    part(3, "MAINBOARD", "B760 DDR4", 1800000, { socket: "LGA1700", ram_type: "DDR4", ram_slots: "2" }),
    part(4, "MAINBOARD", "B860 DDR5", 3500000, { socket: "LGA1851", ram_type: "DDR5", ram_slots: "4" }),
    part(5, "RAM", "DDR5 1x16GB", 1100000),
    part(6, "RAM", "DDR4 1x16GB", 500000, { ram_type: "DDR5" }),
    part(7, "GPU", "GeForce RTX 5060 Ti 16GB", 4500000),
    part(8, "SSD", "SSD 1TB", 1000000),
    part(9, "PSU", "PSU 650W", 800000),
    part(10, "CASE", "Case ATX", 500000),
    part(11, "COOLING", "Cooler", 400000)
  ];
  const { requirements: strict } = readBuildRequirements({ useCase: "ai", usageDescription: "NVIDIA tối thiểu 16 GB VRAM, 32 GB RAM DDR5, SSD 1 TB" },
    18000000, { ...editingPlan, workload: "ai", keepRamSlot: false, minVram: 16, gpuBrand: "nvidia" });
  const rules = { cpuSocket: (item: CatalogPart) => item.specs.socket, boardSocket: (item: CatalogPart) => item.specs.socket,
    boardRam: (item: CatalogPart) => item.specs.ram_type, fitsBoard: () => true, fitsCase: () => true, fitsCooler: () => true, fitsPower: () => true };
  const options = searchCatalog(inventory, strict, {}, rules);
  assert.ok(options.length);
  assert.equal(options[0].parts.cpu.skuId, 2);
  assert.equal(options[0].parts.mainboard.skuId, 4);
  assert.equal(options[0].parts.ram.quantity, 2);
  assert.equal(partCost(options[0].parts.ram), 2200000);
  assert.deepEqual(requirementIssues(options[0].parts, strict), []);
  const offer = options[0];
  const nearBudget = { ...strict, budget: Math.ceil(offer.total / 1.1) };
  assert.ok(requirementIssues(offer.parts, nearBudget).length);
  assert.ok(requirementIssues(offer.parts, nearBudget, offer.total + 1).length);
  assert.deepEqual(requirementIssues(offer.parts, nearBudget, offer.total), []);
  assert.ok(requirementIssues(offer.parts, { ...nearBudget, budget: nearBudget.budget - 1 }, offer.total).length);
  assert.ok(requirementIssues(offer.parts, { ...nearBudget, minRam: 64 }, offer.total).length);
  assert.deepEqual(searchCatalog(inventory, { ...strict, budget: 10000000 }, {}, rules), []);
  assert.equal(ramGeneration(inventory[5]), undefined);
  assert.equal(hasIntegratedGraphics(inventory[0]), false);
  assert.equal(gpuMemoryGb(part(12, "GPU", "Gigabyte RX 6500 XT EAGLE-4GD", 4300000)), 4);
});

test("survey answers constrain explicit sizes while inferred targets remain soft", () => {
  const { requirements } = readBuildRequirements({ usageDescription: "Dùng Excel, không chơi game", surveyAnswers: {
    memory: { question: "Bạn yêu cầu tối thiểu bao nhiêu RAM?", answer: "32 GB" },
    storage_capacity: { question: "Bạn cần lưu trữ bao nhiêu?", answer: "2 TB" },
    expansion: { topic: "ram_expansion", value: "reserve", answer: "Để dành khe" }
  } }, 30000000, { ...editingPlan, workload: "office", keepRamSlot: false, graphics: "integrated", minStorage: 2000, minVram: 32 });
  assert.equal(requirements.minRam, 32);
  assert.equal(requirements.minStorage, 2000);
  assert.equal(requirements.minVram, 0);
  assert.equal(requirements.graphics, "integrated");
  assert.equal(requirements.ramType, undefined);
  assert.ok(requirements.keepRamSlot);
});

test("the SSD capacity cannot validate a model-proposed RAM minimum", () => {
  const { requirements } = readBuildRequirements({
    usageDescription: "Tôi cần 32 GB RAM và SSD 1 TB"
  }, 20000000, { ...editingPlan, workload: "office", graphics: "integrated", minRam: 1000, minStorage: 1000 });
  assert.equal(requirements.minRam, 32);
  assert.equal(requirements.minStorage, 1000);
});

test("a negated RAM amount cannot become a hard minimum", () => {
  const { requirements } = readBuildRequirements({
    usageDescription: "Tôi không cần 32 GB RAM, chỉ cần 16 GB RAM"
  }, 20000000, { ...editingPlan, workload: "office", graphics: "integrated", minRam: 32, minStorage: 0 });
  assert.equal(requirements.minRam, 16);
});

test("an affordable case with three included fans is preferred for editing with a high-power GPU", () => {
  const inventory = [
    part(1, "CPU", "Ryzen 5 5600X", 2_000_000, { socket: "AM4" }),
    part(2, "MAINBOARD", "Board", 2_000_000, { socket: "AM4", ram_type: "DDR4", ram_slots: "4" }),
    part(3, "RAM", "DDR4 2x16GB", 2_000_000),
    part(4, "GPU", "RTX 3070 Ti 8GB", 8_000_000, { tdp: "310W" }),
    part(5, "SSD", "SSD 1TB", 1_000_000), part(6, "PSU", "850W PSU", 1_000_000),
    part(7, "CASE", "Case có 0 fan", 400_000), part(8, "CASE", "Case có 3 fan", 800_000),
    part(9, "COOLING", "Cooler", 400_000)
  ];
  const rules = { cpuSocket: (p: CatalogPart) => p.specs.socket, boardSocket: (p: CatalogPart) => p.specs.socket,
    boardRam: (p: CatalogPart) => p.specs.ram_type, fitsBoard: () => true,
    fitsCase: () => true, fitsCooler: () => true, fitsPower: () => true };
  const { requirements } = readBuildRequirements({ usageDescription: "Dựng video 4K" }, 20_000_000,
    { ...editingPlan, ramType: null, keepRamSlot: false });
  assert.equal(searchCatalog(inventory, requirements, { case: .06 }, rules)[0]?.parts.case.skuId, 8);
  assert.equal(searchCatalog(inventory, { ...requirements, budget: 17_000_000 }, { case: .06 }, rules)[0]?.parts.case.skuId, 7);
});

test("an explicit minimum is kept if the model omits it", () => {
  const { requirements } = readBuildRequirements({ usageDescription: "Cần tối thiểu 32 GB RAM và SSD 1 TB" }, 20000000,
    { ...editingPlan, workload: "office", graphics: "integrated", minRam: 0, minStorage: 0 });
  assert.equal(requirements.minRam, 32);
  assert.equal(requirements.minStorage, 1000);
});

test("a stated display count remains a constraint when the model omits it", () => {
  const { requirements } = readBuildRequirements({ usageDescription: "Làm BA với hai màn hình" }, 20000000,
    { ...editingPlan, workload: "office", graphics: "integrated", minDisplays: 0, displayQuote: "" });
  assert.equal(requirements.minDisplays, 2);
});

test("a negated display count is not a requirement", () => {
  const { requirements } = readBuildRequirements({ usageDescription: "Không cần hai màn hình, chỉ cần một màn hình" }, 20000000,
    { ...editingPlan, workload: "office", graphics: "integrated", minDisplays: 2, displayQuote: "hai màn hình" });
  assert.equal(requirements.minDisplays, 1);
});

test("HDMI connector counts use the customer's positive statement", () => {
  const model = { ...editingPlan, workload: "office", graphics: "integrated", minHdmi: 2, displayQuote: "2 cổng HDMI" };
  const omitted = readBuildRequirements({ usageDescription: "Cần 2 cổng HDMI cho quầy thu ngân" }, 20000000,
    { ...model, minHdmi: 0, displayQuote: "" }).requirements;
  assert.equal(omitted.minHdmi, 2);
  const negated = readBuildRequirements({ usageDescription: "Không cần 2 cổng HDMI, chỉ cần 1 cổng HDMI" }, 20000000,
    model).requirements;
  assert.equal(negated.minHdmi, 1);
});

test("search keeps a CPU when earlier CPU candidates cannot fit any board", () => {
  const cpus = Array.from({ length: 11 }, (_, i) => part(i + 1, "CPU", "Intel Core i5-12400", 100 + i, { socket: "1700" }));
  const inventory = [...cpus, part(100, "MAINBOARD", "Board DDR4", 70, { socket: "1700", ram_type: "DDR4", ram_slots: "2" }),
    part(101, "RAM", "DDR4 1x16GB", 40), part(102, "SSD", "SSD 512GB", 40),
    part(103, "PSU", "PSU", 60), part(104, "CASE", "Case", 20), part(105, "COOLING", "Cooler", 20)];
  const rules = { cpuSocket: (item: CatalogPart) => item.specs.socket, boardSocket: (item: CatalogPart) => item.specs.socket,
    boardRam: (item: CatalogPart) => item.specs.ram_type, fitsBoard: (cpu: CatalogPart) => cpu.skuId === 11,
    fitsCase: () => true, fitsCooler: () => true, fitsPower: () => true };
  const { requirements } = readBuildRequirements({ usageDescription: "Máy văn phòng" }, 1000,
    { ...editingPlan, workload: "office", graphics: "integrated", keepRamSlot: false, ramType: null,
      minRam: 0, minStorage: 0, preferredRam: 16, preferredStorage: 512 });
  const control = searchCatalog(inventory.filter(p => p.categoryName !== "CPU" || p.skuId === 11), requirements, {}, rules);
  assert.ok(control.length, "Control inventory must contain a valid complete build");
  assert.ok(searchCatalog(inventory, requirements, {}, rules).some(option => option.parts.cpu.skuId === 11));
  assert.ok(searchCatalog(inventory, requirements, {}, rules, true).some(option => option.parts.cpu.skuId === 11));
});

test("either explores both complete graphics paths and uses the active output device for two displays", () => {
  const inventory = [
    part(1, "CPU", "Intel Core i5-12400", 100), part(2, "CPU", "Intel Core i5-12400F", 80),
    part(3, "MAINBOARD", "Board", 70, { max_displays: "2", hdmi_outputs: "1", ram_slots: "2" }),
    part(4, "RAM", "DDR4 1x16GB", 40), part(5, "GPU", "RTX 3060 12GB", 130, { max_displays: "4", hdmi_outputs: "2" }),
    part(6, "SSD", "SSD 1TB", 40), part(7, "PSU", "PSU", 60), part(8, "CASE", "Case", 20), part(9, "COOLING", "Cooler", 20)
  ];
  const rules = { cpuSocket: () => "1700", boardSocket: () => "1700", boardRam: () => "DDR4", fitsBoard: () => true,
    fitsCase: () => true, fitsCooler: () => true, fitsPower: () => true };
  const { requirements } = readBuildRequirements({ usageDescription: "quản lý quán với hai màn hình" }, 800, {
    ...editingPlan, graphics: "either", workload: "office", keepRamSlot: false, minDisplays: 2, displayQuote: "hai màn hình"
  });
  const options = searchCatalog(inventory, requirements, {}, rules);
  assert.deepEqual(new Set(options.map(o => Boolean(o.parts.gpu))), new Set([true, false]));
  assert.ok(options.filter(o => !o.parts.gpu).every(o => o.parts.cpu.skuId === 1));
  assert.equal(options[0].parts.gpu, undefined);
  const hdmi = searchCatalog(inventory, { ...requirements, minHdmi: 2 }, {}, rules);
  assert.ok(hdmi.length && hdmi.every(o => o.parts.gpu));
  assert.ok(requirementIssues(options[0].parts, { ...requirements, minHdmi: 2 }).length);
  const fallback = searchCatalog(inventory.filter(p => p.skuId !== 1), requirements, {}, rules);
  assert.ok(fallback.length && fallback.every(o => o.parts.gpu));
});

test("connector type and quantity are verified independently of PSU wattage or nearby model names", () => {
  const sheet = modelSheet("Card màn hình Asus PRIME RX 9070XT-O16G")!;
  const gpu = { ...sheet.fields, gpu_length: sheet.fields.gpu_length, spec_source: sheet.url };
  assert.equal(gpu.gpu_length, "312mm");
  assert.equal(gpuPowerConnection(gpu, { pcie_connectors: "4", psu_wattage: "1000W" }).status, "unknown");
  const psu = { spec_source: "manufacturer", pcie_6plus2: "2", pcie_16pin: "0" };
  assert.equal(gpuPowerConnection(gpu, psu).status, "fail");
  assert.equal(gpuPowerConnection(gpu, { ...psu, pcie_6plus2: "3" }).status, "pass");
  assert.equal(gpuPowerConnection({ ...gpu, power_connectors: "1x 16-pin" }, psu).status, "fail");
  assert.equal(gpuPowerConnection({ power_connectors: "1x 8-pin" }, psu).status, "unknown");
  assert.equal(modelSheet("Card màn hình Asus PRIME RX 9070XT-O16G (V2)"), undefined);
});

test("excludes cable tie accessories from cases, mechanical HDDs from SSDs, and standalone case fans from CPU coolers", () => {
  const inventory = [
    part(1, "CPU", "AMD Ryzen 7 5700G", 2_890_000, { socket: "AM4" }),
    part(2, "MAINBOARD", "Mainboard ASROCK B550M PRO4", 2_290_000, { socket: "AM4", ram_type: "DDR4", ram_slots: "4", max_displays: "3" }),
    part(3, "RAM", "RAM DDR4 1x8GB", 450_000),
    part(4, "SSD", "Seagate IronWolf 8TB NAS Internal HDD", 580_000),
    part(5, "SSD", "SSD NVMe M.2 512GB", 1_190_000),
    part(6, "PSU", "Nguồn 550W", 890_000),
    part(7, "CASE", "Dây rút cáp PC chống rối Velcro 20cm (Bộ 5 dây)", 2_000),
    part(8, "CASE", "Vỏ case KENOO ESPORT AF241-3F (ATX/3 fan RGB)", 300_000),
    part(9, "COOLING", "Fan Case Tản Nhiệt MONTECH AX 140 PWM BLACK", 200_000),
    part(10, "COOLING", "Tản nhiệt khí CPU DEEPCOOL AG400", 420_000)
  ];
  const rules = {
    cpuSocket: (p: CatalogPart) => p.specs.socket,
    boardSocket: (p: CatalogPart) => p.specs.socket,
    boardRam: (p: CatalogPart) => p.specs.ram_type,
    fitsBoard: () => true, fitsCase: () => true, fitsCooler: () => true, fitsPower: () => true
  };
  const { requirements } = readBuildRequirements({ usageDescription: "Dùng KiotViet và hai màn hình" }, 15_000_000, {
    ...editingPlan, workload: "office", graphics: "integrated", ramType: null, keepRamSlot: false, minRam: 0, minStorage: 0, preferredRam: 16, preferredStorage: 512
  });
  const options = searchCatalog(inventory, requirements, {}, rules);
  assert.ok(options.length > 0);
  assert.equal(options[0].parts.case.skuId, 8, "Must pick a real PC case, never a Velcro cable tie");
  assert.equal(options[0].parts.storage.skuId, 5, "Must pick a real SSD, never a mis-filed NAS HDD");
  assert.equal(options[0].parts.cooling.skuId, 10, "Must pick a real CPU cooler, never a standalone case fan");
});

test("synthesizeBuildRequirements extracts profile facts, negations and unknowns without LLM", () => {
  const res = synthesizeBuildRequirements({
    usageDescription: "Làm Excel, hai màn hình, không chơi game",
    needProfile: {
      version: 1,
      domain: "office",
      tags: ["office_accounting", "microsoft_excel", "multi_monitor"],
      facts: [
        { key: "display_count", value: 2, state: "confirmed", source: "original_need", evidence: "hai màn hình" },
        { key: "gaming", value: false, state: "confirmed", source: "original_need", evidence: "không chơi game" }
      ],
      openTopics: []
    },
    surveyAnswers: {
      ram_expansion: { topic: "ram_expansion", value: "reserve", answer: "Để dành khe nâng cấp" }
    }
  }, 15_000_000);
  assert.equal(res.requirements.workload, "office");
  assert.equal(res.requirements.minDisplays, 2);
  assert.equal(res.requirements.keepRamSlot, true);
  assert.ok(res.unknowns.includes("display_ports"));
});

test("buildReferencePool caps unique SKUs at 32 and runSelectionWithExpansion respects 2-turn & 16-SKU limits", async () => {
  const inventory: CatalogPart[] = [
    part(101, "CPU", "AMD Ryzen 5 5600G", 3_000_000, { socket: "AM4" }),
    part(201, "MAINBOARD", "Mainboard B550M", 2_000_000, { socket: "AM4", ram_type: "DDR4", ram_slots: "2", max_displays: "2", hdmi_outputs: "1" }),
    part(202, "MAINBOARD", "Mainboard B550M Dual HDMI", 2_400_000, { socket: "AM4", ram_type: "DDR4", ram_slots: "4", max_displays: "2", hdmi_outputs: "2" }),
    part(301, "RAM", "RAM DDR4 1x16GB", 1_000_000),
    part(401, "SSD", "SSD 512GB", 900_000),
    part(501, "PSU", "PSU 550W", 800_000),
    part(601, "CASE", "Case mATX", 500_000),
    part(701, "COOLING", "Cooler", 400_000)
  ];
  const rules = {
    cpuSocket: (p: CatalogPart) => p.specs.socket,
    boardSocket: (p: CatalogPart) => p.specs.socket,
    boardRam: (p: CatalogPart) => p.specs.ram_type,
    fitsBoard: () => true, fitsCase: () => true, fitsCooler: () => true, fitsPower: () => true
  };
  const reportFor = () => ({ compatible: true, score: 95, checks: [], summary: { warningCount: 0, advisoryCount: 0 } });
  const { requirements, softPreferences, unknowns } = synthesizeBuildRequirements({
    usageDescription: "Làm văn phòng hai màn hình"
  }, 15_000_000);

  const poolResult = buildReferencePool({
    inventory,
    searchableInventory: inventory,
    requirements,
    weights: {},
    rules,
    reportFor,
    maxUniqueSkus: 32
  });
  assert.ok(poolResult.references.length >= 1);
  assert.ok(poolResult.pool.length <= 32);

  // Case 1: Model returns SKU outside pool on turn 1 -> retries turn 2 -> succeeds (2 calls total)
  let calls = 0;
  const retryRes = await runSelectionWithExpansion({
    customerInput: { nhuCau: "Làm văn phòng" },
    needProfile: null,
    requirements,
    softPreferences,
    unknowns,
    pool: poolResult.pool,
    references: poolResult.references,
    inventory,
    weights: {},
    rules,
    reportFor,
    ragDocuments: [{ id: "office-01", text: "Ưu tiên RAM 16GB cho đa nhiệm." }],
    callGemini: async () => {
      calls += 1;
      if (calls === 1) {
        return {
          provider: "gemini",
          text: JSON.stringify({
            status: "selected",
            items: [
              { slot: "cpu", skuId: 9999, quantity: 1 },
              { slot: "mainboard", skuId: 201, quantity: 1 },
              { slot: "ram", skuId: 301, quantity: 1 },
              { slot: "storage", skuId: 401, quantity: 1 },
              { slot: "psu", skuId: 501, quantity: 1 },
              { slot: "case", skuId: 601, quantity: 1 }
            ],
            summary: "Sai SKU",
            reasons: []
          })
        };
      }
      return {
        provider: "gemini",
        text: JSON.stringify({
          status: "selected",
          referenceId: poolResult.references[0].referenceId,
          summary: "Cấu hình văn phòng tối ưu chi phí.",
          reasons: [{ slot: "cpu", text: "Đồ họa tích hợp đủ dùng.", sourceIds: ["office-01"] }]
        })
      };
    }
  });
  assert.equal(retryRes.status, "ready");
  assert.equal(retryRes.source, "llm");
  assert.equal(retryRes.providerCalls, 2);

  // Case 2: Model requests clarification for display_ports
  const clarifyRes = await runSelectionWithExpansion({
    customerInput: { nhuCau: "Làm văn phòng hai màn hình" },
    needProfile: null,
    requirements,
    softPreferences,
    unknowns,
    pool: poolResult.pool,
    references: poolResult.references,
    inventory,
    weights: {},
    rules,
    reportFor,
    ragDocuments: [],
    callGemini: async () => ({
      provider: "gemini",
      text: JSON.stringify({
        status: "need_clarification",
        topic: "display_ports",
        question: "Bạn có cần cắm cả hai màn hình bằng HDMI không?",
        whyItMatters: "Ảnh hưởng lựa chọn mainboard hoặc GPU."
      })
    })
  });
  assert.equal(clarifyRes.status, "needs_clarification");
  assert.equal(clarifyRes.clarification?.topic, "display_ports");
  assert.equal(clarifyRes.providerCalls, 1);
});

test("Đợt 1: synthesizeBuildRequirements handles CPU AMD, old PC RAM, negation, soft NVIDIA preference and ungrounded facts", () => {
  const amdCpu = synthesizeBuildRequirements({
    usageDescription: "CPU AMD Ryzen 5 5600G, dùng đồ họa tích hợp"
  }, 15_000_000);
  assert.equal(amdCpu.requirements.graphics, "integrated");
  assert.equal(amdCpu.requirements.gpuBrand, undefined);

  const oldPc = synthesizeBuildRequirements({
    usageDescription: "Máy cũ có RAM 32 GB, máy mới để làm Excel",
    needProfile: {
      version: 1, domain: "office", tags: [],
      facts: [{ key: "min_ram_gb", value: 32, state: "confirmed", evidence: "máy cũ có RAM 32 GB" }],
      openTopics: []
    }
  }, 15_000_000);
  assert.equal(oldPc.requirements.minRam, 0);

  const dualCap = synthesizeBuildRequirements({
    usageDescription: "Cần RAM 32 GB và SSD 1 TB"
  }, 25_000_000);
  assert.equal(dualCap.requirements.minRam, 32);
  assert.equal(dualCap.requirements.minStorage, 1000);

  const negatedRam = synthesizeBuildRequirements({
    usageDescription: "Máy mới không cần tới 32 GB RAM"
  }, 20_000_000);
  assert.equal(negatedRam.requirements.minRam, 0);

  const softNvidia = synthesizeBuildRequirements({
    usageDescription: "Chơi game nhẹ, ưu tiên NVIDIA nếu vừa tiền"
  }, 18_000_000);
  assert.equal(softNvidia.requirements.gpuBrand, undefined);
  assert.equal(softNvidia.softPreferences.preferredGpuBrand, "nvidia");

  const badFact = synthesizeBuildRequirements({
    usageDescription: "Dùng một màn hình làm việc",
    needProfile: {
      version: 1, domain: "office", tags: [],
      facts: [{ key: "hdmi_count", value: 2, state: "confirmed", evidence: "dùng một màn hình" }],
      openTopics: []
    }
  }, 15_000_000);
  assert.equal(badFact.requirements.minDisplays, 1);
  assert.equal(badFact.requirements.minHdmi, undefined);

  const conflict = synthesizeBuildRequirements({
    usageDescription: "Dùng đồ họa tích hợp và cần card đồ họa rời"
  }, 15_000_000);
  assert.ok(conflict.unknowns.includes("graphics_mode"));
});

test("Đợt 2: mixed_ports requires both 1 HDMI and 1 DisplayPort across searchCatalog and requirementIssues", () => {
  const base = [
    part(1, "CPU", "AMD Ryzen 5 5600G", 3_000_000, { socket: "AM4" }),
    part(3, "RAM", "RAM DDR4 1x16GB", 1_000_000),
    part(4, "SSD", "SSD 512GB", 900_000),
    part(5, "PSU", "PSU 550W", 800_000),
    part(6, "CASE", "Case mATX", 500_000),
    part(7, "COOLING", "Cooler", 400_000)
  ];
  const board2Hdmi = part(201, "MAINBOARD", "Board 2 HDMI 0 DP", 2_000_000, {
    socket: "AM4", ram_type: "DDR4", ram_slots: "2", max_displays: "2", hdmi_outputs: "2", displayport_outputs: "0"
  });
  const boardMixed = part(202, "MAINBOARD", "Board 1 HDMI 1 DP", 2_100_000, {
    socket: "AM4", ram_type: "DDR4", ram_slots: "2", max_displays: "2", hdmi_outputs: "1", displayport_outputs: "1"
  });
  const boardUnknownDp = part(203, "MAINBOARD", "Board 1 HDMI unknown DP", 1_900_000, {
    socket: "AM4", ram_type: "DDR4", ram_slots: "2", max_displays: "2", hdmi_outputs: "1"
  });
  const rules = {
    cpuSocket: (p: CatalogPart) => p.specs.socket,
    boardSocket: (p: CatalogPart) => p.specs.socket,
    boardRam: (p: CatalogPart) => p.specs.ram_type,
    fitsBoard: () => true, fitsCase: () => true, fitsCooler: () => true, fitsPower: () => true
  };
  const { requirements } = synthesizeBuildRequirements({
    usageDescription: "Làm văn phòng hai màn hình",
    clarifications: { display_ports: "mixed_ports" }
  }, 15_000_000);
  assert.equal(requirements.minHdmi, 1);
  assert.equal(requirements.minDisplayPort, 1);

  const options = searchCatalog([...base, board2Hdmi, boardMixed, boardUnknownDp], requirements, {}, rules);
  assert.ok(options.length >= 1);
  assert.ok(options.every(o => o.parts.mainboard.skuId === 202));
  assert.ok(requirementIssues({ ...options[0].parts, mainboard: board2Hdmi }, requirements).length > 0);
  assert.ok(requirementIssues({ ...options[0].parts, mainboard: boardUnknownDp }, requirements).length > 0);
  assert.deepEqual(requirementIssues(options[0].parts, requirements), []);
});

test("Đợt 3 & Đợt 4: rejects ungrounded gaps/clarifications, expands grounded gapIds, and preserves GPU diversity in 32-SKU pool", async () => {
  const inventory: CatalogPart[] = [
    part(101, "CPU", "Intel Core i5-12400F", 3_000_000, { socket: "LGA1700" }),
    part(201, "MAINBOARD", "Board B760M 2-slot", 2_000_000, { socket: "LGA1700", ram_type: "DDR4", ram_slots: "2" }),
    part(202, "MAINBOARD", "Board B760M 4-slot", 2_600_000, { socket: "LGA1700", ram_type: "DDR4", ram_slots: "4" }),
    part(301, "RAM", "RAM DDR4 1x16GB", 1_000_000),
    part(401, "SSD", "SSD 512GB", 900_000),
    part(501, "PSU", "PSU 650W", 1_000_000),
    part(601, "CASE", "Case ATX", 500_000),
    part(701, "COOLING", "Cooler", 400_000),
    part(801, "GPU", "GeForce RTX 4060 8GB", 7_500_000),
    part(802, "GPU", "Radeon RX 7600 8GB", 7_000_000)
  ];
  const rules = {
    cpuSocket: (p: CatalogPart) => p.specs.socket,
    boardSocket: (p: CatalogPart) => p.specs.socket,
    boardRam: (p: CatalogPart) => p.specs.ram_type,
    fitsBoard: () => true, fitsCase: () => true, fitsCooler: () => true, fitsPower: () => true
  };
  const reportFor = () => ({ compatible: true, score: 95, checks: [], summary: { warningCount: 0, advisoryCount: 0 } });

  // Đợt 4: both RTX 4060 and RX 7600 should be represented in 32-SKU pool
  const { requirements: gameReqs } = synthesizeBuildRequirements({
    usageDescription: "Chơi game 1080p một màn hình"
  }, 20_000_000);
  const diversePool = buildReferencePool({
    inventory, searchableInventory: inventory, requirements: gameReqs, weights: {}, rules, reportFor, maxUniqueSkus: 32
  });
  const gpuSkusInPool = new Set(diversePool.references.map(r => r.parts.gpu?.skuId).filter(Boolean));
  assert.ok(gpuSkusInPool.has(801) && gpuSkusInPool.has(802), "Pool should keep both valid GPU families");

  // An invented gap never adds SKUs or returns a build without model approval.
  const ungroundedRes = await runSelectionWithExpansion({
    customerInput: { nhuCau: "Chơi game 1080p một màn hình" },
    needProfile: null,
    requirements: gameReqs,
    softPreferences: {},
    unknowns: [],
    expandablePreferences: [],
    pool: diversePool.pool,
    references: diversePool.references,
    inventory,
    weights: {},
    rules,
    reportFor,
    ragDocuments: [],
    callGemini: async () => ({
      provider: "gemini",
      text: JSON.stringify({
        status: "need_more_candidates",
        gapIds: ["invented_dual_hdmi"]
      })
    })
  });
  assert.equal(ungroundedRes.status, "ai_selection_failed");
  assert.equal(ungroundedRes.addedSkuCount, 0);
  assert.equal(ungroundedRes.providerCalls, 2);
  assert.equal("parts" in ungroundedRes, false);

  // Đợt 3b: grounded expandablePreference (ram_upgrade_room) expands pool with 4-slot board when initial pool only had 2-slot full-RAM builds
  const fullSlotInventory = [
    ...inventory.filter(p => p.skuId !== 301),
    part(302, "RAM", "RAM DDR4 2x8GB", 1_000_000)
  ];
  const fullSlotPool = buildReferencePool({
    inventory: fullSlotInventory, searchableInventory: fullSlotInventory, requirements: gameReqs, weights: {}, rules, reportFor, maxUniqueSkus: 32
  });
  const initialSmallPool = fullSlotPool.pool.filter(p => p.skuId !== 202);
  const initialSmallRefs = fullSlotPool.references.filter(r => r.parts.mainboard.skuId !== 202);
  let turn = 0;
  const expandedRes = await runSelectionWithExpansion({
    customerInput: { nhuCau: "Chơi game, muốn chừa khe RAM" },
    needProfile: null,
    requirements: { ...gameReqs, keepRamSlot: false },
    softPreferences: {},
    unknowns: [],
    expandablePreferences: [{ id: "ram_upgrade_room", kind: "reserve_ram_slot", value: true, source: "survey.ram_expansion" }],
    pool: initialSmallPool,
    references: initialSmallRefs,
    inventory: fullSlotInventory,
    weights: {},
    rules,
    reportFor,
    ragDocuments: [],
    callGemini: async (promptJson) => {
      turn += 1;
      if (turn === 1) {
        return {
          provider: "gemini",
          text: JSON.stringify({ status: "need_more_candidates", gapIds: ["ram_upgrade_room"] })
        };
      }
      const sent = JSON.parse(promptJson);
      assert.ok(sent.pool.some((p: any) => p.skuId === 202), "Merged pool must include 4-slot mainboard 202");
      return {
        provider: "gemini",
        text: JSON.stringify({
          status: "selected",
          items: [
            { slot: "cpu", skuId: 101, quantity: 1 },
            { slot: "mainboard", skuId: 202, quantity: 1 },
            { slot: "ram", skuId: 302, quantity: 1 },
            { slot: "storage", skuId: 401, quantity: 1 },
            { slot: "psu", skuId: 501, quantity: 1 },
            { slot: "case", skuId: 601, quantity: 1 },
            { slot: "gpu", skuId: 801, quantity: 1 },
            { slot: "cooling", skuId: 701, quantity: 1 }
          ],
          summary: "Đã nâng sang bo 4 khe để chừa khe nâng cấp RAM.",
          reasons: []
        })
      };
    }
  });
  assert.equal(expandedRes.status, "ready");
  assert.equal(expandedRes.providerCalls, 2);
  assert.ok(expandedRes.addedSkuCount >= 1 && expandedRes.addedSkuCount <= 16);
  assert.ok(expandedRes.finalPoolSize <= 48);
  assert.deepEqual(expandedRes.acceptedGapIds, ["ram_upgrade_room"]);
});

test("synthesizeBuildRequirements handles multi_select array answers and unknown without creating hard constraints", () => {
  const multiRes = synthesizeBuildRequirements({
    usageDescription: "Làm văn phòng và kế toán",
    surveyAnswers: {
      additional_tasks: {
        topic: "additional_tasks",
        question: "Bạn dự định dùng máy cho những nhóm việc nào?",
        value: ["work_study", "gaming", "photo_video"],
        answer: ["Làm việc văn phòng hoặc học tập", "Chơi game", "Chỉnh ảnh hoặc dựng video"]
      },
      monitor_count: {
        topic: "monitor_count",
        question: "Bạn dùng mấy màn hình?",
        value: "unknown",
        answer: "Mình chưa rõ"
      }
    }
  }, 18_000_000);
  assert.deepEqual(multiRes.softPreferences.multiSelectTasks, ["work_study", "gaming", "photo_video"]);
  assert.ok(multiRes.requirements.preferredRam >= 16);
  assert.equal(multiRes.requirements.minRam, 0);
  assert.equal(multiRes.requirements.minDisplays, undefined);

  const unknownOnly = synthesizeBuildRequirements({
    usageDescription: "Làm văn phòng",
    surveyAnswers: {
      additional_tasks: {
        topic: "additional_tasks",
        question: "Bạn dự định dùng máy cho những nhóm việc nào?",
        value: ["unknown"],
        answer: ["Mình chưa xác định"]
      }
    }
  }, 15_000_000);
  assert.deepEqual(unknownOnly.softPreferences.multiSelectTasks, []);
  const slowOldPc = synthesizeBuildRequirements({ usageDescription: "Làm văn phòng", surveyAnswers: {
    main_apps: { topic: "main_apps", value: ["games"], answer: ["Máy cũ bị chậm khi chơi game"] }
  } }, 15_000_000);
  assert.deepEqual(slowOldPc.softPreferences.multiSelectTasks, []);
});

test("survey storage and task preferences influence ranking without creating hard minimums", () => {
  const result = synthesizeBuildRequirements({
    usageDescription: "Học tập và xử lý dữ liệu",
    surveyAnswers: {
      storage_capacity: { value: "heavy", answer: "Lưu cả kho dữ liệu lâu dài" },
      storage_growth: { value: "local", answer: "Giữ phần lớn trên máy" },
      task_priority: { value: "background", answer: "Tác vụ nặng chạy nền hoàn thành sớm" },
      peak_load: { value: "sustained", answer: "Thường chạy liên tục hàng chục phút hoặc lâu hơn" }
    }
  }, 18_000_000);
  assert.equal(result.requirements.preferredStorage, 1000);
  assert.equal(result.requirements.minStorage, 0);
  assert.equal(result.requirements.priority, "cpu");
  assert.equal(result.softPreferences.peakLoad, "sustained");
  assert.equal(result.softPreferences.taskPriority, "background");
  const unknown = synthesizeBuildRequirements({ usageDescription: "Học tập", surveyAnswers: {
    storage_growth: { value: "unknown", answer: "Mình chưa rõ" }
  } }, 18_000_000);
  assert.equal(unknown.requirements.preferredStorage, 512);
});

test("balanced photo and video priority is passed as a soft editing preference", () => {
  const result = synthesizeBuildRequirements({
    usageDescription: "Chỉnh ảnh và dựng video",
    surveyDomain: "editing",
    surveyAnswers: { software_focus: { value: "photo_video_balanced" } }
  }, 41_000_000);
  assert.equal(result.softPreferences.editingFocus, "photo_video_balanced");
  assert.equal(result.requirements.priority, "balanced");
});

test("office searches integrated first and never returns a reference build if Gemini stalls", async () => {
  const inventory = [
    part(1, "CPU", "AMD Ryzen 5 5600G", 3_000_000, { socket: "AM4" }),
    part(2, "MAINBOARD", "B550M", 2_000_000, { socket: "AM4", ram_type: "DDR4", ram_slots: "4" }),
    part(3, "RAM", "DDR4 1x16GB", 1_000_000), part(4, "SSD", "SSD 512GB", 900_000),
    part(5, "PSU", "PSU 550W", 800_000), part(6, "CASE", "Case mATX", 500_000),
    part(7, "COOLING", "Cooler", 400_000), part(8, "GPU", "RTX 4060 8GB", 4_000_000),
    part(9, "GPU", "RX 7600 8GB", 4_000_000)
  ];
  const { requirements } = synthesizeBuildRequirements({ usageDescription: "Dùng Excel", surveyDomain: "office" }, 15_000_000);
  const rules = {
    cpuSocket: (p: CatalogPart) => p.specs.socket, boardSocket: (p: CatalogPart) => p.specs.socket,
    boardRam: (p: CatalogPart) => p.specs.ram_type, fitsBoard: () => true, fitsCase: () => true, fitsCooler: () => true,
    fitsPower: (_cpu: CatalogPart, gpu: CatalogPart | undefined) => { assert.equal(gpu, undefined); return true; }
  };
  const reportFor = () => ({ compatible: true, score: 95, checks: [], summary: { warningCount: 0, advisoryCount: 0 } });
  const params = { inventory, searchableInventory: inventory, requirements, weights: {}, rules, reportFor };
  const pool = buildReferencePool(params);
  assert.ok(pool.references.length > 0);
  assert.ok(pool.references.every(ref => !ref.parts.gpu));
  const expired = buildReferencePool({ ...params, deadlineAt: performance.now() - 1 });
  assert.equal(expired.timedOut, true);
  assert.deepEqual(expired.references, []);

  const start = performance.now();
  const result = await runSelectionWithExpansion({
    ...params, customerInput: {}, needProfile: null, softPreferences: {}, unknowns: [], ragDocuments: [],
    pool: pool.pool, references: pool.references,
    deadlineAt: start + 1_700,
    callGemini: async () => new Promise(() => {})
  });
  assert.equal(result.status, "timeout");
  assert.equal(result.providerCalls, 1);
  assert.equal("parts" in result, false);
  assert.ok(performance.now() - start < 2_300);
});
