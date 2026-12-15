import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ScrollText,
  Search,
  ShieldCheck,
  Sun,
  UsersRound,
  X,
} from "lucide-react";
import { api } from "./api.js";
import { Toast } from "./components/common.jsx";
import SupplierFormModal from "./components/SupplierFormModal.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import OverviewPage from "./pages/OverviewPage.jsx";
import SuppliersPage from "./pages/SuppliersPage.jsx";
import SupplierDetailPage from "./pages/SupplierDetailPage.jsx";
import UsersPage from "./pages/UsersPage.jsx";
import AuditPage from "./pages/AuditPage.jsx";

function parseHash() {
  const raw = window.location.hash.replace(/^#/, "") || "/overview";
  const [path, query = ""] = raw.split("?");
  return { path, query };
}

function pageTitle(path) {
  if (path === "/overview" || path === "/") return "Overview";
  if (path === "/suppliers") return "Supplier register";
  if (path.startsWith("/suppliers/")) return "Supplier detail";
  if (path === "/users") return "Team accounts";
  if (path === "/audit") return "Audit trail";
  return "Praman";
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState(null);
  const [supplierModal, setSupplierModal] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [theme, setTheme] = useState(() => {
    const stored = localStorage.getItem("praman_theme");
    if (stored) return stored;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  const navigate = useCallback((path, replace = false) => {
    if (replace) {
      window.history.replaceState(null, "", `#${path}`);
      setRoute({ path, query: path.includes("?") ? path.split("?")[1] : "" });
    } else {
      window.location.hash = path;
    }
    window.scrollTo(0, 0);
    setSidebarOpen(false);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("praman_theme", theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    const demoRole = api.isDemoMode
      ? new URLSearchParams(window.location.search).get("as")
      : null;
    if (demoRole === "manager" || demoRole === "admin") {
      const credentials =
        demoRole === "admin"
          ? { email: "admin@praman.in", password: "Admin@2026" }
          : { email: "manager@praman.in", password: "Manager@2026" };
      api.auth
        .login(credentials)
        .then((data) => {
          if (!active) return;
          setUser(data.user);
          setRoute({ path: "/overview", query: "" });
          setBooting(false);
          window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/overview`);
        })
        .catch(() => {
          if (active) setBooting(false);
        });
      return () => {
        active = false;
      };
    }
    api.auth
      .me()
      .then((data) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (booting) return;
    if (!user && route.path !== "/login") navigate("/login", true);
    if (user && (route.path === "/login" || route.path === "/")) navigate("/overview", true);
  }, [booting, user, route.path, navigate]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    setDashboardLoading(true);
    api
      .dashboard()
      .then((data) => {
        if (active) {
          setDashboard(data);
          setDashboardError("");
        }
      })
      .catch((error) => {
        if (active) setDashboardError(error.message);
      })
      .finally(() => {
        if (active) setDashboardLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, refreshKey]);

  const showToast = useCallback((nextToast) => setToast(nextToast), []);
  const dismissToast = useCallback(() => setToast(null), []);
  const refresh = useCallback(() => setRefreshKey((value) => value + 1), []);

  const handleLogin = async (credentials) => {
    const data = await api.auth.login(credentials);
    setUser(data.user);
    navigate("/overview", true);
    showToast({ tone: "success", message: `Welcome, ${data.user.name.split(" ")[0]}.` });
  };

  const handleLogout = async () => {
    try {
      await api.auth.logout();
    } finally {
      setUser(null);
      setDashboard(null);
      navigate("/login", true);
    }
  };

  const saveSupplier = async (values) => {
    setSubmitting(true);
    try {
      if (supplierModal?.supplier) {
        await api.suppliers.update(supplierModal.supplier.id, values);
        showToast({ tone: "success", message: "Assessment updated and risk recalculated." });
      } else {
        await api.suppliers.create(values);
        showToast({ tone: "success", message: "Supplier registered with an automated risk classification." });
      }
      setSupplierModal(null);
      refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const navItems = useMemo(
    () => [
      { path: "/overview", label: "Overview", Icon: LayoutDashboard },
      { path: "/suppliers", label: "Supplier register", Icon: ClipboardList },
      ...(user?.role === "admin"
        ? [
            { path: "/users", label: "Team accounts", Icon: UsersRound },
            { path: "/audit", label: "Audit trail", Icon: ScrollText },
          ]
        : []),
    ],
    [user?.role],
  );

  if (booting) {
    return (
      <div className="boot-screen">
        <span className="brand-mark" aria-hidden="true">P</span>
        <span>PRAMAN</span>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onLogin={handleLogin}
        theme={theme}
        onToggleTheme={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
      />
    );
  }

  const supplierIdMatch = route.path.match(/^\/suppliers\/(\d+)$/);
  let page;
  if (supplierIdMatch) {
    page = (
      <SupplierDetailPage
        id={Number(supplierIdMatch[1])}
        user={user}
        navigate={navigate}
        onEdit={(supplier) => setSupplierModal({ supplier })}
        onRefresh={refresh}
        refreshKey={refreshKey}
        showToast={showToast}
      />
    );
  } else if (route.path === "/suppliers") {
    page = (
      <SuppliersPage
        initialQuery={route.query}
        navigate={navigate}
        onAddSupplier={() => setSupplierModal({ supplier: null })}
        refreshKey={refreshKey}
      />
    );
  } else if (route.path === "/users" && user.role === "admin") {
    page = <UsersPage onRefresh={refresh} refreshKey={refreshKey} showToast={showToast} />;
  } else if (route.path === "/audit" && user.role === "admin") {
    page = <AuditPage />;
  } else {
    page = (
      <OverviewPage
        user={user}
        data={dashboard || {
          counts: { total: 0, approved: 0, pending: 0, highRisk: 0 },
          actionQueue: [],
          recent: [],
          riskDistribution: [],
          categoryExposure: [],
        }}
        loading={dashboardLoading}
        navigate={navigate}
        onAddSupplier={() => setSupplierModal({ supplier: null })}
      />
    );
  }

  return (
    <div className="app-shell">
      {sidebarOpen ? (
        <button
          type="button"
          className="sidebar-scrim"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation"
        />
      ) : null}
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">P</span>
            <span className="brand-name">PRAMAN</span>
          </div>
          <button type="button" className="icon-button mobile-close" onClick={() => setSidebarOpen(false)} aria-label="Close navigation">
            <X size={18} strokeWidth={1.8} />
          </button>
        </div>
        <p className="sidebar-subtitle">Supplier assurance</p>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {navItems.map(({ path, label, Icon }) => {
            const active = path === "/suppliers" ? route.path.startsWith("/suppliers") : route.path === path;
            return (
              <button
                type="button"
                key={path}
                className={`nav-item ${active ? "nav-item-active" : ""}`}
                onClick={() => navigate(path)}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>{label}</span>
                {path === "/overview" && dashboard?.counts.pending ? (
                  <span className="nav-count">{dashboard.counts.pending}</span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-role">
            <ShieldCheck size={17} strokeWidth={1.8} aria-hidden="true" />
            <span>
              <strong>{user.role === "admin" ? "Administrator" : "Procurement manager"}</strong>
              <small>{api.isDemoMode ? "Offline demo data" : "Secure session"}</small>
            </span>
          </div>
          <div className="theme-switch">
            <button
              type="button"
              className={theme === "light" ? "active" : ""}
              onClick={() => setTheme("light")}
              aria-label="Use light theme"
            >
              <Sun size={15} strokeWidth={1.8} />
              Light
            </button>
            <button
              type="button"
              className={theme === "dark" ? "active" : ""}
              onClick={() => setTheme("dark")}
              aria-label="Use dark theme"
            >
              <Moon size={15} strokeWidth={1.8} />
              Dark
            </button>
          </div>
        </div>
      </aside>

      <div className="app-content">
        <header className="topbar">
          <button type="button" className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open navigation">
            <Menu size={20} strokeWidth={1.8} />
          </button>
          <span className="topbar-title">{pageTitle(route.path)}</span>
          <form
            className="topbar-search"
            onSubmit={(event) => {
              event.preventDefault();
              navigate(`/suppliers?q=${encodeURIComponent(globalSearch)}`);
            }}
          >
            <Search size={16} strokeWidth={1.8} aria-hidden="true" />
            <input
              type="search"
              value={globalSearch}
              onChange={(event) => setGlobalSearch(event.target.value)}
              placeholder="Search suppliers"
              aria-label="Search suppliers"
            />
          </form>
          <details className="user-menu">
            <summary>
              <span className="user-avatar" aria-hidden="true">
                {user.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}
              </span>
              <span className="user-menu-label">
                <strong>{user.name}</strong>
                <small>{user.role === "admin" ? "Administrator" : "Manager"}</small>
              </span>
            </summary>
            <div className="user-menu-panel">
              <div className="user-menu-identity">
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </div>
              <button type="button" onClick={handleLogout}>
                <LogOut size={16} strokeWidth={1.8} aria-hidden="true" />
                Sign out
              </button>
            </div>
          </details>
        </header>

        <main className="main-content">
          {dashboardError ? (
            <div className="inline-alert dashboard-alert" role="alert">
              {dashboardError}
            </div>
          ) : null}
          {page}
        </main>
      </div>

      {supplierModal ? (
        <SupplierFormModal
          supplier={supplierModal.supplier}
          onClose={() => setSupplierModal(null)}
          onSubmit={saveSupplier}
          submitting={submitting}
        />
      ) : null}
      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
