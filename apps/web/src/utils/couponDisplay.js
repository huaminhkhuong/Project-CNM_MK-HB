/**
 * Shared display & eligibility helpers for PC Mall Vouchers.
 * Works purely from real fields returned by GET /api/coupons and POST /api/coupons/validate.
 */

export function formatVndNumber(value) {
  return Number(value || 0).toLocaleString("vi-VN");
}

export function getCouponMinOrder(coupon) {
  return Math.max(
    0,
    Number(
      coupon?.minOrderValue ??
        coupon?.min_order_value ??
        coupon?.minOrderAmount ??
        coupon?.min_order_amount ??
        0
    )
  );
}

export function getCouponDiscountType(coupon) {
  return String(coupon?.discountType || coupon?.discount_type || "FIXED").toUpperCase();
}

export function getCouponDiscountValue(coupon) {
  return Math.max(0, Number(coupon?.discountValue ?? coupon?.discount_value ?? 0));
}

export function getCouponMaxDiscount(coupon) {
  return Math.max(0, Number(coupon?.maxDiscountAmount ?? coupon?.max_discount_amount ?? 0));
}

export function getCouponScopeLabel(coupon) {
  const targetType = String(coupon?.targetType || coupon?.target_type || "ALL").toUpperCase();
  if (targetType === "CATEGORY") return "Theo danh mục";
  if (targetType === "PRODUCT") return "Sản phẩm chỉ định";
  return "Toàn sàn";
}

export function getCouponIssuerLabel() {
  return "PC Mall Voucher";
}

export function formatCouponExpiry(endDate) {
  if (!endDate) return "";
  const raw = String(endDate).trim();
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

export function getCouponDiscountHeadline(coupon) {
  const type = getCouponDiscountType(coupon);
  const value = getCouponDiscountValue(coupon);
  const maxDiscount = getCouponMaxDiscount(coupon);

  if (type === "PERCENT" || type === "PERCENTAGE") {
    if (maxDiscount > 0) {
      return `Giảm ${value}% · Tối đa ${formatVndNumber(maxDiscount)}đ`;
    }
    return `Giảm ${value}%`;
  }
  if (type === "FREESHIP" || type === "SHIPPING") {
    return value > 0
      ? `Miễn phí vận chuyển tối đa ${formatVndNumber(value)}đ`
      : "Miễn phí vận chuyển";
  }
  return `Giảm ${formatVndNumber(value)}đ`;
}

export function getCouponDescriptionText(coupon) {
  const desc = String(coupon?.description || "").trim();
  if (desc) return desc;

  const name = String(coupon?.name || "").trim();
  const code = String(coupon?.code || "").trim();
  if (name && name.toUpperCase() !== code.toUpperCase()) {
    return name;
  }

  const headline = getCouponDiscountHeadline(coupon);
  const minOrder = getCouponMinOrder(coupon);
  if (minOrder > 0) {
    return `${headline} cho đơn từ ${formatVndNumber(minOrder)}đ`;
  }
  return headline;
}

export function getCouponUsageMeta(coupon) {
  const parts = [];
  const minOrder = getCouponMinOrder(coupon);
  if (minOrder > 0) {
    parts.push(`Đơn từ ${formatVndNumber(minOrder)}đ`);
  } else {
    parts.push("Không yêu cầu tối thiểu");
  }

  parts.push(getCouponScopeLabel(coupon));

  const perUser = coupon?.usageLimitPerUser ?? coupon?.usage_limit_per_user ?? null;
  if (perUser !== null && Number(perUser) > 0) {
    parts.push(`${Number(perUser)} lượt/TK`);
  }

  const expiry = formatCouponExpiry(coupon?.endDate || coupon?.end_date);
  if (expiry) {
    parts.push(`HSD: ${expiry}`);
  }

  return parts;
}

export function evaluateCouponEligibility(coupon, subtotal, shippingFee = 0) {
  const safeSubtotal = Math.max(0, Number(subtotal || 0));
  const safeShipping = Math.max(0, Number(shippingFee || 0));
  const minOrder = getCouponMinOrder(coupon);
  const usageLimit = coupon?.usageLimit ?? coupon?.usage_limit ?? null;
  const usedCount = Number(coupon?.usedCount ?? coupon?.used_count ?? 0);
  const userRemainingUses = coupon?.userRemainingUses ?? coupon?.user_remaining_uses ?? null;

  if (usageLimit !== null && Number(usageLimit) > 0 && usedCount >= Number(usageLimit)) {
    return {
      eligible: false,
      reason: "SOLD_OUT",
      statusLabel: "Đã hết lượt",
      missingAmount: 0,
      estimatedDiscount: 0,
      minOrder,
      hitMaxCap: false
    };
  }

  if (userRemainingUses !== null && Number(userRemainingUses) <= 0) {
    return {
      eligible: false,
      reason: "USER_LIMIT",
      statusLabel: "Đã dùng hết",
      missingAmount: 0,
      estimatedDiscount: 0,
      minOrder,
      hitMaxCap: false
    };
  }

  if (minOrder > 0 && safeSubtotal < minOrder) {
    return {
      eligible: false,
      reason: "MIN_ORDER",
      statusLabel: "Chưa đủ ĐK",
      missingAmount: Math.ceil(minOrder - safeSubtotal),
      estimatedDiscount: 0,
      minOrder,
      hitMaxCap: false
    };
  }

  const type = getCouponDiscountType(coupon);
  const value = getCouponDiscountValue(coupon);
  const maxDiscount = getCouponMaxDiscount(coupon);

  let discount = 0;
  let hitMaxCap = false;
  if (type === "PERCENT" || type === "PERCENTAGE") {
    const rawDiscount = Math.round((safeSubtotal * value) / 100);
    if (maxDiscount > 0 && rawDiscount > maxDiscount) {
      discount = maxDiscount;
      hitMaxCap = true;
    } else {
      discount = rawDiscount;
    }
  } else if (type === "FREESHIP" || type === "SHIPPING") {
    discount = Math.min(safeShipping, value > 0 ? value : safeShipping);
  } else {
    discount = Math.min(safeSubtotal, value);
  }

  return {
    eligible: true,
    reason: "OK",
    statusLabel: "Đủ điều kiện",
    missingAmount: 0,
    estimatedDiscount: Math.max(0, Math.round(discount)),
    minOrder,
    hitMaxCap
  };
}

export function rankCouponsForCart(coupons, subtotal, shippingFee = 0) {
  const mapped = (Array.isArray(coupons) ? coupons : []).map((coupon) => ({
    ...coupon,
    ...evaluateCouponEligibility(coupon, subtotal, shippingFee)
  }));

  mapped.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (a.eligible && b.eligible) {
      return b.estimatedDiscount - a.estimatedDiscount;
    }
    const aMissing = a.reason === "MIN_ORDER" ? a.missingAmount : Number.MAX_SAFE_INTEGER;
    const bMissing = b.reason === "MIN_ORDER" ? b.missingAmount : Number.MAX_SAFE_INTEGER;
    return aMissing - bMissing;
  });

  const bestEligible = mapped.find((c) => c.eligible && c.estimatedDiscount > 0);
  return mapped.map((c) => ({
    ...c,
    isBest: Boolean(bestEligible && (c.id || c.code) === (bestEligible.id || bestEligible.code))
  }));
}

