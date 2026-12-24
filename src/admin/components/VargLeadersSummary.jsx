import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, GraduationCap, MapPin, UserCheck } from "lucide-react";
import { api } from "../api/client.js";

// Dashboard card: the unique Leaders named in the uploaded student sheets,
// the Amrut Vargs they lead and the students, inside the signed-in officer's
// jurisdiction. Links to the Leaders page.

const NUMBER = new Intl.NumberFormat("en-IN");

export function VargLeadersSummary() {
  const [state, setState] = useState({ loading: true, error: "", totals: null });

  useEffect(() => {
    let live = true;
    api.get("/admin/vargs/leaders?limit=1")
      .then((res) => live && setState({ loading: false, error: "", totals: res.data.totals }))
      .catch((err) => live && setState({ loading: false, error: err.message || "Could not load the Leader counts", totals: null }));
    return () => { live = false; };
  }, []);

  const t = state.totals;
  const v = (n) => (state.loading ? "—" : NUMBER.format(n ?? 0));
  const items = [
    { label: "Total Leaders", value: v(t?.leaders), icon: UserCheck, color: "#DC2626", sub: t ? `${NUMBER.format(t.leaders_from_students)} in student records · ${NUMBER.format(t.leaders_from_activities)} Activity Pramukhs` : null },
    { label: "Amrut Vargs", value: v(t?.vargs), icon: MapPin, color: "#2563eb", sub: t ? `${NUMBER.format(t.vargs_with_leaders)} with a Leader` : null },
    { label: "Students", value: v(t?.students_combined), icon: GraduationCap, color: "#16a36a", sub: t ? `${NUMBER.format(t.students_with_leaders)} in student records · ${NUMBER.format(t.students_reported)} reported on Activities` : null },
  ];

  return (
    <section className="a-card dash-panel av-leaders" aria-labelledby="av-leader-summary-title">
      <header className="dash-panel-header">
        <div>
          <span className="dash-eyebrow av-red">AMRUT VARG LEADERS · BULK IMPORT</span>
          <h2 id="av-leader-summary-title">Leaders from student records</h2>
          <p>Unique Leaders (प्रमुख) from the Bulk Import student sheets and the Pramukh of Amrut Varg Activities, with their Amrut Vargs and students</p>
        </div>
      </header>
      {state.error ? (
        <div className="dash-error" role="alert">{state.error}</div>
      ) : (
        <div className="a-stat-grid dash-stat-grid dash-stat-grid--3">
          {items.map(({ label, value, icon: Icon, color, sub }) => (
            <Link key={label} to="/admin/varg-leaders" className="a-stat-tile dash-stat-tile">
              <div className="dash-stat-top">
                <span className="a-stat-label">{label}</span>
                <span className="dash-stat-icon" style={{ color, background: `${color}14` }}><Icon size={17} /></span>
              </div>
              <strong className="a-stat-value">{value}</strong>
              {sub && <span className="a-text-muted a-text-xs">{sub}</span>}
            </Link>
          ))}
        </div>
      )}
      <div className="av-leaders-links">
        <Link to="/admin/varg-leaders" className="dash-panel-link">Leader-wise Amrut Vargs and search <ArrowRight size={15} /></Link>
      </div>
    </section>
  );
}
