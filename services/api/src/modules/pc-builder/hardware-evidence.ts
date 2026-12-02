// Reviewed model-level evidence. Use full catalog aliases so revisions with a
// similar name cannot inherit a different product's electrical specifications.
type ModelSheet = { names: string[]; url: string; fields: Record<string, string> };
export const builderModelSheets: ModelSheet[] = [
  { names: ["Mainboard Gigabyte A520M-K V2", "Mainboard Gigabyte A520M K V2"],
    url: "https://www.gigabyte.com/Motherboard/A520M-K-V2-rev-10/sp",
    fields: { socket: "AM4", ram_type: "DDR4", ram_slots: "2", form_factor: "mATX",
      m2_slots: "1", nvme_m2_slots: "1", nvme_m2_sizes: "2280" } },
  { names: ["Card màn hình NVIDIA RTX A5000"],
    url: "https://www.nvidia.com/en-us/products/workstations/rtx-a5000/",
    fields: { vram: "24GB", tdp: "230W", gpu_length: "267mm", power_connectors: "1x 8-pin",
      max_displays: "4", hdmi_outputs: "0", video_outputs: "4 x DisplayPort 1.4a" } },
  { names: ["Mainboard ASUS PRIME H610M-F WIFI D4"],
    url: "https://dlcdnets.asus.com/pub/ASUS/mb/LGA1700/PRIME_H610M-F_WIFI_D4/E25670_PRIME_H610M-F_WIFI_D4_EM_WEB.pdf",
    fields: { socket: "LGA1700", ram_type: "DDR4", ram_slots: "2", form_factor: "mATX", hdmi_outputs: "2" } },
  { names: ["Card màn hình MSI RTX 3050 VENTUS 2X XS 8G OC"],
    url: "https://www.msi.com/Graphics-Card/GeForce-RTX-3050-VENTUS-2X-XS-8G-OC/Specification",
    fields: { power_connectors: "1x 6-pin", gpu_length: "205mm", recommended_psu: "500", max_displays: "3", hdmi_outputs: "1", tdp: "115W" } },
  { names: ["Card màn hình MSI RTX 3070 Ti SUPRIM 8G"],
    url: "https://www.msi.com/Graphics-Card/GeForce-RTX-3070-Ti-SUPRIM-8G/Specification",
    fields: { power_connectors: "2x 8-pin", gpu_length: "335mm", recommended_psu: "850", max_displays: "4", hdmi_outputs: "1", tdp: "310W" } },
  { names: ["Card màn hình INNO3D RTX 5060 Twin X2 8GB"],
    url: "https://inno3d.com/product/inno3d-geforce-rtx-5060-twin-x2",
    fields: { power_connectors: "1x 8-pin", gpu_length: "225mm", recommended_psu: "550", max_displays: "4", hdmi_outputs: "1" } },
  { names: ["Card màn hình ASROCK RX 6600 CHALLENGER WHITE 8GB"],
    url: "https://www.asrock.com/Graphics-Card/AMD/Radeon%20RX%206600%20Challenger%20White%208GB/index.asp",
    fields: { power_connectors: "1x 8-pin", gpu_length: "269mm", recommended_psu: "500", max_displays: "4", hdmi_outputs: "1" } },
  { names: ["Card màn hình MSI RTX 5060 Ti 16G VENTUS 2X OC PLUS"],
    url: "https://storage-asset.msi.com/datasheet/vga/global/GeForce-RTX-5060-Ti-16G-VENTUS-2X-OC-PLUS.pdf",
    fields: { power_connectors: "1x 8-pin", gpu_length: "227mm", recommended_psu: "600", max_displays: "4", hdmi_outputs: "1", tdp: "180W" } },
  { names: ["Card màn hình Gigabyte RTX 5070 WINDFORCE OC SFF 12G GDDR7 (GV-N5070WF3OC-12GD)"],
    url: "https://www.gigabyte.com/us/Graphics-Card/GV-N5070WF3OC-12GD/sp",
    fields: { power_connectors: "1x 16-pin", gpu_length: "282mm", recommended_psu: "750", max_displays: "4", hdmi_outputs: "1" } },
  { names: ["Card màn hình Gigabyte RTX 5080 WINDFORCE OC SFF 16G GDDR7 (GV-N5080WF3OC-16GD)"],
    url: "https://www.gigabyte.com/in/Graphics-Card/GV-N5080WF3OC-16GD/sp",
    fields: { power_connectors: "1x 16-pin", gpu_length: "304mm", recommended_psu: "850", max_displays: "4", hdmi_outputs: "1" } },
  { names: ["Card màn hình Asus PRIME RX 9070XT-O16G"],
    url: "https://www.asus.com/us/motherboards-components/graphics-cards/prime/prime-rx9070xt-o16g/techspec/",
    fields: { power_connectors: "3x 8-pin", gpu_length: "312mm", recommended_psu: "750", max_displays: "4", hdmi_outputs: "1" } },
  { names: ["Card màn hình MSI RTX 3060 VENTUS 2X OC 12 GB", "Card màn hình MSI RTX 3060 VENTUS 2X OC 12 GB (12GB GDDR6, 192-bit, HDMI +DP, 1x8-pin)"],
    url: "https://www.msi.com/Graphics-Card/GeForce-RTX-3060-VENTUS-2X-12G-OC/Specification",
    fields: { power_connectors: "1x 8-pin", gpu_length: "235mm", recommended_psu: "550", tdp: "170W", max_displays: "4", hdmi_outputs: "1" } },
  { names: ["Mainboard ASROCK B550M PRO4", "Mainboard ASROCK B550M PRO4 (AMD B550, Socket AM4, m-ATX, 4 khe RAM DDR4)"],
    url: "https://www.asrock.com/mb/AMD/B550M%20Pro4/index.asp",
    fields: { socket: "AM4", max_displays: "3", hdmi_outputs: "1", ram_slots: "4", ram_type: "DDR4", form_factor: "mATX",
      m2_slots: "2", nvme_m2_slots: "2", nvme_m2_sizes: "2280",
      "bios_min:ryzen 7 5700g": "P1.80", "bios_min:ryzen 5 5600g": "P1.80",
      "bios_min:ryzen 5 5600x": "P1.20", "bios_min:ryzen 5 5500": "P2.30",
      "bios_min:ryzen 7 5700x": "P2.30", "bios_min:ryzen 5 5600gt": "P3.20",
      "bios_min:ryzen 5 5500gt": "P3.20", "bios_min:ryzen 5 4600g": "All",
      bios_source: "https://www.asrock.com/support/cpu.asp?s=AM4" } },
  { names: ["Mainboard ASROCK B760M-HDV/M.2 D4"],
    url: "https://www.asrock.com/mb/Intel/B760M-HDVM.2%20D4/",
    fields: { socket: "LGA1700", video_outputs: "HDMI, DisplayPort, D-Sub", hdmi_outputs: "1",
      ram_slots: "2", ram_type: "DDR4", form_factor: "mATX" } },
  { names: ["Nguồn máy tính MSI MAG A550BNL 550W", "Nguồn máy tính MSI MAG A550BNL 550W ( 80 Plus Bronze/Màu Đen)"],
    url: "https://www.msi.com/Power-Supply/MAG-A550BNL/Specification",
    fields: { pcie_6plus2: "2", pcie_16pin: "0" } },
  { names: ["Nguồn Asus PRIME 750B BLACK", "Nguồn Asus PRIME 750B BLACK ( 80 Plus Bronze)"],
    url: "https://www.asus.com/motherboards-components/power-supply-units/prime/prime-750b-black/techspec/",
    fields: { pcie_8pin: "3", pcie_16pin: "0" } },
  { names: ["Nguồn máy tính MSI MAG A650BN 650W", "Nguồn máy tính MSI MAG A650BN 650W ( 80 Plus Bronze/Màu Đen)"],
    url: "https://www.msi.com/Power-Supply/MAG-A650BN/Specification",
    fields: { pcie_6plus2: "2", pcie_16pin: "0" } },
  { names: ["Nguồn Gigabyte GP- P750GM 750W", "Nguồn Gigabyte GP- P750GM 750W (80 Plus Gold/Full Modular/Màu Đen)"],
    url: "https://www.gigabyte.com/us/Power-Supply/GP-P750GM/sp",
    fields: { pcie_6plus2: "4", pcie_16pin: "0" } },
  { names: ["Nguồn máy tính MSI MAG A850GL PCIE5 850W", "Nguồn máy tính MSI MAG A850GL PCIE5 850W (80 Plus Gold)"],
    url: "https://www.msi.com/Power-Supply/MAG-A850GL-PCIE5/",
    fields: { pcie_6plus2: "4", pcie_16pin: "1" } }
];