export function getAppliedCouponSummary(appliedCoupon, availableCoupons = []) {
  if (!appliedCoupon) return null;

  const code = String(appliedCoupon.code || appliedCoupon.coupon?.code || "").toUpperCase();
  const matchedCatalogCoupon = (Array.isArray(availableCoupons) ? availableCoupons : []).find(
    (item) => String(item?.code || "").toUpperCase() === code
  );
  const meta = {
    ...(matchedCatalogCoupon || {}),
    ...(appliedCoupon.coupon || {}),
    code
  };

  const discountAmount = Math.max(0, Number(appliedCoupon.discountAmount || 0));
  const eligibleAmount = Math.max(0, Number(appliedCoupon.eligibleAmount || 0));
  const type = getCouponDiscountType(meta);
  const value = getCouponDiscountValue(meta);
  const maxDiscount = getCouponMaxDiscount(meta);

  let calculationNote = `Giảm trực tiếp ${formatVndNumber(discountAmount)}đ từ PC Mall Voucher`;
  let hitMaxCap = false;

  if (type === "PERCENT" || type === "PERCENTAGE") {
    const rawPercentAmount = eligibleAmount > 0 ? Math.round((eligibleAmount * value) / 100) : 0;
    if (maxDiscount > 0 && rawPercentAmount > maxDiscount && discountAmount <= maxDiscount) {
      hitMaxCap = true;
      calculationNote = `Giảm ${value}% (${formatVndNumber(rawPercentAmount)}đ) · Đã áp mức tối đa ${formatVndNumber(maxDiscount)}đ`;
    } else if (eligibleAmount > 0) {
      calculationNote = `Giảm ${value}% trên ${formatVndNumber(eligibleAmount)}đ giá trị hợp lệ`;
    } else if (maxDiscount > 0) {
      calculationNote = `Giảm ${value}% · Tối đa ${formatVndNumber(maxDiscount)}đ`;
    } else {
      calculationNote = `Giảm ${value}% tổng giá trị hợp lệ`;
    }
  } else if (type === "FREESHIP" || type === "SHIPPING") {
    calculationNote = `Hỗ trợ phí vận chuyển ${formatVndNumber(discountAmount)}đ`;
  }

  return {
    code,
    issuer: getCouponIssuerLabel(meta),
    headline: getCouponDiscountHeadline(meta),
    description: getCouponDescriptionText(meta),
    scopeLabel: getCouponScopeLabel(meta),
    expiryLabel: formatCouponExpiry(meta.endDate || meta.end_date),
    minOrder: getCouponMinOrder(meta),
    discountAmount,
    eligibleAmount,
    hitMaxCap,
    calculationNote
  };
}

