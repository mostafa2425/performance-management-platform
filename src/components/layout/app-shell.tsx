"use client";

import { AppButton } from "@/components/ui-antd-primitives";
import { Select, Spin } from "antd";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Activity,
  ArrowLeft,
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  Tags,
  Target,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuthSession, type ActiveAppRole } from "@/lib/auth/session";
import { homePathForUser } from "@/lib/auth/home-path";
import { usePerformanceCycle } from "@/features/performance-cycles/performance-cycle-provider";

type Props = {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  /** When set, shows a back arrow in the page heading. */
  backHref?: string;
  /** Only admin/manager/employee are API roles; other values redirect home. */
  role?: "employee" | "manager" | "admin" | "department" | "hcd";
};

const employeeNavItems = [
  { key: "dashboard", href: "/dashboard", icon: LayoutDashboard },
  { key: "objectives", href: "/employee/objectives", icon: Target },
  { key: "performance", href: "/employee/performance", icon: Activity },
];

const managerNavItems = [
  { key: "dashboard", href: "/manager", icon: LayoutDashboard },
  { key: "team", href: "/manager/team", icon: Users },
  { key: "objectives", href: "/manager/objectives", icon: Target },
  { key: "evaluation", href: "/manager/evaluation", icon: ClipboardCheck },
  { key: "year-group", href: "/manager/year-group", icon: Users },
];

const adminNavItems = [
  { key: "dashboard", href: "/admin", icon: LayoutDashboard },
  { key: "cycles", href: "/admin/performance-cycles", icon: Activity },
  { key: "plan-reviews", href: "/admin/plan-reviews", icon: FileCheck2 },
  { key: "approvals", href: "/admin/approvals", icon: ClipboardCheck },
  { key: "employees", href: "/admin/employees", icon: Users },
  { key: "users", href: "/admin/users", icon: Users },
  { key: "categories", href: "/admin/objective-categories", icon: Tags },
  { key: "objective-bank", href: "/admin/objective-bank", icon: Target },
  { key: "competencies", href: "/admin/competency-templates", icon: ClipboardCheck },
  { key: "configuration", href: "/admin/performance-configuration", icon: SlidersHorizontal },
  { key: "notification-templates", href: "/admin/notification-templates", icon: FileCheck2 },
  { key: "reports", href: "/admin/reports", icon: FileSpreadsheet },
];

const SIDEBAR_COLLAPSED_KEY = "pmp.sidebar.collapsed";

