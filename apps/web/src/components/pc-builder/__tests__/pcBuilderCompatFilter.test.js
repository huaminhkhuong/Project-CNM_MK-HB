import { describe, expect, it } from "vitest";
import {
  computeCompatibleFilterForCategory,
  productMatchesCompatibleFilter,
  estimateProductPerformance,
  computeBudgetStatus,
} from "../pcBuilderUtils";

describe("PC Builder 1-Click Compatible Replacement Filter & Performance Scoring", () => {
  it("filters only LGA1700 mainboards after removing an incompatible AM5 board", () => {
    const remainingItems = {
      cpu: {
        product: {
          id: 417,
          name: "CPU Intel Core i5-12400F (Up to 4.4Ghz, 6 Nhân 12 Luồng, Socket Intel LGA 1700)",
          attributes: [{ name: "socket", value: "LGA1700" }],
        },
      },
    };

    const filter = computeCompatibleFilterForCategory(
      "mainboard",
      remainingItems,
      null,
      "Mainboard ASUS TUF GAMING B650M-E WIFI DDR5"
    );

    expect(filter.componentType).toBe("mainboard");
    expect(filter.constraints.socket).toBe("LGA1700");
    expect(filter.summary).toContain("LGA1700");

    const catalog = [
      { id: 438, name: "Mainboard ASUS TUF GAMING B650M-E WIFI DDR5", attributes: [{ name: "socket", value: "AM5" }] },
      { id: 440, name: "Mainboard ASUS TUF GAMING B760M-PLUS WIFI D4", attributes: [{ name: "socket", value: "LGA1700" }] },
      { id: 441, name: "Mainboard ASUS PRIME B760M-K D4", attributes: [] },
      { id: 442, name: "Mainboard MSI B550M PRO-VDH WIFI", attributes: [{ name: "socket", value: "AM4" }] },
    ];

    const matched = catalog.filter((p) => productMatchesCompatibleFilter(p, filter));
    expect(matched.map((p) => p.id)).toEqual([440, 441]);
  });

  it("filters only matching RAM generation (DDR4) for a DDR4 mainboard", () => {
    const remainingItems = {
      mainboard: {
        product: {
          id: 440,
          name: "Mainboard ASUS TUF GAMING B760M-PLUS WIFI D4",
          attributes: [{ name: "ram_type", value: "DDR4" }],
        },
      },
    };

    const filter = computeCompatibleFilterForCategory("ram", remainingItems);
    expect(filter.constraints.ramType).toBe("DDR4");

    const rams = [
      { id: 1, name: "RAM Corsair Vengeance 16GB DDR5 5600MHz", attributes: [{ name: "ram_type", value: "DDR5" }] },
      { id: 2, name: "RAM Kingston Fury Beast 16GB DDR4 3200MHz", attributes: [{ name: "ram_type", value: "DDR4" }] },
    ];

    const matched = rams.filter((p) => productMatchesCompatibleFilter(p, filter));
    expect(matched.map((p) => p.id)).toEqual([2]);
  });

  it("scores Mainboard, RAM, SSD, PSU, and Case realistically instead of clamping to 35/100", () => {
    expect(
      estimateProductPerformance(
        { name: "Mainboard ASUS TUF GAMING B760M-PLUS WIFI D4", price: 3799000 },
        "mainboard"
      )
    ).toBeGreaterThanOrEqual(80);
    expect(
      estimateProductPerformance(
        { name: "RAM Kingston Fury Beast 16GB DDR4 3200MHz", price: 1190000 },
        "ram"
      )
    ).toBeGreaterThanOrEqual(70);
    expect(
      estimateProductPerformance(
        { name: "SSD Samsung 980 PRO 1TB NVMe PCIe Gen4", price: 2490000 },
        "storage"
      )
    ).toBeGreaterThanOrEqual(85);
    expect(
      estimateProductPerformance(
        { name: "Nguồn MSI MAG A750BN 750W 80 Plus Bronze", price: 1490000 },
        "psu"
      )
    ).toBeGreaterThanOrEqual(75);
  });

  it("never warns or blocks manual builds when user has NOT explicitly set a budget", () => {
    const res = computeBudgetStatus({
      totalPrice: 48000000,
      budget: 25000000,
      hasExplicitBudget: false,
    });
    expect(res.userBudget).toBe(0);
    expect(res.isBudgetWarning).toBe(false);
    expect(res.isBudgetBlocked).toBe(false);
    expect(res.isBudgetExceeded).toBe(false);
  });

  it("warns at >5% and blocks at >10% ONLY when user explicitly set a budget", () => {
    const warn = computeBudgetStatus({
      totalPrice: 21500000,
      budget: 20000000,
      hasExplicitBudget: true,
    });
    expect(warn.userBudget).toBe(20000000);
    expect(warn.isBudgetWarning).toBe(true);
    expect(warn.isBudgetBlocked).toBe(false);
    expect(warn.budgetExceededPercent).toBe(8);

    const blocked = computeBudgetStatus({
      totalPrice: 23000000,
      budget: 20000000,
      hasExplicitBudget: true,
    });
    expect(blocked.isBudgetWarning).toBe(true);
    expect(blocked.isBudgetBlocked).toBe(true);
    expect(blocked.budgetExceededPercent).toBe(15);
  });
});

