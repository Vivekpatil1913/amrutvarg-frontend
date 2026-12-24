import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download, Pencil, ExternalLink } from "lucide-react";
import { api } from "../api/client.js";
import { Badge } from "../components/ui/Badge.jsx";
import { useToast } from "../components/ui/Toast.jsx";
import { mediaSrc } from "../../services/mediaUrl.js";
import StudentsTable from "../components/StudentsTable.jsx";
import { errorMessage } from "../lib/errors.js";
import { useCanEdit } from "../context/AdminAuthContext.jsx";

// Read-only view of one Amrut Varg, as it is stored.

const CMS_API = import.meta.env.VITE_CMS_API || "http://localhost:4000/api/v1";
const fmtStamp = (v) => (v ? new Date(v).toLocaleString("en-IN") : "—");

function Section({ title, desc, children }) {
  return (
    <section className="a-card a-panel">
      <header className="a-panel-head">
        <h2 className="a-panel-title">{title}</h2>
        {desc && <p className="a-panel-desc">{desc}</p>}
      </header>
      <div className="a-panel-body">{children}</div>
    </section>
  );
}

function Line({ label, children, empty }) {
  return (
    <div className="a-view-row">
      <span className="a-view-label">{label}</span>
      <div className={`a-view-value${empty ? " is-empty" : ""}`}>{empty ? "—" : children}</div>
    </div>
  );
}

