import { useEffect, useMemo, useState } from "react";
import { Navigate, Link, Outlet, useLocation, useNavigate } from "react-router-dom";

import { NotificationBell } from "../components/notifications/NotificationBell";
import { useAuth } from "../hooks/useAuth";

const SIDEBAR_STORAGE_KEY = "pcmall_admin_sidebar_collapsed";

/* ── Unified Enterprise Line Icons (17px, Lucide-grade stroke) ─────────────── */
function NavIcon({ name }) {
  const props = {
    width: 17,
    height: 17,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.9",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
    case "ai":
      return (
        <svg {...props}>
          <path d="M12 2a4 4 0 0 1 4 4v1a3 3 0 0 1 3 3v2a3 3 0 0 1-3 3h-1l-3 5-3-5H8a3 3 0 0 1-3-3v-2a3 3 0 0 1 3-3V6a4 4 0 0 1 4-4Z" />
          <circle cx="9.5" cy="10.5" r="1" />
          <circle cx="14.5" cy="10.5" r="1" />
        </svg>
      );
    case "docs":
      return (
        <svg {...props}>
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
          <path d="M8 7h8" />
          <path d="M8 11h6" />
        </svg>
      );
    case "compat":
      return (
        <svg {...props}>
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      );
    case "products":
      return (
        <svg {...props}>
          <path d="m7.5 4.27 9 5.15" />
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </svg>
      );
    case "attributes":
      return (
        <svg {...props}>
          <path d="M12 3 9.2 9.2 3 12l6.2 2.8L12 21l2.8-6.2L21 12l-6.2-2.8L12 3Z" />
        </svg>
      );
    case "skus":
      return (
        <svg {...props}>
          <path d="M3 5v14" />
          <path d="M8 5v14" />
          <path d="M12 5v14" />
          <path d="M17 5v14" />
          <path d="M21 5v14" />
        </svg>
      );
    case "orders":
      return (
        <svg {...props}>
          <circle cx="8" cy="21" r="1" />
          <circle cx="19" cy="21" r="1" />
          <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
        </svg>
      );
    case "payments":
      return (
        <svg {...props}>
          <rect width="20" height="14" x="2" y="5" rx="2" />
          <line x1="2" x2="22" y1="10" y2="10" />
        </svg>
      );
    case "coupons":
      return (
        <svg {...props}>
          <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
          <path d="M13 5v2" />
          <path d="M13 17v2" />
          <path d="M13 11v2" />
        </svg>
      );
    case "warranties":
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "tickets":
      return (
        <svg {...props}>
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" />
        </svg>
      );
    case "users":
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "system":
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      );
  }
}

const ADMIN_NAV_GROUPS = [
  {
    id: "overview",
    title: "Tổng quan",
    items: [{ to: "/admin/dashboard", label: "Tổng quan hệ thống", icon: "dashboard" }]
  },
  {
    id: "ai",
    title: "AI & Tương thích",
    items: [
      { to: "/admin/ai-config", label: "Quản trị AI & Lọc", icon: "ai" },
      { to: "/admin/ai-documents", label: "Kho tài liệu RAG", icon: "docs" },
      { to: "/admin/compatibility-rules", label: "Luật tương thích", icon: "compat" }
    ]
  },
  {
    id: "catalog",
    title: "Danh mục & Kho",
    items: [
      { to: "/admin/products", label: "Sản phẩm", icon: "products" },
      { to: "/admin/attributes", label: "Thuộc tính EAV", icon: "attributes" },
      { to: "/admin/skus", label: "Biến thể SKU", icon: "skus" }
    ]
  },
  {
    id: "operations",
    title: "Vận hành",
    items: [
      { to: "/staff/orders", label: "Đơn hàng", icon: "orders" },
      { to: "/admin/payment-approval", label: "Duyệt thanh toán", icon: "payments" },
      { to: "/admin/coupons", label: "Mã giảm giá", icon: "coupons" },
      { to: "/tech/warranties", label: "Bảo hành RMA", icon: "warranties" },
      { to: "/tech/tickets", label: "Ticket kỹ thuật", icon: "tickets" }
    ]
  },
  {
    id: "system",
    title: "Hệ thống",
    items: [
      { to: "/admin/users", label: "Người dùng", icon: "users" },
      { to: "/admin/system", label: "Cấu hình hệ thống", icon: "system" }
    ]
  }
];

