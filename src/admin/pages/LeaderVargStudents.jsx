import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Eye } from "lucide-react";
import { api, buildQuery } from "../api/client.js";
import StudentsTable, { vargLabel } from "../components/StudentsTable.jsx";
import { errorMessage } from "../lib/errors.js";

// One Amrut Varg under one Leader: the students of that varg whose Leader is
// that name — or all of them when the Leader is the varg's activity Pramukh, and the Amrut Varg Activity records naming that Leader
// as the varg's Pramukh (a varg known only from an activity has no students). Its own address (/admin/varg-leaders/:vargId?leader=),
// so each Leader → Amrut Varg pair can be opened, bookmarked and shared.

const NUMBER = new Intl.NumberFormat("en-IN");
const PAGE = 200;

export default function LeaderVargStudents() {
  const { vargId } = useParams();
  const [params] = useSearchParams();
  const leader = params.get("leader") || "";
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ loading: true, error: "", students: [], varg: null, activities: [], pagination: null });

  useEffect(() => {
    let live = true;
    if (!leader) {
      setState({ loading: false, error: "No Leader was given.", students: [], varg: null, activities: [], pagination: null });
      return undefined;
    }
    setState((s) => ({ ...s, loading: true, error: "" }));
    api.get(`/admin/vargs/leaders/students${buildQuery({ leader, varg_id: vargId, page, limit: PAGE })}`)
      .then((res) => live && setState({ loading: false, error: "", varg: null, activities: [], ...res.data }))
      .catch((err) => live && setState({ loading: false, error: errorMessage(err, "Could not load the students"), students: [], varg: null, activities: [], pagination: null }));
    return () => { live = false; };
  }, [leader, vargId, page]);

  const first = state.students[0] || state.varg;
  // The leader as recorded: on the activity for a Pramukh (whose students may
  // name another Leader), else on the students' Leader column.
  const leaderName = (state.pramukh ? state.activities?.[0]?.name : state.students[0]?.pramukh_name)
    || state.activities?.[0]?.name || leader;
  const p = state.pagination;

  return (
    <>
      <div className="a-detail-head">
        <div>
          <p className="av-crumb">
            <Link to={`/admin/varg-leaders${buildQuery({ q: leader })}`}>Leaders</Link>
            <span aria-hidden> › </span>
            <span className="av-pramukh-name">{leaderName}</span>
            <span aria-hidden> › </span>
            <span>Amrut Varg #{vargId}</span>
          </p>
          <h1 className="a-page-title a-mt-1">{first ? vargLabel(first) : `Amrut Varg #${vargId}`}</h1>
          <p className="a-page-desc">
            {state.pramukh
              ? <>All students of this Amrut Varg — <strong>{leaderName}</strong> is its Pramukh (प्रमुख)</>
              : <>Students of this Amrut Varg under Leader <strong>{leaderName}</strong></>}
            {first ? ` · ${[first.location_name, first.taluka, first.district_en || first.district_mr, first.vibhag_en || first.vibhag_mr].filter(Boolean).join(", ")}` : ""}
          </p>
        </div>
        <div className="a-flex a-gap-2">
          <Link className="a-btn a-btn-secondary" to={`/admin/varg-leaders${buildQuery({ q: leader })}`}>
            <ArrowLeft size={16} /> Back to Leaders
          </Link>
          <Link className="a-btn a-btn-ghost" to={`/admin/vargs/${vargId}`}>
            <Eye size={16} /> Open varg
          </Link>
        </div>
      </div>

      {state.activities?.length > 0 && (
        <section className="a-card a-panel">
          <header className="a-panel-head">
            <h2 className="a-panel-title">Amrut Varg Activity records ({state.activities.length})</h2>
            <p className="a-panel-desc">This Leader is the Pramukh (in-charge) named on these activity records for this Amrut Varg.</p>
          </header>
          <div className="a-panel-body">
            <div className="a-table-scroll">
              <table className="a-table">
                <thead>
                  <tr><th>Institution</th><th>Pramukh (प्रमुख)</th><th>Reported students</th><th>Frequency</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {state.activities.map((a) => (
                    <tr key={a.id}>
                      <td>{a.institution_name || "—"}</td>
                      <td>{a.name}</td>
                      <td>{NUMBER.format(a.participant_count)}</td>
                      <td>{a.frequency ? a.frequency.charAt(0) + a.frequency.slice(1).toLowerCase() : "—"}</td>
                      <td>{a.is_active ? "Active" : "Hidden"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <section className="a-card a-panel">
        <header className="a-panel-head">
          <h2 className="a-panel-title">Students ({state.loading ? "…" : NUMBER.format(p?.total ?? 0)})</h2>
        </header>
        <div className="a-panel-body">
          {state.error ? (
            <div className="dash-error" role="alert">{state.error}</div>
          ) : state.loading ? (
            <p className="a-text-muted a-text-sm">Loading students…</p>
          ) : state.students.length ? (
            <>
              <StudentsTable students={state.students} offset={(page - 1) * PAGE} />
              {p && p.totalPages > 1 && (
                <div className="av-pager">
                  <span className="a-text-sm a-text-muted">Page {p.page} of {p.totalPages}</span>
                  <button className="a-btn a-btn-secondary a-btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                  <button className="a-btn a-btn-secondary a-btn-sm" disabled={page >= p.totalPages} onClick={() => setPage(page + 1)}>Next</button>
                </div>
              )}
            </>
          ) : (
            <p className="a-text-muted a-text-sm">
              {state.activities?.length
                ? "No student records have been uploaded under this Leader for this Amrut Varg yet; the activity record above reports its headcount."
                : "No students of this Leader in this Amrut Varg (or it is outside your jurisdiction)."}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