export default function VargView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [varg, setVarg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState({ loading: true, rows: [], error: "" });
  const [downloading, setDownloading] = useState("");
  const canEdit = useCanEdit();

  // The same student export as the edit page's Bulk Download, here so a
  // read-only Viewer can download it too.
  async function downloadStudents(format) {
    setDownloading(format);
    try {
      await api.download(`/admin/vargs/${id}/students/export?format=${format}`, `amrut-varg-${id}-students.${format}`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not download the students"));
    } finally {
      setDownloading("");
    }
  }

  useEffect(() => {
    let live = true;
    setStudents({ loading: true, rows: [], error: "" });
    api.get(`/admin/vargs/${id}/students`)
      .then((res) => live && setStudents({ loading: false, rows: res.data || [], error: "" }))
      .catch((err) => live && setStudents({ loading: false, rows: [], error: errorMessage(err, "Could not load the students") }));
    return () => { live = false; };
  }, [id]);

  useEffect(() => {
    api.get(`/admin/vargs/${id}`)
      .then((res) => setVarg(res.data))
      .catch(() => {
        toast.show("That varg could not be loaded", "bad");
        navigate("/admin/vargs");
      })
      .finally(() => setLoading(false));
  }, [id, navigate, toast]);

  if (loading) {
    return (
      <div className="a-spinner">
        <svg className="a-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 12a9 9 0 1 1-6.219-8.56" />
        </svg>
        Loading…
      </div>
    );
  }

  if (!varg) return null;

  const photos = Array.isArray(varg.photos) ? varg.photos : [];

  return (
    <>
      <div className="a-detail-head">
        <div>
          <div className="a-view-tags">
            <Badge tone={varg.is_active ? "ok" : "neutral"}>
              {varg.is_active ? "Active" : "Hidden"}
            </Badge>
            <Badge tone="neutral">{varg.vibhag_mr}</Badge>
          </div>
          <h1 className="a-page-title a-mt-1">{varg.district_mr}</h1>
          <p className="a-page-desc">
            {varg.school_name || "Read-only — use Edit to change this varg."}
          </p>
        </div>
        <div className="a-flex a-gap-2">
          <button className="a-btn a-btn-secondary" onClick={() => navigate("/admin/vargs")}>
            <ArrowLeft size={16} /> Back to list
          </button>
          {varg.is_active && (
            <a className="a-btn a-btn-ghost" href="/#vargs" target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} /> View on site
            </a>
          )}
          <button data-write className="a-btn a-btn-primary" onClick={() => navigate(`/admin/vargs/${varg.id}/edit`)}>
            <Pencil size={16} /> Edit
          </button>
        </div>
      </div>

      <div className="a-form-layout">
        <div className="a-form-main">
          <Section title="Where" desc="The geography this varg is filed under.">
            <div className="a-view-list">
              <Line label="Division (Marathi)">
                <span className="a-view-strong">{varg.vibhag_mr}</span>
              </Line>
              <Line label="Division (English)" empty={!varg.vibhag_en}>{varg.vibhag_en}</Line>
              <Line label="District (Marathi)">
                <span className="a-view-strong">{varg.district_mr}</span>
              </Line>
              <Line label="District (English)" empty={!varg.district_en}>{varg.district_en}</Line>
              <Line label="Taluka" empty={!varg.taluka}>{varg.taluka}</Line>
              <Line label="Village" empty={!varg.village}>{varg.village}</Line>
            </div>
          </Section>

          <Section title="The class" desc="What the card on the website shows.">
            <div className="a-view-list">
              <Line label="School">
                <span className="a-view-strong">{varg.school_name}</span>
              </Line>
              <Line label="Location" empty={!varg.location_name}>{varg.location_name}</Line>
              <Line label="Varg name" empty={!varg.varg_name}>{varg.varg_name}</Line>
              <Line label="Coordinator" empty={!varg.coordinator_name}>{varg.coordinator_name}</Line>
              <Line label="Coordinator contact" empty={!varg.coordinator_mobile}>
                <a href={`tel:${varg.coordinator_mobile}`}>{varg.coordinator_mobile}</a>
              </Line>
              <Line label="Enrolled">{varg.enrollment_count ?? 0}</Line>
            </div>
          </Section>

          <Section title={`Students (${students.loading ? "…" : students.rows.length})`}
                   desc={canEdit ? "Uploaded through Bulk Import. Use Edit to upload more or delete." : "Uploaded through Bulk Import."}>
            {students.rows.length > 0 && (
              <div className="av-students-toolbar" style={{ marginBottom: 12 }}>
                <span className="av-students-group">
                  <span className="a-text-xs a-text-muted">Download students</span>
                  {["xlsx", "csv"].map((format) => (
                    <button key={format} type="button" className="a-btn a-btn-secondary a-btn-sm" disabled={!!downloading}
                            onClick={() => downloadStudents(format)}>
                      <Download size={14} /> {downloading === format ? "Downloading…" : `.${format}`}
                    </button>
                  ))}
                </span>
              </div>
            )}
            {students.error ? (
              <p className="a-field-error" role="alert">{students.error}</p>
            ) : students.loading ? (
              <p className="a-text-muted a-text-sm">Loading students…</p>
            ) : students.rows.length ? (
              <StudentsTable students={students.rows} />
            ) : (
              <p className="a-text-muted a-text-sm">No students uploaded for this varg yet.</p>
            )}
          </Section>

          <Section title="Photos" desc="Up to three, at least one required when the varg is saved from the form.">
            {photos.length ? (
              <ul className="av-photo-picks">
                {photos.map((p) => (
                  <li key={p.url}>
                    <a href={mediaSrc(CMS_API, p.url)} target="_blank" rel="noopener noreferrer">
                      <img src={mediaSrc(CMS_API, p.url)} alt={p.originalName || "Varg photo"} />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="a-text-muted a-text-sm">No photos yet. Use Edit to add at least one.</p>
            )}
          </Section>
        </div>

        <aside className="a-form-side">
          <Section title="Listing" desc="Whether this varg appears, and where in the order.">
            <div className="a-view-list">
              <Line label="Active">{varg.is_active ? "Yes" : "No"}</Line>
              <Line label="Display order">{varg.display_order ?? 0}</Line>
              <Line label="Created">{fmtStamp(varg.created_at)}</Line>
              <Line label="Last updated">{fmtStamp(varg.updated_at)}</Line>
            </div>
          </Section>
        </aside>
      </div>
    </>
  );
}
