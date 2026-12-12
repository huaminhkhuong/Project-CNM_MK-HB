import { SPEC_ALIASES } from "./pcBuilderConstants.js";

export const formatCurrency = (v) => Number(v || 0).toLocaleString("vi-VN");

export function getEnvelopeData(response, fallback = []) {
  const p = response?.data;
  return p?.items || p?.data?.items || p?.data || p || response?.items || response?.data || response || fallback;
}

export function getEnvelopeItems(response, fallback = []) {
  const payload = response?.data ?? response;
  let cur = payload;
  for (let i = 0; i < 4; i++) {
    if (Array.isArray(cur)) return cur;
    if (!cur || typeof cur !== "object") break;
    if (Array.isArray(cur.items)) return cur.items;
    if (Array.isArray(cur.data)) return cur.data;
    cur = cur.data ?? cur.items ?? cur.result ?? cur.payload;
  }
  return fallback;
}

export const getProductId    = (p) => p?.product_id || p?.id;
export const getProductName  = (p) => p?.product_name || p?.name || "Đang cập nhật";
export const getProductBrand = (p) => p?.brand_name || p?.brand?.name || String(getProductName(p)).split(" ")[0] || "PC Mall";
export const getProductPrice = (p) => Number(p?.price ?? p?.pricing?.minPrice ?? p?.defaultVariant?.price ?? p?.variants?.[0]?.price ?? p?.skus?.[0]?.price ?? 0);
export const getProductStock = (p) => {
  const raw = p?.stock_quantity ?? p?.stockQuantity ?? p?.stock ?? p?.totalStock ?? p?.defaultVariant?.stock_quantity ?? p?.defaultVariant?.stock ?? p?.variants?.[0]?.stock_quantity ?? p?.variants?.[0]?.stock ?? p?.skus?.[0]?.stock;
  if (raw !== undefined && raw !== null && raw !== "") {
    const num = Number(raw);
    if (Number.isFinite(num)) return num;
  }
  return 15;
};
export const getRating       = (p) => Number(p?.rating || 4.7).toFixed(1);
export function getRamSticksPerUnit(product) {
  const name = getProductName(product);
  const kit = name.match(/\b([2-8])\s*[x×]\s*\d+\s*gb\b|\bkit\s*(?:of\s*)?([2-8])\b/i);
  return Number(kit?.[1] || kit?.[2] || findSpec(product, ["ram_sticks"]) || 1);
}
export const getSelectedProduct = (item) => item?.product || item?.Product || item?.variant?.product || item?.productVariant?.product || {};
export const getSelectedVariant = (item) => item?.variant || item?.ProductVariant || item?.productVariant || item?.sku || {};
export const getVariantId    = (item) => { const v = getSelectedVariant(item); return v?.variant_id || v?.id || v?.skuId || item?.variantId || item?.productVariantId; };
export const getItemPrice    = (item) => {
  const unitPrice = Number(getSelectedVariant(item)?.price || item?.price || getSelectedProduct(item)?.price || 0);
  const qty = Math.max(1, Number(item?.quantity || 1));
  return unitPrice * qty;
};
export const normalizeText   = (v) => String(v || "").trim().toLowerCase();
export const parseNumber     = (v, fb = 0) => { const m = String(v || "").match(/(\d+(\.\d+)?)/); return m ? Number(m[1]) : fb; };

export function getCoolingCardStatus(product, selectedItems) {
  const cpu = getSelectedProduct(selectedItems?.cpu);
  const caseProduct = getSelectedProduct(selectedItems?.case);
  const d = getCoolingDiagnostics(cpu, product, caseProduct, true);
  if (!getProductId(cpu)) return { label: "Chờ CPU để đánh giá", cls: "meta-compat--neutral" };
  if (!d.socketOk)   return { label: "Không hợp socket", cls: "meta-compat--bad" };
  if (!d.capacityOk) return { label: "TDP chưa đủ",      cls: "meta-compat--warn" };
  if (!d.radiatorOk || !d.heightOk) return { label: "Kiểm tra với case", cls: "meta-compat--warn" };
  return { label: "Tương thích tốt", cls: "meta-compat--good" };
}