export function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { authState, isAuthenticated, logout } = useAuth();
  const role = String(authState?.user?.role || "").toUpperCase();
  const adminName = authState?.user?.fullName || authState?.user?.email || "Quản trị viên";
  const adminInitial = String(adminName || "A").trim().charAt(0).toUpperCase();
  const canAccess = role === "ADMIN";

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  function toggleSidebarCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  const activeBreadcrumb = useMemo(() => {
    for (const group of ADMIN_NAV_GROUPS) {
      for (const item of group.items) {
        if (location.pathname.startsWith(item.to)) {
          return { groupTitle: group.title, itemLabel: item.label };
        }
      }
    }
    return { groupTitle: "Điều hành", itemLabel: "Bảng quản trị" };
  }, [location.pathname]);

  function handleLogout() {
    logout();
    navigate("/login");
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!canAccess) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className={`admin-shell${sidebarCollapsed ? " admin-shell--collapsed" : ""}`}>
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen ? (
        <div
          className="admin-sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* Left Enterprise Sidebar */}
      <aside
        className={`admin-sidebar${mobileMenuOpen ? " admin-sidebar--mobile-open" : ""}`}
        aria-label="Thanh điều hướng quản trị"
      >
        <div className="admin-sidebar__brand-row">
          <Link to="/admin/dashboard" className="admin-brand" title="PC Mall Admin">
            <span className="admin-brand__mark">ADM</span>
            {!sidebarCollapsed ? (
              <span className="admin-brand__copy">
                <span className="admin-brand__name">PC Mall Admin</span>
                <span className="admin-brand__sub">Trung tâm điều hành</span>
              </span>
            ) : null}
          </Link>
          <button
            type="button"
            className="admin-sidebar__mobile-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Đóng menu"
          >
            ✕
          </button>
        </div>

        <nav className="admin-sidebar__nav">
          {ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.id} className="admin-nav-group">
              {!sidebarCollapsed ? (
                <div className="admin-nav-group__title">{group.title}</div>
              ) : (
                <div className="admin-nav-group__divider" aria-hidden="true" />
              )}
              <div className="admin-nav-group__list">
                {group.items.map((item) => {
                  const isActive = location.pathname.startsWith(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`admin-nav__link${isActive ? " admin-nav__link--active" : ""}`}
                    >
                      <span className="admin-nav__icon">
                        <NavIcon name={item.icon} />
                      </span>
                      {!sidebarCollapsed ? (
                        <span className="admin-nav__label">{item.label}</span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="admin-sidebar__footer">
          <button
            type="button"
            className="admin-collapse-btn"
            onClick={toggleSidebarCollapse}
            title={sidebarCollapsed ? "Mở rộng menu" : "Thu gọn menu"}
          >
            <span className="admin-collapse-btn__icon" aria-hidden="true">
              {sidebarCollapsed ? "»" : "«"}
            </span>
            {!sidebarCollapsed ? <span>Thu gọn menu</span> : null}
          </button>
        </div>
      </aside>

      {/* Main Content Area + Slim Frosted Topbar */}
      <div className="admin-main-wrap">
        <header className="admin-topbar">
          <div className="admin-topbar__left">
            <button
              type="button"
              className="admin-mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu quản trị"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>

            <nav className="admin-breadcrumb" aria-label="Breadcrumb">
              <Link to="/admin/dashboard" className="admin-breadcrumb__root">
                PC Mall Admin
              </Link>
              <span className="admin-breadcrumb__sep">/</span>
              <span className="admin-breadcrumb__group">{activeBreadcrumb.groupTitle}</span>
              <span className="admin-breadcrumb__sep">/</span>
              <span className="admin-breadcrumb__current">{activeBreadcrumb.itemLabel}</span>
            </nav>

            <span className="admin-env-pill">
              <span className="admin-env-pill__dot" />
              Production
            </span>
          </div>

          <div className="admin-account">
            <div className="admin-bell-wrap">
              <NotificationBell />
            </div>

            <div className="admin-user-chip">
              <span className="admin-user-chip__avatar">{adminInitial}</span>
              <div className="admin-account__meta">
                <div className="admin-account__name">{adminName}</div>
                <div className="admin-account__role">Quản trị viên</div>
              </div>
            </div>

            <Link to="/" className="admin-account__link">
              ↗ Cửa hàng
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="admin-account__link admin-account__link--logout"
            >
              Đăng xuất
            </button>
          </div>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
