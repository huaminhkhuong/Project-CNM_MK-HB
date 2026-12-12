import { BuildRequirements, fold, memoryGb } from "./build-requirements";
import { readRamLayout } from "./ram-layout";

export type CatalogPart = {
  id: number; skuId: number; variantId: number; productId: number;
  name: string; productName: string; categoryName: string; price: number; stock: number;
  imageUrl: string | null; specs: Record<string, string>; quantity?: number;
};
export type ProposalParts = Record<string, CatalogPart>;
type SearchState = { parts: ProposalParts; total: number; score: number };
type Rules = {
  cpuSocket: (part: CatalogPart) => string;
  boardSocket: (part: CatalogPart) => string;
  boardRam: (part: CatalogPart) => string;
  fitsBoard: (cpu: CatalogPart, board: CatalogPart) => boolean;
  fitsCase: (board: CatalogPart, part: CatalogPart, gpu?: CatalogPart) => boolean;
  fitsCooler: (cpu: CatalogPart, part: CatalogPart, chassis: CatalogPart) => boolean;
  fitsPower: (cpu: CatalogPart, gpu: CatalogPart | undefined, psu: CatalogPart) => boolean;
};

export const partCost = (part: CatalogPart) => part.price * (part.quantity ?? 1);
export const maximumProposalTotal = (budget: number) => Math.floor(budget * 110 / 100);

export function includedCaseFans(part: Pick<CatalogPart, "name" | "specs">): number | undefined {
  const advertised = fold(part.name).match(/\b([0-9])\s*(?:fan(?:s)?|quat)\b/);
  const recorded = part.specs.included_fans?.match(/^\s*([0-9])\s*$/);
  const count = advertised?.[1] ?? recorded?.[1];
  return count === undefined ? undefined : Number(count);
}

export function favorsAirflow(workload: string, gpu?: CatalogPart) {
  return /^(?:editing|ai)$|render|dựng.*video|edit.*video/i.test(workload) &&
    Number.parseFloat(gpu?.specs.tdp || "") >= 200;
}

export function ramGeneration(part: { name: string; specs?: Record<string, string> }) {
  const nameType = part.name.match(/\bDDR[45]\b/i)?.[0].toUpperCase();
  const specType = part.specs?.ram_type?.match(/\bDDR[45]\b/i)?.[0].toUpperCase();
  return nameType && specType && nameType !== specType ? undefined : nameType || specType;
}

export function hasIntegratedGraphics(part: { name: string; specs?: Record<string, string> }) {
  const name = fold(part.name);
  if (/\b(?:i[3579][- ]?\d{4,5}|ultra [3579]\s+\d{3})k?f\b|\b(?:athlon|ryzen)[^()]*\b\d{4}f\b/.test(name)) return false;
  if (/\b(?:intel\s+hd|uhd graphics|radeon graphics|radeon \d{3}m)\b/.test(name)) return true;
  const spec = fold(part.specs?.integrated_graphics || part.specs?.igpu);
  if (spec) return !/\b(khong|no|none|false|n\/a)\b/.test(spec);
  return /\b(?:i[3579][- ]?\d{4,5}(?:k|ks|t)?|(?:core )?ultra [3579]\s+\d{3}k?)\b/.test(name) ||
    /\bryzen\s+[3579]\s+(?:\d{4}g[et]?|[79]\d{3}(?:x3d|x)?)\b/.test(name);
}

export function gpuMemoryGb(part: CatalogPart) {
  const capacity = part.name.match(/\b(2|4|6|8|10|12|16|20|24|32|48|64|96)\s*(?:gb|g)\b/i)?.[1] ||
    part.name.match(/(?:[-\s])O?(2|4|6|8|10|12|16|20|24|32|48)G(?:D[456]?|OC|V\d)?\b/i)?.[1];
  return Number(capacity) || memoryGb(part.specs.vram || part.specs.gpu_memory);
}

export function storageGb(part: CatalogPart) {
  return memoryGb(part.name.match(/\b\d{1,4}\s*(?:tb|gb)\b/i)?.[0] || part.specs.storage_capacity);
}