export function getSpecBag(product) {
  const raw = product?.specs || product?.specifications || product?.attributes || product?.technicalSpecs || product?.ProductAttributes || [];
  const bag = {};
  if (Array.isArray(raw)) {
    raw.forEach((entry) => {
      const key = String(entry.name || entry.key || entry.attribute_name || entry.Attribute?.name || "").trim();
      const value = entry.value || entry.attribute_value || entry.AttributeValue?.value || entry.text;
      if (key && value !== undefined && value !== null) bag[normalizeText(key)] = String(value);
    });
  } else if (raw && typeof raw === "object") {
    Object.entries(raw).forEach(([k, v]) => { bag[normalizeText(k)] = String(v); });
  }
  return bag;
}

export function findSpec(product, aliases) {
  const bag = getSpecBag(product);
  const safeAliases = Array.isArray(aliases) ? aliases : [];
  const tokens = safeAliases.map(normalizeText);
  const hit = Object.entries(bag).find(([k]) => tokens.some((t) => t && k.includes(t)));
  return hit?.[1] || "";
}

export function hasTruthySpecValue(v) {
  const text = normalizeText(v);
  if (!text) return false;
  if (["khong", "không", "no", "false", "none"].some((t) => text.includes(t))) return false;
  return ["co", "có", "yes", "true", "included", "stock", "kem", "kèm", "boxed"].some((t) => text.includes(t));
}

export function cpuHasStockCooler(product) {
  const val = findSpec(product, SPEC_ALIASES.stockCooler);
  if (val) return hasTruthySpecValue(val);
  const name = normalizeText(getProductName(product));
  if (/\bi[3579]-?\d{4,5}(k|kf|ks)\b/.test(name)) return false;
  if (/ryzen\s*[3579].*(x3d|xt|\bx\b)/.test(name)) return false;
  return true;
}

export const cpuNeedsDedicatedCooling = (p) => Boolean(getProductId(p)) && !cpuHasStockCooler(p);

export function socketMatches(a, b) {
  const l = normalizeText(a), r = normalizeText(b);
  if (!l || !r) return true;
  return r.includes(l) || l.includes(r);
}

export function getCoolingDiagnostics(cpu, cooling, caseProduct, hasCooling) {
  const cpuSocket = findSpec(cpu, SPEC_ALIASES.socket);
  const cpuTdp = parseNumber(findSpec(cpu, SPEC_ALIASES.tdp) || getProductName(cpu), 95);
  const coolerSockets = findSpec(cooling, SPEC_ALIASES.socketSupport);
  const coolerCapacity = parseNumber(findSpec(cooling, SPEC_ALIASES.coolingCapacity), 0);
  const radiatorSize = parseNumber(findSpec(cooling, SPEC_ALIASES.radiatorSize), 0);
  const caseRadiatorSupport = parseNumber(findSpec(caseProduct, SPEC_ALIASES.caseRadiatorSupport), 0);
  const coolerHeight = parseNumber(findSpec(cooling, SPEC_ALIASES.coolerHeight), 0);
  const caseCoolerClearance = parseNumber(findSpec(caseProduct, SPEC_ALIASES.caseCoolerClearance), 0);
  const required = cpuNeedsDedicatedCooling(cpu);
  return {
    required, stockCooler: cpuHasStockCooler(cpu), cpuSocket, cpuTdp,
    coolerSockets, coolerCapacity, radiatorSize, caseRadiatorSupport, coolerHeight, caseCoolerClearance,
    socketOk:   !hasCooling || socketMatches(cpuSocket, coolerSockets),
    capacityOk: !hasCooling || coolerCapacity === 0 || cpuTdp === 0 || coolerCapacity >= cpuTdp,
    radiatorOk: !hasCooling || radiatorSize === 0 || caseRadiatorSupport === 0 || caseRadiatorSupport >= radiatorSize,
    heightOk:   !hasCooling || coolerHeight === 0 || caseCoolerClearance === 0 || caseCoolerClearance >= coolerHeight
  };
}

