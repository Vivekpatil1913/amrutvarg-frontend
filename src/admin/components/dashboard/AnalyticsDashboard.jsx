import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BarChart3, CheckCircle2, ChevronRight, ClipboardCheck, Clock3, Download, ExternalLink,
  FileSpreadsheet, FileText, FilterX, GraduationCap, Info, MapPin, Power, RefreshCw, Table2, XCircle,
} from "lucide-react";
import { api } from "../../api/client.js";
import { useToast } from "../ui/Toast.jsx";
import { SearchSelect } from "../ui/SearchSelect.jsx";
import { errorMessage } from "../../lib/errors.js";
import {
  DATE_PRESETS, STATUS_OPTIONS, filtersFromParams, paramsFromFilters, apiQuery, hasFilters, yearlyOf,
  monthLabel, num, pct, placeName, isoDay,
} from "../../lib/dashboardAnalytics.js";
import { CompareTable, DataTable, HBarChart, LineChart, Meter, StatusDonut } from "./AnalyticsCharts.jsx";

// The Amrut Varg dashboard: one row of filters scoping every figure, tile and
// chart below it, with division → district → varg drill-down. The filters live
// in the address bar, so a drill-down survives a reload and Back walks up.
// The CMS confines everything to the signed-in officer's jurisdiction.

const VARG_SERIES = [
  { key: "vargs", label: "All vargs", cls: "va-fill--all" },
  { key: "active_vargs", label: "Active vargs", cls: "va-fill--active" },
];
const STUDENT_SERIES = [{ key: "students", label: "Students", cls: "va-fill--one" }];
const REG_SERIES = [
  { key: "participant", label: "Students", cls: "va-s1" },
  { key: "leader", label: "Varg Pramukh", cls: "va-s2" },
  { key: "organizer", label: "Organisers", cls: "va-s3" },
];
const COMPARE_COLUMNS = [
  { key: "vargs", label: "Amrut Vargs" },
  { key: "active_vargs", label: "Active" },
  { key: "students", label: "Students" },
  { key: "applications", label: "Applications" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "activities_completed", label: "Completed activities" },
];
const LEVEL = {
  division: { one: "division", many: "divisions", next: "Select a division to see its districts" },
  district: { one: "district", many: "districts", next: "Select a district to see its vargs" },
  varg: { one: "varg", many: "vargs", next: "Select a varg to see it alone" },
};
const BAR_LIMIT = 15;

const rowName = (level, r) => (level === "varg" ? r.school_name || `Varg #${r.id}` : placeName(r));
const rowSub = (level, r) => (level === "varg" ? [r.varg_name, r.location_name].filter(Boolean).join(" · ") : "");