function extractPortCounts(output: CatalogPart | undefined): { hdmi?: number; dp?: number } {
  if (!output?.specs) return {};
  const specs = output.specs;
  const parseStrict = (raw: unknown): number | undefined => {
    const s = String(raw ?? "").trim();
    return /^\d+$/.test(s) ? Number(s) : undefined;
  };
  let hdmi = parseStrict(specs.hdmi_outputs);
  let dp = parseStrict(specs.displayport_outputs);
  const videoOut = fold(specs.video_outputs || "");
  if (videoOut) {
    if (hdmi === undefined) {
      const m = videoOut.match(/(\d+)\s*x\s*hdmi\b/);
      if (m) hdmi = Number(m[1]);
      else if (/\bhdmi\b/.test(videoOut)) hdmi = 1;
    }
    if (dp === undefined) {
      const m = videoOut.match(/(\d+)\s*x\s*(?:display\s*port|dp)\b/);
      if (m) dp = Number(m[1]);
      else if (/\b(?:display\s*port|dp)\b/.test(videoOut)) dp = 1;
    }
  }
  return { hdmi, dp };
}

function supportsDisplays(output: CatalogPart | undefined, requirements: BuildRequirements) {
  const count = requirements.minDisplays || 0;
  const hdmi = requirements.minHdmi || 0;
  const dp = requirements.minDisplayPort || 0;
  const ports = extractPortCounts(output);
  return (count <= 1 || Number(output?.specs.max_displays) >= count) &&
    (!hdmi || (ports.hdmi !== undefined && ports.hdmi >= hdmi)) &&
    (!dp || (ports.dp !== undefined && ports.dp >= dp));
}

export function requirementIssues(parts: ProposalParts, requirements: BuildRequirements, acceptedTotal?: number) {
  const { ram, mainboard, cpu, gpu, storage } = parts;
  const layout = ram && readRamLayout(ram);
  const ramQuantity = ram?.quantity ?? 1;
  const slots = Number(mainboard?.specs.ram_slots?.match(/\d+/)?.[0]);
  const total = Object.values(parts).reduce((sum, part) => sum + partCost(part), 0);
  return [
    !supportsDisplays(gpu || mainboard, requirements) && "Chưa xác nhận đủ đường xuất hình theo yêu cầu của khách.",
    !["cpu", "mainboard", "ram", "storage", "psu", "case"].every(slot => parts[slot]) && "Cấu hình còn thiếu linh kiện chính.",
    total > requirements.budget && (acceptedTotal !== total || total > maximumProposalTotal(requirements.budget)) &&
      "Tổng giá vượt ngân sách. Hãy kiểm tra và xác nhận lại đề xuất.",
    requirements.ramType && (!ram || ramGeneration(ram) !== requirements.ramType) && `Cần RAM ${requirements.ramType}.`,
    requirements.minRam > (layout ? layout.capacity * ramQuantity || 0 : 0) && `Cần ít nhất ${requirements.minRam} GB RAM.`,
    requirements.minStorage > (storage ? storageGb(storage) : 0) && `Cần ít nhất ${requirements.minStorage} GB lưu trữ.`,
    requirements.minVram > (gpu ? gpuMemoryGb(gpu) : 0) && `Cần GPU có ít nhất ${requirements.minVram} GB bộ nhớ đồ họa.`,
    requirements.gpuBrand && (!gpu || !includesGpuBrand(gpu, requirements.gpuBrand)) && `Cần GPU ${requirements.gpuBrand.toUpperCase()}.`,
    requirements.graphics === "integrated" && (gpu || !cpu || !hasIntegratedGraphics(cpu)) && "Cần CPU có đồ họa tích hợp.",
    (requirements.workload === "ai" || requirements.graphics === "discrete") && !gpu && "Cần card đồ họa rời.",
    requirements.keepRamSlot && (!layout || !slots || layout.sticks * ramQuantity >= slots) && "Cần giữ ít nhất một khe RAM trống."
  ].filter((reason): reason is string => typeof reason === "string");
}

function includesGpuBrand(part: CatalogPart, brand: NonNullable<BuildRequirements["gpuBrand"]>) {
  return {nvidia: /\b(?:nvidia|geforce|rtx|gtx|quadro)\b/i, amd: /\b(?:amd|radeon|rx)\b/i, intel: /\b(?:intel|arc)\b/i}[brand].test(part.name);
}

function cpuTier(part: CatalogPart) {
  const name = part.name.toLowerCase();
  const tier = name.match(/\b(?:core ultra\s+|ryzen\s+|core i)([3579])\b|\bcore i([3579])-/)?.slice(1).find(Boolean);
  const generation = name.match(/\b(?:core i[3579]-?(1[2-4])\d{3}|ryzen [3579]\s+([579])\d{3})/)?.slice(1).find(Boolean);
  return Number(tier || 3) / 10 + (Number(generation || 0) * 0.008);
}