export function estimateProductPerformance(product, type) {
  const name = normalizeText(getProductName(product));
  const price = getProductPrice(product);

  if (type === "gpu") {
    if (name.includes("4090") || name.includes("7900 xtx")) return 98;
    if (name.includes("4080") || name.includes("7900 xt")) return 92;
    if (name.includes("4070 ti") || name.includes("4070 super") || name.includes("7800 xt")) return 86;
    if (name.includes("4070") || name.includes("3080") || name.includes("7700 xt")) return 80;
    if (name.includes("4060 ti") || name.includes("3070") || name.includes("6700 xt")) return 72;
    if (name.includes("4060") || name.includes("3060") || name.includes("7600") || name.includes("6600")) return 65;
    if (price >= 40000000) return 98;
    if (price >= 25000000) return 90;
    if (price >= 16000000) return 82;
    if (price >= 11000000) return 74;
    if (price >= 7000000)  return 65;
    return Math.min(60, Math.max(30, Math.round(price / 150000)));
  }

  if (type === "cpu") {
    if (name.includes("i9") || name.includes("7950x") || name.includes("7900x") || name.includes("14900k") || name.includes("13900k")) return 95;
    if (name.includes("i7") || name.includes("7800x3d") || name.includes("14700k") || name.includes("13700k")) return 86;
    if (name.includes("i5") || name.includes("7600") || name.includes("14600k") || name.includes("13600k") || name.includes("14400")) return 74;
    if (name.includes("i3") || name.includes("12100")) return 58;
    if (price >= 14000000) return 94;
    if (price >= 9000000)  return 84;
    if (price >= 5000000)  return 72;
    if (price >= 2500000)  return 60;
    return Math.min(55, Math.max(30, Math.round(price / 100000)));
  }

  if (type === "cooling") {
    const cap = parseNumber(findSpec(product, SPEC_ALIASES.coolingCapacity), 180);
    return Math.max(58, Math.min(96, Math.round(cap / 3)));
  }

  if (type === "mainboard") {
    let score = 72;
    if (/(z890|x870|z790|x670|trx50|wrx90)/.test(name)) score = 90;
    else if (/(b850|b860|b760|b650|z690)/.test(name)) score = 82;
    else if (/(b660|b550|a620|x570)/.test(name)) score = 75;
    else if (/(h610|a520|h510|b450)/.test(name)) score = 66;
    if (/(wifi|wi-fi|ddr5|tuf|rog|aorus|mag|mpg|proart|steel legend)/.test(name)) score += 4;
    return Math.min(96, Math.max(60, score));
  }

  if (type === "ram") {
    let score = 74;
    if (/\b(64|96|128)\s*gb\b/.test(name)) score = 92;
    else if (/\b(32|48)\s*gb\b/.test(name)) score = 84;
    else if (/\b16\s*gb\b/.test(name)) score = 76;
    else if (/\b8\s*gb\b/.test(name)) score = 64;
    if (name.includes("ddr5")) score += 6;
    return Math.min(96, Math.max(60, score));
  }

  if (type === "storage" || type === "storage_2") {
    let score = 74;
    if (/(gen\s*5|pcie\s*5)/.test(name)) score = 94;
    else if (/(gen\s*4|pcie\s*4)/.test(name)) score = 86;
    else if (/(nvme|m\.2|pcie)/.test(name)) score = 78;
    else if (name.includes("hdd")) score = 64;
    if (/\b(2|4)\s*tb\b/.test(name)) score += 5;
    else if (/\b1\s*tb\b/.test(name)) score += 3;
    return Math.min(96, Math.max(60, score));
  }

  if (type === "psu") {
    const watt = getPsuWattageValue(product);
    let score = watt >= 1000 ? 92 : watt >= 850 ? 87 : watt >= 750 ? 82 : watt >= 650 ? 77 : watt >= 550 ? 70 : 62;
    if (/(platinum|titanium|gold|pcie\s*5|atx\s*3)/.test(name)) score += 4;
    return Math.min(96, Math.max(60, score));
  }

  if (type === "case") {
    let score = 74;
    if (/(e-?atx|panorama|airflow|air|mesh|o11|h9|h6)/.test(name)) score = 82;
    else if (price >= 2000000) score = 84;
    else if (price >= 1000000) score = 76;
    return Math.min(94, Math.max(64, score));
  }

  if (type === "monitor") {
    let score = 74;
    if (/(oled|360hz|240hz|4k|uhd)/.test(name)) score = 90;
    else if (/(2k|1440p|qhd|180hz|165hz|144hz)/.test(name)) score = 82;
    else if (/(100hz|120hz|ips)/.test(name)) score = 76;
    return Math.min(96, Math.max(64, score));
  }

  return Math.min(94, Math.max(62, Math.round(62 + price / 1200000)));
}

