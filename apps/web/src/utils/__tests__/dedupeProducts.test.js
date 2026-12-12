import { describe, expect, it } from "vitest";
import { dedupeDisplayProducts } from "../dedupeProducts";

describe("dedupeDisplayProducts — safe display-layer deduplication", () => {
  const b650Legacy = {
    product_id: 438,
    product_name: "Mainboard ASUS TUF GAMING B650M-E WIFI DDR5",
    slug: "mainboard-asus-tuf-gaming-b650m-e-wifi-ddr5-mainboard-11",
    price: 3899000,
    stock_quantity: 22,
    image_url: "/assets/b650m.jpg",
  };
  const b650Import2 = {
    product_id: 676,
    product_name: "Mainboard ASUS TUF GAMING B650M-E WIFI DDR5",
    slug: "mainboard-asus-tuf-gaming-b650m-e-wifi-ddr5",
    price: 3899000,
    stock_quantity: 25,
    image_url: "/assets/b650m.jpg",
  };
  const msiB650 = {
    product_id: 704,
    product_name: "Mainboard MSI B650M GAMING PLUS WIFI",
    slug: "mainboard-msi-b650m-gaming-plus-wifi",
    price: 3699000,
    stock_quantity: 25,
    image_url: "/assets/msi.jpg",
  };

  it("collapses identical name + identical price duplicates while keeping higher-stock record", () => {
    const out = dedupeDisplayProducts([b650Legacy, b650Import2, msiB650]);
    expect(out).toHaveLength(2);
    expect(out[0].product_id).toBe(676);
    expect(out[1].product_id).toBe(704);
  });

  it("preserves pinned/selected ID so active PC Builder selection remains highlighted", () => {
    const out = dedupeDisplayProducts([b650Legacy, b650Import2, msiB650], {
      pinnedIds: [438],
    });
    expect(out).toHaveLength(2);
    expect(out[0].product_id).toBe(438);
  });

  it("keeps distinct commercial variants with different names or prices", () => {
    const cpuBox = {
      product_id: 408,
      product_name: "CPU Intel Core i5-12400F (Up to 4.4Ghz, 6 Nhân 12 Luồng)",
      price: 3599000,
      stock_quantity: 25,
    };
    const cpuTray = {
      product_id: 417,
      product_name: "CPU Intel Core i5-12400F TRAY NEW (Upto 4.4Ghz, 6 nhân 12 luồng)",
      price: 2799000,
      stock_quantity: 25,
    };
    const out = dedupeDisplayProducts([cpuBox, cpuTray]);
    expect(out).toHaveLength(2);
  });

  it("prefers in-stock item over out-of-stock duplicate", () => {
    const oos = { ...b650Import2, stock_quantity: 0 };
    const out = dedupeDisplayProducts([oos, b650Legacy]);
    expect(out).toHaveLength(1);
    expect(out[0].product_id).toBe(438);
  });
});
