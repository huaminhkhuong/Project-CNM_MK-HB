/**
 * smartSpecExtractor.js — Bộ Trình Bóc Tách Thông Số Phần Cứng & System AI Scorecards (Version 4)
 * Trích xuất thông số thực tế từ DB attributes + Regex tên sản phẩm (Tiếng Việt & Tiếng Anh),
 * tính điểm AI Scorecard dựa trên thông số vật lý thực (nhân/luồng, xung nhịp, Cache, TDP, VRAM, Bus, Watt, Hz...)
 * và so sánh vượt trội tương đối cho toàn bộ danh mục linh kiện PC Mall.
 */

export function extractNumbers(text = "") {
  const matches = String(text).replace(/,/g, ".").match(/\d+(?:\.\d+)?/g);
  return matches ? matches.map(Number).filter((n) => Number.isFinite(n)) : [];
}

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(Number(value) || 0)));
}

/**
 * Lấy giá bán thực tế từ nhiều cấu trúc payload khác nhau (catalog list, detail, compare API)
 */
export function resolveProductPrice(product) {
  if (!product) return 0;
  const variant =
    product.primaryVariant ||
    product.variants?.[0] ||
    product.skus?.[0] ||
    product.defaultVariant ||
    null;
  return Number(
    variant?.price ??
      product.price ??
      product.pricing?.minPrice ??
      product.unitPrice ??
      0
  );
}

function collectExistingSpecs(product) {
  const merged = {};
  const sources = [
    product?.technicalSpecs,
    product?.compareSpecs,
    product?.specs,
  ];
  sources.forEach((src) => {
    if (src && typeof src === "object" && !Array.isArray(src)) {
      Object.entries(src).forEach(([k, v]) => {
        if (k && v !== null && v !== undefined && String(v).trim() !== "") {
          merged[k] = v;
        }
      });
    }
  });
  const attrs = Array.isArray(product?.attributes) ? product.attributes : [];
  attrs.forEach((a) => {
    const k = a?.key || a?.name || a?.attribute_name || a?.attributeName;
    const v = a?.value || a?.attribute_value || a?.attributeValue;
    if (k && v !== null && v !== undefined && String(v).trim() !== "") {
      merged[k] = v;
    }
  });
  const variantSpecs = product?.primaryVariant?.specs || product?.variants?.[0]?.specs || [];
  if (Array.isArray(variantSpecs)) {
    variantSpecs.forEach((s) => {
      const k = s?.attribute_name || s?.name || s?.key;
      const v = s?.attribute_value || s?.value;
      if (k && v !== null && v !== undefined && String(v).trim() !== "") {
        merged[k] = v;
      }
    });
  }
  return merged;
}

function findSpec(specs, keys = []) {
  const entries = Object.entries(specs || {});
  const lowerKeys = keys.map((k) => k.toLowerCase());
  for (const [k, v] of entries) {
    const lk = String(k).toLowerCase().replace(/_/g, " ").trim();
    if (lowerKeys.some((target) => lk === target || lk.includes(target))) {
      return String(v).trim();
    }
  }
  return "";
}

/**
 * Nhận diện danh mục chuẩn hóa (ưu tiên danh mục chính xác từ DB trước, sau đó mới nhận diện theo tên)
 */
function detectCategory(product, overrideCategory = "") {
  const name = String(product?.name || product?.product_name || "");
  const nameUpper = name.toUpperCase();
  const catRaw = String(
    overrideCategory ||
      product?.category_name ||
      product?.category?.name ||
      ""
  ).toLowerCase().trim();

  // 1. Ưu tiên khớp danh mục DB rõ ràng trước (tránh nhầm "Card màn hình" thành "Màn hình")
  if (catRaw) {
    if (catRaw.includes("gpu") || catRaw.includes("vga") || catRaw.includes("card")) return "GPU";
    if (catRaw.includes("cool") || catRaw.includes("tản")) return "Cooling";
    if (catRaw.includes("monitor") || (catRaw.includes("màn hình") && !catRaw.includes("card"))) return "Monitor";
    if (catRaw.includes("case") || catRaw.includes("vỏ")) return "Case";
    if (catRaw.includes("nguồn") || catRaw.includes("psu")) return "PSU";
    if (catRaw.includes("main") || catRaw.includes("bo mạch")) return "Mainboard";
    if (catRaw.includes("ssd") || catRaw.includes("hdd") || catRaw.includes("ổ cứng") || catRaw.includes("storage")) return "Storage";
    if (catRaw.includes("ram")) return "RAM";
    if (catRaw.includes("cpu") || catRaw.includes("bộ xử lý")) return "CPU";
    if (catRaw.includes("headphone") || catRaw.includes("keyboard") || catRaw.includes("mouse") || catRaw.includes("tai nghe")) return "General";
  }

  // 2. Fallback nhận diện qua tên sản phẩm
  if (
    nameUpper.includes("CARD MÀN HÌNH") ||
    /\b(RTX|GTX)\s*\d{4}/i.test(name) ||
    /\bRX\s*\d{4}/i.test(name)
  ) {
    return "GPU";
  }
  if (
    nameUpper.includes("TẢN NHIỆT") ||
    nameUpper.includes("FAN CPU") ||
    nameUpper.includes("NOCTUA") ||
    nameUpper.includes("AIO") ||
    nameUpper.includes("KRAKEN") ||
    nameUpper.includes("LS720") ||
    nameUpper.includes("COREFROZR")
  ) {
    return "Cooling";
  }
  if (nameUpper.includes("MÀN HÌNH") && !nameUpper.includes("CARD MÀN HÌNH")) {
    return "Monitor";
  }
  if (nameUpper.includes("VỎ CASE")) return "Case";
  if (nameUpper.startsWith("NGUỒN ")) return "PSU";
  if (nameUpper.startsWith("MAINBOARD") || nameUpper.includes("BO MẠCH CHỦ")) return "Mainboard";
  if (nameUpper.includes("Ổ CỨNG") || nameUpper.includes("NVME")) return "Storage";
  if (nameUpper.startsWith("RAM ") || nameUpper.includes("RAM DESKTOP")) return "RAM";
  if (
    nameUpper.startsWith("CPU ") ||
    /\b(CORE\s*I[3579]|CORE\s*ULTRA|RYZEN\s*[3579]|THREADRIPPER)\b/i.test(name)
  ) {
    return "CPU";
  }
  return "General";
}

/* =========================================================================
 * HARDWARE SPEC PARSERS (REAL REGEX + DB ATTRIBUTES)
 * ========================================================================= */