export function getCoolingBadge(product) {
  const type = findSpec(product, SPEC_ALIASES.coolingType);
  const rad = parseNumber(findSpec(product, SPEC_ALIASES.radiatorSize), 0);
  if (rad >= 360) return "AIO 360";
  if (rad >= 240) return "AIO 240";
  return type || "Cooling";
}

export function getStockState(stock) {
  if (stock <= 0) return { label: "Hết hàng",    cls: "badge--out-stock" };
  if (stock <= 5) return { label: `Còn ${stock}`, cls: "badge--low-stock" };
  return { label: "Sẵn hàng", cls: "badge--in-stock" };
}

export function getProductSocket(product, componentType = "cpu") {
  const spec = findSpec(product, SPEC_ALIASES.socket);
  if (spec) return spec.replace(/\s+/g, "").toUpperCase();
  const name = getProductName(product).toUpperCase();
  if (/(LGA\s*1851|\b1851\b|ARROW\s*LAKE|ULTRA\s*[579]|\b(Z890|B860)[A-Z0-9-]*\b)/.test(name)) return "LGA1851";
  if (/(LGA\s*1700|\b1700\b|12100|12400|12600|12700|12900|13100|13400|13600|13700|13900|14100|14400|14600|14700|14900|\b(H610|B660|B760|Z690|Z790)[A-Z0-9-]*\b)/.test(name)) return "LGA1700";
  if (/(LGA\s*1200|\b1200\b|10100|10400|10700|11400|11700|\b(H510|B560|Z590)[A-Z0-9-]*\b)/.test(name)) return "LGA1200";
  if (/(\bAM5\b|7500|7600|7700|7800|7900|7950|8400|8500|8600|8700|9600|9700|9800|9900|9950|\b(A620|B650|B850|X670|X870)[A-Z0-9-]*\b)/.test(name)) return "AM5";
  if (/(\bAM4\b|3200|3600|4500|5500|5600|5700|5800|5900|5950|\b(A520|B450|B550|X570)[A-Z0-9-]*\b)/.test(name)) return "AM4";
  return "UNIVERSAL";
}

export function getProductRamTypeStrict(product) {
  const spec = findSpec(product, SPEC_ALIASES.ramType);
  if (spec) {
    const s = spec.toUpperCase();
    if (s.includes("DDR5")) return "DDR5";
    if (s.includes("DDR4")) return "DDR4";
  }
  const name = getProductName(product).toUpperCase();
  if (/\bDDR5\b|\bD5\b/.test(name)) return "DDR5";
  if (/\bDDR4\b|\bD4\b|\bDRR4\b/.test(name)) return "DDR4";
  return "";
}

/**
 * computeCompatibleFilterForCategory — Tính điều kiện lọc linh kiện tương thích sau khi bấm "Đổi <linh kiện>" từ XAI Drawer
 */
