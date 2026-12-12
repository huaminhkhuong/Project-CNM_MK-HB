import { describe, expect, it } from "vitest";
import {
  evaluateCouponEligibility,
  formatCouponExpiry,
  getAppliedCouponSummary,
  getCouponDiscountHeadline,
  getCouponUsageMeta,
  rankCouponsForCart
} from "../couponDisplay";

const PROD_COUPONS = [
  {
    id: 3,
    code: "VIPBUILD",
    name: "VIPBUILD",
    description: "Giảm 1.000.000đ cho bộ máy PC từ 20.000.000đ",
    discountType: "FIXED",
    discountValue: 1000000,
    maxDiscountAmount: 1000000,
    minOrderValue: 20000000,
    targetType: "ALL",
    usageLimit: null,
    usedCount: 0,
    usageLimitPerUser: 1,
    userRemainingUses: 1,
    endDate: "2027-12-31T23:59:59.000Z"
  },
  {
    id: 1,
    code: "PCMALL50K",
    name: "PCMALL50K",
    description: "Giảm 50.000đ cho đơn hàng từ 500.000đ",
    discountType: "FIXED",
    discountValue: 50000,
    maxDiscountAmount: 50000,
    minOrderValue: 500000,
    targetType: "ALL",
    usageLimit: null,
    usedCount: 1,
    usageLimitPerUser: 1,
    userRemainingUses: 1,
    endDate: "2027-12-31T23:59:59.000Z"
  },
  {
    id: 2,
    code: "PCMALL10",
    name: "PCMALL10",
    description: "Giảm 10% tối đa 500.000đ cho đơn hàng từ 2.000.000đ",
    discountType: "PERCENT",
    discountValue: 10,
    maxDiscountAmount: 500000,
    minOrderValue: 2000000,
    targetType: "ALL",
    usageLimit: null,
    usedCount: 0,
    usageLimitPerUser: 1,
    userRemainingUses: 1,
    endDate: "2027-12-31T23:59:59.000Z"
  }
];

describe("couponDisplay helpers", () => {
  it("formats ISO expiry date deterministically as DD/MM/YYYY without timezone drift", () => {
    expect(formatCouponExpiry("2027-12-31T23:59:59.000Z")).toBe("31/12/2027");
    expect(formatCouponExpiry(null)).toBe("");
  });

  it("reads minOrderValue and marks VIPBUILD ineligible when cart is 19.857.000đ", () => {
    const res = evaluateCouponEligibility(PROD_COUPONS[0], 19857000);
    expect(res.eligible).toBe(false);
    expect(res.reason).toBe("MIN_ORDER");
    expect(res.missingAmount).toBe(143000);
    expect(res.minOrder).toBe(20000000);
  });

  it("caps PERCENT discount at maxDiscountAmount and sets hitMaxCap", () => {
    const res = evaluateCouponEligibility(PROD_COUPONS[2], 19857000);
    expect(res.eligible).toBe(true);
    expect(res.estimatedDiscount).toBe(500000);
    expect(res.hitMaxCap).toBe(true);
  });

  it("marks coupon ineligible when userRemainingUses === 0", () => {
    const res = evaluateCouponEligibility({ ...PROD_COUPONS[1], userRemainingUses: 0 }, 5000000);
    expect(res.eligible).toBe(false);
    expect(res.reason).toBe("USER_LIMIT");
  });

  it("ranks eligible coupons by highest savings and marks the best eligible voucher", () => {
    const ranked = rankCouponsForCart(PROD_COUPONS, 19857000);
    expect(ranked.map((c) => c.code)).toEqual(["PCMALL10", "PCMALL50K", "VIPBUILD"]);
    expect(ranked[0].isBest).toBe(true);
    expect(ranked[1].isBest).toBe(false);
    expect(ranked[2].eligible).toBe(false);
  });

  it("explains percentage cap clearly in applied voucher summary", () => {
    const summary = getAppliedCouponSummary(
      {
        code: "PCMALL10",
        discountAmount: 500000,
        eligibleAmount: 19857000,
        coupon: PROD_COUPONS[2]
      },
      PROD_COUPONS
    );

    expect(summary.issuer).toBe("PC Mall Voucher");
    expect(summary.hitMaxCap).toBe(true);
    expect(summary.calculationNote).toContain("10%");
    expect(summary.calculationNote).toContain("500.000đ");
    expect(summary.expiryLabel).toBe("31/12/2027");
    expect(summary.scopeLabel).toBe("Toàn sàn");
  });

  it("formats discount headline and usage metadata cleanly", () => {
    expect(getCouponDiscountHeadline(PROD_COUPONS[2])).toBe("Giảm 10% · Tối đa 500.000đ");
    expect(getCouponUsageMeta(PROD_COUPONS[2])).toEqual([
      "Đơn từ 2.000.000đ",
      "Toàn sàn",
      "1 lượt/TK",
      "HSD: 31/12/2027"
    ]);
  });
});