const normalize = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
const byName = new Map(builderModelSheets.flatMap(sheet => sheet.names.map(name => [normalize(name), sheet] as const)));
export function modelSheet(name: string) {
  return byName.get(normalize(name));
}

export function cpuBiosCheck(cpuName: string, board: Record<string, string>) {
  const model = cpuName.toLowerCase().match(/\b(?:ryzen\s+[3579]\s+\d{4}[a-z0-9]*|core\s+i[3579]-\d{4,5}[a-z]*)\b/)?.[0];
  const minimum = board["bios_min:" + model];
  if (!minimum) return { status: "unknown", detail: "Danh mục chưa có yêu cầu BIOS đã đối chiếu với hãng cho cặp CPU và bo mạch này." };
  if (/^all$/i.test(minimum)) return { status: "pass", detail: `${model!.toUpperCase()} được hãng hỗ trợ với mọi phiên bản BIOS của mẫu bo này.` };
  // Compare only the manufacturer's stable Pmajor.minor format.
  const version = (s: string) => {
    const match = /^P?(\d+)\.(\d{2})$/i.exec(s?.trim());
    return match ? Number(match[1]) * 100 + Number(match[2]) : undefined;
  };
  const installed = version(board.bios_version);
  const required = version(minimum);
  const status = installed === undefined || required === undefined ? "unknown" : installed >= required ? "pass" : "fail";
  return { status, minimum, detail: `${model!.toUpperCase()} yêu cầu BIOS từ ${minimum} theo bảng hỗ trợ của hãng. ` +
    (installed === undefined ? "Kho chưa có phiên bản BIOS của bo mạch thực tế. Kỹ thuật viên cần đối chiếu trước khi lắp." :
      `Phiên bản BIOS ghi nhận trong kho: ${board.bios_version}.`) };
}

export function gpuPowerConnection(gpu: Record<string, string>, psu: Record<string, string>) {
  if (!gpu.spec_source || !psu.spec_source)
    return { status: "unknown", detail: "Thiếu bảng thông số theo model để xác minh đầu nguồn PCIe của GPU và bộ nguồn." };
  const required = (gpu.power_connectors || "").trim();
  if (/^(?:none|no external power|không cần|0)$/i.test(required))
    return { status: "pass", detail: "GPU lấy điện từ khe PCIe." };
  const match = required.match(/^(\d+)\s*[x×]\s*(6|8|16)[ -]?pin(?:\s*\(12VHPWR\))?$/i);
  const pins = match?.[2];
  const count = pins === "16" ? psu.pcie_16pin : pins === "8" ? psu.pcie_8pin ?? psu.pcie_6plus2 : psu.pcie_6plus2;
  if (!match || !/^\d+$/.test(count ?? ""))
    return { status: "unknown", detail: "Chưa xác minh được loại và số đầu PCIe của đúng cặp card và nguồn." };
  const ok = Number(count) >= Number(match[1]);
  return { status: ok ? "pass" : "fail", detail: `GPU cần ${required}, nguồn có ${count} đầu PCIe phù hợp loại ${pins}-pin.` };
}