export function computeCompatibleFilterForCategory(targetCategory, remainingSelectedItems = {}, insights = null, removedName = "") {
  const cpu = getSelectedProduct(remainingSelectedItems?.cpu);
  const mainboard = getSelectedProduct(remainingSelectedItems?.mainboard);
  const ram = getSelectedProduct(remainingSelectedItems?.ram);
  const gpu = getSelectedProduct(remainingSelectedItems?.gpu);

  const cpuSocket = getProductId(cpu) ? getProductSocket(cpu, "cpu") : "";
  const boardSocket = getProductId(mainboard) ? getProductSocket(mainboard, "mainboard") : "";
  const ramType = getProductId(ram) ? getProductRamTypeStrict(ram) : "";
  const boardRam = getProductId(mainboard) ? getProductRamTypeStrict(mainboard) : "";

  const constraints = {};
  const labelParts = [];

  if (targetCategory === "mainboard") {
    if (cpuSocket && cpuSocket !== "UNIVERSAL") {
      constraints.socket = cpuSocket;
      labelParts.push(`Socket ${cpuSocket}`);
    }
    if (ramType) {
      constraints.ramType = ramType;
      labelParts.push(`RAM ${ramType}`);
    }
  } else if (targetCategory === "cpu") {
    if (boardSocket && boardSocket !== "UNIVERSAL") {
      constraints.socket = boardSocket;
      labelParts.push(`Socket ${boardSocket}`);
    }
  } else if (targetCategory === "ram") {
    if (boardRam) {
      constraints.ramType = boardRam;
      labelParts.push(`chuẩn ${boardRam}`);
    }
  } else if (targetCategory === "psu") {
    const power = Number(insights?.power || 0);
    const minWatts = power > 0 ? Math.max(450, Math.ceil((power * 1.25) / 50) * 50) : 0;
    if (minWatts > 0) {
      constraints.minPsuWatts = minWatts;
      labelParts.push(`từ ${minWatts}W trở lên`);
    }
  } else if (targetCategory === "case") {
    const gpuLen = getProductId(gpu) ? parseNumber(findSpec(gpu, SPEC_ALIASES.gpuLength), 0) : 0;
    if (gpuLen > 0) {
      constraints.minGpuClearance = gpuLen;
      labelParts.push(`chứa GPU ≥ ${gpuLen}mm`);
    }
  } else if (targetCategory === "cooling") {
    if (cpuSocket && cpuSocket !== "UNIVERSAL") {
      constraints.coolerSocket = cpuSocket;
      labelParts.push(`hỗ trợ ${cpuSocket}`);
    }
  }

  return {
    componentType: targetCategory,
    removedName: removedName || "",
    constraints,
    summary: labelParts.join(" · "),
  };
}

export function productMatchesCompatibleFilter(product, compatFilter) {
  if (!compatFilter || !compatFilter.constraints) return true;
  const { socket, ramType, minPsuWatts, minGpuClearance, coolerSocket } = compatFilter.constraints;

  if (socket) {
    const candSocket = getProductSocket(product, compatFilter.componentType);
    if (candSocket === "UNIVERSAL" || candSocket !== socket.toUpperCase()) return false;
  }

  if (ramType) {
    const candRam = getProductRamTypeStrict(product);
    if (candRam && candRam !== ramType.toUpperCase()) return false;
  }

  if (minPsuWatts) {
    const candWatts = getPsuWattageValue(product);
    if (candWatts < minPsuWatts) return false;
  }

  if (minGpuClearance) {
    const rawClearance = parseNumber(findSpec(product, SPEC_ALIASES.caseGpuClearance), 0);
    const clearance = rawClearance > 250 ? rawClearance : 0;
    if (clearance > 0 && clearance < minGpuClearance) return false;
  }

  if (coolerSocket) {
    const coolerSockets = findSpec(product, SPEC_ALIASES.socketSupport);
    if (coolerSockets && !socketMatches(coolerSocket, coolerSockets)) return false;
  }

  return true;
}

