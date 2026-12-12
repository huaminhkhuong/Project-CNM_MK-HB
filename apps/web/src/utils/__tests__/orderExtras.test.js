import { describe, expect, it } from "vitest";

import {
  INSTALLMENT_MIN_AMOUNT,
  buildOrderExtrasNote,
  calculateInstallmentPlans,
  getVatTaxIdFeedback,
  parseOrderExtras,
  validateVatTaxId
} from "../orderExtras";

describe("orderExtras & 0% installment utilities", () => {
  it("returns empty installment plans below 3,000,000 VND and 4 zero-interest plans at or above threshold", () => {
    expect(calculateInstallmentPlans(INSTALLMENT_MIN_AMOUNT - 1)).toEqual([]);

    const plans = calculateInstallmentPlans(12_000_000);
    expect(plans).toHaveLength(4);
    expect(plans.map((p) => p.months)).toEqual([3, 6, 9, 12]);
    expect(plans[0]).toMatchObject({ months: 3, monthlyAmount: 4_000_000, interestRate: 0, difference: 0 });
    expect(plans[3]).toMatchObject({ months: 12, monthlyAmount: 1_000_000, totalPayable: 12_000_000 });
  });

  it("validates Vietnamese enterprise tax IDs accurately and returns clear real-time feedback", () => {
    expect(validateVatTaxId("0316888999")).toBe(true);
    expect(validateVatTaxId("0316888999-001")).toBe(true);
    expect(validateVatTaxId("12345")).toBe(false);
    expect(validateVatTaxId("031688899A")).toBe(false);

    expect(getVatTaxIdFeedback("SAXAS")).toMatchObject({ valid: false, level: "invalid_chars" });
    expect(getVatTaxIdFeedback("12345")).toMatchObject({ valid: false, level: "invalid_length" });
    expect(getVatTaxIdFeedback("0316888999123")).toMatchObject({ valid: false, level: "invalid_format" });
    expect(getVatTaxIdFeedback("0316888999")).toMatchObject({ valid: true, level: "valid" });
    expect(getVatTaxIdFeedback("0316888999-001")).toMatchObject({ valid: true, level: "valid" });
  });

  it("serializes and parses Showroom pickup, PC Assembly, Corporate VAT e-Invoice, and user note cleanly", () => {
    const encoded = buildOrderExtrasNote({
      deliveryMode: "SHOWROOM",
      requiresPcAssembly: true,
      vatInvoice: {
        companyName: "Công ty TNHH Công Nghệ PC Mall",
        taxId: "0316888999",
        email: "ketoan@pcmall.vn",
        address: "123 Nguyễn Thị Minh Khai, Q1, HCM"
      },
      customerNote: "Gọi trước khi bàn giao máy"
    });

    expect(encoded).toContain("[Nhận tại showroom PC Mall]");
    expect(encoded).toContain("[Dịch vụ: Lắp ráp PC");
    expect(encoded).toContain("[Hóa đơn VAT:");

    const parsed = parseOrderExtras(encoded);
    expect(parsed.isShowroomPickup).toBe(true);
    expect(parsed.requiresPcAssembly).toBe(true);
    expect(parsed.vatInvoice).toEqual({
      companyName: "Công ty TNHH Công Nghệ PC Mall",
      taxId: "0316888999",
      email: "ketoan@pcmall.vn",
      address: "123 Nguyễn Thị Minh Khai, Q1, HCM"
    });
    expect(parsed.customerNote).toBe("Gọi trước khi bàn giao máy");
  });

  it("handles legacy plain text notes without structured tags", () => {
    const parsed = parseOrderExtras("Giao giờ hành chính giúp mình");
    expect(parsed).toEqual({
      isShowroomPickup: false,
      requiresPcAssembly: false,
      vatInvoice: null,
      customerNote: "Giao giờ hành chính giúp mình"
    });
  });
});

