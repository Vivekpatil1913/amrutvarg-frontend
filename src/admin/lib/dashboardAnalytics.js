// Helpers for the dashboard analytics: the filters as they live in the address
// bar, date presets, yearly roll-up and axis ticks. No React here, so the
// rules can be tested on their own (dashboardAnalytics.test.js).

export const DATE_PRESETS = [
  { key: "", label: "All dates" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "12m", label: "Last 12 months" },
  { key: "year", label: "This year" },
  { key: "custom", label: "Custom range" },
];

export const STATUS_OPTIONS = [
  { key: "", label: "All statuses" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

const pad = (n) => String(n).padStart(2, "0");
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// The from / to dates a preset stands for, as of `today` (a local Date).
export function presetRange(key, today = new Date()) {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const back = (days) => new Date(day.getFullYear(), day.getMonth(), day.getDate() - days);
  switch (key) {
    case "30d": return { from: isoDay(back(29)), to: isoDay(day) };
    case "90d": return { from: isoDay(back(89)), to: isoDay(day) };
    case "12m": return { from: isoDay(new Date(day.getFullYear(), day.getMonth() - 11, 1)), to: isoDay(day) };
    case "year": return { from: `${day.getFullYear()}-01-01`, to: isoDay(day) };
    default: return { from: "", to: "" };
  }
}

const KEYS = ["vibhag_id", "district_id", "varg_id", "range", "from", "to", "status"];

// The filters held in the address bar, so a drill-down survives a reload and
// the browser's back button walks back up.
export function filtersFromParams(params) {
  const out = Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? ""]));
  if (!DATE_PRESETS.some((p) => p.key === out.range)) out.range = "";
  if (out.range !== "custom") { out.from = ""; out.to = ""; }
  if (!STATUS_OPTIONS.some((s) => s.key === out.status)) out.status = "";
  return out;
}

export function paramsFromFilters(f) {
  const params = new URLSearchParams();
  KEYS.forEach((k) => { if (f[k]) params.set(k, f[k]); });
  if (f.range !== "custom") { params.delete("from"); params.delete("to"); }
  return params;
}

// The query string the CMS takes: presets become dates.
export function apiQuery(f, today = new Date()) {
  const { from, to } = f.range === "custom" ? { from: f.from, to: f.to } : presetRange(f.range, today);
  const params = new URLSearchParams();
  const put = (k, v) => { if (v) params.set(k, v); };
  put("vibhag_id", f.vibhag_id);
  put("district_id", f.district_id);
  put("varg_id", f.varg_id);
  put("from", from);
  put("to", to);
  put("status", f.status);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const hasFilters = (f) => KEYS.some((k) => f[k]);

// Months rolled up into calendar years.
export function yearlyOf(months) {
  const years = new Map();
  for (const m of months) {
    const year = m.month.slice(0, 4);
    if (!years.has(year)) years.set(year, { month: year, participant: 0, leader: 0, organizer: 0, total: 0, pending: 0, approved: 0, rejected: 0 });
    const y = years.get(year);
    ["participant", "leader", "organizer", "total", "pending", "approved", "rejected"].forEach((k) => { y[k] += Number(m[k]) || 0; });
  }
  return [...years.values()];
}

// Round axis ticks from zero: 0 / 5 / 10 / 15 / 20 rather than 0 / 4.75 / …
export function niceTicks(max, target = 4) {
  if (!(max > 0)) return [0, 1, 2, 3, 4].slice(0, target + 1);
  const rough = max / target;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((s) => s * mag).find((s) => s >= rough) ?? 10 * mag;
  const whole = Math.max(1, Math.round(step));
  const top = Math.ceil(max / whole) * whole;
  const ticks = [];
  for (let v = 0; v <= top; v += whole) ticks.push(v);
  return ticks;
}

const MONTH = new Intl.DateTimeFormat("en-IN", { month: "short" });
const MONTH_YEAR = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });

export function monthLabel(key, long = false) {
  if (key.length === 4) return key;
  const d = new Date(`${key}-01T12:00:00`);
  return long ? MONTH_YEAR.format(d) : MONTH.format(d);
}

export const NUMBER = new Intl.NumberFormat("en-IN");
export const num = (v) => NUMBER.format(Number(v) || 0);
export const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

// "कोकण · Konkan" when both names are known.
export const placeName = (p) => (p ? [p.name_mr, p.name_en].filter(Boolean).join(" · ") : "");