/**
 * computeBudgetStatus — Chỉ cảnh báo/khóa ngân sách khi người dùng CHỦ ĐỘNG đặt hạn mức
 * (qua Khảo sát AI hoặc Preset). Tự chọn linh kiện thủ công KHÔNG bị áp trần 25Tr ngầm.
 */
export function computeBudgetStatus({
  totalPrice = 0,
  budget = 0,
  hasExplicitBudget = false,
  warnThreshold = 1.05,
  blockThreshold = 1.10,
} = {}) {
  const safeTotal = Math.max(0, Number(totalPrice || 0));
  const userBudget = hasExplicitBudget ? Math.max(0, Number(budget || 0)) : 0;

  if (userBudget <= 0 || safeTotal <= 0) {
    return {
      userBudget: 0,
      isBudgetWarning: false,
      isBudgetBlocked: false,
      isBudgetExceeded: false,
      budgetDiff: 0,
      budgetExceededPercent: 0,
    };
  }

  const isBudgetWarning = safeTotal > userBudget * warnThreshold;
  const isBudgetBlocked = safeTotal > userBudget * blockThreshold;
  const budgetDiff = safeTotal - userBudget;
  const budgetExceededPercent = Math.round((budgetDiff / userBudget) * 100);

  return {
    userBudget,
    isBudgetWarning,
    isBudgetBlocked,
    isBudgetExceeded: isBudgetWarning,
    budgetDiff,
    budgetExceededPercent,
  };
}

export function getProductRamType(product) {
  const spec = findSpec(product, SPEC_ALIASES.ramType);
  if (spec) {
    const s = spec.toUpperCase();
    if (s.includes("DDR5")) return "DDR5";
    if (s.includes("DDR4")) return "DDR4";
  }
  const name = getProductName(product).toUpperCase();
  if (name.includes("DDR5")) return "DDR5";
  if (name.includes("DDR4") || name.includes("D4") || name.includes("DRR4")) return "DDR4";
  return "DDR4";
}

export function getPsuWattageValue(product) {
  const spec = findSpec(product, SPEC_ALIASES.psuWattage);
  if (spec) {
    const specWattMatch = String(spec).match(/(\d{3,4})\s*W/i);
    if (specWattMatch) return Number(specWattMatch[1]);
    const parsed = parseNumber(spec, 0);
    if (parsed >= 200) return parsed;
  }
  const name = getProductName(product);
  const match = name.match(/(\d{3,4})\s*W/i) || name.match(/\b(\d{3,4})B\b/i);
  if (match) return Number(match[1]);
  return 550;
}

/**
 * findOptimalAlternative — Tìm linh kiện thay thế tương thích tốt nhất đang còn hàng
 * @param {string} componentType - Loại linh kiện (cpu, gpu, mainboard, ram, psu, case, cooling, storage)
 * @param {object} outOfStockProduct - Sản phẩm bị hết hàng
 * @param {Array} catalog - Danh sách sản phẩm của loại linh kiện đó
 * @param {object} selectedItems - Các linh kiện khác trong cấu hình hiện tại
 * @returns {object|null} Sản phẩm thay thế tối ưu nhất
 */