function Card({ eyebrow, title, desc, actions, children, className = "" }) {
  return (
    <section className={`a-card dash-panel va-card ${className}`}>
      <header className="dash-panel-header">
        <div>
          {eyebrow ? <span className="dash-eyebrow">{eyebrow}</span> : null}
          <h2>{title}</h2>
          {desc ? <p>{desc}</p> : null}
        </div>
        {actions ? <div className="va-card-actions">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

function ViewToggle({ table, onChange, label }) {
  return (
    <div className="va-seg" role="group" aria-label={label}>
      <button type="button" className={!table ? "is-on" : ""} aria-pressed={!table} onClick={() => onChange(false)} title="Chart"><BarChart3 size={14} /><span>Chart</span></button>
      <button type="button" className={table ? "is-on" : ""} aria-pressed={table} onClick={() => onChange(true)} title="Table"><Table2 size={14} /><span>Table</span></button>
    </div>
  );
}

function CsvButton({ onClick, busy }) {
  return (
    <button type="button" className="a-btn a-btn-ghost a-btn-sm" onClick={onClick} disabled={busy} title="Download as CSV">
      <Download size={14} /> {busy ? "…" : "CSV"}
    </button>
  );
}

function Tile({ icon: Icon, label, value, sub, tone, to, loading }) {
  const body = (
    <>
      <div className="dash-stat-top">
        <span className="a-stat-label">{label}</span>
        <span className={`va-tile-icon ${tone}`}><Icon size={16} /></span>
      </div>
      <strong className="va-tile-value">{loading ? "—" : num(value)}</strong>
      {sub ? <span className="a-stat-sub va-tile-sub">{sub}</span> : null}
    </>
  );
  return to
    ? <Link to={to} className="a-stat-tile dash-stat-tile va-tile">{body}</Link>
    : <div className="a-stat-tile dash-stat-tile va-tile">{body}</div>;
}

export function AnalyticsDashboard() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const query = useMemo(() => apiQuery(filters), [filters]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [exporting, setExporting] = useState("");
  const [tables, setTables] = useState({ bars: false, line: false });
  const [period, setPeriod] = useState("month");
  const ticket = useRef(0);
  const toast = useToast();

  const load = useCallback(async () => {
    const mine = ++ticket.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/admin/dashboard/analytics${query}`);
      if (mine !== ticket.current) return;
      setData(res.data);
      setUpdatedAt(new Date());
    } catch (err) {
      if (mine === ticket.current) setError(err);
    } finally {
      if (mine === ticket.current) setLoading(false);
    }
  }, [query]);

  useEffect(() => { load(); }, [load]);

  const update = (patch) => setParams(paramsFromFilters({ ...filters, ...patch }));
  const scope = data?.scope?.level;
  const lockDivision = scope === "division" || scope === "district";
  const lockDistrict = scope === "district";
  const shown = {
    vibhag_id: filters.vibhag_id || String(data?.filters?.vibhag_id ?? ""),
    district_id: filters.district_id || String(data?.filters?.district_id ?? ""),
    varg_id: filters.varg_id || String(data?.filters?.varg_id ?? ""),
  };
  const options = data?.options ?? { vibhags: [], districts: [], vargs: [] };

  const pickDivision = (id) => update({ vibhag_id: id ? String(id) : "", district_id: "", varg_id: "" });
  const pickDistrict = (id) => {
    const d = options.districts.find((x) => String(x.id) === String(id));
    update({ district_id: id ? String(id) : "", varg_id: "", ...(d && !lockDivision ? { vibhag_id: String(d.vibhag_id) } : {}) });
  };
  const pickVarg = (id) => update({ varg_id: id ? String(id) : "" });
  const pickRow = (level) => (row) => {
    if (level === "division") pickDivision(row.id);
    else if (level === "district") pickDistrict(row.id);
    else pickVarg(row.id);
  };
  const clearFilters = () => setParams(new URLSearchParams());

  const download = async (kind) => {
    setExporting(kind);
    const sep = query ? "&" : "?";
    try {
      // The CMS names the file too, but the browser cannot always read that
      // header across origins, so the same name is built here.
      const stamp = isoDay(new Date());
      if (kind === "xlsx") {
        await api.download(`/admin/dashboard/analytics/export${query}${sep}format=xlsx`, `amrut-varg-dashboard-${stamp}.xlsx`);
      } else {
        const name = kind === "monthly" ? "monthly-registrations" : `${data?.level ?? "division"}-wise`;
        await api.download(`/admin/dashboard/analytics/export${query}${sep}format=csv&part=${kind}`, `amrut-varg-${name}-${stamp}.csv`);
      }
    } catch (err) {
      toast.error(errorMessage(err, "Could not export the report"));
    } finally {
      setExporting("");
    }
  };

  const level = data?.level ?? "division";
  const single = Boolean(data?.place?.varg);
  const t = data?.totals ?? {};
  const rows = useMemo(() => (data?.breakdown ?? []).map((r) => ({ ...r, name: rowName(data.level, r), sub: rowSub(data.level, r) })), [data]);
  const points = useMemo(() => (period === "year" ? yearlyOf(data?.monthly ?? []) : data?.monthly ?? []), [data, period]);
  const latest = data?.monthly?.at(-1);
  const previous = data?.monthly?.at(-2);
  const today = isoDay(new Date());

  // What the figures cover, in words, for the header.
  const where = data?.place?.varg
    ? [data.place.varg.school_name, placeName(data.place.district)].filter(Boolean).join(" · ")
    : data?.place?.district ? `${placeName(data.place.district)} district`
      : data?.place?.vibhag ? `${placeName(data.place.vibhag)} division` : "All of Maharashtra";

  // The breadcrumb walks back up the drill-down, as far as the officer's
  // jurisdiction allows.
  const crumbs = [];
  if (!lockDivision) crumbs.push({ key: "all", label: "All divisions", go: data?.place?.vibhag ? () => pickDivision("") : null });
  if (data?.place?.vibhag) crumbs.push({ key: "v", label: `${placeName(data.place.vibhag)} division`, go: data.place.district && !lockDistrict ? () => pickDivision(data.place.vibhag.id) : null });
  if (data?.place?.district) crumbs.push({ key: "d", label: `${placeName(data.place.district)} district`, go: data.place.varg ? () => pickVarg("") : null });
  if (data?.place?.varg) crumbs.push({ key: "g", label: data.place.varg.school_name, go: null });

  const barRows = rows.map((r) => ({ id: r.id, name: r.name, sub: r.sub, values: r }));
  const studentBars = [...barRows].sort((a, b) => b.values.students - a.values.students || a.name.localeCompare(b.name));
  const vargBars = [...barRows].sort((a, b) => b.values.vargs - a.values.vargs || b.values.active_vargs - a.values.active_vargs);
  const extra = [
    ...(data?.unlinked ? [{ id: "unlinked", name: "Not linked to a varg", sub: "Pramukh and organiser forms, and students who named no varg", ...data.unlinked }] : []),
    ...(data?.unplaced ? [{ id: "unplaced", name: "District not known", sub: "The form's district matched no district on record", ...data.unplaced }] : []),
  ];

  const stale = loading && data ? " is-stale" : "";
  const vargOptions = options.vargs.map((v) => ({
    value: String(v.id),
    label: v.school_name,
    secondary: [v.varg_name, v.location_name].filter(Boolean).join(" · "),
  }));

  return (
    <section className="va">
      <div className="a-page-header dash-header">
        <div>
          <span className="dash-eyebrow">AMRUT VARG</span>
          <h1 className="a-page-title">Dashboard</h1>
          <p className="a-page-desc">{data ? where : "Loading…"}</p>
        </div>
        <div className="dash-header-actions">
          {updatedAt && <span className="dash-updated">Updated {updatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>}
          <button className="a-btn a-btn-ghost a-btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={15} className={loading ? "a-spin" : ""} /> Refresh
          </button>
          <button className="a-btn a-btn-primary a-btn-sm" onClick={() => download("xlsx")} disabled={!data || exporting === "xlsx"}>
            <FileSpreadsheet size={15} /> {exporting === "xlsx" ? "Exporting…" : "Export report"}
          </button>
        </div>
      </div>

      <div className="va-filters" role="search" aria-label="Dashboard filters">
        <label className="va-filter">
          <span>Date range</span>
          <select className="a-input" value={filters.range} onChange={(e) => update({ range: e.target.value, ...(e.target.value === "custom" ? {} : { from: "", to: "" }) })}>
            {DATE_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </label>
        {filters.range === "custom" ? (
          <>
            <label className="va-filter va-filter--date">
              <span>From</span>
              <input type="date" className="a-input" value={filters.from} max={filters.to || today} onChange={(e) => update({ from: e.target.value })} />
            </label>
            <label className="va-filter va-filter--date">
              <span>To</span>
              <input type="date" className="a-input" value={filters.to} min={filters.from || undefined} max={today} onChange={(e) => update({ to: e.target.value })} />
            </label>
          </>
        ) : null}
        <label className="va-filter">
          <span>Division (Vibhag)</span>
          <select className="a-input" value={shown.vibhag_id} disabled={lockDivision || !data} onChange={(e) => pickDivision(e.target.value)}>
            {!lockDivision ? <option value="">All divisions</option> : null}
            {options.vibhags.map((v) => <option key={v.id} value={String(v.id)}>{placeName(v)}</option>)}
          </select>
        </label>
        <label className="va-filter">
          <span>District (Jilha)</span>
          <select className="a-input" value={shown.district_id} disabled={lockDistrict || !data} onChange={(e) => pickDistrict(e.target.value)}>
            {!lockDistrict ? <option value="">All districts</option> : null}
            {options.districts.map((d) => <option key={d.id} value={String(d.id)}>{placeName(d)}</option>)}
          </select>
        </label>
        <div className="va-filter va-filter--varg">
          <span id="va-varg-label">Varg</span>
          <SearchSelect
            id="va-varg"
            describedBy="va-varg-label"
            options={vargOptions}
            value={shown.varg_id}
            onChange={pickVarg}
            disabled={!shown.district_id || !data}
            placeholder={shown.district_id ? "All vargs" : "Choose a district first"}
            searchPlaceholder="Search school, varg or place…"
            emptyLabel="No vargs match"
          />
        </div>
        <label className="va-filter">
          <span>Application status</span>
          <select className="a-input" value={filters.status} onChange={(e) => update({ status: e.target.value })}>
            {STATUS_OPTIONS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        {hasFilters(filters) ? (
          <button type="button" className="a-btn a-btn-ghost a-btn-sm va-clear" onClick={clearFilters}>
            <FilterX size={15} /> Clear filters
          </button>
        ) : null}
      </div>

      <div className="va-context">
        {crumbs.length > 1 || (crumbs.length === 1 && crumbs[0].go) ? (
          <nav className="va-crumbs" aria-label="Drill-down">
            {crumbs.map((c, i) => (
              <span key={c.key} className="va-crumb">
                {i ? <ChevronRight size={13} aria-hidden="true" /> : null}
                {c.go ? <button type="button" onClick={c.go}>{c.label}</button> : <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>}
              </span>
            ))}
          </nav>
        ) : null}
        <p className="va-note">
          <Info size={13} aria-hidden="true" />
          <span>{data?.statusNote ?? "Pending = New + Reviewed · Approved = Actioned · Rejected = Archived"}.
            {filters.status ? " The status filter applies to applications and student registrations; vargs, roster students and activities are not filtered by it." : ""}
            {" "}Dates are matched against when each record was created or submitted.</span>
        </p>
      </div>

      {error ? (
        <div className="dash-error" role="alert">
          <span>{error.details?.[0]?.message || errorMessage(error, "The dashboard could not be loaded")}</span>
          <span className="va-error-actions">
            {hasFilters(filters) ? <button className="a-btn a-btn-ghost a-btn-sm" onClick={clearFilters}>Clear filters</button> : null}
            <button className="a-btn a-btn-ghost a-btn-sm" onClick={load}>Try again</button>
          </span>
        </div>
      ) : null}
      {scope === "none" ? (
        <div className="dash-error" role="alert">Your account has no division or district assigned. Ask the State Coordinator to assign one.</div>
      ) : null}

      <div className={`va-body${stale}`} aria-busy={loading}>
        <div className="a-stat-grid dash-stat-grid va-tiles">
          <Tile icon={MapPin} tone="is-blue" label="Total Amrut Vargs" value={t.vargs} loading={!data} to="/admin/vargs"
            sub={data ? `${num(t.vargs - t.active_vargs)} not active` : null} />
          <Tile icon={Power} tone="is-blue" label="Active Amrut Vargs" value={t.active_vargs} loading={!data}
            sub={data ? `${pct(t.active_vargs, t.vargs)}% switched on and published` : null} />
          <Tile icon={GraduationCap} tone="is-blue" label="Total students" value={t.students} loading={!data}
            sub={data ? `${num(t.students_registered)} registered${t.students_imported ? ` (${num(t.students_imported)} bulk-imported)` : ""} · ${num(t.students_roster)} on varg rosters` : null} />
          <Tile icon={FileText} tone="is-blue" label="Applications" value={t.applications} loading={!data} to="/admin/submissions"
            sub={data ? `${num(t.registrations_participant)} students · ${num(t.registrations_leader)} pramukh · ${num(t.registrations_organizer)} organisers` : null} />
          <Tile icon={Clock3} tone="is-warn" label="Pending applications" value={t.pending} loading={!data} to="/admin/submissions" sub="New + Reviewed" />
          <Tile icon={CheckCircle2} tone="is-good" label="Approved applications" value={t.approved} loading={!data} sub="Actioned" />
          <Tile icon={XCircle} tone="is-bad" label="Rejected applications" value={t.rejected} loading={!data} sub="Archived" />
          <Tile icon={ClipboardCheck} tone="is-blue" label="Completed activities" value={t.activities_completed} loading={!data} to="/admin/varg-activities"
            sub={data ? `${num(t.activities_awaiting)} awaiting photographs` : null} />
        </div>

        <div className="va-grid">
          {single ? (
            <Card eyebrow="VARG" title={data.place.varg.school_name} desc={[data.place.varg.varg_name, data.place.varg.location_name].filter(Boolean).join(" · ") || "Amrut Varg"}
              actions={<Link className="a-btn a-btn-ghost a-btn-sm" to={`/admin/vargs/${data.place.varg.id}`}><ExternalLink size={14} /> Open varg</Link>}>
              <dl className="va-facts">
                <div><dt>Status</dt><dd>{rows[0]?.is_active ? <><CheckCircle2 size={14} className="va-ok" /> Active</> : <><XCircle size={14} className="va-bad" /> Not active</>}</dd></div>
                <div><dt>Coordinator</dt><dd>{rows[0]?.coordinator_name || "—"}</dd></div>
                <div><dt>Students</dt><dd>{num(t.students)} <small>({num(t.students_registered)} registered · {num(t.students_roster)} on the roster)</small></dd></div>
                <div><dt>Student applications</dt><dd>{num(t.applications)}</dd></div>
                <div><dt>Completed activities</dt><dd>{num(t.activities_completed)} <small>({num(t.activities_awaiting)} awaiting photographs)</small></dd></div>
                <div><dt>District</dt><dd>{placeName(data.place.district)}</dd></div>
              </dl>
            </Card>
          ) : (
            <Card
              eyebrow={level === "varg" ? "VARG-WISE" : `${LEVEL[level].one.toUpperCase()}-WISE`}
              title={level === "varg" ? "Students by varg" : `Amrut Vargs by ${LEVEL[level].one}`}
              desc={data ? (rows.length ? `${LEVEL[level].next}.${level === "varg" && rows.length > BAR_LIMIT ? ` Showing the ${BAR_LIMIT} with the most students; the comparison below lists all ${rows.length}.` : ""}` : `No ${LEVEL[level].many} to show.`) : "Loading…"}
              actions={<>
                <ViewToggle table={tables.bars} onChange={(v) => setTables((s) => ({ ...s, bars: v }))} label="Show as chart or table" />
                <CsvButton busy={exporting === "breakdown"} onClick={() => download("breakdown")} />
              </>}
            >
              {level !== "varg" ? (
                <div className="va-legend" hidden={tables.bars}>
                  {VARG_SERIES.map((s) => <span key={s.key}><i className={`va-key va-key--box ${s.cls}`} />{s.label}</span>)}
                </div>
              ) : null}
              {!data ? <div className="dash-chart-loading">Loading…</div> : !rows.length ? (
                <div className="dash-chart-loading">Nothing recorded for these filters.</div>
              ) : tables.bars ? (
                <DataTable
                  caption={level === "varg" ? "Students by varg" : `Amrut Vargs by ${LEVEL[level].one}`}
                  rows={level === "varg" ? studentBars.map((r) => ({ id: r.id, name: r.name, ...r.values })) : vargBars.map((r) => ({ id: r.id, name: r.name, ...r.values }))}
                  columns={[
                    { key: "name", label: level === "varg" ? "Varg" : LEVEL[level].one[0].toUpperCase() + LEVEL[level].one.slice(1) },
                    ...(level === "varg"
                      ? [{ key: "students", label: "Students", numeric: true }, { key: "students_registered", label: "Registered", numeric: true }, { key: "students_roster", label: "Roster", numeric: true }]
                      : [{ key: "vargs", label: "All vargs", numeric: true }, { key: "active_vargs", label: "Active vargs", numeric: true }]),
                  ]}
                />
              ) : (
                <HBarChart
                  key={`${level}-${data.place.vibhag?.id ?? ""}-${data.place.district?.id ?? ""}`}
                  label={level === "varg" ? "Students by varg" : `Amrut Vargs by ${LEVEL[level].one}`}
                  rows={level === "varg" ? studentBars.slice(0, BAR_LIMIT) : vargBars}
                  series={level === "varg" ? STUDENT_SERIES : VARG_SERIES}
                  onPick={pickRow(level)}
                  pickHint={level === "division" ? "Select to see its districts" : level === "district" ? "Select to see its vargs" : "Select to see this varg alone"}
                />
              )}
            </Card>
          )}

          <Card eyebrow="APPLICATION STATUS" title="Status distribution" desc="Website applications by status, and how many vargs are active">
            {data ? (
              <>
                <StatusDonut totals={t} />
                <Meter label="Active Amrut Vargs" value={t.active_vargs} whole={t.vargs} />
              </>
            ) : <div className="dash-chart-loading">Loading…</div>}
          </Card>
        </div>

        <div className="va-grid">
          <Card
            eyebrow="REGISTRATION TRENDS"
            title={period === "year" ? "Registrations by year" : "Registrations by month"}
            desc="Website registrations of students, Varg Pramukhs and organisers"
            actions={<>
              <div className="va-seg" role="group" aria-label="Group by">
                <button type="button" className={period === "month" ? "is-on" : ""} aria-pressed={period === "month"} onClick={() => setPeriod("month")}>Monthly</button>
                <button type="button" className={period === "year" ? "is-on" : ""} aria-pressed={period === "year"} onClick={() => setPeriod("year")}>Yearly</button>
              </div>
              <ViewToggle table={tables.line} onChange={(v) => setTables((s) => ({ ...s, line: v }))} label="Show as chart or table" />
              <CsvButton busy={exporting === "monthly"} onClick={() => download("monthly")} />
            </>}
          >
            <div className="va-legend" hidden={tables.line}>
              {REG_SERIES.map((s) => <span key={s.key}><i className={`va-key va-key--line ${s.cls}`} />{s.label}</span>)}
            </div>
            {!data ? <div className="dash-chart-loading">Loading…</div> : !points.length ? (
              <div className="dash-chart-loading">No months in this date range.</div>
            ) : tables.line ? (
              <DataTable
                caption="Monthly registration statistics"
                rows={[...points].reverse().map((p) => ({ ...p, id: p.month }))}
                columns={[
                  { key: "month", label: period === "year" ? "Year" : "Month", render: (r) => monthLabel(r.month, true) },
                  { key: "participant", label: "Students", numeric: true },
                  { key: "leader", label: "Varg Pramukh", numeric: true },
                  { key: "organizer", label: "Organisers", numeric: true },
                  { key: "total", label: "Total", numeric: true },
                  { key: "pending", label: "Pending", numeric: true },
                  { key: "approved", label: "Approved", numeric: true },
                  { key: "rejected", label: "Rejected", numeric: true },
                ]}
              />
            ) : (
              <LineChart points={points} series={REG_SERIES} label={`Registrations by ${period}`} />
            )}
          </Card>

          <Card eyebrow="MONTHLY STATISTICS" title={latest ? monthLabel(latest.month, true) : "This month"} desc={latest ? "Registrations in the latest month of the range" : null}>
            {latest ? (
              <div className="va-month">
                <strong className="va-month-value">{num(latest.total)}</strong>
                <span className="va-month-caption">registrations</span>
                {previous ? (
                  <span className="va-month-change">
                    {latest.total === previous.total ? "Same as" : latest.total > previous.total ? `${num(latest.total - previous.total)} more than` : `${num(previous.total - latest.total)} fewer than`} {monthLabel(previous.month, true)} ({num(previous.total)})
                  </span>
                ) : null}
                <ul className="va-month-list">
                  {REG_SERIES.map((s) => (
                    <li key={s.key}><span><i className={`va-key va-key--line ${s.cls}`} />{s.label}</span><strong>{num(latest[s.key])}</strong></li>
                  ))}
                  {[["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"]].map(([k, l]) => (
                    <li key={k} className="is-status"><span>{l}</span><strong>{num(latest[k])}</strong></li>
                  ))}
                </ul>
              </div>
            ) : <div className="dash-chart-loading">{data ? "No months in this date range." : "Loading…"}</div>}
          </Card>
        </div>

        <Card
          className="va-compare-card"
          eyebrow="COMPARATIVE"
          title={`Compare ${level === "varg" ? (single ? "the varg" : "vargs") : LEVEL[level].many}`}
          desc={rows.length ? `Each column is scaled to its own largest value. Sort by any column${single ? "" : `; ${LEVEL[level].next.toLowerCase()}`}.` : null}
          actions={<CsvButton busy={exporting === "breakdown"} onClick={() => download("breakdown")} />}
        >
          {!data ? <div className="dash-chart-loading">Loading…</div> : !rows.length && !extra.length ? (
            <div className="dash-chart-loading">Nothing recorded for these filters.</div>
          ) : (
            <CompareTable
              nameLabel={level === "varg" ? "Varg" : LEVEL[level].one[0].toUpperCase() + LEVEL[level].one.slice(1)}
              columns={COMPARE_COLUMNS}
              rows={rows}
              extra={extra}
              total={rows.length + extra.length > 1 ? t : null}
              onPick={single ? null : pickRow(level)}
              pickLabel={LEVEL[level].next}
            />
          )}
        </Card>
      </div>
    </section>
  );
}
