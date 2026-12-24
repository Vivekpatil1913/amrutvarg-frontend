import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, ChevronRight, GraduationCap, MapPin, RefreshCw, Search, UserCheck, Users } from "lucide-react";
import { api, buildQuery } from "../api/client.js";
import StudentsTable, { vargLabel } from "../components/StudentsTable.jsx";
import { errorMessage } from "../lib/errors.js";

// Amrut Varg Leaders. "Pramukh" (प्रमुख) is Marathi for Leader: a leader is
// the Leader column of an uploaded student sheet, or the Pramukh (in-charge)
// of an Amrut Varg Activity record; the same name in both is one leader.
// Every unique leader is listed once; under each, every varg they lead is its
// own entry, never merged, and opens a page with only that varg's students
// for that leader. A search by leader name, in English or Marathi (it matches
// across scripts), also lists every matching student, with all eight fields
// and their varg.
//
// The CMS (backend src/modules/vargs/leaders.routes.js) confines all of it to
// the signed-in officer's jurisdiction; a Super Admin sees the whole state.

const NUMBER = new Intl.NumberFormat("en-IN");
const fmt = (n) => (n == null ? "—" : NUMBER.format(n));

// Where a leader / varg entry was recorded.
const sourceText = (sources = []) =>
  [sources.includes("students") && "Student records", sources.includes("activity") && "Activity (Pramukh)"].filter(Boolean).join(" + ");

// Students of a leader or entry: the uploaded records where there are any,
// else the headcount the activity reported; the part that was only reported
// is said so.
function studentsText(students, recorded) {
  const reported = students - (recorded || 0);
  const note = !reported ? "" : !recorded ? " (reported)" : ` (${fmt(reported)} reported)`;
  return `${fmt(students)} student${students === 1 ? "" : "s"}${note}`;
}

export const leaderVargPath = (leader, vargId) => `/admin/varg-leaders/${vargId}${buildQuery({ leader })}`;

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function Tile({ icon: Icon, label, value, sub, color }) {
  return (
    <div className="a-stat-tile dash-stat-tile">
      <div className="dash-stat-top">
        <span className="a-stat-label">{label}</span>
        <span className="dash-stat-icon" style={{ color, background: `${color}14` }}><Icon size={17} /></span>
      </div>
      <strong className="a-stat-value">{value}</strong>
      {sub && <span className="a-text-muted a-text-xs">{sub}</span>}
    </div>
  );
}

function Pager({ pagination, onPage }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total } = pagination;
  return (
    <div className="av-pager">
      <span className="a-text-sm a-text-muted">Page {page} of {totalPages} · {fmt(total)} in all</span>
      <button className="a-btn a-btn-secondary a-btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <button className="a-btn a-btn-secondary a-btn-sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  );
}

