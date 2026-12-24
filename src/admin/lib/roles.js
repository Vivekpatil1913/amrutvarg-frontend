// The three administrative tiers, mirroring the CMS's src/lib/scope.js.
// The server enforces every boundary; this only decides what the panel offers.

// viewer is state level and read-only: it sees what an admin sees and may
// download every export, but the panel offers it no change and the CMS
// refuses every write it sends (403).
export const STATE_ROLES = ["superadmin", "admin", "state_coordinator", "viewer"];

export const ROLE_LABELS = {
  superadmin: "Super Admin",
  admin: "Admin",
  state_coordinator: "State Coordinator",
  division_manager: "Divisional Manager",
  district_manager: "District Manager",
  viewer: "Viewer",
};

export const ASSIGNABLE_ROLES = ["state_coordinator", "division_manager", "district_manager", "admin", "viewer", "superadmin"];

export const isStateRole = (role) => STATE_ROLES.includes(role);
export const isViewerRole = (role) => role === "viewer";

// A Viewer sees only the Overview and Operations screens (and their own
// profile). Website, Master Management, Content and Governance are closed to
// it: hidden from the menu and refused when opened by URL (AdminLayout).
// /admin/vargs/settings is the Website "Amrut Varg Section", not Operations.
export const VIEWER_PATHS = [
  "/admin/dashboard", "/admin/grievances", "/admin/melawa", "/admin/vargs", "/admin/varg-activities",
  "/admin/varg-leaders", "/admin/registered-students", "/admin/submissions", "/admin/profile",
];
export const viewerMayOpen = (path) =>
  VIEWER_PATHS.some((p) => path === p || path.startsWith(`${p}/`)) && path !== "/admin/vargs/settings";

// Whether a signed-in user's role may open a screen, for links that point
// into a section the role may not see.
export const roleMayOpen = (role, path) => !isViewerRole(role) || viewerMayOpen(path);

// The division and district a manager's screens are fixed to, as strings
// ready for a <select>: a district manager has both, a division manager the
// division only, and state-level roles neither (empty strings).
export function lockedPlace(user) {
  if (user?.role === "district_manager") {
    return { divisionId: user.vibhagId ? String(user.vibhagId) : "", districtId: user.districtId ? String(user.districtId) : "", division: true, district: true };
  }
  if (user?.role === "division_manager") {
    return { divisionId: user.vibhagId ? String(user.vibhagId) : "", districtId: "", division: true, district: false };
  }
  return { divisionId: "", districtId: "", division: false, district: false };
}

export const roleLabel = (role) => ROLE_LABELS[role] || role || "Admin";

// Grievance and SLA presentation shared by the list, the detail page and the
// dashboard.
export const GRIEVANCE_STATUS = {
  NEW: { label: "New", tone: "info" },
  ACKNOWLEDGED: { label: "Acknowledged", tone: "accent" },
  IN_PROGRESS: { label: "In progress", tone: "warn" },
  RESOLVED: { label: "Resolved", tone: "ok" },
  CLOSED: { label: "Closed", tone: "neutral" },
};

export const SLA_BADGE = {
  OK: { label: "On track", tone: "ok" },
  AMBER: { label: "Approaching SLA", tone: "warn" },
  RED: { label: "Overdue", tone: "bad" },
  MET: { label: "Done", tone: "neutral" },
};

export const fmtStamp = (v) => (v ? new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");
