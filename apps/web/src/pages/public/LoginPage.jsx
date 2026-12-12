import { useMemo, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import axios from "axios";

import { useAuth } from "../../hooks/useAuth";
import "./LoginPage.css";

const MailIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </svg>
);

const LockIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

function resolveSafeInternalPath(candidate) {
  if (!candidate) return "";
  let raw = "";
  if (typeof candidate === "string") {
    raw = candidate.trim();
  } else if (typeof candidate === "object" && typeof candidate.pathname === "string") {
    raw = `${candidate.pathname}${candidate.search || ""}${candidate.hash || ""}`.trim();
  }
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return "";
  }
  try {
    const parsed = new URL(raw, window.location.origin);
    if (parsed.origin !== window.location.origin) return "";
    if (parsed.pathname === "/login" || parsed.pathname === "/login/") return "";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "";
  }
}

function validateForm(values) {
  const errors = {};

  if (!String(values.email || "").trim()) {
    errors.email = "Vui lòng nhập email";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values.email).trim())) {
    errors.email = "Email không hợp lệ";
  }

  if (!String(values.password || "").trim()) {
    errors.password = "Vui lòng nhập mật khẩu";
  }

  return errors;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const isExpired = useMemo(() => new URLSearchParams(location.search).get("expired") === "true", [location.search]);

  const [formValues, setFormValues] = useState({
    email: "",
    password: ""
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isDisabled = useMemo(() => isSubmitting, [isSubmitting]);

  function handleChange(event) {
    const { name, value } = event.target;

    setFormValues((prevState) => ({
      ...prevState,
      [name]: value
    }));

    setErrors((prevState) => ({
      ...prevState,
      [name]: ""
    }));

    setServerError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const nextErrors = validateForm(formValues);
    setErrors(nextErrors);
    setServerError("");

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    try {
      setIsSubmitting(true);
      const result = await login({
        email: formValues.email.trim(),
        password: formValues.password
      });

      const redirectParam = resolveSafeInternalPath(new URLSearchParams(location.search).get("redirect"));
      const fromPath = resolveSafeInternalPath(location.state?.from);
      const returnPath = fromPath || redirectParam || result.redirectPath;
      const preservedFromState =
        location.state?.from?.state && typeof location.state.from.state === "object"
          ? location.state.from.state
          : {};
      const state = {
        ...preservedFromState,
        ...(result.onboarding?.buildsMigrated > 0 ? { buildsMigrated: result.onboarding.buildsMigrated } : {}),
        ...(result.onboarding?.cartItemsMerged > 0 ? { cartItemsMerged: result.onboarding.cartItemsMerged } : {})
      };

      navigate(returnPath, { replace: true, state: Object.keys(state).length > 0 ? state : undefined });
    } catch (error) {
      if (axios.isAxiosError(error)) {
        setServerError(error.response?.data?.message || "Đăng nhập thất bại");
      } else {
        setServerError(error.message || "Đăng nhập thất bại");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-login-wrap">
      <section className="auth-login-card" aria-label="Đăng nhập tài khoản PC Mall">
        <span className="auth-login-eyebrow">PC Mall Account</span>
        <h1 className="auth-login-title">Đăng nhập</h1>
        <p className="auth-login-desc">
          Đăng nhập để mua hàng, theo dõi đơn hàng và tiếp tục các cấu hình đang lưu.
        </p>

        <form onSubmit={handleSubmit} className="auth-login-form">
          {isExpired && (
            <div className="auth-login-alert auth-login-alert--warn">
              <span aria-hidden="true">⏳</span>
              <span>Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.</span>
            </div>
          )}

          <div className="auth-login-field">
            <label htmlFor="email" className="auth-login-label">Email</label>
            <div className="auth-login-input-wrap">
              <span className="auth-login-input-icon"><MailIcon /></span>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={formValues.email}
                onChange={handleChange}
                placeholder="customer@example.com"
                className="auth-login-input"
              />
            </div>
            {errors.email ? <span className="auth-login-error-inline">{errors.email}</span> : null}
          </div>

          <div className="auth-login-field">
            <label htmlFor="password" className="auth-login-label">Mật khẩu</label>
            <div className="auth-login-input-wrap">
              <span className="auth-login-input-icon"><LockIcon /></span>
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={formValues.password}
                onChange={handleChange}
                placeholder="Nhập mật khẩu của bạn"
                className="auth-login-input"
              />
              <button
                type="button"
                className="auth-login-pw-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              >
                {showPassword ? "Ẩn" : "Hiện"}
              </button>
            </div>
            {errors.password ? <span className="auth-login-error-inline">{errors.password}</span> : null}
          </div>

          {serverError ? (
            <div className="auth-login-alert auth-login-alert--error">
              {serverError}
            </div>
          ) : null}

          <button type="submit" disabled={isDisabled} className="auth-login-submit">
            {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>

          <div className="auth-login-footer">
            Chưa có tài khoản? <Link to="/register">Tạo tài khoản</Link>
          </div>
        </form>
      </section>
    </div>
  );
}
