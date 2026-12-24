import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { api, setToken, getToken, clearToken, setReadOnly } from "../api/client.js";
import { isViewerRole } from "../lib/roles.js";

const AdminAuthContext = createContext(null);

export function AdminAuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Keep the API client's read-only guard in step with who is signed in.
  // Set during render, so it is in force before any page under it mounts.
  setReadOnly(isViewerRole(user?.role));

  useEffect(() => {
    const token = getToken();
    if (!token) { setLoading(false); return; }
    api.get("/auth/me")
      .then((res) => setUser(res.data))
      .catch(() => clearToken())
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await api.post("/auth/login", { email, password });
    const { token, user: u } = res.data;
    localStorage.setItem("av_admin_token", token);
    setToken(token);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try { await api.post("/auth/logout"); } catch {}
    clearToken();
    setUser(null);
  }, []);

  const updateUser = useCallback((updates) => {
    setUser((current) => current ? { ...current, ...updates } : updates);
  }, []);

  return (
    <AdminAuthContext.Provider value={{ user, loading, login, logout, updateUser }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

// Whether the signed-in user may change anything (false for a Viewer).
export function useCanEdit() {
  const { user } = useAdminAuth();
  return !isViewerRole(user?.role);
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used within AdminAuthProvider");
  return ctx;
}
