import assert from "node:assert/strict";
import { test } from "node:test";
import { readBuildRequirements } from "../build-requirements";
import { gpuPowerConnection, modelSheet } from "../hardware-evidence";
import { CatalogPart, gpuMemoryGb, hasIntegratedGraphics, partCost, ramGeneration, requirementIssues, searchCatalog } from "../catalog-proposal";

function part(id: number, categoryName: string, name: string, price: number, specs = {}): CatalogPart {
  return { id, skuId: id, variantId: id, productId: id, name, productName: name, price, categoryName, specs, stock: 2, imageUrl: null };
}

const editingPlan = { workload: "editing", resolution: "4k", graphics: "discrete", minRam: 32, minVram: 0,
  minStorage: 1000, preferredRam: 32, preferredStorage: 1000, ramType: "DDR5", keepRamSlot: true,
  priority: "balanced", reason: "Ưu tiên RAM cho tác vụ dựng phim." };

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