function LeaderCard({ leader, open, onToggle }) {
  return (
    <li className={`av-leader${open ? " is-open" : ""}`}>
      <button type="button" className="av-leader-head" onClick={onToggle} aria-expanded={open}>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <span className="av-pramukh">
          <span className="av-pramukh-name">{leader.name}</span>
          <span className="av-pramukh-role">Amrut Varg Leader (प्रमुख)</span>
        </span>
        <span className="av-leader-counts">
          <span className="av-count-badge">{fmt(leader.varg_count)} Amrut Varg{leader.varg_count === 1 ? "" : "s"}</span>
          <span className="av-count-badge av-count-badge--soft">{studentsText(leader.students, leader.student_count)}</span>
        </span>
      </button>
      {open && (
        <ul className="av-leader-vargs">
          {leader.vargs.map((v, i) => {
            const body = (
              <>
                <span className="av-leader-varg-no">Amrut Varg {i + 1}</span>
                <span className="av-leader-varg-name">
                  <strong>{vargLabel(v)}</strong>
                  <span className="a-row-sub">
                    {v.varg_id ? `#${v.varg_id} · ` : ""}
                    {[v.location_name, v.taluka, v.district_en || v.district_mr].filter(Boolean).join(", ") || "Place not given"}
                    {" · "}{sourceText(v.sources)}
                  </span>
                </span>
                <span className="av-count-badge av-count-badge--soft">{studentsText(v.students, v.recorded)}</span>
                {v.varg_id ? <ChevronRight size={16} className="a-text-muted" /> : <span style={{ width: 16 }} />}
              </>
            );
            return (
              <li key={v.key}>
                {v.varg_id
                  ? <Link to={leaderVargPath(leader.name, v.varg_id)} className="av-leader-varg">{body}</Link>
                  : <div className="av-leader-varg">{body}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

export default function VargLeaders() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || "");
  const q = useDebounced(search.trim());
  const [page, setPage] = useState(1);
  const [studentPage, setStudentPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState(() => new Set());
  const [leaders, setLeaders] = useState({ loading: true, error: "", data: null });
  const [matches, setMatches] = useState({ loading: false, error: "", data: null });

  // The search is kept in the address, so Back returns to the same results.
  useEffect(() => {
    setParams(q ? { q } : {}, { replace: true });
    setPage(1);
    setStudentPage(1);
  }, [q, setParams]);

  useEffect(() => {
    let live = true;
    setLeaders((s) => ({ ...s, loading: true, error: "" }));
    api.get(`/admin/vargs/leaders${buildQuery({ q, page, limit: 20 })}`)
      .then((res) => {
        if (!live) return;
        setLeaders({ loading: false, error: "", data: res.data });
        // A search opens its leaders, so their vargs show at once.
        setOpen(q ? new Set(res.data.leaders.map((l) => l.key)) : new Set());
      })
      .catch((err) => live && setLeaders({ loading: false, error: errorMessage(err, "Could not load the leaders"), data: null }));
    return () => { live = false; };
  }, [q, page, reload]);

  useEffect(() => {
    if (!q) { setMatches({ loading: false, error: "", data: null }); return undefined; }
    let live = true;
    setMatches((s) => ({ ...s, loading: true, error: "" }));
    api.get(`/admin/vargs/leaders/students${buildQuery({ q, page: studentPage, limit: 50 })}`)
      .then((res) => live && setMatches({ loading: false, error: "", data: res.data }))
      .catch((err) => live && setMatches({ loading: false, error: errorMessage(err, "Could not search the students"), data: null }));
    return () => { live = false; };
  }, [q, studentPage, reload]);

  const t = leaders.data?.totals;
  const list = leaders.data?.leaders || [];
  const toggle = (key) => setOpen((s) => {
    const next = new Set(s);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  return (
    <>
      <div className="a-page-header">
        <div>
          <h1 className="a-page-title">Amrut Varg Leaders</h1>
          <p className="a-page-desc">
            Every unique Leader (प्रमुख), from the uploaded student sheets and the Pramukh of Amrut Varg Activities,
            with each Amrut Varg they lead listed separately. Open a varg to see only its students.
          </p>
        </div>
        <button className="a-btn a-btn-ghost a-btn-sm" onClick={() => setReload((n) => n + 1)} disabled={leaders.loading}>
          <RefreshCw size={15} className={leaders.loading ? "a-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="a-stat-grid dash-stat-grid dash-stat-grid--3">
        <Tile icon={UserCheck} color="#DC2626" label="Total Leaders" value={fmt(t?.leaders)}
              sub={t ? `${fmt(t.leaders_from_students)} in student records · ${fmt(t.leaders_from_activities)} Activity Pramukhs` : null} />
        <Tile icon={MapPin} color="#2563eb" label="Amrut Vargs with Leaders" value={fmt(t?.vargs_with_leaders)}
              sub={t ? `of ${fmt(t.vargs)} Amrut Vargs in all` : null} />
        <Tile icon={GraduationCap} color="#16a36a" label="Students" value={fmt(t?.students_combined)}
              sub={t ? [
                `${fmt(t.students_with_leaders)} in student records`,
                `${fmt(t.students_reported)} reported on Activities`,
                t.students_without_leader ? `${fmt(t.students_without_leader)} uploaded without a Leader` : "",
              ].filter(Boolean).join(" · ") : null} />
      </div>

      <section className="a-card a-panel">
        <div className="a-panel-body">
          <div className="a-search-wrap av-leader-search">
            <Search className="a-search-icon" size={16} />
            <input className="a-search" type="search" placeholder="Search by Leader name, in English or मराठी…" value={search} maxLength={100}
                   aria-label="Search by Leader name" onChange={(e) => setSearch(e.target.value)} />
          </div>

          {leaders.error ? (
            <div className="dash-error" role="alert">{leaders.error}</div>
          ) : leaders.loading && !leaders.data ? (
            <p className="a-text-muted a-text-sm">Loading leaders…</p>
          ) : !list.length ? (
            <p className="a-text-muted a-text-sm av-leaders-empty">
              {q ? `No Leader matches “${q}”.` : "No Leader is on record yet. Leaders appear once students are uploaded with the Leader column filled in, or an Amrut Varg Activity names its Pramukh."}
            </p>
          ) : (
            <>
              <p className="a-text-sm a-text-muted">
                {q ? `${fmt(leaders.data.pagination.total)} Leader${leaders.data.pagination.total === 1 ? "" : "s"} match “${q}”` : `${fmt(leaders.data.pagination.total)} Leaders`}
              </p>
              <ul className="av-leader-list">
                {list.map((l) => <LeaderCard key={l.key} leader={l} open={open.has(l.key)} onToggle={() => toggle(l.key)} />)}
              </ul>
              <Pager pagination={leaders.data.pagination} onPage={setPage} />
            </>
          )}
        </div>
      </section>

      {q && (
        <section className="a-card a-panel">
          <header className="a-panel-head">
            <h2 className="a-panel-title"><Users size={16} /> Students under Leaders matching “{q}”</h2>
            <p className="a-panel-desc">All eight fields from the bulk import, with the Amrut Varg each student belongs to.</p>
          </header>
          <div className="a-panel-body">
            {matches.error ? (
              <div className="dash-error" role="alert">{matches.error}</div>
            ) : matches.loading && !matches.data ? (
              <p className="a-text-muted a-text-sm">Searching…</p>
            ) : matches.data?.students.length ? (
              <>
                <StudentsTable students={matches.data.students} showVarg
                               onVarg={(s) => navigate(leaderVargPath(s.pramukh_name, s.varg_id))} />
                <Pager pagination={matches.data.pagination} onPage={setStudentPage} />
              </>
            ) : (
              <p className="a-text-muted a-text-sm">No students found.</p>
            )}
          </div>
        </section>
      )}
    </>
  );
}