export function findOptimalAlternative(componentType, outOfStockProduct, catalog = [], selectedItems = {}) {
  if (!Array.isArray(catalog) || catalog.length === 0) return null;
  const outPrice = getProductPrice(outOfStockProduct);
  const outId = getProductId(outOfStockProduct);

  // Lọc chỉ lấy các sản phẩm CÒN HÀNG và KHÁC sản phẩm hiện tại
  const available = catalog.filter((p) => {
    if (getProductId(p) === outId) return false;
    return getProductStock(p) > 0;
  });

  if (available.length === 0) return null;

  // Lấy ngữ cảnh tương thích từ selectedItems
  const currentCpu = getSelectedProduct(selectedItems?.cpu);
  const currentMb = getSelectedProduct(selectedItems?.mainboard);
  const currentGpu = getSelectedProduct(selectedItems?.gpu);
  const currentCase = getSelectedProduct(selectedItems?.case);

  let candidates = available;

  if (componentType === "cpu") {
    // Nếu đã chọn Mainboard, CPU thay thế PHẢI cùng socket
    const mbSocket = currentMb ? getProductSocket(currentMb, "mainboard") : null;
    const outSocket = getProductSocket(outOfStockProduct, "cpu");
    const targetSocket = (mbSocket && mbSocket !== "UNIVERSAL") ? mbSocket : (outSocket && outSocket !== "UNIVERSAL" ? outSocket : null);
    if (targetSocket) {
      const matchSocket = available.filter((c) => {
        const cSock = getProductSocket(c, "cpu");
        return cSock === "UNIVERSAL" || cSock === targetSocket;
      });
      if (matchSocket.length > 0) candidates = matchSocket;
    }
  } else if (componentType === "mainboard") {
    // Nếu đã chọn CPU, Mainboard thay thế PHẢI cùng socket với CPU
    const cpuSocket = currentCpu ? getProductSocket(currentCpu, "cpu") : null;
    if (cpuSocket && cpuSocket !== "UNIVERSAL") {
      const matchSocket = available.filter((m) => {
        const mSock = getProductSocket(m, "mainboard");
        return mSock === "UNIVERSAL" || mSock === cpuSocket;
      });
      if (matchSocket.length > 0) candidates = matchSocket;
    }
    // Nếu đã chọn RAM, Mainboard phải cùng chuẩn RAM
    const currentRam = getSelectedProduct(selectedItems?.ram);
    if (currentRam) {
      const ramType = getProductRamType(currentRam);
      const matchRam = candidates.filter((m) => getProductRamType(m) === ramType);
      if (matchRam.length > 0) candidates = matchRam;
    }
  } else if (componentType === "ram") {
    // RAM thay thế PHẢI cùng chuẩn DDR với Mainboard (nếu có)
    const mbRam = currentMb ? getProductRamType(currentMb) : null;
    if (mbRam) {
      const matchRam = available.filter((r) => getProductRamType(r) === mbRam);
      if (matchRam.length > 0) candidates = matchRam;
    }
  } else if (componentType === "psu") {
    // Nguồn thay thế PHẢI đáp ứng đủ công suất tối thiểu cho GPU
    let minWatt = 500;
    if (currentGpu) {
      const gName = getProductName(currentGpu).toLowerCase();
      if (gName.includes("4090") || gName.includes("7900 xtx")) minWatt = 850;
      else if (gName.includes("4080") || gName.includes("7900 xt")) minWatt = 750;
      else if (gName.includes("4070") || gName.includes("7800")) minWatt = 650;
      else if (gName.includes("4060") || gName.includes("7600") || gName.includes("3060")) minWatt = 550;
    }
    const matchWatt = available.filter((p) => getPsuWattageValue(p) >= minWatt);
    if (matchWatt.length > 0) candidates = matchWatt;
  } else if (componentType === "cooling") {
    // Tản nhiệt thay thế phải hợp socket CPU
    if (currentCpu) {
      const validCoolers = available.filter((c) => {
        const diag = getCoolingDiagnostics(currentCpu, c, currentCase, true);
        return diag.socketOk && diag.capacityOk;
      });
      if (validCoolers.length > 0) candidates = validCoolers;
    }
  }

  // Sắp xếp các ứng viên tương thích: Ưu tiên chênh lệch giá nhỏ nhất so với linh kiện cũ
  const sorted = [...candidates].sort((a, b) => {
    const diffA = Math.abs(getProductPrice(a) - outPrice);
    const diffB = Math.abs(getProductPrice(b) - outPrice);
    return diffA - diffB;
  });

  return sorted[0] || null;
}

