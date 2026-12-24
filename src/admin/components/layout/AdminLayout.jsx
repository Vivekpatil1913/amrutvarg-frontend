import { useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { Eye, ShieldAlert } from "lucide-react";
import { Sidebar } from "./Sidebar.jsx";
import { Topbar } from "./Topbar.jsx";
import { useAdminAuth } from "../../context/AdminAuthContext.jsx";
import { isStateRole, isViewerRole, roleLabel, viewerMayOpen } from "../../lib/roles.js";

// Screens division and district managers may open. Everything else is state
// level; the CMS refuses it anyway, and this says so plainly instead of
// loading a page that can only fail.
const STAFF_PATHS = [
  "/admin/dashboard", "/admin/grievances", "/admin/melawa", "/admin/vargs", "/admin/varg-activities", "/admin/varg-leaders",
  "/admin/register-student", "/admin/registered-students", "/admin/submissions", "/admin/profile",
];
const staffMayOpen = (path) =>
  STAFF_PATHS.some((p) => path === p || path.startsWith(`${p}/`)) && path !== "/admin/vargs/settings";

// A Viewer is read-only. Pages that only create something are closed to it;
// edit and settings pages open with every field and button disabled, so the
// record can still be read; everywhere else the write controls (marked
// data-write) are hidden by the .a-readonly rules in admin.css.
const viewerBlocked = (path) => path.endsWith("/new") || path === "/admin/register-student";
const viewerFormPage = (path) =>
  path.endsWith("/edit") || ["/admin/vargs/settings", "/admin/yashogatha/settings", "/admin/settings", "/admin/footer"].includes(path);
// Where "Go back" leads from a read-only form: its list, or the dashboard.
function parentOf(path) {
  const up = path.replace(/\/(edit|settings)$/, "").replace(/\/\d+$/, "");
  return up === path || up === "/admin" ? "/admin/dashboard" : up;
}

function ViewOnlyBlocked() {
  return (
    <div className="a-card">
      <div className="a-empty-state">
        <Eye className="a-empty-icon" />
        <p className="a-empty-title">View-only account</p>
        <p className="a-text-muted a-text-sm">Your role (Viewer) can see and download records, but not add, change or delete them.</p>
      </div>
    </div>
  );
}

function ViewOnlyForm({ path }) {
  return (
    <>
      <div className="a-notice a-notice-info a-readonly-banner" role="status">
        <Eye size={18} aria-hidden="true" />
        <div className="a-notice-body">
          <p className="a-notice-title">View only</p>
          <p>Your role (Viewer) can read this page but not change it. <Link to={parentOf(path)}>Go back</Link></p>
        </div>
      </div>
      <fieldset disabled className="a-readonly-form">
        <Outlet />
      </fieldset>
    </>
  );
}

export function AdminLayout() {
  const { user, loading } = useAdminAuth();
  const location = useLocation();
  const { pathname } = location;
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem("av_sidebar_collapsed") === "true"
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  if (loading) {
    return (
      <div className="admin-root" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100dvh" }}>
        <div className="a-spinner">
          <svg className="a-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 12a9 9 0 1 1-6.219-8.56" />
          </svg>
          Loading…
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/admin/login" replace />;
  const viewer = isViewerRole(user.role);
  // A Viewer opening a Website / Masters / Content / Governance screen by URL
  // goes back to the dashboard, with a note saying why.
  if (viewer && !viewerMayOpen(pathname)) {
    return <Navigate to="/admin/dashboard" replace state={{ viewerDenied: pathname }} />;
  }

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem("av_sidebar_collapsed", String(next));
  }

  return (
    <div className="admin-root a-shell">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />
      <div className={`a-body ${collapsed ? "collapsed" : ""}`}>
        <Topbar
          collapsed={collapsed}
          onToggle={toggleCollapsed}
          onMobileMenu={() => setMobileOpen(true)}
        />
        <main className={`a-main${viewer ? " a-readonly" : ""}`}>
          {viewer && location.state?.viewerDenied && (
            <div className="a-notice a-notice-info a-readonly-banner" role="status">
              <ShieldAlert size={18} aria-hidden="true" />
              <div className="a-notice-body">
                <p className="a-notice-title">Not available to Viewers</p>
                <p>Your role (Viewer) can open the Overview and Operations screens only, so you were brought to the Dashboard.</p>
              </div>
            </div>
          )}
          {viewer && viewerBlocked(pathname) ? <ViewOnlyBlocked /> :
           viewer && viewerFormPage(pathname) ? <ViewOnlyForm path={pathname} /> :
           isStateRole(user.role) || staffMayOpen(pathname) ? <Outlet /> : (
            <div className="a-card">
              <div className="a-empty-state">
                <ShieldAlert className="a-empty-icon" />
                <p className="a-empty-title">This page is for State-level administrators</p>
                <p className="a-text-muted a-text-sm">Your role ({roleLabel(user.role)}) does not include it. Use the menu to reach your jurisdiction&apos;s screens.</p>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
