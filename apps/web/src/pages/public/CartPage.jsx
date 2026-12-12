import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";

import { useAuth } from "../../hooks/useAuth";
import { httpClient } from "../../services/http";
import { getCart, removeCartItem, updateCartItem } from "../../services/cart.service";
import { getAvailableCoupons } from "../../services/coupon.service";
import { getPublicStoreInfo } from "../../services/store-info.service";
import { resolveProductImage } from "../../utils/productImage";
import {
  getAppliedCouponSummary,
  getCouponDescriptionText,
  getCouponDiscountHeadline,
  getCouponIssuerLabel,
  getCouponUsageMeta,
  rankCouponsForCart
} from "../../utils/couponDisplay";

function getErrorMessage(error, fallbackMessage) {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.message || fallbackMessage;
  }
  return error.message || fallbackMessage;
}

function normalizeCartResponse(response) {
  return response?.data || response;
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("vi-VN");
}

const SECTION_STYLE = {
  padding: "32px",
  background: "var(--market-surface, #ffffff)",
  color: "var(--market-text, #0f172a)",
  backdropFilter: "blur(30px) saturate(180%)",
  borderRadius: "28px",
  border: "1px solid var(--market-border, #e2e8f0)",
  boxShadow: "var(--v2-shadow-md, 0 20px 60px rgba(0, 0, 0, 0.05))",
  animation: "fadeInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) both"
};

