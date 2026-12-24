const BASE = import.meta.env.VITE_CMS_API || "http://localhost:4000/api/v1";

let _token = null;

export function setToken(t) { _token = t; }
export function getToken() { return _token || localStorage.getItem("av_admin_token"); }
export function clearToken() { _token = null; localStorage.removeItem("av_admin_token"); }

// A Viewer account is read-only. The CMS refuses its writes (403); the panel
// refuses them first, so a control that slipped through never sends one.
// Signing in and out and the viewer's own account (/auth/...) stay open.
let _readOnly = false;
export function setReadOnly(on) { _readOnly = Boolean(on); }
export const VIEW_ONLY_MESSAGE = "This is a view-only account: changes are not allowed.";

async function request(method, path, body, opts = {}) {
  if (_readOnly && method !== "GET" && !path.startsWith("/auth/")) {
    const err = new Error(VIEW_ONLY_MESSAGE);
    err.status = 403;
    err.code = "FORBIDDEN";
    throw err;
  }
  const token = getToken();
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const headers = isFormData ? {} : { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    credentials: "include",
    body: body == null ? undefined : isFormData ? body : JSON.stringify(body),
    ...opts,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.code = data?.error?.code;
    err.details = data?.error?.details;
    throw err;
  }

  return data;
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body) => request("POST", path, body),
  put: (path, body, opts) => request("PUT", path, body, opts),
  patch: (path, body, opts) => request("PATCH", path, body, opts),
  del: (path, opts) => request("DELETE", path, undefined, opts),

  // Authenticated file download (CSV exports): fetches the body as a blob and
  // hands it to the browser under the server's suggested filename.
  download: async (path, fallbackName = "export.csv") => {
    const token = getToken();
    const headers = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(`${BASE}${path}`, { headers, credentials: "include" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const err = new Error(data?.error?.message || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const blob = await res.blob();
    const match = /filename="?([^";]+)"?/i.exec(res.headers.get("Content-Disposition") || "");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = match?.[1] || fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  // POSTs a JSON body and saves the file the server returns (e.g. an import's
  // .xlsx error report built from rows the panel already holds).
  downloadPost: async (path, body, fallbackName = "download.xlsx") => {
    const token = getToken();
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(`${BASE}${path}`, { method: "POST", headers, credentials: "include", body: JSON.stringify(body) });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const err = new Error(data?.error?.message || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  // Multipart upload
  upload: async (path, formData) => {
    const token = getToken();
    const headers = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers,
      credentials: "include",
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error?.message || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  },
};

// Convenience: paginated list
export function buildQuery(params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== "" && v !== null && v !== undefined) q.set(k, String(v));
  }
  return q.toString() ? `?${q.toString()}` : "";
}