function initials(name?: string | null, fallback = "EM") {
  if (!name) return fallback;
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return fallback;
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

export function AppShell({ children, title, subtitle, backHref, role }: Props) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { logout, user, activeRole, availableRoles, setActiveRole, isReady, isAuthenticated } = useAuthSession();
  const { cycleId, activeCycleLabel, options: cycleOptions, cycles, setCycleId } = usePerformanceCycle();
  const locale = useLocale();
  const t = useTranslations("Shell");
  const isAr = locale === "ar";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [reportsExpanded, setReportsExpanded] = useState(pathname.includes("/admin/reports"));
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return typeof window !== "undefined" && window.sessionStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const resolvedRole = activeRole || (user?.roles.admin ? "admin" : user?.roles.manager ? "manager" : "employee");
  const displayName = user?.employee?.full_name || user?.name || t(`profile.${resolvedRole}.name`);
  const displayEmail = user?.email || t(`profile.${resolvedRole}.role`);

  useEffect(() => {
    if (!isReady) return;
    if (!isAuthenticated) {
      router.replace(`/${locale}/login`);
      return;
    }
    const apiRole =
      role === "admin" || role === "manager" || role === "employee" || role === undefined;
    const allowed = role === undefined || (role === activeRole && ((role === "admin" && user?.roles.admin) || (role === "manager" && user?.roles.manager) || (role === "employee" && user?.roles.employee)));
    if (!apiRole || !allowed) router.replace(homePathForUser(user, locale, activeRole));
  }, [isReady, isAuthenticated, locale, role, router, user, activeRole]);

  useEffect(() => {
    document.title = title ? `${title} | Performance Management Platform` : "Performance Management Platform";
  }, [title]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.sessionStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const localeHref = (path: string, nextLocale: string) => `/${nextLocale}${path}`;
  const navItems =
    activeRole === "admin" ? adminNavItems : activeRole === "manager" ? managerNavItems : employeeNavItems;
  const normalizedPathname = pathname.replace(/\/+$/, "") || "/";
  const active =
    [...navItems]
      .filter((item) => {
        const itemPath = `/${locale}${item.href}`;
        return normalizedPathname === itemPath || normalizedPathname.startsWith(`${itemPath}/`);
      })
      .sort((a, b) => b.href.length - a.href.length)[0]?.key ?? "dashboard";
  const homeHref = homePathForUser(user, locale, activeRole);

  if (!isReady || !isAuthenticated) {
    return (
      <div className="app-global-loading" role="status" aria-live="polite">
        <div className="app-global-loading-brand">
          <span className="app-global-loading-mark" aria-hidden="true">
            <svg viewBox="0 0 40 40" width="26" height="26" fill="none">
              <path d="M7 29V19h6v10M17 29V12h6v17M27 29V6h6v23" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="m7 14 8-5 7 1 10-6" stroke="#b9fff0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="m27 4 5-1-1 5" stroke="#b9fff0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </span>
          <span><strong>Performance</strong><small>Management Platform</small></span>
        </div>
        <Spin size="large" />
        <span className="app-global-loading-caption">{isAr ? "جارٍ تجهيز مساحة العمل..." : "Preparing your workspace..."}</span>
      </div>
    );
  }

  return (
    <div className={`app-frame ${collapsed ? "sidebar-collapsed" : ""}`} dir={isAr ? "rtl" : "ltr"}>
      {mobileOpen && (
        <AppButton
          type="button"
          variant="text"
          className="mobile-scrim"
          aria-label={t("closeNavigation")}
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside className={`app-sidebar ${mobileOpen ? "is-open" : ""}`}>
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 40 40" width="25" height="25" fill="none">
              <path d="M7 29V19h6v10M17 29V12h6v17M27 29V6h6v23" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="m7 14 8-5 7 1 10-6" stroke="#b9fff0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="m27 4 5-1-1 5" stroke="#b9fff0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div className="brand-copy">
            <strong>Performance</strong>
            <small>Management Platform</small>
            <small className="brand-byline">BY MASTER WORKS</small>
          </div>
          {/* <AppButton
            type="button"
              variant="text"
            className="shell-icon-btn sidebar-collapse-btn"
            aria-label={collapsed ? t("openMenu") : t("closeMenu")}
            title={collapsed ? t("openMenu") : t("closeMenu")}
            icon={collapsed ? <PanelLeftOpen size={18} strokeWidth={2.2} /> : <PanelLeftClose size={18} strokeWidth={2.2} />}
            onClick={toggleCollapsed}
          /> */}
          <AppButton
            type="button"
              variant="text"
            className="shell-icon-btn sidebar-close"
            aria-label={t("closeMenu")}
            icon={<X size={18} strokeWidth={2.2} />}
            onClick={() => setMobileOpen(false)}
          />
        </div>
        <div className="workspace-label">{t("workspace")}</div>
        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const label = t(`nav.${activeRole}.${item.key}`);
            if (item.key === "reports" && activeRole === "admin") {
              const reportLinks = [
                { key: "employees", href: "/admin/reports?type=employees", label: isAr ? "تقرير الموظفين" : "Employees Report" },
                { key: "cycles", href: "/admin/reports?type=cycles", label: isAr ? "دورات الأداء" : "Performance Cycles" },
                { key: "plans", href: "/admin/reports?type=plans", label: isAr ? "خطط الموظفين" : "Employee Plans" },
                { key: "results", href: "/admin/reports?type=results", label: isAr ? "نتائج الأداء" : "Performance Results" },
              ];
              const reportsActive = normalizedPathname.startsWith(`/${locale}/admin/reports`);
              return (
                <div className="nav-group" key="reports">
                  <button type="button" className={`nav-link nav-group-trigger ${reportsActive ? "active" : ""}`} onClick={() => { if (collapsed) { setCollapsed(false); setReportsExpanded(true); } else { setReportsExpanded((value) => !value); } }} aria-expanded={reportsExpanded} title={collapsed ? (isAr ? "التقارير" : "Reports") : undefined}>
                    <Icon size={16} strokeWidth={2} className="nav-link-icon" aria-hidden />
                    <span className="nav-link-label">{isAr ? "التقارير" : "Reports"}</span>
                    <ChevronDown className={`nav-group-chevron ${reportsExpanded ? "is-expanded" : ""}`} size={16} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                  {reportsExpanded && <div className="nav-submenu">{reportLinks.map((link) => {
                    const selected = searchParams.get("type") === link.key;
                    return <Link key={link.key} href={`/${locale}${link.href}`} onClick={() => setMobileOpen(false)} className={`nav-sublink ${reportsActive && selected ? "active" : ""}`}>
                      <span>{link.label}</span>
                    </Link>;
                  })}</div>}
                </div>
              );
            }
            return (
              <Link key={item.key} href={`/${locale}${item.href}`} onClick={() => setMobileOpen(false)} className={`nav-link ${active === item.key ? "active" : ""}`} title={label}>
                <Icon size={16} strokeWidth={2} className="nav-link-icon" aria-hidden />
                <span className="nav-link-label">{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-profile">
            <div className="avatar avatar-small">
              {initials(displayName, activeRole === "admin" ? "AD" : activeRole === "manager" ? "MG" : "EM")}
            </div>
            <div className="profile-copy">
              <strong>{displayName}</strong>
            </div>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <AppButton
              type="button"
              variant="text"
              className="shell-icon-btn mobile-menu"
              aria-label={t("openMenu")}
              icon={<Menu size={20} strokeWidth={2.2} />}
              onClick={() => setMobileOpen(true)}
            />
            <AppButton
              type="button"
              variant="text"
              className="shell-icon-btn desktop-sidebar-toggle"
              aria-label={collapsed ? t("openMenu") : t("closeMenu")}
              title={collapsed ? t("openMenu") : t("closeMenu")}
              icon={collapsed ? <PanelLeftOpen size={18} strokeWidth={2.2} /> : <PanelLeftClose size={18} strokeWidth={2.2} />}
              onClick={toggleCollapsed}
            />
            {/* <nav className="breadcrumb" aria-label={t("breadcrumb")}>
              <Link className="breadcrumb-home" href={homeHref}>
                {t("workspace")}
              </Link>
              <span className="breadcrumb-separator" aria-hidden="true">
                /
              </span>
              <span className="breadcrumb-current" aria-current="page">
                {title}
              </span>
            </nav> */}
          </div>
          <div className="topbar-actions">
            {availableRoles.length > 1 ? (
              <div
                className="topbar-context-pill"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  minWidth: 0,
                  height: 40,
                  paddingInline: 10,
                  border: "1px solid #dbe5f1",
                  borderRadius: 999,
                  background: "#f5f8fc",
                }}
              >
                <Select
                  aria-label={isAr ? "تغيير مساحة العمل" : "Switch workspace"}
                  value={activeRole || undefined}
                  options={availableRoles.map((value: ActiveAppRole) => ({
                    value,
                    label: value === "admin" ? (isAr ? "المسؤول" : "Admin") : value === "manager" ? (isAr ? "المدير" : "Manager") : (isAr ? "الموظف" : "Employee"),
                  }))}
                  onChange={(value: ActiveAppRole) => {
                    setActiveRole(value);
                    router.replace(homePathForUser(user, locale, value));
                    setMobileOpen(false);
                  }}
                  prefix={<BriefcaseBusiness size={15} color="#163366" />}
                  variant="borderless"
                  style={{ width: 132, maxWidth: "30vw", fontWeight: 600 }}
                  size="middle"
                  popupMatchSelectWidth={false}
                />
              </div>
            ) : null}

            {cycleOptions.length === 1 ? (
              <div
                className="topbar-context-pill"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  minWidth: 0,
                  height: 40,
                  paddingInline: 12,
                  border: "1px solid #dbe5f1",
                  borderRadius: 999,
                  background: "#f5f8fc",
                  color: "#163366",
                  fontSize: 13,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                }}
                aria-label={isAr ? "دورة الأداء الحالية" : "Current performance cycle"}
                title={activeCycleLabel}
              >
                <CalendarDays size={15} color="#163366" aria-hidden />
                <span>{activeCycleLabel || cycleOptions[0].label}</span>
              </div>
            ) : cycleOptions.length > 1 ? (
              <div
                className="topbar-context-pill"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  minWidth: 0,
                  height: 40,
                  paddingInline: 10,
                  border: "1px solid #dbe5f1",
                  borderRadius: 999,
                  background: "#f5f8fc",
                }}
              >
                <Select
                  size="middle"
                  aria-label={isAr ? "اختيار دورة الأداء" : "Select performance cycle"}
                  value={cycleId}
                  options={cycleOptions}
                  loading={cycles.isFetching}
                  onChange={setCycleId}
                  prefix={<CalendarDays size={15} color="#163366" />}
                  variant="borderless"
                  style={{ width: 164, maxWidth: "34vw", fontWeight: 600 }}
                  placeholder={isAr ? "اختر الدورة" : "Select cycle"}
                  showSearch
                  optionFilterProp="label"
                  popupMatchSelectWidth={false}
                />
              </div>
            ) : null}
            <div className="topbar-user">
              <div className="avatar avatar-small">{initials(displayName)}</div>
              <div>
                <strong>{displayName}</strong>
              </div>
            </div>
            <div className="locale-switch">
              <Link href={localeHref(pathname.replace(`/${locale}`, "") || "/", "en")} className={!isAr ? "selected" : ""}>
                EN
              </Link>
              <Link href={localeHref(pathname.replace(`/${locale}`, "") || "/", "ar")} className={isAr ? "selected" : ""}>
                ع
              </Link>
            </div>
            <AppButton
              type="button"
              variant="text"
              className="shell-icon-btn logout-button"
              aria-label={t("signOut")}
              title={t("signOut")}
              icon={<LogOut size={18} strokeWidth={2.2} />}
              onClick={() => void logout()}
            />
          </div>
        </header>
        <main className="page-content">
          <div className="page-heading">
            <div className="page-heading-main">
              {backHref ? (
                <Link
                  href={backHref.startsWith("/") ? `/${locale}${backHref}` : backHref}
                  className="page-heading-back"
                  aria-label={t("back")}
                  title={t("back")}
                >
                  <ArrowLeft size={20} strokeWidth={2.2} aria-hidden />
                </Link>
              ) : null}
              {(title || subtitle) ? (
                <div>
                  {title ? <h1>{title}</h1> : null}
                  {subtitle && <p>{subtitle}</p>}
                </div>
              ) : null}
            </div>
          </div>
          {children}
          <footer className="app-footer">
            <span>{t("copyright")}</span>
            <span>{t("tagline")}</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
