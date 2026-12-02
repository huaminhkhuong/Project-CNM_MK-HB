/**
 * Structured Order Extras helper (Showroom pickup, PC Assembly & Stress Test, VAT e-Invoice)
 * Encodes cleanly into human-readable tags inside `orders.note` (<= 1000 chars) so no DB migration
 * is required and raw SQL / admin audit logs stay readable in Vietnamese.
 */

export const INSTALLMENT_MIN_AMOUNT = 3_000_000;
export const INSTALLMENT_TENORS = [3, 6, 9, 12];

export function calculateInstallmentPlans(amount) {
  const safeAmount = Math.max(0, Math.round(Number(amount || 0)));
  if (safeAmount < INSTALLMENT_MIN_AMOUNT) {
    return [];
  }
  return INSTALLMENT_TENORS.map((months) => ({
    months,
    monthlyAmount: Math.ceil(safeAmount / months),
    totalPayable: safeAmount,
    interestRate: 0,
    difference: 0
  }));
}

export function validateVatTaxId(taxId) {
  const normalized = String(taxId || "").trim();
  return /^\d{10}(-\d{3})?$/.test(normalized);
}

export function buildOrderExtrasNote({
  deliveryMode = "STANDARD",
  requiresPcAssembly = false,
  vatInvoice = null,
  customerNote = ""
} = {}) {
  const tags = [];

  if (String(deliveryMode).toUpperCase() === "SHOWROOM") {
    tags.push("[Nhận tại showroom PC Mall]");
  }

  if (requiresPcAssembly) {
    tags.push("[Dịch vụ: Lắp ráp PC, đi dây & test Stress miễn phí]");
  }

  if (vatInvoice && String(vatInvoice.companyName || "").trim() && String(vatInvoice.taxId || "").trim()) {
    const parts = [
      String(vatInvoice.companyName).trim().replace(/[|\]]/g, ""),
      `MST: ${String(vatInvoice.taxId).trim().replace(/[|\]]/g, "")}`
    ];
    if (String(vatInvoice.email || "").trim()) {
      parts.push(`Email: ${String(vatInvoice.email).trim().replace(/[|\]]/g, "")}`);
    }
    if (String(vatInvoice.address || "").trim()) {
      parts.push(`ĐC: ${String(vatInvoice.address).trim().replace(/[|\]]/g, "")}`);
    }
    tags.push(`[Hóa đơn VAT: ${parts.join(" | ")}]`);
  }

  const cleanUserNote = String(customerNote || "").trim();
  const combined = [...tags, cleanUserNote].filter(Boolean).join(" ").trim();
  return combined ? combined.slice(0, 990) : undefined;
}

export function parseOrderExtras(rawNote) {
  let text = String(rawNote || "").trim();
  let isShowroomPickup = false;
  let requiresPcAssembly = false;
  let vatInvoice = null;

  const showroomRegex = /\[Nhận tại showroom PC Mall\]/gi;
  if (showroomRegex.test(text)) {
    isShowroomPickup = true;
    text = text.replace(showroomRegex, "").trim();
  }

  const assemblyRegex = /\[Dịch vụ:\s*Lắp ráp PC[^\]]*\]/gi;
  if (assemblyRegex.test(text)) {
    requiresPcAssembly = true;
    text = text.replace(assemblyRegex, "").trim();
  }

  const vatRegex = /\[Hóa đơn VAT:\s*([^\]]+)\]/i;
  const vatMatch = text.match(vatRegex);
  if (vatMatch && vatMatch[1]) {
    const segments = vatMatch[1].split("|").map((s) => s.trim()).filter(Boolean);
    const parsed = { companyName: "", taxId: "", email: "", address: "" };
    for (const seg of segments) {
      if (/^MST:/i.test(seg)) {
        parsed.taxId = seg.replace(/^MST:\s*/i, "").trim();
      } else if (/^Email:/i.test(seg)) {
        parsed.email = seg.replace(/^Email:\s*/i, "").trim();
      } else if (/^ĐC:/i.test(seg)) {
        parsed.address = seg.replace(/^ĐC:\s*/i, "").trim();
      } else if (!parsed.companyName) {
        parsed.companyName = seg;
      }
    }
    if (parsed.companyName || parsed.taxId) {
      vatInvoice = parsed;
    }
    text = text.replace(vatRegex, "").trim();
  }

  return {
    isShowroomPickup,
    requiresPcAssembly,
    vatInvoice,
    customerNote: text.replace(/\s{2,}/g, " ").trim()
  };
}