export function CartPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processingItemId, setProcessingItemId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Coupon Voucher States
  const [couponInput, setCouponInput] = useState("");
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [couponMessage, setCouponMessage] = useState(null);
  const [showVoucherListWhenApplied, setShowVoucherListWhenApplied] = useState(false);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(5000000);

  const items = useMemo(() => cart?.items || [], [cart]);
  const totalAmount = Number(cart?.totalAmount || 0);
  const totalItemsCount = useMemo(
    () => Number(cart?.totalItems || items.reduce((sum, it) => sum + Number(it.quantity || 1), 0)),
    [cart?.totalItems, items]
  );
  const isFreeShipping = totalAmount > 0 && totalAmount >= freeShippingThreshold;
  const missingForFreeship = Math.max(0, freeShippingThreshold - totalAmount);
  const rankedCoupons = useMemo(
    () => rankCouponsForCart(availableCoupons, totalAmount, 0),
    [availableCoupons, totalAmount]
  );
  const eligibleCouponCount = useMemo(
    () => rankedCoupons.filter((c) => c.eligible).length,
    [rankedCoupons]
  );
  const appliedSummary = useMemo(
    () => getAppliedCouponSummary(appliedCoupon, availableCoupons),
    [appliedCoupon, availableCoupons]
  );
  const discountAmount = Number(appliedCoupon?.discountAmount || 0);
  const finalTotal = Math.max(0, totalAmount - discountAmount);

  async function validateCouponForCart(codeToValidate, targetCart = cart, silent = false) {
    const cleanCode = String(codeToValidate || "").trim();
    if (!cleanCode) return;
    const cartItems = Array.isArray(targetCart?.items) ? targetCart.items : [];
    const cartTotal = Number(targetCart?.totalAmount || 0);
    if (cartItems.length === 0 || cartTotal <= 0) {
      setAppliedCoupon(null);
      if (!silent) setCouponMessage(null);
      return;
    }

    try {
      if (!silent) {
        setIsApplyingCoupon(true);
        setCouponMessage(null);
      }
      const res = await httpClient.post("/coupons/validate", {
        code: cleanCode,
        totalAmount: cartTotal,
        orderAmount: cartTotal,
        items: cartItems.map((item) => ({
          productId: Number(item.product?.id || item.productId || 0),
          categoryId: Number(item.product?.category?.id || item.product?.category_id || item.categoryId || 0),
          unitPrice: Number(item.unitPrice || item.price || 0),
          quantity: Number(item.quantity || 1),
          lineTotal: Number(item.lineTotal || Number(item.unitPrice || 0) * Number(item.quantity || 1))
        }))
      });
      if (res.data?.success && res.data?.data) {
        const data = res.data.data;
        setCouponInput(data.code || cleanCode.toUpperCase());
        setAppliedCoupon(data);
        setShowVoucherListWhenApplied(false);
        setCouponMessage(null);
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Mã giảm giá không hợp lệ";
      setAppliedCoupon(null);
      setCouponMessage({ type: "error", text: msg });
    } finally {
      if (!silent) {
        setIsApplyingCoupon(false);
      }
    }
  }

  async function handleApplyCoupon(codeOverride) {
    const code = typeof codeOverride === "string" ? codeOverride : couponInput;
    await validateCouponForCart(code, cart, false);
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponMessage(null);
    setShowVoucherListWhenApplied(false);
  }

  useEffect(() => {
    async function loadCartAndCoupons() {
      try {
        setLoading(true);
        setErrorMessage("");
        const [cartResponse, couponsResponse, storeInfo] = await Promise.all([
          getCart(),
          getAvailableCoupons().catch(() => ({ data: [] })),
          getPublicStoreInfo().catch(() => null)
        ]);
        setCart(normalizeCartResponse(cartResponse));
        const couponsList = couponsResponse?.data || couponsResponse || [];
        setAvailableCoupons(Array.isArray(couponsList) ? couponsList : []);
        if (storeInfo?.freeShippingThreshold !== undefined) {
          setFreeShippingThreshold(Number(storeInfo.freeShippingThreshold));
        }
      } catch (error) {
        setErrorMessage(getErrorMessage(error, "Không thể tải giỏ hàng"));
      } finally {
        setLoading(false);
      }
    }

    loadCartAndCoupons();
  }, [isAuthenticated]);

  async function handleUpdateQuantity(itemId, nextQuantity) {
    if (nextQuantity <= 0) {
      return handleRemoveItem(itemId);
    }

    try {
      setProcessingItemId(String(itemId));
      setErrorMessage("");
      const response = await updateCartItem(itemId, { quantity: nextQuantity });
      const nextCart = normalizeCartResponse(response);
      setCart(nextCart);
      if (appliedCoupon?.code) {
        await validateCouponForCart(appliedCoupon.code, nextCart, true);
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Không thể cập nhật số lượng"));
    } finally {
      setProcessingItemId("");
    }
  }

  async function handleRemoveItem(itemId) {
    try {
      setProcessingItemId(String(itemId));
      setErrorMessage("");
      const response = await removeCartItem(itemId);
      const nextCart = normalizeCartResponse(response);
      setCart(nextCart);
      if (appliedCoupon?.code) {
        await validateCouponForCart(appliedCoupon.code, nextCart, true);
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Không thể xóa sản phẩm khỏi giỏ hàng"));
    } finally {
      setProcessingItemId("");
    }
  }

  if (loading) {
    return (
      <div style={{ minHeight: "80vh", display: "grid", placeItems: "center", fontSize: 18, color: "#64748b", fontWeight: 700 }}>
        Đang đồng bộ giỏ hàng...
      </div>
    );
  }

  return (
    <div className="cart-page-root" style={{ maxWidth: 1200, width: "100%", margin: "0 auto", padding: "32px 20px 64px", boxSizing: "border-box" }}>
      <style>{`
        @keyframes fadeInUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        .cart-layout {
          display: grid;
          grid-template-columns: minmax(0, 1.45fr) minmax(340px, 420px);
          gap: 28px;
          align-items: start;
          width: 100%;
        }
        .cart-items-col {
          display: grid;
          gap: 18px;
          min-width: 0;
        }
        .cart-item-card {
          display: grid;
          grid-template-columns: 112px minmax(0, 1fr) auto;
          gap: 20px;
          padding: 20px !important;
          align-items: center;
          transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
          border: 1.5px solid transparent;
          min-width: 0;
          max-width: 100%;
          box-sizing: border-box;
        }
        .cart-item-card:hover { transform: translateY(-3px); border-color: rgba(37, 99, 235, 0.14); box-shadow: 0 20px 40px rgba(0,0,0,0.04); }
        .cart-item-thumb {
          width: 112px;
          height: 112px;
          background: #f8fafc;
          border-radius: 18px;
          display: grid;
          place-items: center;
          overflow: hidden;
          flex-shrink: 0;
        }
        .cart-item-info {
          display: grid;
          gap: 6px;
          min-width: 0;
        }
        .cart-item-meta {
          display: flex;
          gap: 8px;
          align-items: center;
          flex-wrap: wrap;
          min-width: 0;
        }
        .cart-sku-code {
          color: #94a3b8;
          font-size: 11.5px;
          font-weight: 700;
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .cart-item-title {
          margin: 0;
          font-size: 18px;
          font-weight: 900;
          line-height: 1.35;
          color: var(--market-text, #0f172a);
          overflow-wrap: anywhere;
        }
        .cart-item-actions {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 14px;
          flex-shrink: 0;
        }
        .cart-summary-aside {
          position: sticky;
          top: 112px;
          min-width: 0;
          width: 100%;
        }
        .cart-summary-card {
          padding: 26px !important;
          box-sizing: border-box;
          width: 100%;
        }
        .cart-coupon-row {
          display: flex;
          gap: 8px;
          min-width: 0;
        }
        .cart-coupon-input {
          flex: 1;
          min-width: 0;
          padding: 10px 12px;
          border-radius: 12px;
          border: 1px solid #cbd5e1;
          font-size: 13.5px;
          font-weight: 700;
          text-transform: uppercase;
          outline: none;
          background: #ffffff;
          color: #0f172a;
        }
        .qty-btn { width: 34px; height: 34px; border-radius: 10px; border: none; background: var(--market-surface, #fff); cursor: pointer; font-weight: 900; color: var(--market-text, #1e293b); box-shadow: 0 2px 8px rgba(0,0,0,0.08); transition: all 0.2s; }
        .qty-btn:hover:not(:disabled) { background: var(--market-surface-soft, #f1f5f9); transform: scale(1.05); }
        .qty-btn:active:not(:disabled) { transform: scale(0.95); }
        .qty-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .cart-guest-banner {
          margin-bottom: 24px;
          padding: 14px 20px;
          background: #eff6ff;
          border: 1px solid #bfdbfe;
          border-radius: 18px;
          color: #1e40af;
          font-weight: 700;
          font-size: 14px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }
        .cart-divider { height: 1px; background: var(--market-border, #e2e8f0); margin: 6px 0; }
        .cart-voucher-panel {
          padding: 14px;
          border-radius: 18px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          display: grid;
          gap: 10px;
          min-width: 0;
        }
        .cart-voucher-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .cart-voucher-title {
          font-size: 13.5px;
          font-weight: 850;
          color: #0f172a;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .cart-voucher-count-pill {
          font-size: 11px;
          font-weight: 800;
          padding: 3px 9px;
          border-radius: 999px;
          background: #dbeafe;
          color: #1d4ed8;
          white-space: nowrap;
        }
        .cart-voucher-applied {
          padding: 12px 13px;
          border-radius: 14px;
          background: linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%);
          border: 1px solid #86efac;
          border-left: 4px solid #10b981;
          display: grid;
          gap: 6px;
        }
        .cart-voucher-applied-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
        }
        .cart-voucher-issuer-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 7px;
          border-radius: 6px;
          font-size: 10.5px;
          font-weight: 850;
          background: #dbeafe;
          color: #1e40af;
          white-space: nowrap;
        }
        .cart-voucher-issuer-badge.verified {
          background: #d1fae5;
          color: #065f46;
        }
        .cart-voucher-code {
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 13px;
          font-weight: 900;
          color: #1d4ed8;
          letter-spacing: 0.02em;
        }
        .cart-voucher-applied .cart-voucher-code {
          color: #047857;
        }
        .cart-voucher-remove-btn {
          padding: 4px 10px;
          border-radius: 8px;
          border: 1px solid #fecaca;
          background: #ffffff;
          color: #dc2626;
          font-size: 11.5px;
          font-weight: 800;
          cursor: pointer;
          flex-shrink: 0;
          transition: all 0.15s;
        }
        .cart-voucher-remove-btn:hover {
          background: #fee2e2;
        }
        .cart-voucher-applied-desc {
          font-size: 12.5px;
          font-weight: 700;
          color: #0f172a;
          line-height: 1.4;
        }
        .cart-voucher-applied-calc {
          font-size: 12px;
          font-weight: 800;
          color: #047857;
          line-height: 1.4;
        }
        .cart-voucher-meta-line {
          font-size: 11px;
          font-weight: 650;
          color: #64748b;
          line-height: 1.4;
        }
        .cart-voucher-applied .cart-voucher-meta-line {
          color: #065f46;
          opacity: 0.85;
        }
        .cart-voucher-toggle-btn {
          background: transparent;
          border: none;
          padding: 2px 0;
          color: #2563eb;
          font-size: 12px;
          font-weight: 800;
          cursor: pointer;
          text-align: left;
          width: fit-content;
        }
        .cart-voucher-toggle-btn:hover {
          text-decoration: underline;
        }
        .cart-voucher-list {
          display: grid;
          gap: 8px;
        }
        .cart-voucher-card {
          padding: 10px 12px;
          border-radius: 13px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-left: 4px solid #2563eb;
          display: grid;
          gap: 5px;
          min-width: 0;
          transition: border-color 0.2s, box-shadow 0.2s;
        }
        .cart-voucher-card.is-best {
          border-color: #bfdbfe;
          border-left-color: #2563eb;
          background: linear-gradient(135deg, #ffffff 0%, #eff6ff 100%);
        }
        .cart-voucher-card.is-active {
          border-color: #86efac;
          border-left-color: #10b981;
          background: #f0fdf4;
        }
        .cart-voucher-card.is-ineligible {
          border-left-color: #cbd5e1;
          background: #f8fafc;
          opacity: 0.92;
        }
        .cart-voucher-card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          flex-wrap: wrap;
        }
        .cart-voucher-best-pill {
          font-size: 10px;
          font-weight: 850;
          padding: 2px 7px;
          border-radius: 999px;
          background: #fef3c7;
          color: #b45309;
          white-space: nowrap;
        }
        .cart-voucher-headline {
          font-size: 13px;
          font-weight: 850;
          color: #0f172a;
          line-height: 1.35;
        }
        .cart-voucher-card-foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-top: 2px;
        }
        .cart-voucher-hint-ok {
          font-size: 11.5px;
          font-weight: 800;
          color: #059669;
          line-height: 1.35;
        }
        .cart-voucher-hint-warn {
          font-size: 11.5px;
          font-weight: 750;
          color: #b45309;
          line-height: 1.35;
        }
        .cart-voucher-hint-muted {
          font-size: 11.5px;
          font-weight: 700;
          color: #64748b;
        }
        .cart-voucher-apply-btn {
          padding: 5px 11px;
          border-radius: 9px;
          border: none;
          background: #2563eb;
          color: #ffffff;
          font-size: 11.5px;
          font-weight: 850;
          cursor: pointer;
          white-space: nowrap;
          flex-shrink: 0;
          transition: opacity 0.15s, transform 0.15s;
        }
        .cart-voucher-apply-btn:hover:not(:disabled) {
          opacity: 0.92;
          transform: translateY(-1px);
        }
        .cart-voucher-apply-btn.is-active {
          background: #d1fae5;
          color: #047857;
          cursor: default;
        }
        .cart-voucher-apply-btn:disabled:not(.is-active) {
          background: #e2e8f0;
          color: #94a3b8;
          cursor: not-allowed;
        }
        .cart-voucher-error {
          padding: 9px 11px;
          border-radius: 10px;
          background: #fef2f2;
          border: 1px solid #fecaca;
          color: #b91c1c;
          font-size: 12px;
          font-weight: 750;
          line-height: 1.4;
        }
        .cart-freeship-hint {
          font-size: 11.5px;
          font-weight: 700;
          color: #2563eb;
          background: #eff6ff;
          border: 1px solid #dbeafe;
          border-radius: 10px;
          padding: 7px 10px;
          line-height: 1.4;
        }
        .cart-savings-pill {
          display: inline-block;
          margin-top: 4px;
          padding: 2px 9px;
          border-radius: 999px;
          background: #dcfce7;
          color: #15803d;
          font-size: 11.5px;
          font-weight: 850;
        }
        .cart-trust-box {
          margin-top: 24px;
          padding: 16px;
          background: linear-gradient(to right, rgba(16, 185, 129, 0.06), rgba(16, 185, 129, 0.12));
          border-radius: 18px;
          border: 1px solid rgba(16, 185, 129, 0.22);
          display: flex;
          gap: 14px;
          align-items: center;
        }
        .cart-trust-title { font-size: 14px; font-weight: 800; color: #065f46; }
        .cart-trust-sub   { font-size: 12px; font-weight: 600; color: #047857; opacity: 0.85; margin-top: 2px; }
        [data-theme="dark"] .cart-item-card h3 { color: #f8fafc !important; }
        [data-theme="dark"] .cart-page-root h1,
        [data-theme="dark"] .cart-page-root h2 { color: #f8fafc !important; }
        [data-theme="dark"] .cart-coupon-input { background: #0f172a; color: #f8fafc; border-color: rgba(148, 163, 184, 0.35); }
        [data-theme="dark"] .cart-guest-banner { background: rgba(37, 99, 235, 0.15); border-color: rgba(96, 165, 250, 0.35); color: #bfdbfe; }
        [data-theme="dark"] .cart-guest-banner a { color: #93c5fd !important; }
        [data-theme="dark"] .cart-voucher-panel { background: rgba(15, 23, 42, 0.55); border-color: rgba(148, 163, 184, 0.22); }
        [data-theme="dark"] .cart-voucher-title { color: #f8fafc; }
        [data-theme="dark"] .cart-voucher-count-pill { background: rgba(59, 130, 246, 0.22); color: #93c5fd; }
        [data-theme="dark"] .cart-voucher-applied { background: rgba(16, 185, 129, 0.12); border-color: rgba(52, 211, 153, 0.38); border-left-color: #10b981; }
        [data-theme="dark"] .cart-voucher-issuer-badge { background: rgba(59, 130, 246, 0.22); color: #93c5fd; }
        [data-theme="dark"] .cart-voucher-issuer-badge.verified { background: rgba(16, 185, 129, 0.25); color: #6ee7b7; }
        [data-theme="dark"] .cart-voucher-code { color: #93c5fd; }
        [data-theme="dark"] .cart-voucher-applied .cart-voucher-code { color: #6ee7b7; }
        [data-theme="dark"] .cart-voucher-remove-btn { background: rgba(239, 68, 68, 0.15); border-color: rgba(248, 113, 113, 0.35); color: #fca5a5; }
        [data-theme="dark"] .cart-voucher-applied-desc { color: #f1f5f9; }
        [data-theme="dark"] .cart-voucher-applied-calc { color: #6ee7b7; }
        [data-theme="dark"] .cart-voucher-meta-line { color: #94a3b8; }
        [data-theme="dark"] .cart-voucher-applied .cart-voucher-meta-line { color: #a7f3d0; }
        [data-theme="dark"] .cart-voucher-toggle-btn { color: #60a5fa; }
        [data-theme="dark"] .cart-voucher-card { background: rgba(30, 41, 59, 0.85); border-color: rgba(148, 163, 184, 0.24); border-left-color: #3b82f6; }
        [data-theme="dark"] .cart-voucher-card.is-best { background: linear-gradient(135deg, rgba(30, 41, 59, 0.92) 0%, rgba(30, 58, 138, 0.32) 100%); border-color: rgba(96, 165, 250, 0.4); border-left-color: #3b82f6; }
        [data-theme="dark"] .cart-voucher-card.is-active { background: rgba(6, 78, 59, 0.32); border-color: rgba(52, 211, 153, 0.4); border-left-color: #10b981; }
        [data-theme="dark"] .cart-voucher-card.is-ineligible { background: rgba(15, 23, 42, 0.65); border-left-color: #475569; }
        [data-theme="dark"] .cart-voucher-best-pill { background: rgba(245, 158, 11, 0.22); color: #fcd34d; }
        [data-theme="dark"] .cart-voucher-headline { color: #f8fafc; }
        [data-theme="dark"] .cart-voucher-hint-ok { color: #6ee7b7; }
        [data-theme="dark"] .cart-voucher-hint-warn { color: #fcd34d; }
        [data-theme="dark"] .cart-voucher-hint-muted { color: #94a3b8; }
        [data-theme="dark"] .cart-voucher-apply-btn.is-active { background: rgba(16, 185, 129, 0.24); color: #6ee7b7; }
        [data-theme="dark"] .cart-voucher-apply-btn:disabled:not(.is-active) { background: rgba(51, 65, 85, 0.8); color: #94a3b8; }
        [data-theme="dark"] .cart-voucher-error { background: rgba(127, 29, 29, 0.35); border-color: rgba(248, 113, 113, 0.35); color: #fca5a5; }
        [data-theme="dark"] .cart-freeship-hint { background: rgba(37, 99, 235, 0.16); border-color: rgba(96, 165, 250, 0.3); color: #bfdbfe; }
        [data-theme="dark"] .cart-savings-pill { background: rgba(16, 185, 129, 0.22); color: #6ee7b7; }
        [data-theme="dark"] .cart-trust-title { color: #6ee7b7; }
        [data-theme="dark"] .cart-trust-sub   { color: #a7f3d0; }
        @media (max-width: 1024px) {
          .cart-layout {
            grid-template-columns: minmax(0, 1fr);
            gap: 24px;
          }
          .cart-summary-aside {
            position: static;
          }
        }
        @media (max-width: 640px) {
          .cart-item-card {
            grid-template-columns: 84px minmax(0, 1fr);
            gap: 14px;
          }
          .cart-item-thumb {
            width: 84px;
            height: 84px;
          }
          .cart-item-actions {
            grid-column: 1 / -1;
            flex-direction: row;
            justify-content: space-between;
            align-items: center;
            width: 100%;
          }
        }
      `}</style>

      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 40, fontWeight: 950, letterSpacing: "-0.04em", color: "var(--market-text, #0f172a)", marginBottom: 6 }}>Giỏ hàng</h1>
        <p style={{ color: "var(--market-muted, #64748b)", fontSize: 16, fontWeight: 600 }}>Thiết kế bộ PC mơ ước, thanh toán linh hoạt.</p>
      </div>

      {!isAuthenticated && items.length > 0 && (
        <div className="cart-guest-banner">
          <span>💡 Bạn đang xem Giỏ hàng Khách. Khi đăng nhập, các linh kiện này sẽ tự động đồng bộ vào tài khoản của bạn.</span>
          <Link to="/login" state={{ from: { pathname: "/cart" } }} style={{ color: "#1d4ed8", fontWeight: 900, textDecoration: "underline" }}>Đăng nhập ngay</Link>
        </div>
      )}

      {errorMessage && (
        <div style={{ marginBottom: 32, padding: '16px 24px', background: 'rgba(239, 68, 68, 0.08)', borderRadius: 20, color: '#b91c1c', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>⚠️ {errorMessage}</span>
          <button onClick={() => setErrorMessage("")} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 800, fontSize: 18 }}>✕</button>
        </div>
      )}

      {items.length === 0 ? (
        <div style={{ ...SECTION_STYLE, textAlign: 'center', padding: "80px 40px" }}>
          <div style={{ fontSize: 80, marginBottom: 24, opacity: 0.3 }}>🛒</div>
          <h2 style={{ fontSize: 28, fontWeight: 900, marginBottom: 16 }}>Giỏ hàng siêu nhẹ</h2>
          <p style={{ color: "#64748b", marginBottom: 40, fontSize: 18 }}>Bạn chưa chọn linh kiện nào cả. Hãy lấp đầy giỏ hàng bằng sức mạnh công nghệ!</p>
          <Link to="/products" style={{ display: "inline-block", padding: "16px 40px", borderRadius: 16, background: "var(--market-primary)", color: "#fff", textDecoration: "none", fontWeight: 800 }}>Khám phá linh kiện</Link>
        </div>
      ) : (
        <div className="cart-layout">
          {/* Main List */}
          <div className="cart-items-col">
            {items.map((item) => {
              const isProcessing = processingItemId === String(item.id);
              const imgSrc = resolveProductImage({
                image_url: item.product?.imageUrl || item.variant?.imageUrl,
                category_name: item.product?.category?.name,
                name: item.product?.name
              });

              return (
                <article
                  key={item.id}
                  className="cart-item-card"
                  style={{
                    ...SECTION_STYLE,
                    opacity: isProcessing ? 0.6 : 1,
                  }}
                >
                  <div className="cart-item-thumb">
                    {imgSrc ? (
                      <img src={imgSrc} alt={item.product?.name} style={{ width: '85%', height: '85%', objectFit: 'contain' }} />
                    ) : (
                      <span style={{ fontSize: 44, filter: "grayscale(100%)", opacity: 0.2 }}>📦</span>
                    )}
                  </div>

                  <div className="cart-item-info">
                    <div className="cart-item-meta">
                       <span style={{ padding: '4px 10px', background: 'rgba(37, 99, 235, 0.1)', color: '#2563eb', borderRadius: 8, fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{item.product?.category?.name || "Linh kiện"}</span>
                       {item.variant?.sku && (
                         <span className="cart-sku-code" title={`#${item.variant.sku}`}>#{item.variant.sku}</span>
                       )}
                    </div>
                    <Link to={`/products/${item.product?.slug || item.product?.id}`} style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
                      <h3 className="cart-item-title">{item.product?.name}</h3>
                    </Link>
                    <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--market-muted, #64748b)' }}>{formatCurrency(item.unitPrice)} đ</div>
                  </div>

                  <div className="cart-item-actions">
                    <div style={{ fontWeight: 900, fontSize: 20, color: "var(--market-primary)", whiteSpace: "nowrap" }}>{formatCurrency(item.lineTotal)} đ</div>
                    
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ 
                        display: "flex", 
                        alignItems: "center", 
                        background: "var(--market-surface-soft, #f1f5f9)", 
                        borderRadius: 14, 
                        padding: '5px' 
                      }}>
                        <button type="button" className="qty-btn" onClick={() => handleUpdateQuantity(item.id, Number(item.quantity) - 1)} disabled={isProcessing}>−</button>
                        <div style={{ minWidth: 40, textAlign: "center", fontWeight: 900, fontSize: 15, color: "var(--market-text, #0f172a)" }}>{item.quantity}</div>
                        <button type="button" className="qty-btn" onClick={() => handleUpdateQuantity(item.id, Number(item.quantity) + 1)} disabled={isProcessing}>+</button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        disabled={isProcessing}
                        style={{ 
                          width: 44, height: 44, borderRadius: 14, border: "none", 
                          background: "rgba(239, 68, 68, 0.08)", color: "#ef4444", 
                          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                          flexShrink: 0
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.transform = "scale(1.05)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.08)'; e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.transform = "scale(1)"; }}
                        title="Xóa khỏi giỏ hàng"
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Checkout Summary */}
          <aside className="cart-summary-aside">
            <div className="cart-summary-card" style={SECTION_STYLE}>
              <h2 style={{ margin: "0 0 18px", fontSize: 22, fontWeight: 950, color: "var(--market-text, #0f172a)" }}>Tạm tính</h2>

              <div style={{ display: "grid", gap: 12, marginBottom: 22 }}>
                {/* Transparent Voucher Panel */}
                <div className="cart-voucher-panel">
                  <div className="cart-voucher-head">
                    <span className="cart-voucher-title">🏷️ {getCouponIssuerLabel()}</span>
                    {rankedCoupons.length > 0 && (
                      <span className="cart-voucher-count-pill">
                        {eligibleCouponCount > 0
                          ? `${eligibleCouponCount}/${rankedCoupons.length} mã dùng được`
                          : `${rankedCoupons.length} mã ưu đãi`}
                      </span>
                    )}
                  </div>

                  {/* Manual Code Input */}
                  <div className="cart-coupon-row">
                    <input
                      type="text"
                      className="cart-coupon-input"
                      placeholder="Nhập mã (VD: PCMALL10...)"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && couponInput.trim() && !isApplyingCoupon && !appliedCoupon) {
                          handleApplyCoupon();
                        }
                      }}
                      disabled={isApplyingCoupon || !!appliedCoupon}
                    />
                    {appliedCoupon ? (
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        style={{
                          padding: "10px 14px",
                          borderRadius: 12,
                          border: "none",
                          background: "#fee2e2",
                          color: "#dc2626",
                          fontWeight: 800,
                          fontSize: 13,
                          cursor: "pointer",
                          flexShrink: 0
                        }}
                      >
                        Gỡ mã
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleApplyCoupon()}
                        disabled={isApplyingCoupon || !couponInput.trim()}
                        style={{
                          padding: "10px 16px",
                          borderRadius: 12,
                          border: "none",
                          background: isApplyingCoupon || !couponInput.trim() ? "#94a3b8" : "var(--market-primary)",
                          color: "#fff",
                          fontWeight: 800,
                          fontSize: 13,
                          cursor: isApplyingCoupon || !couponInput.trim() ? "not-allowed" : "pointer",
                          flexShrink: 0
                        }}
                      >
                        {isApplyingCoupon ? "..." : "Áp dụng"}
                      </button>
                    )}
                  </div>

                  {couponMessage && couponMessage.type === "error" && (
                    <div className="cart-voucher-error">⚠️ {couponMessage.text}</div>
                  )}

                  {/* Applied Voucher Verification Card */}
                  {appliedSummary && (
                    <div className="cart-voucher-applied" data-testid="cart-applied-voucher">
                      <div className="cart-voucher-applied-top">
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", minWidth: 0 }}>
                          <span className="cart-voucher-issuer-badge verified">🏢 {appliedSummary.issuer}</span>
                          <span className="cart-voucher-code">{appliedSummary.code}</span>
                        </div>
                        <button
                          type="button"
                          className="cart-voucher-remove-btn"
                          onClick={handleRemoveCoupon}
                        >
                          Gỡ
                        </button>
                      </div>
                      <div className="cart-voucher-applied-desc">{appliedSummary.description}</div>
                      <div className="cart-voucher-applied-calc">✓ {appliedSummary.calculationNote}</div>
                      <div className="cart-voucher-meta-line">
                        {appliedSummary.scopeLabel}
                        {appliedSummary.expiryLabel ? ` · HSD: ${appliedSummary.expiryLabel}` : ""}
                        {" · Đã xác thực từ hệ thống"}
                      </div>
                    </div>
                  )}

                  {/* Toggle to switch voucher when one is already applied */}
                  {appliedSummary && rankedCoupons.length > 1 && (
                    <button
                      type="button"
                      className="cart-voucher-toggle-btn"
                      onClick={() => setShowVoucherListWhenApplied((prev) => !prev)}
                    >
                      {showVoucherListWhenApplied
                        ? "▴ Thu gọn danh sách voucher"
                        : `▾ Xem / đổi sang voucher khác (${rankedCoupons.length})`}
                    </button>
                  )}

                  {/* Transparent Voucher Cards List */}
                  {rankedCoupons.length > 0 && (!appliedSummary || showVoucherListWhenApplied) && (
                    <div className="cart-voucher-list">
                      {rankedCoupons.map((c) => {
                        const isActive = appliedSummary?.code === String(c.code || "").toUpperCase();
                        const metaLine = getCouponUsageMeta(c).join(" · ");
                        return (
                          <div
                            key={c.id || c.code}
                            className={`cart-voucher-card ${isActive ? "is-active" : c.isBest ? "is-best" : ""} ${!c.eligible ? "is-ineligible" : ""}`}
                          >
                            <div className="cart-voucher-card-top">
                              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", minWidth: 0 }}>
                                <span className={`cart-voucher-issuer-badge ${isActive ? "verified" : ""}`}>🏢 PC Mall</span>
                                <span className="cart-voucher-code">{c.code}</span>
                              </div>
                              {c.isBest && !isActive && (
                                <span className="cart-voucher-best-pill">★ Giảm sâu nhất</span>
                              )}
                            </div>

                            <div className="cart-voucher-headline">{getCouponDiscountHeadline(c)}</div>
                            <div className="cart-voucher-meta-line" title={getCouponDescriptionText(c)}>
                              {metaLine}
                            </div>

                            <div className="cart-voucher-card-foot">
                              {c.eligible ? (
                                <span className="cart-voucher-hint-ok">
                                  {c.estimatedDiscount > 0
                                    ? `Giảm dự kiến -${formatCurrency(c.estimatedDiscount)} đ`
                                    : "Đủ điều kiện áp dụng"}
                                </span>
                              ) : c.reason === "MIN_ORDER" ? (
                                <span className="cart-voucher-hint-warn">
                                  Mua thêm {formatCurrency(c.missingAmount)} đ để dùng mã
                                </span>
                              ) : (
                                <span className="cart-voucher-hint-muted">{c.statusLabel}</span>
                              )}

                              <button
                                type="button"
                                className={`cart-voucher-apply-btn ${isActive ? "is-active" : ""}`}
                                disabled={!c.eligible || isApplyingCoupon || isActive}
                                onClick={() => handleApplyCoupon(c.code)}
                              >
                                {isActive ? "Đang dùng" : c.eligible ? "Áp dụng" : c.statusLabel}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="cart-divider" />

                {/* Transparent 4-line Price Breakdown */}
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, color: "var(--market-muted, #64748b)", fontSize: 14.5, fontWeight: 650 }}>
                  <span>Tạm tính ({totalItemsCount} sản phẩm):</span>
                  <span style={{ fontWeight: 800, color: "var(--market-text, #1e293b)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    {formatCurrency(totalAmount)} đ
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, color: "var(--market-muted, #64748b)", fontSize: 14.5, fontWeight: 650 }}>
                  <span>Phí vận chuyển:</span>
                  {isFreeShipping ? (
                    <span style={{ fontWeight: 800, color: "#10b981", whiteSpace: "nowrap" }}>Miễn phí</span>
                  ) : (
                    <span style={{ fontWeight: 750, color: "var(--market-text, #475569)", whiteSpace: "nowrap" }}>
                      Tính ở bước thanh toán
                    </span>
                  )}
                </div>

                {!isFreeShipping && totalAmount > 0 && (
                  <div className="cart-freeship-hint">
                    🚚 Mua thêm <strong>{formatCurrency(missingForFreeship)} đ</strong> để được <strong>Miễn phí vận chuyển</strong> (đơn từ {formatCurrency(freeShippingThreshold)} đ).
                  </div>
                )}

                {appliedSummary && discountAmount > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, color: "#16a34a", fontSize: 14.5, fontWeight: 800 }}>
                    <span>Ưu đãi Voucher ({appliedSummary.code}):</span>
                    <span style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                      -{formatCurrency(discountAmount)} đ
                    </span>
                  </div>
                )}

                <div className="cart-divider" />

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, marginTop: 4 }}>
                  <span style={{ fontWeight: 900, fontSize: 17, color: "var(--market-text, #0f172a)" }}>Tổng thanh toán</span>
                  <div style={{ textAlign: "right" }}>
                    {discountAmount > 0 && (
                      <div style={{ fontSize: 13.5, color: "#94a3b8", textDecoration: "line-through", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                        {formatCurrency(totalAmount)} đ
                      </div>
                    )}
                    <div style={{ fontSize: 26, fontWeight: 950, color: "var(--market-primary)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                      {formatCurrency(finalTotal)} đ
                    </div>
                    {discountAmount > 0 && (
                      <div className="cart-savings-pill">
                        Tiết kiệm {formatCurrency(discountAmount)} đ
                      </div>
                    )}
                    <div style={{ fontSize: 12, color: "#94a3b8", fontWeight: 600, marginTop: 4 }}>(Đã tính thuế VAT)</div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gap: 14 }}>
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      navigate("/login", { state: { from: { pathname: "/checkout", state: { appliedCoupon } } } });
                      return;
                    }
                    navigate("/checkout", { state: { appliedCoupon } });
                  }}
                  style={{ 
                    height: 58, fontSize: 16, borderRadius: 18, border: "none", 
                    background: "linear-gradient(135deg, var(--market-primary), #1e40af)", 
                    color: "#fff", fontWeight: 900, cursor: "pointer",
                    boxShadow: "0 10px 25px rgba(32, 120, 202, 0.2)", transition: "all 0.2s",
                    padding: "0 16px"
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 15px 30px rgba(32, 120, 202, 0.3)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "0 10px 25px rgba(32, 120, 202, 0.2)"; }}
                >
                  {isAuthenticated ? "XÁC NHẬN THANH TOÁN" : "ĐĂNG NHẬP ĐỂ THANH TOÁN"}
                </button>
                <Link 
                  to="/products"
                  style={{ 
                    textAlign: 'center', padding: '12px', color: 'var(--market-muted, #64748b)', 
                    textDecoration: 'none', fontWeight: 800, fontSize: 15, transition: "color 0.2s"
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.color = "var(--market-primary)"}
                  onMouseLeave={(e) => e.currentTarget.style.color = "var(--market-muted, #64748b)"}
                >
                  ← Tiếp tục mua sắm
                </Link>
              </div>

              <div className="cart-trust-box">
                 <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(16, 185, 129, 0.15)', display: 'grid', placeItems: 'center', fontSize: 20, flexShrink: 0 }}>🛡️</div>
                 <div>
                    <div className="cart-trust-title">Bảo vệ giao dịch 100%</div>
                    <div className="cart-trust-sub">Mã hóa end-to-end cao cấp</div>
                 </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
