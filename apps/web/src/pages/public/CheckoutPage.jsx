import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";

import { useAuth } from "../../hooks/useAuth";
import { getCart } from "../../services/cart.service";
import { refreshCart } from "../../store/cartStore";
import { createOrder, createVnpayUrl } from "../../services/order.service";
import { getAvailableCoupons, validateCoupon } from "../../services/coupon.service";
import {
  createMyAddress,
  deleteMyAddress,
  getMyAddresses,
  updateCurrentProfile,
  updateMyAddress
} from "../../services/auth.service";
import { BANK_ACCOUNT_CONFIG } from "../../config/bank-account";
import { getPublicStoreInfo } from "../../services/store-info.service";
import { routeConfig } from "../../routes/routeConfig";
import { resolveProductImage } from "../../utils/productImage";
import { buildOrderExtrasNote, getVatTaxIdFeedback, validateVatTaxId } from "../../utils/orderExtras";
import {
  getAppliedCouponSummary,
  getCouponDescriptionText,
  getCouponDiscountHeadline,
  getCouponUsageMeta,
  rankCouponsForCart
} from "../../utils/couponDisplay";
import { InstallmentCalculatorCard } from "../../components/marketplace/InstallmentCalculatorCard";
import "../../styles/checkout-modern.css";

/* ── Crisp SVG Icons ─────────────────────────────────────────────────────── */
const MapPinIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
);

const PackageIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m16.5 9.4-9-5.19" />
    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
    <line x1="12" y1="22.08" x2="12" y2="12" />
  </svg>
);

const CreditCardIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
    <line x1="1" y1="10" x2="23" y2="10" />
  </svg>
);

const ShieldCheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const TicketIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
    <path d="M13 5v2M13 17v2M13 11v2" />
  </svg>
);

const TruckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="3" width="15" height="13" rx="1" />
    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
    <circle cx="5.5" cy="18.5" r="2.5" />
    <circle cx="18.5" cy="18.5" r="2.5" />
  </svg>
);

const CopyIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const CheckIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