function parseCpuProfile(product) {
  const name = String(product?.name || product?.product_name || "");
  const nameUpper = name.toUpperCase();
  const specs = collectExistingSpecs(product);
  const price = resolveProductPrice(product);

  // 1. Cores & Threads: ưu tiên DB specs → Regex tên sản phẩm (VN & EN) → bảng tra model
  let cores = 0;
  let threads = 0;

  const specCores = extractNumbers(findSpec(specs, ["số nhân", "cores", "cpu cores"]))[0];
  const specThreads = extractNumbers(findSpec(specs, ["số luồng", "threads"]))[0];
  if (specCores) cores = specCores;
  if (specThreads) threads = specThreads;

  if (!cores || !threads) {
    // Match: "6 nhân 12 luồng", "24 Nhân 48 Luồng", "4 Cores, 4 Threads", "6C/12T", "6C 12T"
    const ctMatch =
      name.match(/(\d{1,2})\s*(?:nhân|nhan|cores?|c)\s*[,/|\-&\s]+(\d{1,2})\s*(?:luồng|luong|threads?|t)\b/i) ||
      name.match(/(\d{1,2})C\s*\/\s*(\d{1,2})T/i);
    if (ctMatch) {
      cores = cores || Number(ctMatch[1]);
      threads = threads || Number(ctMatch[2]);
    } else {
      const cOnly = name.match(/(\d{1,2})\s*(?:nhân|nhan|cores?)\b/i);
      const tOnly = name.match(/(\d{1,2})\s*(?:luồng|luong|threads?)\b/i);
      if (cOnly) cores = cores || Number(cOnly[1]);
      if (tOnly) threads = threads || Number(tOnly[1]);
    }
  }

  // Fallback bảng model chính xác nếu tên không ghi nhân/luồng
  if (!cores) {
    if (/7980X/i.test(nameUpper)) { cores = 64; threads = 128; }
    else if (/7970X/i.test(nameUpper)) { cores = 32; threads = 64; }
    else if (/7960X/i.test(nameUpper)) { cores = 24; threads = 48; }
    else if (/14900|13900|285K/i.test(nameUpper)) { cores = 24; threads = /285K/i.test(nameUpper) ? 24 : 32; }
    else if (/14700|265K/i.test(nameUpper)) { cores = 20; threads = /265K/i.test(nameUpper) ? 20 : 28; }
    else if (/13700|12900/i.test(nameUpper)) { cores = 16; threads = 24; }
    else if (/7950|9950|5950/i.test(nameUpper)) { cores = 16; threads = 32; }
    else if (/14600|13600|245K/i.test(nameUpper)) { cores = 14; threads = /245K/i.test(nameUpper) ? 14 : 20; }
    else if (/7900|9900|5900/i.test(nameUpper)) { cores = 12; threads = 24; }
    else if (/12700/i.test(nameUpper)) { cores = 12; threads = 20; }
    else if (/14400|13400|12600/i.test(nameUpper)) { cores = 10; threads = 16; }
    else if (/7700|7800|9700|9800|5700|5800/i.test(nameUpper)) { cores = 8; threads = 16; }
    else if (/12400|12500|11400|10400|7600|7500|9600|5600|5500|3600/i.test(nameUpper)) { cores = 6; threads = 12; }
    else if (/3400G|12100|13100|14100|10100/i.test(nameUpper)) { cores = 4; threads = 8; }
    else if (/3200G|3000G/i.test(nameUpper)) { cores = 4; threads = 4; }
    else if (/RYZEN\s*3|I3-/i.test(nameUpper)) { cores = 4; threads = 8; }
    else if (/RYZEN\s*5|I5-/i.test(nameUpper)) { cores = 6; threads = 12; }
    else if (/RYZEN\s*7|I7-/i.test(nameUpper)) { cores = 8; threads = 16; }
    else if (/RYZEN\s*9|I9-/i.test(nameUpper)) { cores = 16; threads = 32; }
    else { cores = 6; threads = 12; }
  }
  if (!threads) threads = cores * 2;

  // 2. Clock speeds (GHz)
  let baseClock = 0;
  let boostClock = 0;
  const clockRange = name.match(/(\d(?:\.\d+)?)\s*GHz\s*(?:up\s*to|upto|to|-|\/)\s*(\d(?:\.\d+)?)\s*GHz/i);
  if (clockRange) {
    baseClock = Number(clockRange[1]);
    boostClock = Number(clockRange[2]);
  } else {
    const upTo = name.match(/(?:up\s*to|upto|turbo|boost)\s*(\d(?:\.\d+)?)\s*GHz/i);
    if (upTo) boostClock = Number(upTo[1]);
    const allGhz = Array.from(name.matchAll(/(\d(?:\.\d+)?)\s*GHz/gi)).map((m) => Number(m[1]));
    if (allGhz.length >= 2) {
      baseClock = Math.min(...allGhz);
      boostClock = Math.max(...allGhz);
    } else if (allGhz.length === 1 && !boostClock) {
      boostClock = allGhz[0];
    }
  }
  if (!boostClock) {
    if (/14900|13900/i.test(nameUpper)) { baseClock = 3.2; boostClock = 6.0; }
    else if (/7960X|7970X|7980X/i.test(nameUpper)) { baseClock = 4.2; boostClock = 5.3; }
    else if (/9950|9900|7950|7900|14700|285K/i.test(nameUpper)) { baseClock = 4.0; boostClock = 5.6; }
    else if (/14600|13600|7700|9700|265K/i.test(nameUpper)) { baseClock = 3.5; boostClock = 5.3; }
    else if (/7600|9600|14400|13400/i.test(nameUpper)) { baseClock = 3.5; boostClock = 4.8; }
    else if (/5600|12400/i.test(nameUpper)) { baseClock = 2.5; boostClock = 4.4; }
    else if (/3200G/i.test(nameUpper)) { baseClock = 3.6; boostClock = 4.0; }
    else { baseClock = 3.0; boostClock = 4.4; }
  }

  // 3. Cache (MB)
  let cacheMB = 0;
  const cacheSpec = extractNumbers(findSpec(specs, ["cache", "l3"]))[0];
  if (cacheSpec) {
    cacheMB = cacheSpec;
  } else {
    const cacheMatch =
      name.match(/(\d{1,3})\s*MB\s*(?:L3|Smart)?\s*Cache/i) ||
      name.match(/\/\s*(\d{1,3})\s*MB\s*\//i) ||
      name.match(/(\d{1,3})\s*MB\b/i);
    if (cacheMatch) cacheMB = Number(cacheMatch[1]);
  }
  if (!cacheMB) {
    if (/7960X|7970X|7980X/i.test(nameUpper)) cacheMB = 128;
    else if (/X3D/i.test(nameUpper)) cacheMB = 96;
    else if (/7950|9950|7900|9900/i.test(nameUpper)) cacheMB = 64;
    else if (/7600|7700|9600|9700|5600X|5700X|5800X/i.test(nameUpper)) cacheMB = 32;
    else if (/14900|13900|14700|13700/i.test(nameUpper)) cacheMB = 33;
    else if (/14600|13600|14400|13400/i.test(nameUpper)) cacheMB = 20;
    else if (/12400/i.test(nameUpper)) cacheMB = 18;
    else if (/3200G|3400G/i.test(nameUpper)) cacheMB = 6;
    else cacheMB = 16;
  }

  // 4. TDP (W)
  let tdpW = extractNumbers(findSpec(specs, ["tdp", "công suất"]))[0] || 0;
  if (!tdpW) {
    const tdpMatch = name.match(/\b(\d{2,3})\s*W\b/i);
    if (tdpMatch) tdpW = Number(tdpMatch[1]);
  }
  if (!tdpW) {
    if (/THREADRIPPER|7960X|7970X|7980X/i.test(nameUpper)) tdpW = 350;
    else if (/14900K|13900K|14700K|13700K|7950X|9950X/i.test(nameUpper)) tdpW = 170;
    else if (/K\b|KF\b|X\b/i.test(nameUpper) && !/5600X/i.test(nameUpper)) tdpW = 125;
    else tdpW = 65;
  }

  // 5. Socket & RAM
  const socketSpec = findSpec(specs, ["socket"]);
  const socket =
    socketSpec ||
    (nameUpper.includes("STR5") ? "sTR5"
      : nameUpper.includes("1851") || /ULTRA\s*[579]/i.test(nameUpper) ? "LGA1851"
      : nameUpper.includes("AM5") || /\b[789]\d{3}/i.test(nameUpper) ? "AM5"
      : nameUpper.includes("AM4") || /\b[35]\d{3}/i.test(nameUpper) ? "AM4"
      : nameUpper.includes("1200") ? "LGA1200"
      : "LGA1700");

  const ramSpec = findSpec(specs, ["ram type", "ram_type", "memory"]);
  const ramSupport =
    ramSpec ||
    (socket === "AM5" || socket === "LGA1851" || socket === "sTR5"
      ? "DDR5"
      : socket === "LGA1700"
      ? "DDR4 / DDR5"
      : "DDR4");

  const hasIgpu =
    /VEGA|RADEON\s*GRAPHICS|UHD\s*GRAPHICS/i.test(nameUpper) ||
    (/G\b/i.test(nameUpper) && nameUpper.includes("RYZEN")) ||
    (nameUpper.includes("INTEL") && !/\d{4,5}K?F\b/i.test(nameUpper));

  const has3dCache = /X3D/i.test(nameUpper);
  const isHedt = /THREADRIPPER|XEON|EPYC/i.test(nameUpper);

  // 6. Architecture / IPC generation index (2..18)
  let archScore = 9;
  if (has3dCache) archScore = 18;
  else if (/RYZEN\s*[579]\s*9\d{3}|CORE\s*ULTRA\s*[579]\s*2\d{2}/i.test(nameUpper)) archScore = 16;
  else if (/14\d{3}|13\d{3}|RYZEN\s*[579]\s*7\d{3}|79[678]0X/i.test(nameUpper)) archScore = 14;
  else if (/12\d{3}|RYZEN\s*[579]\s*5\d{3}X/i.test(nameUpper)) archScore = 11;
  else if (/RYZEN\s*[57]\s*5\d{3}G?|11\d{3}/i.test(nameUpper)) archScore = 9;
  else if (/10\d{3}|RYZEN\s*[3579]\s*3[6789]00/i.test(nameUpper)) archScore = 6;
  else if (/3200G|3400G|3000G|ATHLON|PENTIUM|CELERON/i.test(nameUpper)) archScore = 2;

  return {
    cores,
    threads,
    baseClock,
    boostClock,
    cacheMB,
    tdpW,
    socket,
    ramSupport,
    hasIgpu,
    has3dCache,
    isHedt,
    archScore,
    price,
  };
}

function parseGpuProfile(product) {
  const name = String(product?.name || product?.product_name || "");
  const nameUpper = name.toUpperCase();
  const specs = collectExistingSpecs(product);
  const price = resolveProductPrice(product);

  // VRAM (GB)
  let vramGB = extractNumbers(findSpec(specs, ["vram", "bộ nhớ"]))[0] || 0;
  if (!vramGB) {
    const vm = name.match(/\b(32|24|20|16|12|10|8|6|4)\s*G(?:B|D)?\b/i);
    if (vm) vramGB = Number(vm[1]);
  }
  if (!vramGB) {
    if (/5090/i.test(nameUpper)) vramGB = 32;
    else if (/4090|7900\s*XTX/i.test(nameUpper)) vramGB = 24;
    else if (/5080|5070\s*TI|4080|4070\s*TI\s*SUPER|7800/i.test(nameUpper)) vramGB = 16;
    else if (/5070|4070|3060\b|7700/i.test(nameUpper)) vramGB = 12;
    else if (/3050.*6G/i.test(nameUpper)) vramGB = 6;
    else vramGB = 8;
  }

  const memType = nameUpper.includes("GDDR7")
    ? "GDDR7"
    : nameUpper.includes("GDDR6X")
    ? "GDDR6X"
    : "GDDR6";

  // Model tier index (35..99)
  let tier = 68;
  if (/5090/i.test(nameUpper)) tier = 99;
  else if (/4090/i.test(nameUpper)) tier = 96;
  else if (/5080/i.test(nameUpper)) tier = 94;
  else if (/5070\s*TI|4080\s*SUPER|4080/i.test(nameUpper)) tier = 91;
  else if (/7900\s*XTX/i.test(nameUpper)) tier = 90;
  else if (/5070|4070\s*TI|7900\s*XT/i.test(nameUpper)) tier = 86;
  else if (/4070\s*SUPER|4070|7800\s*XT/i.test(nameUpper)) tier = 82;
  else if (/5060\s*TI|4060\s*TI|7700\s*XT/i.test(nameUpper)) tier = 77;
  else if (/5060|4060|7600|3070/i.test(nameUpper)) tier = 72;
  else if (/3060|6600|6650/i.test(nameUpper)) tier = 64;
  else if (/3050|1660/i.test(nameUpper)) tier = 50;
  else if (/1650|1050|GT\s*1030|GT\s*730/i.test(nameUpper)) tier = 38;
  else if (price > 35000000) tier = 92;
  else if (price > 18000000) tier = 82;
  else if (price > 9000000) tier = 72;
  else if (price > 0) tier = 58;

  const isOc = /\bOC\b/i.test(nameUpper);
  const isNvidia = /RTX|GTX|GEFORCE/i.test(nameUpper);
  const psuW =
    tier >= 96 ? 1000 : tier >= 90 ? 850 : tier >= 80 ? 750 : tier >= 68 ? 650 : 550;

  return { vramGB, memType, tier, isOc, isNvidia, psuW, price };
}

function parseRamProfile(product) {
  const name = String(product?.name || product?.product_name || "");
  const nameUpper = name.toUpperCase();
  const specs = collectExistingSpecs(product);
  const price = resolveProductPrice(product);

  const isDdr5 =
    nameUpper.includes("DDR5") ||
    findSpec(specs, ["ram type", "chuẩn"]).toUpperCase().includes("DDR5") ||
    /\b(4800|5200|5600|6000|6200|6400|6800|7000|7200|7600|8000)\b/.test(nameUpper);

  // Capacity (GB)
  let capGB = 0;
  const kitMatch = name.match(/(\d)\s*x\s*(\d{1,3})\s*GB/i);
  if (kitMatch) {
    capGB = Number(kitMatch[1]) * Number(kitMatch[2]);
  } else {
    const capMatch = name.match(/\b(128|96|64|48|32|16|8)\s*GB\b/i);
    if (capMatch) capGB = Number(capMatch[1]);
  }
  if (!capGB) capGB = isDdr5 ? 32 : 16;

  // Bus (MHz)
  let busMHz = 0;
  const busMatch =
    name.match(/\b([2-9]\d{3})\s*(?:MHz|MT\/s)\b/i) ||
    name.match(/(?:DDR[45][-\s]*)([2-9]\d{3})\b/i) ||
    name.match(/\b(8000|7600|7200|6800|6400|6200|6000|5600|5200|4800|4000|3600|3200|3000|2666)\b/);
  if (busMatch) busMHz = Number(busMatch[1]);
  if (!busMHz) busMHz = isDdr5 ? 5600 : 3200;

  const clMatch = name.match(/\bCL\s*(\d{2})\b/i);
  const cl = clMatch ? Number(clMatch[1]) : isDdr5 ? (busMHz >= 6000 ? 30 : 36) : 16;
  const hasRgb = /RGB|ARGB|DOMINATOR|TRIDENT/i.test(nameUpper);

  return { isDdr5, capGB, busMHz, cl, hasRgb, price };
}

function parseMainboardProfile(product) {
  const name = String(product?.name || product?.product_name || "");
  const nameUpper = name.toUpperCase();
  const specs = collectExistingSpecs(product);
  const price = resolveProductPrice(product);

  const chipsetMatch = nameUpper.match(/\b(Z890|Z790|Z690|X870E|X870|X670E|X670|B860|B850|B760|B660|B650E|B650|B550|H610|A620|A520)\b/);
  const chipset = chipsetMatch ? chipsetMatch[1] : findSpec(specs, ["chipset"]) || "Standard";

  let chipsetTier = 68;
  if (/^(Z890|X870E|X670E)$/.test(chipset)) chipsetTier = 95;
  else if (/^(Z790|X870|X670|Z690)$/.test(chipset)) chipsetTier = 89;
  else if (/^(B850|B860|B650E|B650)$/.test(chipset)) chipsetTier = 80;
  else if (/^(B760|B660|B550)$/.test(chipset)) chipsetTier = 75;
  else if (/^(H610|A620|A520)$/.test(chipset)) chipsetTier = 58;

  const isDdr5 =
    nameUpper.includes("DDR5") ||
    /\bD5\b/.test(nameUpper) ||
    /^(Z890|X870E|X870|X670E|X670|B850|B860|B650E|B650|A620)$/.test(chipset);
  const hasWifi = /WIFI|WI-FI|AX/i.test(nameUpper);
  const formFactor = nameUpper.includes("E-ATX") || nameUpper.includes("EATX")
    ? "E-ATX"
    : nameUpper.includes("ITX")
    ? "Mini-ITX"
    : /M-PLUS|M-A|M-K|M-P|MICRO|M-ATX|\b[ZBHA]\d{3}M\b/i.test(nameUpper)
    ? "Micro-ATX"
    : "ATX";
  const isPremiumLine = /ROG|STRIX|MAXIMUS|MEG|AORUS\s*MASTER|TAICHI|PROART/i.test(nameUpper);
  const isMidLine = /TUF|MAG|TOMAHAWK|MORTAR|AORUS\s*ELITE|STEEL\s*LEGEND/i.test(nameUpper);

  const socket =
    findSpec(specs, ["socket"]) ||
    (/^(Z890|B860)$/.test(chipset)
      ? "LGA1851"
      : /^(X870E|X870|X670E|X670|B850|B650E|B650|A620)$/.test(chipset)
      ? "AM5"
      : /^(B550|A520)$/.test(chipset)
      ? "AM4"
      : "LGA1700");

  return { chipset, chipsetTier, isDdr5, hasWifi, formFactor, isPremiumLine, isMidLine, socket, price };
}

function parseStorageProfile(product) {
  const name = String(product?.name || product?.product_name || "");
  const nameUpper = name.toUpperCase();
  const catRaw = String(product?.category_name || product?.category?.name || "").toLowerCase();
  const price = resolveProductPrice(product);

  const isHdd = catRaw.includes("hdd") || nameUpper.includes("HDD") || /\b(7200|5400)\s*RPM/i.test(nameUpper);
  const isGen5 = /GEN\s*5|PCIE\s*5/i.test(nameUpper);
  const isNvme = !isHdd && (nameUpper.includes("NVME") || nameUpper.includes("M.2") || nameUpper.includes("PCIE") || isGen5 || /990|980|SN850|SN770|KC3000|P3\s*PLUS|NV2|NV3/i.test(nameUpper));

  // Capacity in GB
  let capGB = 0;
  const tbM = name.match(/(\d+(?:\.\d+)?)\s*TB\b/i);
  if (tbM) capGB = Math.round(Number(tbM[1]) * 1000);
  else {
    const gbM = name.match(/\b(\d{3,4})\s*GB\b/i);
    if (gbM) capGB = Number(gbM[1]);
  }
  if (!capGB) capGB = isHdd ? 2000 : 500;

  let readMBs = 0;
  const speedM = name.match(/\b(\d{3,5})\s*MB\/s/i);
  if (speedM) readMBs = Number(speedM[1]);
  else if (isHdd) readMBs = /7200/i.test(nameUpper) ? 240 : 180;
  else if (isGen5) readMBs = 12000;
  else if (/990\s*PRO|SN850|KC3000|FURY\s*RENEGADE|P44/i.test(nameUpper)) readMBs = 7300;
  else if (/GEN\s*4|PCIE\s*4|SN770|NV3|P3\s*PLUS/i.test(nameUpper)) readMBs = 5000;
  else if (isNvme) readMBs = 3500;
  else readMBs = 550;

  const rpm = /7200/i.test(nameUpper) ? 7200 : /5400/i.test(nameUpper) ? 5400 : 0;

  return { isHdd, isGen5, isNvme, capGB, readMBs, rpm, price };
}

function parseCoolingProfile(product) {
  const name = String(product?.name || product?.product_name || "");
  const nameUpper = name.toUpperCase();
  const specs = collectExistingSpecs(product);
  const price = resolveProductPrice(product);

  const isAio = /AIO|LIQUID|NƯỚC|WATER|KRAKEN|LS720|LS520|LT720|LT520|H150I|H100I|360|280|240/i.test(nameUpper);
  const radSize = nameUpper.includes("420") ? 420 : nameUpper.includes("360") ? 360 : nameUpper.includes("280") ? 280 : nameUpper.includes("240") ? 240 : isAio ? 240 : 120;
  const isDualTower = !isAio && /NH-D15|D15|AK620|A620|PA120|PS120|ASSASSIN|DUAL/i.test(nameUpper);

  let tdpW = extractNumbers(findSpec(specs, ["tdp"]))[0] || 0;
  if (!tdpW) {
    if (radSize >= 360) tdpW = 300;
    else if (radSize >= 280) tdpW = 280;
    else if (isAio) tdpW = 250;
    else if (isDualTower) tdpW = 260;
    else if (price >= 800000) tdpW = 220;
    else tdpW = 180;
  }

  const noiseDba = /NOCTUA/i.test(nameUpper) ? 24 : isDualTower ? 26 : radSize >= 360 ? 29 : 28;
  return { isAio, radSize, isDualTower, tdpW, noiseDba, price };
}

function parsePsuProfile(product) {
  const name = String(product?.name || product?.product_name || "");
  const nameUpper = name.toUpperCase();
  const specs = collectExistingSpecs(product);
  const price = resolveProductPrice(product);

  let watt = extractNumbers(findSpec(specs, ["công suất", "watt"]))[0] || 0;
  if (!watt) {
    const wm = name.match(/\b(\d{3,4})\s*W\b/i);
    if (wm) watt = Number(wm[1]);
  }
  if (!watt) watt = price > 3500000 ? 850 : price > 2000000 ? 750 : 650;

  const cert = nameUpper.includes("TITANIUM")
    ? "80 Plus Titanium"
    : nameUpper.includes("PLATINUM")
    ? "80 Plus Platinum"
    : nameUpper.includes("GOLD")
    ? "80 Plus Gold"
    : nameUpper.includes("SILVER")
    ? "80 Plus Silver"
    : nameUpper.includes("BRONZE")
    ? "80 Plus Bronze"
    : "80 Plus Standard";

  const certScore = cert.includes("Titanium") ? 99 : cert.includes("Platinum") ? 95 : cert.includes("Gold") ? 90 : cert.includes("Silver") ? 84 : cert.includes("Bronze") ? 78 : 70;
  const isFullModular = /FULL\s*MODULAR|MODULAR/i.test(nameUpper);
  const isAtx3 = /ATX\s*3|PCIE\s*5|12VHPWR/i.test(nameUpper);

  return { watt, cert, certScore, isFullModular, isAtx3, price };
}

function parseCaseProfile(product) {
  const name = String(product?.name || product?.product_name || "");
  const nameUpper = name.toUpperCase();
  const price = resolveProductPrice(product);

  const fanMatch = name.match(/(\d+)\s*fan/i);
  const fanCount = fanMatch ? Number(fanMatch[1]) : (/RGB|ARGB|X3/i.test(nameUpper) ? 3 : 1);
  const supportsEatx = /E-?ATX|FULL\s*TOWER/i.test(nameUpper);
  const supportsBtf = /\bBTF\b|\bPZ\b/i.test(nameUpper);
  const hasMesh = /MESH|AIRFLOW|FLOW|GT302/i.test(nameUpper);

  return { fanCount, supportsEatx, supportsBtf, hasMesh, price };
}

function parseMonitorProfile(product) {
  const name = String(product?.name || product?.product_name || "");
  const nameUpper = name.toUpperCase();
  const price = resolveProductPrice(product);

  const sizeMatch = name.match(/(\d{2}(?:\.\d)?)\s*(?:inch|icnh|")/i);
  const sizeInch = sizeMatch ? Number(sizeMatch[1]) : 27;

  const hzMatch = name.match(/(\d{2,3})\s*Hz/i);
  const hz = hzMatch ? Number(hzMatch[1]) : 144;

  const msMatch = name.match(/(\d+(?:\.\d+)?)\s*ms/i);
  const responseMs = msMatch ? Number(msMatch[1]) : 1;

  const resolution = /4K|UHD|3840/i.test(nameUpper)
    ? "4K UHD"
    : /QHD|2K|2560|1440/i.test(nameUpper)
    ? "2K QHD"
    : "Full HD (1080p)";

  const panel = /QD-?OLED/i.test(nameUpper)
    ? "QD-OLED"
    : /OLED/i.test(nameUpper)
    ? "OLED"
    : /FAST\s*IPS|NANO\s*IPS|IPS/i.test(nameUpper)
    ? "IPS"
    : /VA/i.test(nameUpper)
    ? "VA"
    : "IPS";

  return { sizeInch, hz, responseMs, resolution, panel, price };
}

/* =========================================================================
 * PUBLIC EXPORTS
 * ========================================================================= */

/**
 * Lấy định nghĩa 4 Tiêu Chí AI Scorecard và Công thức tính minh bạch cho từng loại linh kiện
 */
export function getCategoryMetricDefinitions(categoryName = "") {
  const cat = String(categoryName).toLowerCase();

  if (cat.includes("cool") || cat.includes("tản")) {
    return {
      title: "So sánh Tản Nhiệt chuyên sâu",
      subtitle: "Đánh giá dựa trên công suất giải nhiệt TDP (W), độ êm dBA, kích thước Radiator/tháp và tương thích Socket.",
      metrics: [
        { key: "gaming", label: "❄️ Hiệu quả Giải nhiệt (TDP W)", tone: "#3b82f6", formula: "Đo bằng công suất TDP giải nhiệt tối đa (180W – 300W+)" },
        { key: "multitasking", label: "🤫 Độ êm ái khi vận hành (dBA)", tone: "#10b981", formula: "Đo bằng độ ồn quạt tiêu chuẩn (24dBA – 32dBA)" },
        { key: "rendering", label: "🌀 Diện tích Tản & Lưu lượng Gió", tone: "#8b5cf6", formula: "Đo bằng chuẩn Radiator AIO (240/360mm) hoặc tháp đôi Dual-Tower" },
        { key: "efficiency", label: "🛠️ Tương thích Socket & Giá trị", tone: "#f59e0b", formula: "Đo bằng hỗ trợ đa socket (LGA1700/AM5/AM4) & hiệu quả đầu tư" }
      ]
    };
  }

  if (cat.includes("monitor") || cat.includes("màn hình")) {
    return {
      title: "So sánh Màn Hình chuyên sâu",
      subtitle: "Đánh giá dựa trên tần số quét (Hz), độ phân giải (FHD/QHD/4K), tấm nền (OLED/IPS) và tốc độ phản hồi (ms).",
      metrics: [
        { key: "gaming", label: "⚡ Tần số quét & Phản hồi (Hz / ms)", tone: "#3b82f6", formula: "Đo bằng tần số quét thực tế (Hz) & thời gian đáp ứng (ms)" },
        { key: "multitasking", label: "🖼️ Độ sắc nét & Độ phân giải", tone: "#10b981", formula: "Đo bằng chuẩn phân giải 4K / 2K QHD / Full HD & kích thước inch" },
        { key: "rendering", label: "🎨 Chất lượng Tấm nền & Màu sắc", tone: "#8b5cf6", formula: "Đo bằng công nghệ tấm nền QD-OLED / OLED / IPS chuyên đồ họa" },
        { key: "efficiency", label: "💎 Độ hoàn thiện & Hiệu năng/Giá", tone: "#f59e0b", formula: "Đo bằng cân bằng cấu hình hiển thị trên mức chi phí đầu tư" }
      ]
    };
  }

  if (cat.includes("case") || cat.includes("vỏ")) {
    return {
      title: "So sánh Vỏ Máy Tính chuyên sâu",
      subtitle: "Đánh giá dựa trên khả năng thông thoáng Airflow, không gian lắp VGA/Mainboard eATX và số quạt tích hợp.",
      metrics: [
        { key: "gaming", label: "🌬️ Khả năng Thông thoáng (Airflow)", tone: "#3b82f6", formula: "Đo bằng thiết kế Mesh thoáng khí & số quạt đi kèm sẵn" },
        { key: "multitasking", label: "📐 Không gian Lắp ráp (Clearance)", tone: "#10b981", formula: "Đo bằng hỗ trợ Mainboard eATX/Full Tower & chiều dài VGA/AIO 360" },
        { key: "rendering", label: "💎 Chất liệu SPCC & Kính Cường lực", tone: "#8b5cf6", formula: "Đo bằng phân khúc khung vỏ, hỗ trợ BTF/giấu dây & kính cường lực" },
        { key: "efficiency", label: "🔌 Cổng Front I/O & Quản lý Dây", tone: "#f59e0b", formula: "Đo bằng tính thực dụng lắp đặt & hiệu quả trên tầm giá" }
      ]
    };
  }

  if (cat.includes("ram")) {
    return {
      title: "So sánh Bộ Nhớ RAM chuyên sâu",
      subtitle: "Đánh giá dựa trên chuẩn DDR5/DDR4, tốc độ Bus (MHz), độ trễ Latency (CL) và dung lượng đa nhiệm (GB).",
      metrics: [
        { key: "gaming", label: "🚀 Băng thông & Tốc độ Bus (MHz)", tone: "#3b82f6", formula: "Đo bằng chuẩn DDR & tốc độ Bus thực tế (3200MHz – 7200MHz+)" },
        { key: "multitasking", label: "⚡ Độ phản hồi Latency (CL)", tone: "#10b981", formula: "Đo bằng độ trễ thực tế (True Latency = CL / Bus)" },
        { key: "rendering", label: "🗂️ Dung lượng & Đa nhiệm (GB)", tone: "#8b5cf6", formula: "Đo bằng tổng dung lượng 8GB, 16GB, 32GB hoặc 64GB Kit" },
        { key: "efficiency", label: "❄️ Tản nhiệt Nhôm & XMP 3.0/EXPO", tone: "#f59e0b", formula: "Đo bằng giáp tản nhiệt, hỗ trợ ép xung & mức tiêu thụ điện" }
      ]
    };
  }

  if (cat.includes("gpu") || cat.includes("vga") || cat.includes("card")) {
    return {
      title: "So sánh Card Màn Hình (GPU) chuyên sâu",
      subtitle: "Đánh giá dựa trên phân khúc kiến trúc GPU, dung lượng VRAM GDDR7/GDDR6X, Ray Tracing/DLSS và hiệu quả năng lượng.",
      metrics: [
        { key: "gaming", label: "🎮 Hiệu năng Gaming FPS (1080p/2K/4K)", tone: "#3b82f6", formula: "Đo bằng phân khúc chip GPU (RTX 50/40/30, RX 7000) & xung OC" },
        { key: "multitasking", label: "🧠 Dung lượng & Chuẩn VRAM", tone: "#10b981", formula: "Đo bằng dung lượng VRAM (6GB – 32GB) & băng thông GDDR7/6X/6" },
        { key: "rendering", label: "🎨 Ray Tracing & Nhân AI (Tensor/DLSS)", tone: "#8b5cf6", formula: "Đo bằng sức mạnh dò tia, dựng phim 3D & suy luận AI cục bộ" },
        { key: "efficiency", label: "❄️ Tản nhiệt & Hiệu quả Nguồn PSU", tone: "#f59e0b", formula: "Đo bằng mức công suất yêu cầu & hiệu năng trên mỗi Watt điện" }
      ]
    };
  }

  if (cat.includes("main") || cat.includes("bo mạch")) {
    return {
      title: "So sánh Bo Mạch Chủ (Mainboard) chuyên sâu",
      subtitle: "Đánh giá dựa trên phân khúc Chipset (Z890/Z790/B760/B650), hỗ trợ DDR5, kết nối Wi-Fi và không gian mở rộng.",
      metrics: [
        { key: "gaming", label: "⚡ Cấp điện VRM & Phân khúc Chipset", tone: "#3b82f6", formula: "Đo bằng dòng Chipset (Z890/X870 > B760/B650 > H610) & dòng ROG/TUF" },
        { key: "multitasking", label: "🔌 Khe cắm Mở rộng RAM & PCIe/M.2", tone: "#10b981", formula: "Đo bằng chuẩn Form Factor (ATX/M-ATX) & hỗ trợ DDR5 tốc độ cao" },
        { key: "rendering", label: "📡 Kết nối Mạng Wi-Fi & LAN 2.5G", tone: "#8b5cf6", formula: "Đo bằng tích hợp Wi-Fi 6E/7 không dây & băng thông truyền tải" },
        { key: "efficiency", label: "🎨 Heatsink VRM & Tối ưu Đầu tư", tone: "#f59e0b", formula: "Đo bằng chất lượng tản nhiệt VRM và hiệu quả trên tầm giá" }
      ]
    };
  }

  if (cat.includes("ssd") || cat.includes("hdd") || cat.includes("ổ cứng") || cat.includes("storage")) {
    return {
      title: "So sánh Ổ Cứng Lưu Trữ chuyên sâu",
      subtitle: "Đánh giá dựa trên tốc độ đọc/ghi (MB/s), chuẩn giao tiếp NVMe Gen5/Gen4/SATA, dung lượng (GB/TB) và độ bền.",
      metrics: [
        { key: "gaming", label: "⚡ Tốc độ Đọc / Ghi (MB/s)", tone: "#3b82f6", formula: "Đo bằng tốc độ truyền tải tuần tự (HDD 240MB/s – NVMe 7450MB/s+)" },
        { key: "multitasking", label: "⏳ Độ mượt Nạp Game & Ứng dụng", tone: "#10b981", formula: "Đo bằng chuẩn giao tiếp PCIe NVMe Gen4/5 vs SATA/HDD" },
        { key: "rendering", label: "🗂️ Dung lượng Lưu trữ (GB / TB)", tone: "#8b5cf6", formula: "Đo bằng dung lượng thực tế 500GB, 1TB, 2TB, 4TB, 8TB" },
        { key: "efficiency", label: "🛡️ Độ bền & Ổn định vận hành", tone: "#f59e0b", formula: "Đo bằng độ bền TBW / tốc độ vòng quay và độ ổn định nhiệt" }
      ]
    };
  }

  if (cat.includes("nguồn") || cat.includes("psu")) {
    return {
      title: "So sánh Bộ Nguồn (PSU) chuyên sâu",
      subtitle: "Đánh giá dựa trên công suất thực (W), chuẩn hiệu suất 80 Plus, chuẩn ATX 3.0/PCIe 5.0 và thiết kế dây Modular.",
      metrics: [
        { key: "gaming", label: "🔌 Công suất Thực (Wattage W)", tone: "#3b82f6", formula: "Đo bằng công suất liên tục 550W, 650W, 750W, 850W, 1000W+" },
        { key: "multitasking", label: "⚡ Hiệu suất 80 Plus", tone: "#10b981", formula: "Đo bằng chứng nhận Titanium / Platinum / Gold / Bronze" },
        { key: "rendering", label: "🛡️ Chuẩn ATX 3.0 & Bảo vệ Mạch", tone: "#8b5cf6", formula: "Đo bằng chuẩn cấp nguồn VGA thế hệ mới & bảo vệ OVP/OCP/SCP" },
        { key: "efficiency", label: "🔌 Kiểu Dây Cáp & Tiện lợi Lắp ráp", tone: "#f59e0b", formula: "Đo bằng thiết kế Full Modular dây rời & gọn gàng đi dây" }
      ]
    };
  }

  if (cat.includes("general")) {
    return {
      title: "So sánh Thiết bị & Phụ kiện chuyên sâu",
      subtitle: "Đánh giá dựa trên tính năng nổi bật, kết nối, độ hoàn thiện và tỷ lệ hiệu năng/giá.",
      metrics: [
        { key: "gaming", label: "⚡ Hiệu năng & Tốc độ phản hồi", tone: "#3b82f6", formula: "Đo bằng phân khúc dòng sản phẩm & công nghệ chuyên game/chuyên dụng" },
        { key: "multitasking", label: "🔌 Tính năng & Kết nối mở rộng", tone: "#10b981", formula: "Đo bằng chuẩn kết nối không dây, ANC, tùy biến & đa thiết bị" },
        { key: "rendering", label: "💎 Chất lượng Hoàn thiện", tone: "#8b5cf6", formula: "Đo bằng vật liệu cao cấp & độ bền thiết kế thương hiệu" },
        { key: "efficiency", label: "🏷️ Giá trị Đầu tư (Perf/Price)", tone: "#f59e0b", formula: "Đo bằng mức cân bằng giữa tính năng và chi phí sở hữu" }
      ]
    };
  }

  // CPU Default
  return {
    title: "So sánh CPU chuyên sâu",
    subtitle: "Đánh giá dựa trên số nhân/luồng, xung nhịp Single/Multi-core, L3 Cache, kiến trúc thế hệ và công suất TDP.",
    metrics: [
      { key: "gaming", label: "🎮 Hiệu năng Single-core Gaming", tone: "#3b82f6", formula: "Đo bằng Xung nhịp Boost max, kiến trúc IPC & dung lượng L3 Cache" },
      { key: "multitasking", label: "🖥️ Đa nhiệm & Xử lý (Nhân/Luồng)", tone: "#10b981", formula: "Đo bằng số lượng nhân thực & luồng xử lý đồng thời" },
      { key: "rendering", label: "🎬 Render & Benchmark Đồ họa", tone: "#8b5cf6", formula: "Đo bằng sức mạnh đa nhân (Threads × IPC × Boost) tương đương Cinebench" },
      { key: "efficiency", label: "⚡ Tiết kiệm Điện & Mát mẻ TDP", tone: "#f59e0b", formula: "Đo bằng chỉ số Hiệu năng/Watt tiêu thụ điện TDP thực tế" }
    ]
  };
}

/**
 * Bóc tách thông số kỹ thuật chuẩn hóa cho từng danh mục (ưu tiên thông số thực từ DB & Regex tên sản phẩm)
 */
export function extractSmartSpecs(product) {
  if (!product) return {};

  const existingSpecs = collectExistingSpecs(product);
  const category = detectCategory(product);
  const nameUpper = String(product.name || product.product_name || "").toUpperCase();

  if (category === "Cooling") {
    const p = parseCoolingProfile(product);
    return {
      category: "Cooling",
      "Loại tản nhiệt": findSpec(existingSpecs, ["loại tản"]) || (p.isAio ? "Tản Nhiệt Nước AIO" : p.isDualTower ? "Tản Nhiệt Khí Tháp Đôi" : "Tản Nhiệt Khí"),
      "Kích thước Radiator/Quạt": findSpec(existingSpecs, ["radiator", "kích thước"]) || (p.isAio ? `${p.radSize}mm AIO` : p.isDualTower ? "Tháp đôi 120/140mm" : "Tháp đơn 120mm"),
      "TDP Giải nhiệt tối đa": findSpec(existingSpecs, ["tdp"]) || `${p.tdpW}W TDP`,
      "Socket hỗ trợ": findSpec(existingSpecs, ["socket"]) || "LGA1700, AM5, AM4, LGA1200",
      "Độ ồn quạt": findSpec(existingSpecs, ["độ ồn", "noise"]) || `~${p.noiseDba} dBA`,
      "Đèn LED": nameUpper.includes("RGB") || nameUpper.includes("ARGB") ? "ARGB 16.8 triệu màu" : "Đơn sắc / Không LED"
    };
  }

  if (category === "CPU") {
    const p = parseCpuProfile(product);
    const clockStr = p.baseClock
      ? `${p.baseClock} GHz / Up to ${p.boostClock} GHz`
      : `Up to ${p.boostClock} GHz`;
    return {
      category: "CPU",
      "Số nhân / Số luồng": `${p.cores} nhân / ${p.threads} luồng`,
      "Xung nhịp Base / Boost": findSpec(existingSpecs, ["xung nhịp", "clock"]) || clockStr,
      "Bộ nhớ Cache": findSpec(existingSpecs, ["cache"]) || `${p.cacheMB} MB Cache`,
      "Socket hỗ trợ": p.socket,
      "TDP Tiêu thụ": `${p.tdpW}W`,
      "Chuẩn RAM hỗ trợ": p.ramSupport,
      "Đồ họa tích hợp (iGPU)": p.hasIgpu ? "Có iGPU tích hợp" : "Không (Cần VGA rời)"
    };
  }

  if (category === "RAM") {
    const p = parseRamProfile(product);
    return {
      category: "RAM",
      "Dung lượng RAM": findSpec(existingSpecs, ["dung lượng", "capacity"]) || `${p.capGB}GB`,
      "Chuẩn RAM": p.isDdr5 ? "DDR5" : "DDR4",
      "Tốc độ Bus": findSpec(existingSpecs, ["bus", "tốc độ"]) || `${p.busMHz}MHz`,
      "Độ trễ (Latency)": `CL${p.cl}`,
      "Tản nhiệt / LED": p.hasRgb ? "Tản nhôm cao cấp + RGB" : "Tản nhiệt nhôm tiêu chuẩn",
      "Hỗ trợ XMP / EXPO": p.isDdr5 ? "Intel XMP 3.0 & AMD EXPO" : "Intel XMP 2.0"
    };
  }

  if (category === "GPU") {
    const p = parseGpuProfile(product);
    return {
      category: "GPU",
      "Dung lượng VRAM": `${p.vramGB}GB ${p.memType}`,
      "Nguồn đề xuất (PSU)": findSpec(existingSpecs, ["nguồn", "psu"]) || `${p.psuW}W`,
      "Phiên bản xung nhịp": p.isOc ? "OC Edition (Ép xung sẵn)" : "Standard Edition",
      "Công nghệ hỗ trợ": p.isNvidia ? "Ray Tracing, DLSS Frame Generation" : "Ray Tracing, AMD FSR",
      "Chuẩn giao tiếp": p.tier >= 86 ? "PCIe 5.0 / 4.0 x16" : "PCIe 4.0 x16"
    };
  }

  if (category === "Mainboard") {
    const p = parseMainboardProfile(product);
    return {
      category: "Mainboard",
      "Chipset Bo mạch": p.chipset,
      "Socket tương thích": p.socket,
      "Chuẩn RAM hỗ trợ": p.isDdr5 ? "DDR5 Dual Channel" : "DDR4 Dual Channel",
      "Kích thước Form Factor": p.formFactor,
      "Kết nối mạng": p.hasWifi ? "Wi-Fi 6E/7 + LAN 2.5Gbps" : "LAN 2.5Gbps"
    };
  }

  if (category === "Storage") {
    const p = parseStorageProfile(product);
    return {
      category: "Storage",
      "Dung lượng ổ cứng": p.capGB >= 1000 ? `${p.capGB / 1000}TB (${p.capGB}GB)` : `${p.capGB}GB`,
      "Chuẩn giao tiếp": p.isHdd ? "SATA III 3.5 inch (HDD)" : p.isGen5 ? "M.2 NVMe PCIe Gen 5" : p.isNvme ? "M.2 NVMe PCIe Gen 4" : "SATA III 2.5 inch (SSD)",
      "Tốc độ Đọc / Ghi": p.isHdd ? `~${p.readMBs} MB/s (${p.rpm || 7200} RPM)` : `~${p.readMBs} MB/s Read`,
      "Độ bền TBW": p.isHdd ? "Chuyên lưu trữ dung lượng lớn" : `${Math.round(p.capGB * 0.6)} TBW`
    };
  }

  if (category === "PSU") {
    const p = parsePsuProfile(product);
    return {
      category: "PSU",
      "Công suất thực": `${p.watt}W`,
      "Chứng nhận hiệu suất": p.cert,
      "Kiểu dây cáp": p.isFullModular ? "Full Modular (Dây rời 100%)" : "Dây liền bọc lưới",
      "Chuẩn nguồn": p.isAtx3 ? "ATX 3.0/3.1 · PCIe 5.0 (12VHPWR)" : "ATX Standard",
      "Bảo vệ hệ thống": "OVP, OPP, SCP, UVP, OTP"
    };
  }

  if (category === "Case") {
    const p = parseCaseProfile(product);
    return {
      category: "Case",
      "Hỗ trợ Mainboard": p.supportsEatx ? "E-ATX, ATX, Micro-ATX, Mini-ITX" : "ATX, Micro-ATX, Mini-ITX",
      "Quạt đi kèm": `${p.fanCount} quạt tích hợp`,
      "Thiết kế khí động": p.hasMesh ? "Mặt lưới Mesh tối ưu Airflow" : "Kính cường lực trưng bày",
      "Hỗ trợ giấu dây BTF": p.supportsBtf ? "Có (BTF / Project Zero)" : "Tiêu chuẩn"
    };
  }

  if (category === "Monitor") {
    const p = parseMonitorProfile(product);
    return {
      category: "Monitor",
      "Kích thước màn hình": `${p.sizeInch} inch`,
      "Độ phân giải": p.resolution,
      "Tấm nền": p.panel,
      "Tần số quét": `${p.hz} Hz`,
      "Tốc độ phản hồi": `${p.responseMs} ms`
    };
  }

  return {
    category: "General",
    "Thương hiệu": product.brand_name || product.brand?.name || "Chính hãng",
    "Bảo hành chính hãng": `${product.warranty_months || 24} Tháng`,
    "Tình trạng": "Mới 100% Fullbox"
  };
}

/**
 * Tính điểm AI Scorecard (0-100) dựa hoàn toàn trên thông số phần cứng thực tế
 */
export function calculateCategoryAiScores(product, categoryName = "") {
  const category = detectCategory(product, categoryName);
  const price = resolveProductPrice(product);

  let gaming = 75;
  let multitasking = 75;
  let rendering = 75;
  let efficiency = 80;

  if (category === "CPU") {
    const p = parseCpuProfile(product);
    // 1. Single-core Gaming: Boost clock + IPC arch + L3 Cache + X3D bonus
    const gamingRaw =
      30 +
      p.archScore * 1.45 +
      Math.max(0, p.boostClock - 3.2) * 14 +
      Math.min(Math.sqrt(p.cacheMB) * 3.2, 16) +
      (p.cores >= 6 ? 4 : 0) +
      (p.has3dCache ? 8 : 0);
    gaming = clamp(p.isHedt ? Math.min(gamingRaw, 92) : gamingRaw, 38, 99);

    // 2. Multitasking: logarithmic scaling on cores & threads + IPC + clock
    const mtPower = p.cores * 1.15 + p.threads * 0.85;
    multitasking = clamp(
      10 + Math.log2(Math.max(mtPower, 2)) * 12.5 + p.archScore * 1.1 + Math.max(0, p.boostClock - 3.4) * 3.5,
      36,
      99
    );

    // 3. Rendering: multi-core throughput (Threads × IPC × Boost + Cache)
    const renderThroughput = p.threads * (0.75 + p.archScore * 0.032) * (p.boostClock / 4.0);
    rendering = clamp(
      10 + Math.log2(Math.max(renderThroughput, 1.5)) * 14.5 + Math.min(p.cacheMB * 0.22, 10),
      36,
      99
    );

    // 4. Efficiency (Performance / Watt based on real TDP)
    const perfAvg = (gaming + multitasking + rendering) / 3;
    const tdpPenalty =
      p.tdpW <= 65 ? 0 : p.tdpW <= 105 ? (p.tdpW - 65) * 0.25 : 10 + (p.tdpW - 105) * 0.16;
    efficiency = clamp(52 + perfAvg * 0.52 - tdpPenalty, 42, 97);
  } else if (category === "GPU") {
    const p = parseGpuProfile(product);
    gaming = clamp(p.tier + (p.isOc ? 2 : 0), 38, 99);
    const vramScore =
      p.vramGB >= 32 ? 99 : p.vramGB >= 24 ? 95 : p.vramGB >= 16 ? 88 : p.vramGB >= 12 ? 78 : p.vramGB >= 8 ? 66 : p.vramGB >= 6 ? 52 : 42;
    multitasking = clamp(vramScore + (p.memType === "GDDR7" ? 4 : p.memType === "GDDR6X" ? 2 : 0), 40, 99);
    rendering = clamp(p.tier + (p.isNvidia ? 3 : -2) + (p.vramGB >= 16 ? 3 : 0), 36, 99);
    efficiency = clamp(104 - (p.psuW - 500) * 0.055 + (p.memType === "GDDR7" ? 4 : 0), 58, 96);
  } else if (category === "RAM") {
    const p = parseRamProfile(product);
    gaming = clamp((p.isDdr5 ? 58 : 44) + (p.busMHz - 2600) * 0.0082, 48, 99);
    const trueLatencyNs = (p.cl * 2000) / Math.max(p.busMHz, 1);
    multitasking = clamp(118 - trueLatencyNs * 2.2, 52, 98);
    rendering = clamp(p.capGB >= 64 ? 98 : p.capGB >= 32 ? 90 : p.capGB >= 16 ? 76 : 56, 48, 99);
    efficiency = clamp((p.isDdr5 ? 88 : 80) + (p.hasRgb ? 6 : 2), 68, 97);
  } else if (category === "Mainboard") {
    const p = parseMainboardProfile(product);
    gaming = clamp(p.chipsetTier + (p.isPremiumLine ? 4 : p.isMidLine ? 2 : 0), 54, 99);
    multitasking = clamp(
      62 + (p.isDdr5 ? 16 : 6) + (p.formFactor === "E-ATX" ? 14 : p.formFactor === "ATX" ? 11 : 6),
      54,
      98
    );
    rendering = clamp(66 + (p.hasWifi ? 22 : 6) + (p.isPremiumLine ? 8 : 2), 60, 98);
    efficiency = clamp(74 + (p.isMidLine ? 12 : p.isPremiumLine ? 8 : 6) + (price > 0 && price < 6000000 ? 6 : 0), 65, 96);
  } else if (category === "Storage") {
    const p = parseStorageProfile(product);
    gaming = clamp(p.isHdd ? 38 + (p.rpm === 7200 ? 8 : 0) : 52 + Math.min(p.readMBs / 160, 47), 38, 99);
    multitasking = clamp(p.isHdd ? 42 : p.isGen5 ? 99 : p.isNvme ? 82 + Math.min(p.readMBs / 500, 15) : 64, 40, 99);
    rendering = clamp(p.capGB >= 8000 ? 99 : p.capGB >= 4000 ? 95 : p.capGB >= 2000 ? 90 : p.capGB >= 1000 ? 80 : p.capGB >= 480 ? 68 : 54, 48, 99);
    efficiency = clamp(p.isHdd ? 76 : p.isNvme ? 88 : 84, 65, 96);
  } else if (category === "Cooling") {
    const p = parseCoolingProfile(product);
    gaming = clamp(50 + (p.tdpW - 140) * 0.28, 56, 99);
    multitasking = clamp(122 - p.noiseDba * 1.25, 68, 97);
    rendering = clamp(p.isAio ? 74 + (p.radSize / 360) * 24 : p.isDualTower ? 88 : 68, 58, 99);
    efficiency = clamp(p.price > 0 && p.price < 1000000 ? 92 : p.isDualTower ? 94 : 86, 72, 96);
  } else if (category === "PSU") {
    const p = parsePsuProfile(product);
    gaming = clamp(48 + Math.min((p.watt - 400) * 0.082, 51), 52, 99);
    multitasking = p.certScore;
    rendering = clamp(76 + (p.isAtx3 ? 16 : 4) + (p.watt >= 750 ? 5 : 0), 70, 98);
    efficiency = clamp(70 + (p.isFullModular ? 22 : 8) + (p.isAtx3 ? 5 : 0), 68, 98);
  } else if (category === "Case") {
    const p = parseCaseProfile(product);
    gaming = clamp(62 + (p.hasMesh ? 16 : 6) + Math.min(p.fanCount * 4.5, 18), 58, 98);
    multitasking = clamp(72 + (p.supportsEatx ? 20 : 8) + (p.supportsBtf ? 6 : 0), 68, 99);
    rendering = clamp(68 + (p.price >= 4000000 ? 22 : p.price >= 2000000 ? 14 : 6) + (p.supportsBtf ? 6 : 0), 64, 98);
    efficiency = clamp(74 + (p.fanCount >= 3 ? 12 : 4) + (p.price > 0 && p.price < 2500000 ? 8 : 4), 68, 96);
  } else if (category === "Monitor") {
    const p = parseMonitorProfile(product);
    gaming = clamp(54 + Math.min(p.hz * 0.16, 36) + (p.responseMs <= 0.1 ? 9 : p.responseMs <= 1 ? 5 : 0), 54, 99);
    multitasking = clamp(
      (p.resolution.includes("4K") ? 94 : p.resolution.includes("2K") ? 84 : 68) + (p.sizeInch >= 27 ? 4 : 0),
      62,
      99
    );
    rendering = clamp(
      p.panel === "QD-OLED" ? 99 : p.panel === "OLED" ? 96 : p.panel === "IPS" ? 84 : 74,
      68,
      99
    );
    efficiency = clamp(78 + (p.price > 0 && p.price <= 6000000 ? 12 : 6), 70, 96);
  } else {
    // General peripherals (Headphone, Keyboard, Mouse) differentiated by features + price tier
    const nameUpper = String(product?.name || product?.product_name || "").toUpperCase();
    const isWireless = /WIRELESS|KHÔNG DÂY|LIGHTSPEED|BLUETOOTH|AIRPODS/i.test(nameUpper);
    const isPro = /PRO|EXTREME|ANC|SUPERSTRIKE|AZOTH/i.test(nameUpper);
    const priceBoost = price > 6000000 ? 16 : price > 3000000 ? 10 : price > 1500000 ? 5 : 0;
    gaming = clamp(68 + (isPro ? 12 : 4) + priceBoost, 60, 98);
    multitasking = clamp(66 + (isWireless ? 14 : 4) + (isPro ? 8 : 2), 60, 96);
    rendering = clamp(66 + (isPro ? 10 : 4) + priceBoost, 62, 98);
    efficiency = clamp(88 - Math.round(priceBoost * 0.4) + (isWireless ? 4 : 0), 70, 95);
  }

  return {
    gaming,
    multitasking,
    rendering,
    efficiency,
    overall: Math.round((gaming + multitasking + rendering + efficiency) / 4)
  };
}

/**
 * Đề xuất nhóm người dùng phù hợp dựa theo thông số thực tế từng sản phẩm
 */
export function getRecommendedAudience(product, scores = {}, categoryName = "") {
  const category = detectCategory(product, categoryName);
  const overall = Number(scores.overall || 0);

  if (category === "CPU") {
    const p = parseCpuProfile(product);
    if (p.isHedt || p.cores >= 20) return "Workstation · Render 3D & AI chuyên sâu";
    if (overall >= 88) return "Gaming 2K/4K Max · Stream & Render nặng";
    if (overall >= 72) return "Gaming 1080p–2K · Đa nhiệm mượt mà";
    if (p.hasIgpu) return "Văn phòng · Học tập · eSports nhẹ (có iGPU)";
    return "Văn phòng · Gaming phổ thông tiết kiệm";
  }
  if (category === "GPU") {
    if (overall >= 90) return "Gaming 4K Ultra · Dựng phim 3D & AI cục bộ";
    if (overall >= 78) return "Gaming 2K 144Hz+ · Stream & Đồ họa";
    if (overall >= 64) return "Gaming 1080p High · Thiết kế 2D/Video";
    return "Gaming eSports 1080p · Nâng cấp tiết kiệm";
  }
  if (overall >= 90) return "Người dùng chuyên nghiệp · Cấu hình cao cấp";
  if (overall >= 75) return "Gaming & Đa nhiệm tầm trung";
  if (overall >= 58) return "Văn phòng · Học tập · Giải trí cơ bản";
  return "Cấu hình tiết kiệm · Nhu cầu cơ bản";
}

/**
 * Thuật toán so sánh con số vượt trội TƯƠNG ĐỐI giữa các sản phẩm (Version 4)
 * Chỉ sản phẩm có GIÁ TRỊ TỐT HƠN mới được highlight + badge "Vượt trội".
 */
export function inspectSuperiorSpecs(products = []) {
  if (!Array.isArray(products) || products.length < 2) return {};

  const results = {};
  products.forEach((p) => {
    const pId = p.product_id || p.id;
    results[pId] = { isCheapest: false, badges: [], superiorKeys: new Set() };
  });

  // ── 1. GIÁ: rẻ nhất là tốt hơn (dùng resolveProductPrice để không bao giờ bị 0) ──
  const priceEntries = products
    .map((p) => ({ id: p.product_id || p.id, price: resolveProductPrice(p) }))
    .filter((e) => e.price > 0);
  if (priceEntries.length >= 2) {
    const minPrice = Math.min(...priceEntries.map((e) => e.price));
    const maxPrice = Math.max(...priceEntries.map((e) => e.price));
    if (minPrice !== maxPrice) {
      priceEntries.forEach(({ id, price }) => {
        if (price === minPrice) {
          results[id].isCheapest = true;
          results[id].badges.push("🏷️ Giá tốt hơn");
          results[id].superiorKeys.add("💰 Mức Giá");
          results[id].superiorKeys.add("Giá bán");
        }
      });
    }
  }

  // ── 2. Trích xuất smart specs một lần cho tất cả sản phẩm ──
  const smartMap = {};
  products.forEach((p) => {
    smartMap[p.product_id || p.id] = extractSmartSpecs(p);
  });

  function firstNum(text) {
    const m = String(text || "").replace(/,/g, ".").match(/\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : 0;
  }

  function maxNum(text) {
    const nums = String(text || "").replace(/,/g, ".").match(/\d+(?:\.\d+)?/g);
    return nums ? Math.max(...nums.map(Number)) : 0;
  }

  // ── 3. Bộ quy tắc so sánh tương đối ──
  const RULES = [
    {
      extract: (s) => firstNum(s["Số nhân / Số luồng"] || ""),
      higherIsBetter: true,
      badge: (v) => `🖥️ Nhiều nhân hơn (${v} nhân)`,
      keys: ["Số nhân / Số luồng"]
    },
    {
      extract: (s) => maxNum(s["Xung nhịp Base / Boost"] || ""),
      higherIsBetter: true,
      badge: (v) => `⚡ Xung nhịp cao hơn (${v} GHz)`,
      keys: ["Xung nhịp Base / Boost"]
    },
    {
      extract: (s) => firstNum(s["Bộ nhớ Cache"] || ""),
      higherIsBetter: true,
      badge: (v) => `🧠 Cache lớn hơn (${v} MB)`,
      keys: ["Bộ nhớ Cache"]
    },
    {
      extract: (s) => maxNum(s["Kích thước Radiator/Quạt"] || s["Kích thước Radiator"] || ""),
      higherIsBetter: true,
      badge: (v) => `❄️ Radiator ${v}mm lớn hơn`,
      keys: ["Kích thước Radiator/Quạt", "Kích thước Radiator"]
    },
    {
      extract: (s) => firstNum(s["TDP Giải nhiệt tối đa"] || ""),
      higherIsBetter: true,
      badge: (v) => `⚡ Giải nhiệt mạnh hơn (${v}W)`,
      keys: ["TDP Giải nhiệt tối đa"]
    },
    {
      extract: (s) => maxNum(s["Tốc độ Đọc / Ghi"] || ""),
      higherIsBetter: true,
      badge: (v) => `⚡ Đọc nhanh hơn (${v}MB/s)`,
      keys: ["Tốc độ Đọc / Ghi"]
    },
    {
      extract: (s) => firstNum(s["Tốc độ Bus"] || ""),
      higherIsBetter: true,
      badge: (v) => `🚀 Bus RAM nhanh hơn (${v}MHz)`,
      keys: ["Tốc độ Bus"]
    },
    {
      extract: (s) => firstNum(s["Dung lượng RAM"] || ""),
      higherIsBetter: true,
      badge: (v) => `🧠 Dung lượng RAM lớn hơn (${v}GB)`,
      keys: ["Dung lượng RAM"]
    },
    {
      extract: (s) => firstNum(s["Dung lượng VRAM"] || ""),
      higherIsBetter: true,
      badge: (v) => `🎮 VRAM lớn hơn (${v}GB)`,
      keys: ["Dung lượng VRAM"]
    },
    {
      extract: (s) => {
        const text = s["Dung lượng ổ cứng"] || "";
        const tbMatch = text.match(/(\d+(?:\.\d+)?)\s*TB/i);
        if (tbMatch) return Math.round(Number(tbMatch[1]) * 1000);
        return firstNum(text);
      },
      higherIsBetter: true,
      badge: () => `💾 Dung lượng lưu trữ lớn hơn`,
      keys: ["Dung lượng ổ cứng"]
    },
    {
      extract: (s) => firstNum(s["Công suất thực"] || ""),
      higherIsBetter: true,
      badge: (v) => `🔌 Nguồn mạnh hơn (${v}W)`,
      keys: ["Công suất thực"]
    },
    {
      extract: (s) => firstNum(s["Tần số quét"] || ""),
      higherIsBetter: true,
      badge: (v) => `⚡ Tần số quét cao hơn (${v}Hz)`,
      keys: ["Tần số quét"]
    },
    {
      extract: (s) => firstNum(s["Tốc độ phản hồi"] || ""),
      higherIsBetter: false,
      badge: (v) => `🎯 Phản hồi nhanh hơn (${v}ms)`,
      keys: ["Tốc độ phản hồi"]
    },
    {
      extract: (s) => firstNum(s["Độ ồn quạt"] || ""),
      higherIsBetter: false,
      badge: (v) => `🤫 Êm hơn (~${v}dBA)`,
      keys: ["Độ ồn quạt"]
    },
    {
      extract: (s) => firstNum(s["Quạt đi kèm"] || ""),
      higherIsBetter: true,
      badge: (v) => `🌬️ Nhiều quạt hơn (${v} quạt)`,
      keys: ["Quạt đi kèm"]
    }
  ];

  RULES.forEach((rule) => {
    const entries = products
      .map((p) => ({ id: p.product_id || p.id, val: rule.extract(smartMap[p.product_id || p.id]) }))
      .filter((e) => e.val > 0);

    if (entries.length < 2) return;

    const vals = entries.map((e) => e.val);
    const best = rule.higherIsBetter ? Math.max(...vals) : Math.min(...vals);
    const worst = rule.higherIsBetter ? Math.min(...vals) : Math.max(...vals);

    if (best === worst) return;

    entries.forEach(({ id, val }) => {
      if (val === best) {
        results[id].badges.push(rule.badge(best));
        rule.keys.forEach((k) => results[id].superiorKeys.add(k));
      }
    });
  });

  return results;
}
