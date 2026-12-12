import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import "./MemberHubStrip.css";

const UserIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const CartIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="21" r="1" />
    <circle cx="19" cy="21" r="1" />
    <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
  </svg>
);

const PackageIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m16.5 9.4-9-5.19" />
    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
    <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
    <line x1="12" y1="22.08" x2="12" y2="12" />
  </svg>
);

const CpuIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <rect x="9" y="9" width="6" height="6" />
    <path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2" />
  </svg>
);

const TicketIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
    <path d="M13 5v2M13 17v2M13 11v2" />
  </svg>
);

const ShieldCheckIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const MEMBER_LINKS = [
  { to: "/profile", Icon: UserIcon, tone: "blue", title: "Tài khoản", desc: "Hồ sơ, mật khẩu, địa chỉ" },
  { to: "/cart", Icon: CartIcon, tone: "emerald", title: "Giỏ hàng", desc: "Thanh toán linh kiện" },
  { to: "/orders", Icon: PackageIcon, tone: "amber", title: "Đơn hàng", desc: "Theo dõi & hủy đơn" },
  { to: "/pc-builder", Icon: CpuIcon, tone: "violet", title: "Build PC", desc: "Lưu cấu hình cá nhân" },
  { to: "/tickets", Icon: TicketIcon, tone: "rose", title: "Hỗ trợ", desc: "Ticket kỹ thuật 24/7" },
  { to: "/warranties", Icon: ShieldCheckIcon, tone: "cyan", title: "Bảo hành", desc: "Tra cứu & kích hoạt" }
];

const ROLE_META = {
  ADMIN: { label: "Quản trị viên", ctaTo: "/admin/dashboard", ctaLabel: "Vào Cổng Admin →" },
  SALES_STAFF: { label: "Nhân viên kinh doanh", ctaTo: "/staff/orders", ctaLabel: "Vào Cổng Sales →" },
  TECH_STAFF: { label: "Nhân viên kỹ thuật", ctaTo: "/tech/warranties", ctaLabel: "Vào Cổng Kỹ thuật →" },
  CUSTOMER: { label: "Khách hàng thành viên", ctaTo: "/pc-builder", ctaLabel: "Mở Smart PC Builder →" }
};

export function MemberHubStrip() {
  const { isAuthenticated, authState } = useAuth();
  if (!isAuthenticated) return null;

  const name = authState?.user?.fullName || authState?.user?.email || "Thành viên";
  const roleKey = String(authState?.user?.role || "CUSTOMER").toUpperCase();
  const roleInfo = ROLE_META[roleKey] || ROLE_META.CUSTOMER;

  return (
    <section className="member-hub" aria-label="Trung tâm thành viên">
      <div className="member-hub__header">
        <div>
          <span className="member-hub__badge">
            <span className="member-hub__badge-dot" aria-hidden="true" />
            {roleInfo.label}
          </span>
          <h2 className="member-hub__title">Xin chào, {name}</h2>
          <p className="member-hub__subtitle">
            Trung tâm mua sắm — quản lý đơn hàng, build PC, bảo hành điện tử và hỗ trợ kỹ thuật.
          </p>
        </div>

        <Link to={roleInfo.ctaTo} className="member-hub__cta">
          {roleInfo.ctaLabel}
        </Link>
      </div>

      <div className="member-hub__grid">
        {MEMBER_LINKS.map((item) => {
          const IconComponent = item.Icon;
          return (
            <Link key={item.to} to={item.to} className="member-hub__card">
              <div className="member-hub__card-top">
                <span className={`member-hub__icon member-hub__icon--${item.tone}`}>
                  <IconComponent />
                </span>
                <span className="member-hub__arrow" aria-hidden="true">→</span>
              </div>
              <div className="member-hub__card-title">{item.title}</div>
              <div className="member-hub__card-desc">{item.desc}</div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