const SpinnerIcon = () => (
  <svg className="ck-spinner" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/* ── Constants & Helpers ─────────────────────────────────────────────────── */
const EMPTY_ADDRESS = {
  full_name: "",
  phone: "",
  province: "",
  district: "",
  ward: "",
  address_line: ""
};

const STORAGE_KEYS = {
  addressId: "checkout_address_id",
  paymentMethod: "checkout_payment_method",
  note: "checkout_note",
  addressDraft: "checkout_address_draft_v2",
  directDraft: "checkout_direct_draft_v1",
  lastCreatedOrderId: "checkout_last_created_order_id"
};

function localizeCheckoutApiError(rawMessage) {
  const text = String(rawMessage || "").trim();
  const lower = text.toLowerCase();
  if (!text) {
    return "Đặt hàng thất bại. Vui lòng kiểm tra lại thông tin và thử lại.";
  }
  if (lower.includes("cart is empty")) {
    return "Giỏ hàng đã được tạo thành đơn hàng trước đó hoặc hiện đang trống. Bạn có thể vào mục Đơn hàng để thanh toán lại hoặc đổi sang COD / VietQR.";
  }
  if (lower.includes("insufficient stock")) {
    return "Một số linh kiện trong giỏ vừa thay đổi tồn kho và không đủ số lượng. Vui lòng kiểm tra lại giỏ hàng.";
  }
  if (lower.includes("shipping address not found")) {
    return "Địa chỉ nhận hàng không còn tồn tại. Vui lòng chọn hoặc thêm địa chỉ giao hàng mới.";
  }
  return text;
}

const PAYMENT_METHODS = [
  {
    value: "BANK_TRANSFER",
    label: "Chuyển khoản VietQR",
    shortLabel: "VietQR",
    recommended: true,
    tone: "#2563eb",
    description: "Quét mã trên App ngân hàng, SePay tự động xác nhận đơn trong 2–5 giây.",
    brands: [
      { label: "VietQR", style: "vietqr" },
      { label: "Napas 247", style: "napas" }
    ]
  },
  {
    value: "VNPAY",
    label: "Cổng thanh toán VNPay",
    shortLabel: "VNPay",
    recommended: false,
    tone: "#005baa",
    description: "Thẻ ATM nội địa, VNPay QR, thẻ quốc tế Visa / Mastercard / JCB.",
    brands: [
      { label: "VNPAY", style: "vnpay" },
      { label: "ATM / VISA / MC", style: "card" }
    ]
  },
  {
    value: "COD",
    label: "Thanh toán khi nhận hàng",
    shortLabel: "COD",
    recommended: false,
    tone: "#059669",
    description: "Kiểm tra ngoại quan linh kiện trước khi thanh toán tiền mặt.",
    brands: [{ label: "COD • Miễn phụ phí", style: "cod" }]
  }
];

const VALID_PAYMENT_METHODS = PAYMENT_METHODS.map((m) => m.value);

function generateCheckoutIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `checkout-${crypto.randomUUID()}`;
  }
  return `checkout-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("vi-VN");
}

function formatBankAccountDisplay(accountNumber) {
  const digits = String(accountNumber || "").replace(/\s+/g, "");
  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return digits.replace(/(.{4})/g, "$1 ").trim();
}

function getEstimatedDeliveryRange() {
  const now = new Date();
  const minDate = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const maxDate = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const fmt = (d) =>
    d.toLocaleDateString("vi-VN", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit"
    });
  return `${fmt(minDate)} – ${fmt(maxDate)}`;
}

function getUserFullName(user) {
  return user?.fullName || user?.full_name || "";
}

function getUserPhone(user) {
  return user?.phone || "";
}

function getAddressFullName(address, fallbackUser) {
  return address?.fullName || address?.full_name || getUserFullName(fallbackUser) || "";
}

function getAddressLine(address) {
  return address?.addressLine || address?.address_line || "";
}

function formatAddressDisplay(address) {
  if (!address) return "";
  return [getAddressLine(address), address.ward, address.district, address.province].filter(Boolean).join(", ");
}

function loadStoredAddressDraft() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.addressDraft);
    if (!raw) return null;
    return { ...EMPTY_ADDRESS, ...JSON.parse(raw) };
  } catch {
    return null;
  }
}

function loadDirectCheckoutDraft() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.directDraft);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

/* ── Main One-Page Checkout Component ────────────────────────────────────── */
export function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, authState, refreshProfile } = useAuth();

  const [currentUser, setCurrentUser] = useState(authState?.user);
  const [cart, setCart] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [directCheckoutDraft, setDirectCheckoutDraft] = useState(() => loadDirectCheckoutDraft());
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [appliedCoupon, setAppliedCoupon] = useState(() => location.state?.appliedCoupon || null);
  const [couponInput, setCouponInput] = useState(() => location.state?.appliedCoupon?.code || "");
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [couponMessage, setCouponMessage] = useState(null);

  const [formValues, setFormValues] = useState(() => {
    const savedMethod = localStorage.getItem(STORAGE_KEYS.paymentMethod) || "";
    const validSavedMethod = VALID_PAYMENT_METHODS.includes(savedMethod) ? savedMethod : "BANK_TRANSFER";
    return {
      addressId: localStorage.getItem(STORAGE_KEYS.addressId) || "",
      paymentMethod: validSavedMethod,
      deliveryMode: "STANDARD",
      note: localStorage.getItem(STORAGE_KEYS.note) || ""
    };
  });

  const [phoneInput, setPhoneInput] = useState(() => getUserPhone(authState?.user));
  const [isUpdatingPhone, setIsUpdatingPhone] = useState(false);
  const [copiedBankAccount, setCopiedBankAccount] = useState(false);

  const [showAddressModal, setShowAddressModal] = useState(false);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [newAddress, setNewAddress] = useState(() => loadStoredAddressDraft() || EMPTY_ADDRESS);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [requiresPcAssembly, setRequiresPcAssembly] = useState(false);
  const [requestVatInvoice, setRequestVatInvoice] = useState(false);
  const [vatForm, setVatForm] = useState({
    companyName: "",
    taxId: "",
    email: authState?.user?.email || "",
    address: ""
  });
  const [vatTouched, setVatTouched] = useState({
    companyName: false,
    taxId: false,
    email: false
  });
  const vatSectionRef = useRef(null);

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showOrdersShortcut, setShowOrdersShortcut] = useState(false);
  const [recentOrderId, setRecentOrderId] = useState(() => sessionStorage.getItem(STORAGE_KEYS.lastCreatedOrderId) || "");
  const [toast, setToast] = useState({ type: "", message: "" });
  const idempotencyKeyRef = useRef({ fingerprint: "", key: "" });

  const [storeInfo, setStoreInfo] = useState({
    bankName: BANK_ACCOUNT_CONFIG.bankName,
    bankAccountNumber: BANK_ACCOUNT_CONFIG.accountNumber,
    bankAccountHolder: BANK_ACCOUNT_CONFIG.accountHolder,
    storeAddress: BANK_ACCOUNT_CONFIG.address,
    transferNotePrefix: BANK_ACCOUNT_CONFIG.transferNote
  });

  useEffect(() => {
    let mounted = true;
    getPublicStoreInfo()
      .then((info) => {
        if (mounted && info) setStoreInfo(info);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!toast.message) return undefined;
    const timer = window.setTimeout(() => setToast({ type: "", message: "" }), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.paymentMethod, formValues.paymentMethod);
  }, [formValues.paymentMethod]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.note, formValues.note);
  }, [formValues.note]);

  useEffect(() => {
    if (formValues.addressId) {
      localStorage.setItem(STORAGE_KEYS.addressId, formValues.addressId);
    } else {
      localStorage.removeItem(STORAGE_KEYS.addressId);
    }
  }, [formValues.addressId]);

  useEffect(() => {
    if (isAuthenticated) {
      refreshProfile().then((updatedUser) => {
        if (updatedUser) {
          setCurrentUser(updatedUser);
          setPhoneInput((prev) => prev || updatedUser.phone || "");
        }
      });
    }
  }, [isAuthenticated, refreshProfile]);

  useEffect(() => {
    if (authState?.user) {
      setCurrentUser(authState.user);
      setPhoneInput((prev) => prev || getUserPhone(authState.user));
    }
  }, [authState?.user]);

  useEffect(() => {
    if (currentUser) {
      setNewAddress((prev) => ({
        ...prev,
        full_name: prev.full_name || getUserFullName(currentUser),
        phone: prev.phone || getUserPhone(currentUser)
      }));
      if (currentUser.email) {
        setVatForm((prev) => ({
          ...prev,
          email: prev.email || currentUser.email
        }));
      }
    }
  }, [currentUser]);

  useEffect(() => {
    const hasDraft = Object.values(newAddress).some((v) => String(v || "").trim());
    if (hasDraft) localStorage.setItem(STORAGE_KEYS.addressDraft, JSON.stringify(newAddress));
    else localStorage.removeItem(STORAGE_KEYS.addressDraft);
  }, [newAddress]);

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }

    async function initCheckout() {
      try {
        setLoading(true);
        const [addrRes, couponsRes] = await Promise.all([
          getMyAddresses(),
          getAvailableCoupons().catch(() => ({ data: [] }))
        ]);
        const addrData = addrRes?.data || addrRes || [];
        const couponsList = couponsRes?.data || couponsRes || [];
        setAvailableCoupons(Array.isArray(couponsList) ? couponsList : []);

        if (directCheckoutDraft?.items?.length) {
          setCart({
            items: directCheckoutDraft.items,
            subtotal: Number(directCheckoutDraft.totalAmount || 0),
            itemCount: Number(
              directCheckoutDraft.totalItems ||
                directCheckoutDraft.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
            ),
            totalAmount: Number(directCheckoutDraft.totalAmount || 0),
            totalItems: Number(
              directCheckoutDraft.totalItems ||
                directCheckoutDraft.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
            )
          });
        } else {
          const cartRes = await getCart();
          const loadedCart = cartRes?.data || cartRes;
          setCart(loadedCart);
          if ((loadedCart?.items || []).length > 0) {
            sessionStorage.removeItem(STORAGE_KEYS.lastCreatedOrderId);
            setRecentOrderId("");
          }
        }

        setAddresses(addrData);
        if (addrData.length > 0) {
          const storedAddrId = localStorage.getItem(STORAGE_KEYS.addressId);
          const validStored = addrData.some((a) => String(a.id) === storedAddrId);
          const resolvedId = validStored ? String(storedAddrId) : String(addrData[0].id);
          setFormValues((prev) => ({ ...prev, addressId: resolvedId }));
        }
      } catch {
        setErrorMessage("Không thể tải thông tin thanh toán.");
      } finally {
        setLoading(false);
      }
    }

    initCheckout();
  }, [isAuthenticated, directCheckoutDraft]);

  // Re-sync live cart if user returns via Browser Back (BFCache) from VNPay / external gateway
  useEffect(() => {
    if (!isAuthenticated || directCheckoutDraft?.items?.length) return undefined;

    async function handlePageShow(event) {
      const navEntry = performance.getEntriesByType?.("navigation")?.[0];
      const isBackForward = Boolean(event?.persisted || navEntry?.type === "back_forward");
      if (!isBackForward) return;

      try {
        const [cartRes] = await Promise.all([getCart(), refreshCart().catch(() => {})]);
        const latestCart = cartRes?.data || cartRes;
        setCart(latestCart);
        setRecentOrderId(sessionStorage.getItem(STORAGE_KEYS.lastCreatedOrderId) || "");
        setErrorMessage("");
        setShowOrdersShortcut(false);
      } catch {
        // Silent fallback; user can still refresh manually
      }
    }

    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [isAuthenticated, directCheckoutDraft]);

  const items = useMemo(() => cart?.items || [], [cart]);
  const totalAmount = Number(cart?.totalAmount || 0);
  const freeShippingThreshold = Number(storeInfo?.freeShippingThreshold ?? 5000000);
  const defaultShippingFee = Number(storeInfo?.defaultShippingFee ?? 30000);
  const shippingFee = totalAmount <= 0 || totalAmount >= freeShippingThreshold ? 0 : defaultShippingFee;
  const missingForFreeship = Math.max(0, freeShippingThreshold - totalAmount);
  const freeshipProgress = freeShippingThreshold > 0 ? Math.min(100, Math.round((totalAmount / freeShippingThreshold) * 100)) : 100;

  const discountAmount = Number(appliedCoupon?.discountAmount || 0);
  const finalAmount = useMemo(() => Math.max(0, totalAmount - discountAmount + shippingFee), [totalAmount, discountAmount, shippingFee]);
  const totalSavedAmount = discountAmount + (shippingFee === 0 && totalAmount > 0 ? defaultShippingFee : 0);
  const estimatedDelivery = useMemo(() => getEstimatedDeliveryRange(), []);

  const selectedPaymentOption = useMemo(
    () => PAYMENT_METHODS.find((m) => m.value === formValues.paymentMethod) || PAYMENT_METHODS[0],
    [formValues.paymentMethod]
  );
  const selectedAddress = useMemo(
    () => addresses.find((a) => String(a.id) === String(formValues.addressId)) || addresses[0] || null,
    [addresses, formValues.addressId]
  );

  const currentFullName = getUserFullName(currentUser);
  const currentPhone = getUserPhone(currentUser);
  const effectivePhone = String(phoneInput || "").trim() || currentPhone || selectedAddress?.phone || "";
  const hasPhoneValue = Boolean(effectivePhone);

  // Rank available vouchers by eligibility & estimated savings (reads real minOrderValue + userRemainingUses)
  const rankedCoupons = useMemo(
    () => rankCouponsForCart(availableCoupons, totalAmount, shippingFee),
    [availableCoupons, totalAmount, shippingFee]
  );

  const eligibleCouponCount = useMemo(() => rankedCoupons.filter((c) => c.eligible).length, [rankedCoupons]);
  const appliedCouponSummary = useMemo(
    () => getAppliedCouponSummary(appliedCoupon, availableCoupons),
    [appliedCoupon, availableCoupons]
  );

  // Real-time VAT e-Invoice validation states
  const vatTaxIdFeedback = useMemo(() => getVatTaxIdFeedback(vatForm.taxId), [vatForm.taxId]);
  const vatTaxIdTrimmed = String(vatForm.taxId || "").trim();
  const showVatTaxIdError =
    requestVatInvoice &&
    !vatTaxIdFeedback.valid &&
    (vatTouched.taxId || (vatTaxIdTrimmed.length > 0 && (vatTaxIdFeedback.level === "invalid_chars" || vatTaxIdFeedback.level === "invalid_format")));
  const showVatTaxIdValid = requestVatInvoice && vatTaxIdTrimmed.length > 0 && vatTaxIdFeedback.valid;

  const showVatCompanyError = requestVatInvoice && vatTouched.companyName && !String(vatForm.companyName || "").trim();
  const vatEmailTrimmed = String(vatForm.email || "").trim();
  const showVatEmailError =
    requestVatInvoice &&
    vatEmailTrimmed.length > 0 &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vatEmailTrimmed) &&
    (vatTouched.email || vatEmailTrimmed.includes("@"));

  function validatePhone(phone) {
    return /^(0|\+84)(\d{9,10})$/.test(String(phone).replace(/\s/g, ""));
  }

  async function handleCopyBankAccount(rawAccountNumber) {
    const text = String(rawAccountNumber || "").trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopiedBankAccount(true);
    window.setTimeout(() => setCopiedBankAccount(false), 2000);
  }

  async function handleSavePhone(e) {
    e.preventDefault();
    if (!phoneInput.trim() || !validatePhone(phoneInput)) {
      setErrors((prev) => ({ ...prev, phone: "Số điện thoại Việt Nam không hợp lệ (9–10 chữ số)" }));
      return;
    }
    try {
      setIsUpdatingPhone(true);
      setErrors((prev) => ({ ...prev, phone: "" }));
      await updateCurrentProfile({ full_name: currentFullName, phone: phoneInput.trim() });
      const updated = await refreshProfile();
      if (updated) {
        setCurrentUser(updated);
        setPhoneInput(getUserPhone(updated));
      }
      setToast({ type: "success", message: "Đã lưu số điện thoại nhận hàng!" });
    } catch {
      setToast({ type: "error", message: "Không thể cập nhật số điện thoại." });
    } finally {
      setIsUpdatingPhone(false);
    }
  }

  async function handleApplyCoupon(codeOverride) {
    const codeToValidate = typeof codeOverride === "string" ? codeOverride : couponInput;
    if (!String(codeToValidate || "").trim()) return;
    try {
      setIsApplyingCoupon(true);
      setCouponMessage(null);
      const res = await validateCoupon({
        code: String(codeToValidate).trim(),
        totalAmount,
        orderAmount: totalAmount,
        shippingFee,
        items: items.map((item) => ({
          productId: Number(item.productId || item.product?.id || 0),
          categoryId: Number(item.product?.category?.id || item.product?.category_id || item.categoryId || 0),
          unitPrice: Number(item.unitPrice || item.price || 0),
          quantity: Number(item.quantity || 1),
          lineTotal: Number(item.lineTotal || Number(item.unitPrice || 0) * Number(item.quantity || 1))
        }))
      });
      const data = res?.data || res;
      if (data) {
        setCouponInput(data.code || String(codeToValidate).trim().toUpperCase());
        setAppliedCoupon(data);
        setCouponMessage({
          type: "success",
          text: `Đã áp dụng ${data.code || String(codeToValidate).toUpperCase()}: -${formatCurrency(data.discountAmount)} đ`
        });
        setShowVoucherModal(false);
        setToast({ type: "success", message: `Áp dụng mã ${data.code} thành công (-${formatCurrency(data.discountAmount)} đ)` });
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Mã giảm giá không hợp lệ";
      setAppliedCoupon(null);
      setCouponMessage({ type: "error", text: msg });
    } finally {
      setIsApplyingCoupon(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponMessage(null);
  }

  function resetAddressDraft() {
    localStorage.removeItem(STORAGE_KEYS.addressDraft);
    setNewAddress({
      ...EMPTY_ADDRESS,
      full_name: currentFullName,
      phone: currentPhone
    });
  }

  async function handleSaveAddress(e) {
    e.preventDefault();
    if (!newAddress.full_name.trim()) {
      setErrors((p) => ({ ...p, addr_fullName: "Vui lòng nhập họ tên" }));
      return;
    }
    if (!newAddress.phone.trim() || !validatePhone(newAddress.phone)) {
      setErrors((p) => ({ ...p, addr_phone: "Số điện thoại nhận hàng không hợp lệ" }));
      return;
    }
    if (!newAddress.province.trim() || !newAddress.district.trim() || !newAddress.ward.trim() || !newAddress.address_line.trim()) {
      setErrors((p) => ({ ...p, addr_line: "Vui lòng điền đầy đủ Tỉnh/TP, Quận/Huyện, Phường/Xã và số nhà" }));
      return;
    }

    try {
      setIsSavingAddress(true);
      setErrors({});
      if (editingAddressId) {
        const res = await updateMyAddress(editingAddressId, {
          fullName: newAddress.full_name,
          phone: newAddress.phone,
          province: newAddress.province,
          district: newAddress.district,
          ward: newAddress.ward,
          addressLine: newAddress.address_line
        });
        const updatedDetails = res?.data || res;
        setAddresses((prev) => prev.map((a) => (a.id === editingAddressId ? { ...a, ...updatedDetails } : a)));
        setFormValues((prev) => ({ ...prev, addressId: String(editingAddressId) }));
        setToast({ type: "success", message: "Cập nhật địa chỉ thành công!" });
      } else {
        const res = await createMyAddress(newAddress);
        const createdDetails = res?.data?.data || res?.data || res;
        setAddresses((prev) => [createdDetails, ...prev]);
        setFormValues((prev) => ({ ...prev, addressId: String(createdDetails.id) }));
        setToast({ type: "success", message: "Đã thêm địa chỉ giao hàng mới!" });
      }

      setShowAddressForm(false);
      setEditingAddressId(null);
      resetAddressDraft();
      setShowAddressModal(false);
    } catch (error) {
      setToast({
        type: "error",
        message: axios.isAxiosError(error) ? error.response?.data?.message || "Lỗi lưu địa chỉ" : error?.message
      });
    } finally {
      setIsSavingAddress(false);
    }
  }

  function handleStartEditAddress(addr, e) {
    if (e) e.stopPropagation();
    setEditingAddressId(addr.id);
    setNewAddress({
      full_name: addr.fullName || addr.full_name || "",
      phone: addr.phone || "",
      province: addr.province || "",
      district: addr.district || "",
      ward: addr.ward || "",
      address_line: addr.addressLine || addr.address_line || ""
    });
    setShowAddressForm(true);
  }

  async function handleDeleteAddress(addressId, e) {
    if (e) e.stopPropagation();
    if (!window.confirm("Bạn có chắc chắn muốn xóa địa chỉ này?")) return;
    try {
      await deleteMyAddress(addressId);
      setAddresses((prev) => {
        const next = prev.filter((a) => a.id !== addressId);
        if (formValues.addressId === String(addressId)) {
          setFormValues((p) => ({ ...p, addressId: next[0] ? String(next[0].id) : "" }));
        }
        return next;
      });
      setToast({ type: "success", message: "Đã xóa địa chỉ." });
    } catch {
      setToast({ type: "error", message: "Không thể xóa địa chỉ." });
    }
  }

  async function handleSubmitOrder(event) {
    if (event) event.preventDefault();

    if (!effectivePhone) {
      setErrorMessage("Vui lòng bổ sung số điện thoại nhận hàng trước khi đặt hàng.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (!selectedAddress) {
      setErrorMessage("Vui lòng thêm và chọn địa chỉ nhận hàng trước khi đặt hàng.");
      setShowAddressModal(true);
      setShowAddressForm(true);
      return;
    }
    if (!VALID_PAYMENT_METHODS.includes(formValues.paymentMethod)) {
      setErrorMessage("Vui lòng chọn phương thức thanh toán hợp lệ.");
      return;
    }
    if (requestVatInvoice) {
      const nextTouched = { companyName: true, taxId: true, email: true };
      if (!String(vatForm.companyName || "").trim()) {
        setVatTouched(nextTouched);
        setErrorMessage("Vui lòng nhập Tên công ty / Đơn vị để xuất hóa đơn VAT.");
        vatSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (!validateVatTaxId(vatForm.taxId)) {
        setVatTouched(nextTouched);
        setErrorMessage(getVatTaxIdFeedback(vatForm.taxId).message);
        vatSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (vatForm.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(vatForm.email).trim())) {
        setVatTouched(nextTouched);
        setErrorMessage("Email nhận hóa đơn VAT điện tử không hợp lệ.");
        vatSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setErrorMessage("");

      const shippingAddressStr = `${getAddressFullName(selectedAddress, currentUser)} - ${selectedAddress.phone || effectivePhone} - ${formatAddressDisplay(selectedAddress)}`;
      const combinedNote = buildOrderExtrasNote({
        deliveryMode: formValues.deliveryMode,
        requiresPcAssembly,
        vatInvoice: requestVatInvoice ? vatForm : null,
        customerNote: formValues.note
      });

      const orderItemsPayload = directCheckoutDraft?.items?.length
        ? directCheckoutDraft.items.map((item) => ({
            productId: Number(item.productId || item.product?.id || 0),
            productVariantId: Number(item.productVariantId || item.variant?.id || 0),
            quantity: Number(item.quantity || 1)
          }))
        : undefined;

      const orderPayload = {
        shippingAddress: shippingAddressStr,
        addressId: Number(selectedAddress.id),
        paymentMethod: formValues.paymentMethod,
        couponCode: appliedCoupon?.code || undefined,
        note: combinedNote,
        ...(orderItemsPayload ? { items: orderItemsPayload } : {})
      };

      const itemsFingerprint = (items || [])
        .map((it) => `${it.productVariantId || it.variant?.id || it.id}:${it.quantity}`)
        .join(",");
      const currentFingerprint = JSON.stringify({ orderPayload, itemsFingerprint });
      if (idempotencyKeyRef.current.fingerprint !== currentFingerprint || !idempotencyKeyRef.current.key) {
        idempotencyKeyRef.current = {
          fingerprint: currentFingerprint,
          key: generateCheckoutIdempotencyKey()
        };
      }

      const response = await createOrder(orderPayload, {
        idempotencyKey: idempotencyKeyRef.current.key
      });
      idempotencyKeyRef.current = { fingerprint: "", key: "" };

      const order = response?.data?.data || response?.data || response;

      if (order?.id) {
        sessionStorage.setItem(STORAGE_KEYS.lastCreatedOrderId, String(order.id));
        setRecentOrderId(String(order.id));
      }

      await refreshCart().catch(() => {});

      localStorage.removeItem(STORAGE_KEYS.addressId);
      localStorage.removeItem(STORAGE_KEYS.note);
      localStorage.removeItem(STORAGE_KEYS.addressDraft);
      sessionStorage.removeItem(STORAGE_KEYS.directDraft);
      setDirectCheckoutDraft(null);
      setCart({ items: [], totalAmount: 0, totalItems: 0 });

      if (formValues.paymentMethod === "VNPAY") {
        try {
          const urlRes = await createVnpayUrl(order.id, { amount: finalAmount });
          const urlData = urlRes?.data?.data || urlRes?.data || urlRes;
          if (urlData?.paymentUrl) {
            window.location.href = urlData.paymentUrl;
            return;
          }
          throw new Error("Không lấy được liên kết thanh toán VNPay.");
        } catch (vnpayError) {
          const initErr =
            vnpayError?.response?.data?.message ||
            vnpayError?.message ||
            "Không thể mở cổng thanh toán VNPay lúc này. Đơn hàng đã được tạo, bạn có thể bấm thanh toán lại bên dưới.";
          navigate(routeConfig.public.orderDetail.replace(":orderId", String(order.id)), {
            replace: true,
            state: { createdOrderId: order.id, paymentMethod: "VNPAY", paymentInitError: initErr }
          });
          return;
        }
      }

      if (formValues.paymentMethod === "BANK_TRANSFER") {
        navigate(routeConfig.public.paymentVietQr.replace(":orderId", String(order.id)), {
          replace: true,
          state: { createdOrderId: order.id, paymentMethod: "BANK_TRANSFER" }
        });
        return;
      }

      navigate("/orders", {
        replace: true,
        state: { createdOrderId: order.id, paymentMethod: formValues.paymentMethod }
      });
    } catch (error) {
      const rawMsg = error?.response?.data?.message || error?.message || "";
      const isCartEmpty = String(rawMsg).toLowerCase().includes("cart is empty");
      setShowOrdersShortcut(isCartEmpty);
      setErrorMessage(localizeCheckoutApiError(rawMsg));
      if (isCartEmpty) {
        Promise.all([getCart(), refreshCart().catch(() => {})])
          .then(([cartRes]) => {
            if (cartRes) setCart(cartRes?.data || cartRes);
          })
          .catch(() => {});
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  /* ── Guard States ──────────────────────────────────────────────────────── */
  if (!isAuthenticated) {
    return (
      <div style={{ minHeight: "62vh", display: "grid", placeItems: "center", padding: 20 }}>
        <div className="ck-card" style={{ maxWidth: 460, width: "100%", padding: 34, textAlign: "center", display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 900 }}>Yêu cầu đăng nhập</h2>
          <p style={{ margin: 0, color: "#64748b", fontSize: 14.5, lineHeight: 1.6 }}>
            Vui lòng đăng nhập tài khoản PC Mall để tiến hành thanh toán và theo dõi bảo hành điện tử.
          </p>
          <div style={{ marginTop: 6 }}>
            <Link
              to="/login"
              state={{ from: { pathname: "/checkout" } }}
              className="ck-submit-btn"
              style={{ textDecoration: "none" }}
            >
              Đăng nhập ngay
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="ck-shell" style={{ display: "grid", gap: 18 }}>
        <div style={{ height: 42, width: 280, borderRadius: 12, background: "#e2e8f0" }} />
        <div className="ck-grid">
          <div style={{ display: "grid", gap: 16 }}>
            <div style={{ height: 140, borderRadius: 22, background: "#f1f5f9" }} />
            <div style={{ height: 220, borderRadius: 22, background: "#f1f5f9" }} />
            <div style={{ height: 260, borderRadius: 22, background: "#f1f5f9" }} />
          </div>
          <div style={{ height: 420, borderRadius: 22, background: "#f1f5f9" }} />
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div style={{ minHeight: "58vh", display: "grid", placeItems: "center", padding: 20 }}>
        <div className="ck-card" style={{ maxWidth: 480, width: "100%", padding: 36, textAlign: "center", display: "grid", gap: 14 }}>
          {recentOrderId ? (
            <>
              <div style={{ fontSize: 40, lineHeight: 1 }}>🧾</div>
              <h2 className="ck-card-title" style={{ justifyContent: "center", fontSize: 22 }}>
                Đơn hàng #{recentOrderId} đã được khởi tạo
              </h2>
              <p className="ck-addon-desc" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
                Giỏ hàng trước đó của bạn đã được chuyển thành <strong>Đơn hàng #{recentOrderId}</strong>. Bạn có thể vào chi tiết đơn hàng để thanh toán lại VNPay hoặc đổi nhanh sang VietQR / COD mà không cần đặt lại.
              </p>
              <Link
                to={routeConfig.public.orderDetail.replace(":orderId", String(recentOrderId))}
                className="ck-submit-btn"
                style={{ textDecoration: "none", marginTop: 4 }}
              >
                Xem &amp; thanh toán đơn #{recentOrderId}
              </Link>
              <Link
                to="/products"
                className="ck-btn-link"
                style={{ textDecoration: "none", justifyContent: "center" }}
              >
                Tiếp tục mua sắm linh kiện
              </Link>
            </>
          ) : (
            <>
              <h2 className="ck-card-title" style={{ justifyContent: "center", fontSize: 24 }}>
                Giỏ hàng của bạn đang trống
              </h2>
              <p className="ck-addon-desc" style={{ margin: 0, fontSize: 14.5 }}>
                Hãy chọn thêm linh kiện hoặc cấu hình PC yêu thích trước khi thanh toán.
              </p>
              <Link to="/products" className="ck-submit-btn" style={{ textDecoration: "none" }}>
                Khám phá sản phẩm
              </Link>
              <Link to="/orders" className="ck-btn-link" style={{ textDecoration: "none", justifyContent: "center" }}>
                Xem Đơn hàng của tôi
              </Link>
            </>
          )}
        </div>
      </div>
    );
  }

  const bankName = storeInfo.bankName || BANK_ACCOUNT_CONFIG.bankName;
  const bankAccountNumber = storeInfo.bankAccountNumber || BANK_ACCOUNT_CONFIG.accountNumber;
  const bankAccountHolder = storeInfo.bankAccountHolder || BANK_ACCOUNT_CONFIG.accountHolder;
  const transferPrefix = storeInfo.transferNotePrefix || "PCMALL";

  return (
    <div className="ck-shell">
      {/* Floating Toast */}
      {toast.message ? (
        <div
          style={{
            position: "fixed",
            top: 22,
            right: 22,
            zIndex: 10050,
            padding: "12px 18px",
            borderRadius: 14,
            background: toast.type === "error" ? "#fef2f2" : "#0f172a",
            color: toast.type === "error" ? "#b91c1c" : "#ffffff",
            border: toast.type === "error" ? "1px solid #fecaca" : "1px solid rgba(255,255,255,0.12)",
            boxShadow: "0 16px 36px rgba(15, 23, 42, 0.22)",
            fontSize: 13.5,
            fontWeight: 750
          }}
        >
          {toast.message}
        </div>
      ) : null}

      {/* Topbar + 3-Step Checkout Progress */}
      <header className="ck-topbar">
        <div className="ck-topbar-left">
          <nav className="ck-breadcrumb" aria-label="Breadcrumb">
            <Link to="/cart">Giỏ hàng</Link>
            <span>/</span>
            <span className="ck-breadcrumb-current">Thanh toán</span>
          </nav>
          <h1 className="ck-title">Thanh toán đơn hàng</h1>
        </div>

        <div className="ck-topbar-right">
          <div className="ck-stepper" aria-label="Tiến trình đặt hàng">
            <Link to="/cart" className="ck-step-item done">
              <span className="ck-step-dot">✓</span>
              <span>Giỏ hàng</span>
            </Link>
            <span className="ck-step-sep" />
            <span className="ck-step-item active">
              <span className="ck-step-dot">2</span>
              <span>Thanh toán</span>
            </span>
            <span className="ck-step-sep" />
            <span className="ck-step-item">
              <span className="ck-step-dot">3</span>
              <span>Hoàn tất</span>
            </span>
          </div>
          <span className="ck-trust-pill">
            <ShieldCheckIcon /> Bảo mật SSL 256-bit
          </span>
        </div>
      </header>

      <div className="ck-grid">
        {/* ==================== LEFT COLUMN ==================== */}
        <div className="ck-main-col">
          {/* 1. Shipping Address Card */}
          <section className="ck-card">
            <div className="ck-envelope-stripe" />
            <div className="ck-card-head">
              <h2 className="ck-card-title">
                <span className="ck-step-num">01</span>
                <span className="ck-card-icon" style={{ background: "rgba(37, 99, 235, 0.12)", color: "#2563eb" }}>
                  <MapPinIcon />
                </span>
                Địa chỉ nhận hàng
              </h2>
              {addresses.length > 0 ? (
                <button
                  type="button"
                  className="ck-btn-link"
                  onClick={() => {
                    setShowAddressForm(false);
                    setShowAddressModal(true);
                  }}
                >
                  Thay đổi địa chỉ
                </button>
              ) : null}
            </div>

            <div className="ck-card-body">
              {!hasPhoneValue ? (
                <form onSubmit={handleSavePhone} className="ck-phone-bar">
                  <div className="ck-phone-bar-text">
                    Bổ sung SĐT để giao hàng &amp; kích hoạt bảo hành điện tử:
                  </div>
                  <div style={{ display: "flex", gap: 8, flex: "1 1 260px", maxWidth: 360 }}>
                    <input
                      type="text"
                      className="ck-input"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        setErrors((p) => ({ ...p, phone: "" }));
                      }}
                      placeholder="VD: 0901234567"
                    />
                    <button
                      type="submit"
                      disabled={isUpdatingPhone}
                      className="ck-btn-link ck-btn-link--dark"
                    >
                      {isUpdatingPhone ? "Đang lưu..." : "Lưu SĐT"}
                    </button>
                  </div>
                  {errors.phone ? <div style={{ width: "100%", color: "#dc2626", fontSize: 12.5, fontWeight: 700 }}>{errors.phone}</div> : null}
                </form>
              ) : null}

              {selectedAddress ? (
                <div className="ck-address-box">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="ck-address-recipient">
                      <span className="ck-address-name">{getAddressFullName(selectedAddress, currentUser)}</span>
                      <span className="ck-address-phone">{selectedAddress.phone || effectivePhone}</span>
                      <span className="ck-default-chip">Đang chọn</span>
                    </div>
                    <div className="ck-address-line">{formatAddressDisplay(selectedAddress)}</div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSaveAddress} style={{ display: "grid", gap: 12 }}>
                  <div className="ck-section-label">
                    Bạn chưa có địa chỉ giao hàng. Thêm nhanh địa chỉ bên dưới để đặt hàng:
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
                    <input
                      required
                      className="ck-input"
                      placeholder="Họ tên người nhận"
                      value={newAddress.full_name}
                      onChange={(e) => setNewAddress((p) => ({ ...p, full_name: e.target.value }))}
                    />
                    <input
                      required
                      className="ck-input"
                      placeholder="Số điện thoại nhận hàng"
                      value={newAddress.phone}
                      onChange={(e) => setNewAddress((p) => ({ ...p, phone: e.target.value }))}
                    />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                    <input
                      required
                      className="ck-input"
                      placeholder="Tỉnh / Thành phố"
                      value={newAddress.province}
                      onChange={(e) => setNewAddress((p) => ({ ...p, province: e.target.value }))}
                    />
                    <input
                      required
                      className="ck-input"
                      placeholder="Quận / Huyện"
                      value={newAddress.district}
                      onChange={(e) => setNewAddress((p) => ({ ...p, district: e.target.value }))}
                    />
                    <input
                      required
                      className="ck-input"
                      placeholder="Phường / Xã"
                      value={newAddress.ward}
                      onChange={(e) => setNewAddress((p) => ({ ...p, ward: e.target.value }))}
                    />
                  </div>
                  <input
                    required
                    className="ck-input"
                    placeholder="Số nhà, tên đường chi tiết..."
                    value={newAddress.address_line}
                    onChange={(e) => setNewAddress((p) => ({ ...p, address_line: e.target.value }))}
                  />
                  {errors.addr_phone || errors.addr_line || errors.addr_fullName ? (
                    <div style={{ color: "#dc2626", fontSize: 12.5, fontWeight: 700 }}>
                      {errors.addr_fullName || errors.addr_phone || errors.addr_line}
                    </div>
                  ) : null}
                  <div>
                    <button
                      type="submit"
                      disabled={isSavingAddress}
                      className="ck-btn-link ck-btn-link--primary"
                    >
                      {isSavingAddress ? "Đang lưu..." : "+ Lưu địa chỉ giao hàng"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>

          {/* 2. Order Items & Delivery Options Card */}
          <section className="ck-card">
            <div className="ck-card-head">
              <h2 className="ck-card-title">
                <span className="ck-step-num">02</span>
                <span className="ck-card-icon" style={{ background: "rgba(16, 185, 129, 0.14)", color: "#059669" }}>
                  <PackageIcon />
                </span>
                Sản phẩm &amp; Hình thức nhận hàng
              </h2>
              <span className="ck-count-badge">
                {items.reduce((s, it) => s + Number(it.quantity || 1), 0)} sản phẩm
              </span>
            </div>

            <div className="ck-card-body">
              <div className="ck-item-list">
                {items.map((item) => {
                  const unitPrice = Number(item.unitPrice || item.price || 0);
                  const qty = Number(item.quantity || 1);
                  const lineTotal = Number(item.lineTotal || unitPrice * qty);
                  return (
                    <div key={item.id || `${item.productVariantId}-${item.productId}`} className="ck-item-row">
                      <div className="ck-item-thumb">
                        <img
                          src={resolveProductImage({
                            image_url: item.product?.imageUrl || item.variant?.imageUrl,
                            category_name: item.product?.category?.name,
                            name: item.product?.name
                          })}
                          alt={item.product?.name || "Sản phẩm"}
                        />
                      </div>
                      <div className="ck-item-info">
                        <div className="ck-item-name">{item.product?.name || item.name || "Linh kiện PC Mall"}</div>
                        <div className="ck-item-meta">
                          {item.variant?.sku ? (
                            <span className="ck-sku-pill" title={`SKU: ${item.variant.sku}`}>
                              #{item.variant.sku}
                            </span>
                          ) : null}
                          <span className="ck-qty-pill">SL: ×{qty}</span>
                        </div>
                      </div>
                      <div className="ck-item-price">
                        <strong>{formatCurrency(lineTotal)} đ</strong>
                        {qty > 1 ? <span>{formatCurrency(unitPrice)} đ × {qty}</span> : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="ck-section-divider" />

              {/* Delivery Mode Choice */}
              <div style={{ display: "grid", gap: 10, minWidth: 0 }}>
                <div className="ck-section-label">
                  <TruckIcon /> Hình thức giao nhận
                </div>
                <div className="ck-delivery-grid">
                  <button
                    type="button"
                    className={`ck-delivery-card ${formValues.deliveryMode === "STANDARD" ? "selected" : ""}`}
                    onClick={() => setFormValues((p) => ({ ...p, deliveryMode: "STANDARD" }))}
                  >
                    <div className="ck-delivery-top">
                      <span className="ck-delivery-title">Giao hàng tiêu chuẩn</span>
                      <span className={`ck-delivery-badge ${shippingFee === 0 ? "" : "ck-delivery-badge--fee"}`}>
                        {shippingFee === 0 ? "Miễn phí" : `${formatCurrency(shippingFee)} đ`}
                      </span>
                    </div>
                    <span className="ck-delivery-desc">
                      Dự kiến nhận: <strong>{estimatedDelivery}</strong>
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`ck-delivery-card ${formValues.deliveryMode === "SHOWROOM" ? "selected" : ""}`}
                    onClick={() => setFormValues((p) => ({ ...p, deliveryMode: "SHOWROOM" }))}
                  >
                    <div className="ck-delivery-top">
                      <span className="ck-delivery-title">Nhận tại Showroom</span>
                      <span className="ck-delivery-badge">Ưu tiên giữ hàng</span>
                    </div>
                    <span className="ck-delivery-desc" title={storeInfo.storeAddress || BANK_ACCOUNT_CONFIG.address}>
                      {storeInfo.storeAddress || BANK_ACCOUNT_CONFIG.address}
                    </span>
                  </button>
                </div>
              </div>

              {/* Add-on Services & Corporate VAT */}
              <div className="ck-addons-stack">
                <label className={`ck-addon-card ${requiresPcAssembly ? "active" : ""}`}>
                  <input
                    type="checkbox"
                    className="ck-addon-checkbox"
                    checked={requiresPcAssembly}
                    onChange={(e) => setRequiresPcAssembly(e.target.checked)}
                  />
                  <div className="ck-addon-body">
                    <div className="ck-addon-head">
                      <span className="ck-addon-title">
                        Yêu cầu kỹ thuật viên PC Mall lắp ráp, đi dây gọn &amp; test Stress
                      </span>
                      <span className="ck-addon-pill-free">Miễn phí · 0 đ</span>
                    </div>
                    <span className="ck-addon-desc">
                      Hỗ trợ lắp ráp trọn bộ linh kiện, cập nhật BIOS, cài Windows dùng thử và kiểm tra nhiệt độ ổn định trước khi bàn giao.
                    </span>
                  </div>
                </label>

                <div ref={vatSectionRef} className={`ck-vat-box ${requestVatInvoice ? "active" : ""}`}>
                  <label className="ck-vat-head">
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 12, minWidth: 0, flex: 1 }}>
                      <input
                        type="checkbox"
                        className="ck-addon-checkbox"
                        checked={requestVatInvoice}
                        onChange={(e) => {
                          setRequestVatInvoice(e.target.checked);
                          if (!e.target.checked) {
                            setVatTouched({ companyName: false, taxId: false, email: false });
                          }
                          setErrorMessage("");
                        }}
                      />
                      <div className="ck-addon-body">
                        <span className="ck-addon-title">Xuất hóa đơn công ty (VAT điện tử)</span>
                        <span className="ck-addon-desc">
                          Hóa đơn điện tử hợp lệ gửi qua email ngay sau khi đơn hoàn tất
                        </span>
                      </div>
                    </div>
                    <span className="ck-addon-pill-neutral">e-Invoice</span>
                  </label>

                  {requestVatInvoice ? (
                    <div className="ck-vat-form">
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
                        <div>
                          <label className="ck-field-label">Tên công ty / Đơn vị *</label>
                          <input
                            type="text"
                            className={`ck-input ${showVatCompanyError ? "ck-input--error" : ""}`}
                            placeholder="VD: Công ty TNHH Công Nghệ ABC"
                            value={vatForm.companyName}
                            aria-invalid={showVatCompanyError}
                            onBlur={() => setVatTouched((p) => ({ ...p, companyName: true }))}
                            onChange={(e) => {
                              setVatForm((p) => ({ ...p, companyName: e.target.value }));
                              setErrorMessage("");
                            }}
                          />
                          {showVatCompanyError ? (
                            <div className="ck-field-error">⚠️ Vui lòng nhập tên công ty hoặc đơn vị xuất hóa đơn.</div>
                          ) : null}
                        </div>
                        <div>
                          <label className="ck-field-label">Mã số thuế (10 số hoặc 10-3 số) *</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            className={`ck-input ${showVatTaxIdError ? "ck-input--error" : showVatTaxIdValid ? "ck-input--valid" : ""}`}
                            placeholder="VD: 0316888999 hoặc 0316888999-001"
                            value={vatForm.taxId}
                            aria-invalid={showVatTaxIdError}
                            onBlur={() => setVatTouched((p) => ({ ...p, taxId: true }))}
                            onChange={(e) => {
                              setVatForm((p) => ({ ...p, taxId: e.target.value }));
                              setErrorMessage("");
                            }}
                          />
                          {showVatTaxIdError ? (
                            <div className="ck-field-error" data-testid="vat-taxid-error">
                              ⚠️ {vatTaxIdFeedback.message}
                            </div>
                          ) : showVatTaxIdValid ? (
                            <div className="ck-field-ok" data-testid="vat-taxid-valid">
                              ✓ {vatTaxIdFeedback.message}
                            </div>
                          ) : (
                            <div className="ck-field-hint">Định dạng chuẩn: 10 chữ số hoặc 10 số + "-XXX" cho chi nhánh.</div>
                          )}
                        </div>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
                        <div>
                          <label className="ck-field-label">Email nhận hóa đơn điện tử</label>
                          <input
                            type="email"
                            className={`ck-input ${showVatEmailError ? "ck-input--error" : ""}`}
                            placeholder="ketoan@congty.vn"
                            value={vatForm.email}
                            aria-invalid={showVatEmailError}
                            onBlur={() => setVatTouched((p) => ({ ...p, email: true }))}
                            onChange={(e) => {
                              setVatForm((p) => ({ ...p, email: e.target.value }));
                              setErrorMessage("");
                            }}
                          />
                          {showVatEmailError ? (
                            <div className="ck-field-error">⚠️ Email nhận hóa đơn không đúng định dạng (VD: ketoan@congty.vn).</div>
                          ) : null}
                        </div>
                        <div>
                          <label className="ck-field-label">Địa chỉ xuất hóa đơn (tuỳ chọn)</label>
                          <input
                            type="text"
                            className="ck-input"
                            placeholder="Địa chỉ theo giấy phép kinh doanh"
                            value={vatForm.address}
                            onChange={(e) => setVatForm((p) => ({ ...p, address: e.target.value }))}
                          />
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Order Note */}
              <div>
                <label className="ck-field-label">
                  Lời nhắn cho PC Mall / Shipper (tuỳ chọn)
                </label>
                <input
                  type="text"
                  className="ck-input"
                  value={formValues.note}
                  onChange={(e) => setFormValues((p) => ({ ...p, note: e.target.value }))}
                  placeholder="VD: Giao giờ hành chính, gọi trước 15 phút, kiểm tra kỹ tem niêm phong..."
                />
              </div>
            </div>
          </section>

          {/* 3. Payment Method Selection Card */}
          <section className="ck-card">
            <div className="ck-card-head">
              <h2 className="ck-card-title">
                <span className="ck-step-num">03</span>
                <span className="ck-card-icon" style={{ background: "rgba(245, 158, 11, 0.14)", color: "#d97706" }}>
                  <CreditCardIcon />
                </span>
                Phương thức thanh toán
              </h2>
              <span className="ck-head-note">
                Đổi phương thức dễ dàng sau khi đặt
              </span>
            </div>

            <div className="ck-card-body">
              <div className="ck-pay-grid" role="radiogroup" aria-label="Phương thức thanh toán">
                {PAYMENT_METHODS.map((option) => {
                  const selected = formValues.paymentMethod === option.value;
                  return (
                    <label
                      key={option.value}
                      id={`payment-method-card-${option.value.toLowerCase()}`}
                      className={`ck-pay-card ${selected ? "selected" : ""}`}
                      style={{ "--pay-tone": option.tone }}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={option.value}
                        checked={selected}
                        disabled={isSubmitting}
                        onChange={() => {
                          setFormValues((p) => ({ ...p, paymentMethod: option.value }));
                          setErrorMessage("");
                        }}
                      />
                      {option.recommended ? <span className="ck-pay-recommend">Khuyên dùng</span> : null}
                      <div className="ck-pay-card-head">
                        <div className="ck-brand-row">
                          {option.brands.map((b) => (
                            <span key={b.label} className={`ck-brand-pill ck-brand-pill--${b.style}`}>
                              {b.label}
                            </span>
                          ))}
                        </div>
                        <span className="ck-pay-radio" aria-hidden="true">
                          {selected ? "✓" : ""}
                        </span>
                      </div>
                      <div style={{ display: "grid", gap: 4 }}>
                        <strong className="ck-pay-label">{option.label}</strong>
                        <span className="ck-pay-desc">{option.description}</span>
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* Contextual Panel: VietQR */}
              {formValues.paymentMethod === "BANK_TRANSFER" ? (
                <div className="ck-bank-vault">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 850 }}>{bankName} • Tài khoản thụ hưởng chính thức</div>
                      <div style={{ fontSize: 12, color: "#93c5fd", marginTop: 2 }}>
                        Mã QR riêng sẽ tự động tạo ngay sau khi bấm Đặt hàng (giữ đơn 30 phút)
                      </div>
                    </div>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 11px", borderRadius: 999, background: "rgba(16,185,129,0.18)", border: "1px solid rgba(52,211,153,0.4)", color: "#6ee7b7", fontSize: 11.5, fontWeight: 800 }}>
                      <span className="ck-pulse-dot" /> SePay Auto • 2–5 giây
                    </span>
                  </div>

                  <div className="ck-bank-vault-grid">
                    <div>
                      <div style={{ fontSize: 11, color: "#bfdbfe", fontWeight: 700, textTransform: "uppercase" }}>Số tài khoản</div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                        <strong style={{ fontSize: 17, fontFamily: "ui-monospace, monospace", letterSpacing: "0.04em" }}>
                          {formatBankAccountDisplay(bankAccountNumber)}
                        </strong>
                        <button
                          type="button"
                          onClick={() => handleCopyBankAccount(bankAccountNumber)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "4px 9px",
                            borderRadius: 8,
                            border: "1px solid rgba(255,255,255,0.22)",
                            background: copiedBankAccount ? "#10b981" : "rgba(255,255,255,0.12)",
                            color: "#ffffff",
                            fontSize: 11.5,
                            fontWeight: 750,
                            cursor: "pointer"
                          }}
                        >
                          {copiedBankAccount ? <CheckIcon size={12} /> : <CopyIcon />}
                          {copiedBankAccount ? "Đã chép" : "Chép"}
                        </button>
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: "#bfdbfe", fontWeight: 700, textTransform: "uppercase" }}>Chủ tài khoản</div>
                      <div style={{ fontSize: 14.5, fontWeight: 800, marginTop: 5 }}>{bankAccountHolder}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: "#bfdbfe", fontWeight: 700, textTransform: "uppercase" }}>Cú pháp đối soát</div>
                      <div style={{ fontSize: 14, fontWeight: 850, fontFamily: "ui-monospace, monospace", color: "#fde68a", marginTop: 5 }}>
                        {transferPrefix}&lt;Mã đơn&gt;
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Contextual Panel: VNPay */}
              {formValues.paymentMethod === "VNPAY" ? (
                <div className="ck-trust-panel ck-trust-panel--vnpay">
                  <div className="ck-trust-panel-title">
                    Cổng thanh toán trực tuyến VNPay (Giữ đơn 30 phút)
                  </div>
                  <div className="ck-trust-panel-body">
                    Sau khi bấm <strong>Đặt hàng ngay</strong>, bạn sẽ được chuyển sang cổng VNPay bảo mật. Nếu giao dịch bị gián đoạn, bạn có thể thử thanh toán lại hoặc đổi nhanh sang VietQR / COD ngay trên trang kết quả.
                  </div>
                  <div className="ck-trust-pills">
                    <span className="ck-trust-chip">
                      <CheckIcon size={12} /> Thẻ ATM nội địa &amp; VNPay QR
                    </span>
                    <span className="ck-trust-chip">
                      <CheckIcon size={12} /> Visa / Mastercard / JCB
                    </span>
                    <span className="ck-trust-chip">
                      <CheckIcon size={12} /> Chữ ký HMAC-SHA512
                    </span>
                  </div>
                </div>
              ) : null}

              {/* Contextual Panel: COD */}
              {formValues.paymentMethod === "COD" ? (
                <div className="ck-trust-panel ck-trust-panel--cod">
                  <div className="ck-trust-panel-title">
                    Thanh toán tiền mặt khi nhận hàng (COD)
                  </div>
                  <div className="ck-trust-panel-body">
                    Đơn hàng được xác nhận ngay lập tức sau khi đặt. Bạn có thể kiểm tra ngoại quan linh kiện và tem bảo hành trước khi thanh toán cho nhân viên giao hàng.
                  </div>
                  <div className="ck-trust-pills">
                    <span className="ck-trust-chip">
                      <CheckIcon size={12} /> Đồng kiểm ngoại quan
                    </span>
                    <span className="ck-trust-chip">
                      <CheckIcon size={12} /> Không thu phụ phí COD
                    </span>
                    <span className="ck-trust-chip">
                      <CheckIcon size={12} /> Bảo hành điện tử theo S/N
                    </span>
                  </div>
                </div>
              ) : null}

              {/* Transparent 0% Credit Card Installment Estimator (auto-visible when >= 3M VND) */}
              <InstallmentCalculatorCard
                amount={finalAmount}
                isVnpaySelected={formValues.paymentMethod === "VNPAY"}
                onSelectVnpay={() => {
                  setFormValues((p) => ({ ...p, paymentMethod: "VNPAY" }));
                  setToast({ type: "success", message: "Đã chọn VNPay — bạn có thể thanh toán thẻ tín dụng và chuyển đổi trả góp 0%." });
                }}
              />
            </div>
          </section>
        </div>

        {/* ==================== RIGHT STICKY SIDEBAR ==================== */}
        <aside className="ck-side-col">
          {/* 1. Freeship Progress Bar */}
          <div className={`ck-freeship-box ${shippingFee === 0 ? "unlocked" : ""}`}>
            {shippingFee === 0 ? (
              <div className="ck-freeship-ok">
                <CheckIcon size={15} /> Đơn hàng của bạn được Miễn phí vận chuyển!
              </div>
            ) : (
              <>
                <div className="ck-freeship-text">
                  <span>
                    Mua thêm <strong style={{ color: "#2563eb" }}>{formatCurrency(missingForFreeship)} đ</strong> để được <strong>Freeship</strong>
                  </span>
                  <Link to="/products" style={{ color: "#2563eb", textDecoration: "none", fontWeight: 800, whiteSpace: "nowrap" }}>
                    Thêm món →
                  </Link>
                </div>
                <div className="ck-progress-track">
                  <div className="ck-progress-fill" style={{ width: `${freeshipProgress}%` }} />
                </div>
              </>
            )}
          </div>

          {/* 2. Unified Order Summary Card */}
          <section className="ck-card">
            <div className="ck-side-summary-head">
              <h2>Tóm tắt đơn hàng</h2>
              <Link to="/cart" style={{ fontSize: 12.5, fontWeight: 800, color: "#2563eb", textDecoration: "none" }}>
                Sửa giỏ hàng
              </Link>
            </div>

            <div className="ck-card-body" style={{ padding: 20, gap: 16 }}>
              {/* Voucher Section */}
              <div className="ck-voucher-block">
                <div className="ck-voucher-head-row">
                  <span className="ck-voucher-label">
                    <TicketIcon /> PC Mall Voucher
                  </span>
                  {eligibleCouponCount > 0 ? (
                    <span className="ck-voucher-avail-pill">
                      {eligibleCouponCount} mã khả dụng
                    </span>
                  ) : null}
                </div>

                {appliedCoupon && appliedCouponSummary ? (
                  <div className="ck-voucher-applied-box">
                    <div className="ck-voucher-applied-top">
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", minWidth: 0 }}>
                        <span className="ck-voucher-issuer">🏢 PC Mall</span>
                        <strong className="ck-voucher-code">{appliedCouponSummary.code}</strong>
                      </div>
                      <div className="ck-voucher-actions">
                        <button
                          type="button"
                          className="ck-voucher-mini-btn"
                          onClick={() => setShowVoucherModal(true)}
                        >
                          Đổi
                        </button>
                        <button
                          type="button"
                          className="ck-voucher-mini-btn ck-voucher-mini-btn--remove"
                          onClick={handleRemoveCoupon}
                        >
                          Gỡ
                        </button>
                      </div>
                    </div>
                    <div className="ck-voucher-calc">✓ {appliedCouponSummary.calculationNote}</div>
                    <div className="ck-voucher-meta">
                      {appliedCouponSummary.scopeLabel}
                      {appliedCouponSummary.expiryLabel ? ` · HSD: ${appliedCouponSummary.expiryLabel}` : ""}
                      {" · Tiết kiệm -"}
                      {formatCurrency(discountAmount)} đ
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="ck-voucher-trigger"
                    onClick={() => setShowVoucherModal(true)}
                  >
                    <span>Chọn hoặc nhập mã giảm giá</span>
                    <span>→</span>
                  </button>
                )}

                {couponMessage && couponMessage.type === "error" ? (
                  <div className="ck-error-banner">{couponMessage.text}</div>
                ) : null}
              </div>

              {/* Price Breakdown */}
              <div className="ck-price-list">
                <div className="ck-price-row">
                  <span>Tạm tính ({items.reduce((s, it) => s + Number(it.quantity || 1), 0)} sản phẩm)</span>
                  <span className="ck-price-val">{formatCurrency(totalAmount)} đ</span>
                </div>

                <div className="ck-price-row">
                  <span>Phí vận chuyển</span>
                  {shippingFee === 0 ? (
                    <span className="ck-price-val ck-price-val--free">Miễn phí</span>
                  ) : (
                    <span className="ck-price-val">{formatCurrency(shippingFee)} đ</span>
                  )}
                </div>

                {discountAmount > 0 ? (
                  <div className="ck-price-row ck-price-row--discount">
                    <span>Ưu đãi Voucher ({appliedCoupon?.code})</span>
                    <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      -{formatCurrency(discountAmount)} đ
                    </span>
                  </div>
                ) : null}

                <div className="ck-price-total-row">
                  <div>
                    <div className="ck-total-label">Tổng thanh toán</div>
                    <div className="ck-total-vat">(Đã bao gồm VAT)</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    {discountAmount > 0 ? (
                      <div className="ck-total-strike">{formatCurrency(totalAmount + shippingFee)} đ</div>
                    ) : null}
                    <div className="ck-total-amount">{formatCurrency(finalAmount)} đ</div>
                    {totalSavedAmount > 0 ? (
                      <div className="ck-savings-pill">
                        Tiết kiệm {formatCurrency(totalSavedAmount)} đ
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              {errorMessage ? (
                <div className="ck-error-banner" style={{ display: "grid", gap: 8 }}>
                  <span>{errorMessage}</span>
                  {showOrdersShortcut ? (
                    <Link
                      to={recentOrderId ? routeConfig.public.orderDetail.replace(":orderId", String(recentOrderId)) : "/orders"}
                      style={{ color: "inherit", fontWeight: 900, textDecoration: "underline" }}
                    >
                      → {recentOrderId ? `Mở đơn hàng #${recentOrderId} để đổi thanh toán` : "Xem Đơn hàng của tôi"}
                    </Link>
                  ) : null}
                </div>
              ) : null}

              <button
                type="button"
                className="ck-submit-btn"
                disabled={isSubmitting || items.length === 0}
                onClick={handleSubmitOrder}
              >
                {isSubmitting ? <SpinnerIcon /> : null}
                {isSubmitting
                  ? "Đang khởi tạo đơn hàng..."
                  : `Đặt hàng ngay (${selectedPaymentOption.shortLabel})`}
              </button>

              <div className="ck-terms-note">
                Bằng việc đặt hàng, bạn đồng ý với điều khoản mua hàng &amp; chính sách bảo hành chính hãng của PC Mall.
              </div>

              <div className="ck-side-trust-strip">
                <div className="ck-side-trust-item">🛡️ Bảo hành S/N điện tử</div>
                <div className="ck-side-trust-item">🔄 Đổi mới 30 ngày</div>
                <div className="ck-side-trust-item">🔒 Giao dịch bảo mật</div>
              </div>
            </div>
          </section>
        </aside>
      </div>

      {/* ==================== MOBILE STICKY BOTTOM BAR ==================== */}
      <div className="ck-mobile-bar">
        <div>
          <div style={{ fontSize: 11.5, color: "#64748b", fontWeight: 700 }}>
            Tổng thanh toán ({selectedPaymentOption.shortLabel})
          </div>
          <div style={{ fontSize: 20, fontWeight: 950, color: "#2563eb", fontVariantNumeric: "tabular-nums" }}>
            {formatCurrency(finalAmount)} đ
          </div>
          {totalSavedAmount > 0 ? (
            <div style={{ fontSize: 11, fontWeight: 800, color: "#059669" }}>
              Tiết kiệm {formatCurrency(totalSavedAmount)} đ
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="ck-submit-btn"
          disabled={isSubmitting || items.length === 0}
          onClick={handleSubmitOrder}
          style={{ width: "auto", minWidth: 168, minHeight: 46, padding: "0 20px", fontSize: 14 }}
        >
          {isSubmitting ? <SpinnerIcon /> : null}
          {isSubmitting ? "Đang xử lý..." : "Đặt hàng ngay"}
        </button>
      </div>

      {/* ==================== ADDRESS PICKER & CRUD MODAL ==================== */}
      {showAddressModal ? (
        <div className="ck-modal-backdrop" onClick={() => setShowAddressModal(false)}>
          <div className="ck-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ck-modal-head">
              <h3>{showAddressForm ? (editingAddressId ? "Chỉnh sửa địa chỉ" : "Thêm địa chỉ giao hàng mới") : "Chọn địa chỉ nhận hàng"}</h3>
              <button type="button" className="ck-modal-close" onClick={() => setShowAddressModal(false)}>
                ✕
              </button>
            </div>
            <div className="ck-modal-body">
              {!showAddressForm ? (
                <>
                  {addresses.map((addr) => {
                    const isSelected = String(addr.id) === String(selectedAddress?.id);
                    return (
                      <div
                        key={addr.id}
                        className={`ck-addr-option ${isSelected ? "selected" : ""}`}
                        onClick={() => {
                          setFormValues((p) => ({ ...p, addressId: String(addr.id) }));
                          setShowAddressModal(false);
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <strong className="ck-address-name" style={{ fontSize: 15 }}>
                            {getAddressFullName(addr, currentUser)} · {addr.phone || effectivePhone}
                          </strong>
                          {isSelected ? <span className="ck-default-chip">Đang chọn</span> : null}
                        </div>
                        <div className="ck-address-line" style={{ fontSize: 13.5 }}>{formatAddressDisplay(addr)}</div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button
                            type="button"
                            className="ck-btn-link"
                            style={{ padding: "5px 10px", fontSize: 12 }}
                            onClick={(e) => handleStartEditAddress(addr, e)}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="ck-btn-link ck-btn-link--danger"
                            style={{ padding: "5px 10px", fontSize: 12 }}
                            onClick={(e) => handleDeleteAddress(addr.id, e)}
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    className="ck-voucher-trigger"
                    onClick={() => {
                      setEditingAddressId(null);
                      resetAddressDraft();
                      setShowAddressForm(true);
                    }}
                  >
                    <span>+ Thêm địa chỉ giao hàng mới</span>
                    <span>→</span>
                  </button>
                </>
              ) : (
                <form onSubmit={handleSaveAddress} style={{ display: "grid", gap: 12 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <label className="ck-field-label">Họ tên</label>
                      <input
                        required
                        className="ck-input"
                        value={newAddress.full_name}
                        onChange={(e) => setNewAddress((p) => ({ ...p, full_name: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="ck-field-label">Số điện thoại</label>
                      <input
                        required
                        className="ck-input"
                        value={newAddress.phone}
                        onChange={(e) => setNewAddress((p) => ({ ...p, phone: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                    <input
                      required
                      className="ck-input"
                      placeholder="Tỉnh / TP"
                      value={newAddress.province}
                      onChange={(e) => setNewAddress((p) => ({ ...p, province: e.target.value }))}
                    />
                    <input
                      required
                      className="ck-input"
                      placeholder="Quận / Huyện"
                      value={newAddress.district}
                      onChange={(e) => setNewAddress((p) => ({ ...p, district: e.target.value }))}
                    />
                    <input
                      required
                      className="ck-input"
                      placeholder="Phường / Xã"
                      value={newAddress.ward}
                      onChange={(e) => setNewAddress((p) => ({ ...p, ward: e.target.value }))}
                    />
                  </div>
                  <input
                    required
                    className="ck-input"
                    placeholder="Số nhà, tên đường..."
                    value={newAddress.address_line}
                    onChange={(e) => setNewAddress((p) => ({ ...p, address_line: e.target.value }))}
                  />
                  {errors.addr_phone || errors.addr_line || errors.addr_fullName ? (
                    <div style={{ color: "#dc2626", fontSize: 12.5, fontWeight: 700 }}>
                      {errors.addr_fullName || errors.addr_phone || errors.addr_line}
                    </div>
                  ) : null}
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
                    <button
                      type="button"
                      className="ck-btn-link"
                      style={{ color: "#475569" }}
                      onClick={() => {
                        setShowAddressForm(false);
                        setEditingAddressId(null);
                      }}
                    >
                      Quay lại
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingAddress}
                      className="ck-btn-link"
                      style={{ background: "#2563eb", color: "#fff", borderColor: "#2563eb" }}
                    >
                      {isSavingAddress ? "Đang lưu..." : "Lưu địa chỉ"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* ==================== VOUCHER DRAWER MODAL ==================== */}
      {showVoucherModal ? (
        <div className="ck-modal-backdrop" onClick={() => setShowVoucherModal(false)}>
          <div className="ck-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ck-modal-head">
              <h3>Chọn PC Mall Voucher</h3>
              <button type="button" className="ck-modal-close" onClick={() => setShowVoucherModal(false)}>
                ✕
              </button>
            </div>
            <div className="ck-modal-body">
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="text"
                  className="ck-input"
                  placeholder="Nhập mã voucher (VD: PCMALL10, VIPBUILD)..."
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  style={{ textTransform: "uppercase" }}
                />
                <button
                  type="button"
                  disabled={isApplyingCoupon || !couponInput.trim()}
                  onClick={() => handleApplyCoupon()}
                  className="ck-btn-link ck-btn-link--primary"
                >
                  {isApplyingCoupon ? "..." : "Áp dụng"}
                </button>
              </div>

              {couponMessage && couponMessage.type === "error" ? (
                <div className="ck-error-banner">{couponMessage.text}</div>
              ) : null}

              {rankedCoupons.length === 0 ? (
                <div style={{ padding: 24, textAlign: "center", color: "#64748b", fontSize: 13.5 }}>
                  Hiện chưa có mã giảm giá công khai nào. Bạn vẫn có thể nhập mã riêng vào ô trên.
                </div>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  {rankedCoupons.map((c) => {
                    const isApplied = appliedCoupon?.code === c.code;
                    const metaLine = getCouponUsageMeta(c).join(" · ");
                    return (
                      <div
                        key={c.id || c.code}
                        className={`ck-voucher-card ${c.isBest ? "best" : ""} ${!c.eligible ? "ineligible" : ""}`}
                      >
                        <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <span className="ck-voucher-issuer ck-voucher-issuer--blue">
                              🏢 PC Mall
                            </span>
                            <strong style={{ fontSize: 14, fontFamily: "ui-monospace, monospace", color: "#2563eb" }}>
                              {c.code}
                            </strong>
                            {c.isBest ? (
                              <span style={{ fontSize: 10.5, fontWeight: 850, padding: "2px 8px", borderRadius: 999, background: "#fef3c7", color: "#b45309" }}>
                                ★ Giảm sâu nhất
                              </span>
                            ) : null}
                          </div>
                          <div className="ck-addon-title" style={{ fontSize: 13.5 }}>
                            {getCouponDiscountHeadline(c)}
                          </div>
                          <div className="ck-addon-desc" style={{ fontSize: 11.8 }} title={getCouponDescriptionText(c)}>
                            {metaLine}
                          </div>
                          {c.eligible ? (
                            <div style={{ fontSize: 12, fontWeight: 800, color: "#10b981" }}>
                              {c.estimatedDiscount > 0
                                ? `Ước tính giảm -${formatCurrency(c.estimatedDiscount)} đ`
                                : "Đủ điều kiện áp dụng"}
                            </div>
                          ) : c.reason === "MIN_ORDER" ? (
                            <div style={{ fontSize: 12, fontWeight: 750, color: "#d97706" }}>
                              Mua thêm {formatCurrency(c.missingAmount)} đ để sử dụng mã này
                            </div>
                          ) : (
                            <div className="ck-addon-desc" style={{ fontSize: 12, fontWeight: 700 }}>
                              {c.statusLabel}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={!c.eligible || isApplyingCoupon || isApplied}
                          onClick={() => handleApplyCoupon(c.code)}
                          className="ck-btn-link"
                          style={{
                            background: isApplied ? "#ecfdf5" : c.eligible ? "#2563eb" : "#e2e8f0",
                            color: isApplied ? "#047857" : c.eligible ? "#ffffff" : "#94a3b8",
                            borderColor: isApplied ? "#a7f3d0" : c.eligible ? "#2563eb" : "#cbd5e1",
                            whiteSpace: "nowrap",
                            cursor: !c.eligible || isApplied ? "not-allowed" : "pointer"
                          }}
                        >
                          {isApplied ? "Đang dùng" : c.eligible ? "Áp dụng" : c.statusLabel}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
