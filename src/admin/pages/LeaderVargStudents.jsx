import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Eye } from "lucide-react";
import { api, buildQuery } from "../api/client.js";
import StudentsTable, { vargLabel } from "../components/StudentsTable.jsx";
import { errorMessage } from "../lib/errors.js";

// One Amrut Varg under one Leader: only the students of that varg whose
// Leader is that name. Its own address (/admin/varg-leaders/:vargId?leader=),
// so each Leader → Amrut Varg pair can be opened, bookmarked and shared.

const NUMBER = new Intl.NumberFormat("en-IN");
const PAGE = 200;

export default function LeaderVargStudents() {
  const { vargId } = useParams();
  const [params] = useSearchParams();
  const leader = params.get("leader") || "";
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ loading: true, error: "", students: [], pagination: null });

  useEffect(() => {
    let live = true;
    if (!leader) {
      setState({ loading: false, error: "No Leader was given.", students: [], pagination: null });
      return undefined;
    }
    setState((s) => ({ ...s, loading: true, error: "" }));
    api.get(`/admin/vargs/leaders/students${buildQuery({ leader, varg_id: vargId, page, limit: PAGE })}`)
      .then((res) => live && setState({ loading: false, error: "", ...res.data }))
      .catch((err) => live && setState({ loading: false, error: errorMessage(err, "Could not load the students"), students: [], pagination: null }));
    return () => { live = false; };
  }, [leader, vargId, page]);

  const first = state.students[0];
  const p = state.pagination;

  return (
    <>
      <div className="a-detail-head">
        <div>
          <p className="av-crumb">
            <Link to={`/admin/varg-leaders${buildQuery({ q: leader })}`}>Leaders</Link>
            <span aria-hidden> › </span>
            <span className="av-pramukh-name">{first?.pramukh_name || leader}</span>
            <span aria-hidden> › </span>
            <span>Amrut Varg #{vargId}</span>
          </p>
          <h1 className="a-page-title a-mt-1">{first ? vargLabel(first) : `Amrut Varg #${vargId}`}</h1>
          <p className="a-page-desc">
            Students of this Amrut Varg under Leader <strong>{first?.pramukh_name || leader}</strong>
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
            <p className="a-text-muted a-text-sm">No students of this Leader in this Amrut Varg (or it is outside your jurisdiction).</p>
          )}
        </div>
      </section>
    </>
  );
}