function gpuTier(part: CatalogPart) {
  const match = part.name.match(/\b(rtx|gtx|rx)\s*(\d{4})\s*(ti|super|xtx|xt|gre)?\b/i);
  if (!match) return 0.16;
  const [, prefix, model, suffix] = match;
  const series = Number(model.slice(0, 2));
  const brand = prefix.toLowerCase();
  const tier = brand === "rx" && model[1] !== "0" ? Number(model[1]) * 10 : Number(model.slice(2));
  const generation = brand === "rx" ? Math.max(0, (series - 65) / 10) : Math.max(0, (series - 20) / 10);
  return Math.min(1, 0.20 + (tier - 50) * .012 + generation * .055 + (suffix ? .06 : 0));
}

function groupsBy<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = key(item);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(item);
  }
  return groups;
}

export function searchCatalog(
  parts: CatalogPart[], requirements: BuildRequirements, weights: Record<string, number>, rules: Rules,
  lowestCost = false, broaden = false, shouldStop = () => false
) {
  if (shouldStop()) return [];
  const byCategory = groupsBy(parts.filter(part => !/\b(like\s?new|da qua su dung|hang cu|refurbished)\b/.test(fold(part.name))), part => part.categoryName.toLowerCase());
  const get = (category: string) => byCategory.get(category) || [];
  const ramChoices = get("ram").flatMap(part => {
    const layout = readRamLayout(part);
    const type = ramGeneration(part);
    if (!type || !layout.capacity || ![1, 2].includes(layout.sticks) || /so[ -]?dimm|\brdimm\b|\becc\b/i.test(part.name)) return [];
    const possible = layout.sticks === 1 && part.stock >= 2 ? [part, { ...part, quantity: 2 }] : [part];
    return possible.filter(item => layout.capacity * (item.quantity ?? 1) >= requirements.minRam);
  });
  const cpuGroups = groupsBy(get("cpu").filter(cpu => !/xeon|epyc|threadripper/i.test(cpu.name)), rules.cpuSocket);
  const storageFloor = requirements.workload === "editing" || requirements.workload === "ai" ? 480 : 0;
  const rawStorage = get("ssd").filter(disk => storageGb(disk) >= Math.max(storageFloor, requirements.minStorage));
  const ssdOnlyStorage = rawStorage.filter(disk => !/\b(hdd|ironwolf|barracuda|skyhawk|nas internal|hard drive)\b/i.test(fold(disk.name)));
  const storage = ssdOnlyStorage.length ? ssdOnlyStorage : rawStorage;
  const rawCases = get("case");
  const realCases = rawCases.filter(part => !/\b(day rut|velcro|bo \d+ day|gia do|oc vit|keo tan|fan case|quat case|led strip|hub fan)\b/i.test(fold(part.name)));
  const cases = realCases.length ? realCases : rawCases;
  const rawCoolers = get("cooling");
  const realCoolers = rawCoolers.filter(part => !/\b(fan case|quat case|keo tan|thermal paste)\b/i.test(fold(part.name)));
  const coolers = realCoolers.length ? realCoolers : rawCoolers;
  const graphicsFloor = requirements.workload === "gaming" ? (requirements.resolution === "1080p" ? 4 : 8) :
    requirements.workload === "editing" ? 4 : 0;
  const gpus = get("gpu").filter(gpu => gpuMemoryGb(gpu) >= Math.max(graphicsFloor, requirements.minVram) &&
    (!requirements.gpuBrand || includesGpuBrand(gpu, requirements.gpuBrand)) &&
    (requirements.workload === "ai" || /\b(?:geforce|rtx\s*[2345]\d{3}|gtx|radeon|rx\s*\d{3,4}|arc)\b/i.test(gpu.name)));
  const gpuModes = requirements.workload === "ai" ? [true] :
    requirements.graphics === "either" ? [false, true] : [requirements.graphics === "discrete"];
  const requestedRam = Math.max(requirements.minRam, requirements.preferredRam);
  const requestedStorage = Math.max(requirements.minStorage, requirements.preferredStorage);
  const out: SearchState[] = [];
  const boardsBySocket = groupsBy(get("mainboard"), rules.boardSocket);
  const ramByType = groupsBy(ramChoices, ramGeneration);
  const gpusWithDisplays = gpus.filter(gpu => supportsDisplays(gpu, requirements));
  const powerSupplies = get("psu");
  const coolingByCpuAndCase = new Map<number, Map<number, boolean>>();
  const caseFans = new Map<number, number>();

  const hasCoolerForCase = (cpu: CatalogPart, chassis: CatalogPart) => {
    let byCase = coolingByCpuAndCase.get(cpu.skuId);
    if (!byCase) {
      byCase = new Map();
      coolingByCpuAndCase.set(cpu.skuId, byCase);
    }
    const cached = byCase.get(chassis.skuId);
    if (cached !== undefined) return cached;
    // The cooler check depends on the CPU and case, so reuse it across board and GPU combinations.
    for (const cooler of coolers) {
      if (shouldStop()) return false;
      if (rules.fitsCooler(cpu, cooler, chassis)) {
        byCase.set(chassis.skuId, true);
        return true;
      }
    }
    byCase.set(chassis.skuId, false);
    return false;
  };
  const hasThreeFans = (chassis: CatalogPart) => {
    let count = caseFans.get(chassis.skuId);
    if (count === undefined) {
      count = includedCaseFans(chassis) ?? 0;
      caseFans.set(chassis.skuId, count);
    }
    return count >= 3;
  };

  search: for (const hasGpu of gpuModes) for (const [socket, group] of cpuGroups) {
    if (shouldStop()) break search;
    if (!socket) continue;
    const matchingBoards = boardsBySocket.get(socket) || [];
    for (const [type, boards] of groupsBy(matchingBoards, rules.boardRam)) {
      if (shouldStop()) break search;
      if (requirements.ramType && type !== requirements.ramType) continue;
      const matchingRam = ramByType.get(type) || [];
      const cpuOptions = hasGpu ? group : group.filter(hasIntegratedGraphics);
      const lists: Array<[string, CatalogPart[]]> = [["cpu", cpuOptions],
        ...(hasGpu ? [["gpu", gpusWithDisplays] as [string, CatalogPart[]]] : []),
        ["mainboard", hasGpu ? boards : boards.filter(board => supportsDisplays(board, requirements))],
        ["ram", matchingRam], ["storage", storage], ["psu", powerSupplies], ["case", cases], ["cooling", coolers] ];
      if (lists.some(([, list]) => !list.length)) continue;
      const floors = lists.map(([, list]) => Math.min(...list.map(partCost)));
      const gpuPowerOptions = new Map<string, boolean>();
      const boardCaseOptions = new Map<string, boolean>();
      const hasCompatibleCase = (cpu: CatalogPart, board: CatalogPart, gpu?: CatalogPart) => {
        const key = [cpu.skuId, board.skuId, gpu?.skuId || 0].join(":");
        if (!boardCaseOptions.has(key)) {
          for (const chassis of cases) {
            if (shouldStop()) return false;
            if (rules.fitsCase(board, chassis, gpu) && hasCoolerForCase(cpu, chassis)) {
              boardCaseOptions.set(key, true);
              return true;
            }
          }
          boardCaseOptions.set(key, false);
        }
        return boardCaseOptions.get(key)!;
      };
      const base = floors.reduce((sum, cost) => sum + cost, 0);
      const budget = requirements.budget;
      if (!lowestCost && base > budget) continue;
      const room = Math.max(0, budget - base);
      const shares = lists.reduce((sum, [type]) => sum + (weights[type] ?? 0), 0) || 1;
      let states: SearchState[] = [{ parts: {}, total: 0, score: 0 }];
      for (const [index, [category, candidates]] of lists.entries()) {
        if (shouldStop()) break search;
        const target = floors[index] + room * (weights[category] ?? 0) / shares;
        const costScore = (item: CatalogPart) => {
          const cost = partCost(item);
          if (lowestCost) return -cost;
          const capacityBonus = category === "ram" ? Math.min(1, readRamLayout(item).capacity * (item.quantity ?? 1) / requestedRam) * 0.38 :
            category === "storage" ? Math.min(1, storageGb(item) / requestedStorage) * 0.26 : 0;
          if (category === "ram" || category === "storage") {
            const dual = category === "ram" && (!hasGpu || requirements.workload === "editing") && !requirements.keepRamSlot &&
              readRamLayout(item).sticks * (item.quantity ?? 1) === 2;
            return capacityBonus + (dual ? .025 : 0) - cost / Math.max(target, 1) * 0.12;
          }
          const budgetScore = Math.min(cost, target) / Math.max(target, 1) - Math.max(0, cost - target) / Math.max(target, 1) * 1.2;
          if (category === "cpu") return (requirements.priority === "cpu" ? .45 : .27) * cpuTier(item) + (weights.cpu ?? .18) * .25 * budgetScore - cost / Math.max(target, 1) * .035;
          if (category === "gpu") {
            if (requirements.graphics === "either" && requirements.priority !== "gpu" &&
                ["office", "general"].includes(requirements.workload)) return -cost / budget;
            return (requirements.priority === "gpu" ? .60 : .40) * gpuTier(item) + Math.min(16, gpuMemoryGb(item)) * .004 + (weights.gpu ?? .38) * .35 * budgetScore;
          }
          return -cost / Math.max(target, 1) * .035;
        };
        const scored = candidates.map(item => ({ item, cost: partCost(item), score: costScore(item) }));
        const byCost = [...scored].sort((a, b) => a.cost - b.cost);
        const byScore = scored.sort((a, b) => b.score - a.score);
        const remainingFloor = floors.slice(index + 1).reduce((sum, cost) => sum + cost, 0);
        const next: SearchState[] = [];
        for (const state of states) {
          if (shouldStop()) break;
          const current = state.parts;
          const fits = (item: CatalogPart) => {
            if (category === "cpu") return boards.some(board => !shouldStop() &&
              rules.fitsBoard(item, board) && hasCompatibleCase(item, board));
            if (category === "gpu") {
              const key = current.cpu.skuId + ":" + item.skuId;
              if (!gpuPowerOptions.has(key))
                gpuPowerOptions.set(key, powerSupplies.some(psu => !shouldStop() && rules.fitsPower(current.cpu, item, psu)));
              return gpuPowerOptions.get(key) && boards.some(board => !shouldStop() &&
                rules.fitsBoard(current.cpu, board) && hasCompatibleCase(current.cpu, board, item));
            }
            if (category === "mainboard") return rules.fitsBoard(current.cpu, item) && hasCompatibleCase(current.cpu, item, current.gpu);
            if (category === "case") return rules.fitsCase(current.mainboard, item, current.gpu) &&
              hasCoolerForCase(current.cpu, item);
            if (category === "cooling") return rules.fitsCooler(current.cpu, item, current.case);
            if (category === "psu") return rules.fitsPower(current.cpu, current.gpu, item);
            if (category === "ram") {
              const slots = Number(current.mainboard.specs.ram_slots?.match(/\d+/)?.[0]);
              const sticks = readRamLayout(item).sticks * (item.quantity ?? 1);
              return requirements.keepRamSlot ? slots > sticks : !slots || slots >= sticks;
            }
            return true;
          };
          const canAfford = (option: typeof scored[number]) => lowestCost || state.total + option.cost + remainingFloor <= budget;
          const eligible = (option: typeof scored[number]) => !shouldStop() && canAfford(option) && fits(option.item);
          const choices = new Set<typeof scored[number]>();
          const addFirstEligible = (ordered: typeof scored, limit: number, sortedByCost: boolean) => {
            let accepted = 0;
            for (const option of ordered) {
              if (shouldStop() || (sortedByCost && !canAfford(option))) break;
              if (!eligible(option)) continue;
              choices.add(option);
              if (++accepted === limit) break;
            }
          };
          addFirstEligible(byScore, broaden ? 40 : 10, false);
          addFirstEligible(byCost, broaden ? 20 : 4, true);
          const airflowMatters = !lowestCost && category === "case" && favorsAirflow(requirements.workload, current.gpu);
          if (airflowMatters) {
            const ventilated = byCost.find(option => hasThreeFans(option.item) && eligible(option));
            if (ventilated) choices.add(ventilated);
          }
          for (const { item, cost, score } of choices) {
            const airflowBonus = airflowMatters && hasThreeFans(item) ? .08 : 0;
            next.push({ parts: { ...current, [category]: item }, total: state.total + cost, score: state.score + score + airflowBonus });
          }
        }
        if (shouldStop()) {
          if (index === lists.length - 1) out.push(...next);
          break search;
        }
        const ranked = next.sort((a, b) => b.score - a.score);
        states = [...new Set([...ranked.slice(0, broaden ? 192 : 36),
          ...[...ranked].sort((a, b) => a.total - b.total).slice(0, broaden ? 64 : 12)])];
        if (!states.length) break;
      }
      out.push(...states.filter(state => Object.keys(state.parts).length === lists.length));
    }
  }
  return out.sort((a, b) => b.score - a.score || a.total - b.total);
}
