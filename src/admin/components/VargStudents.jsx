import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, Trash2, Upload, X } from "lucide-react";
import { api } from "../api/client.js";
import { useConfirm } from "./ui/Modal.jsx";
import { useToast } from "./ui/Toast.jsx";
import { errorMessage } from "../lib/errors.js";

// A varg's students, on the varg's own Add / Edit page: bulk upload from Excel
// (.xlsx) or CSV, the sample template, download in the same format, and soft
// delete. The format is the programme's standard one:
//
//   Sr. No. | Class | Full Name | Mobile Number | Date of Birth | Category | Pramukh Name
//
// Two modes:
//   Edit (vargId given)  each upload is checked and saved at once, and adds to
//                        the list; rows already listed are skipped as
//                        duplicates. A saved student can be soft-deleted.
//   Add  (no vargId)     the varg does not exist yet, so an upload is only
//                        checked; the rows that pass wait in the list
//                        (`staged`) and VargForm saves them once the varg is
//                        created.
//
// The server (backend src/modules/vargs/students.*) is the judge of every
// row, both times.

const MAX_BYTES = 5 * 1024 * 1024;
const EXTS = [".xlsx", ".csv"];
const NUMBER = new Intl.NumberFormat("en-IN");

const COLUMNS = [
  { key: "class_name", label: "Class" },
  { key: "full_name", label: "Full Name" },
  { key: "mobile", label: "Mobile Number" },
  { key: "date_of_birth", label: "Date of Birth" },
  { key: "category", label: "Category" },
  { key: "pramukh_name", label: "Pramukh Name" },
];

const extOf = (name) => {
  const i = String(name).lastIndexOf(".");
  return i === -1 ? "" : String(name).slice(i).toLowerCase();
};

// The same student: the name (case and spacing aside) and the date of birth.
export const studentKey = (v) =>
  `${String(v.full_name ?? "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim()}|${v.date_of_birth ?? ""}`;

const isDuplicate = (r) => r.errors.length > 0 && r.errors.every((e) => e.kind === "duplicate");

function countsOf(rows) {
  const valid = rows.filter((r) => r.ok).length;
  const duplicates = rows.filter(isDuplicate).length;
  return { total: rows.length, valid, duplicates, failed: rows.length - valid - duplicates };
}

let stagedSeq = 0;

export default function VargStudents({ vargId = null, staged = [], onStagedChange, disabled = false }) {
  const toast = useToast();
  const confirm = useConfirm();
  const input = useRef(null);
  const saved = Boolean(vargId);

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(saved);
  const [result, setResult] = useState(null); // the last upload's outcome
  const [fileError, setFileError] = useState("");
  const [busy, setBusy] = useState(""); // upload | template-xlsx | template-csv | export-xlsx | export-csv

  useEffect(() => {
    if (!saved) return;
    let live = true;
    setLoading(true);
    api.get(`/admin/vargs/${vargId}/students`)
      .then((res) => { if (live) setStudents(res.data || []); })
      .catch((err) => { if (live) toast.error(errorMessage(err, "Could not load the students")); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [saved, vargId, toast]);

  const list = saved ? students : staged.map((s) => ({ ...s.values, id: s.key }));

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!EXTS.includes(extOf(file.name))) {
      setFileError(extOf(file.name) === ".xls"
        ? ".xls files cannot be read. In Excel use Save As → Excel Workbook (.xlsx) or CSV UTF-8 (.csv)."
        : "Choose an Excel (.xlsx) or CSV (.csv) file.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setFileError("The file is larger than 5 MB. Split it into smaller files.");
      return;
    }
    setFileError("");
    setBusy("upload");
    const form = new FormData();
    form.append("file", file);
    try {
      if (saved) {
        const { data } = await api.post(`/admin/vargs/${vargId}/students/import`, form);
        setStudents(data.students || []);
        setResult({ file: file.name, rows: data.rows, counts: { ...countsOf(data.rows), valid: data.imported }, saved: true });
        if (data.imported) toast.success(`${NUMBER.format(data.imported)} student${data.imported === 1 ? "" : "s"} uploaded`);
        else toast.show("No new students were uploaded — see the rows below", "bad");
      } else {
        const { data } = await api.post("/admin/vargs/students/check", form);
        // Rows that pass are also checked against those already waiting.
        const known = new Set(staged.map((s) => studentKey(s.values)));
        const rows = data.rows.map((r) => {
          if (!r.ok) return r;
          const key = studentKey(r.values);
          if (known.has(key)) {
            return { ...r, ok: false, errors: [{ field: "full_name", message: "Already in the list below (same name and date of birth)", kind: "duplicate" }] };
          }
          known.add(key);
          return r;
        });
        const added = rows.filter((r) => r.ok).map((r) => ({ key: `staged-${++stagedSeq}`, row: r.row, file: file.name, values: r.values }));
        onStagedChange?.([...staged, ...added]);
        setResult({ file: file.name, rows, counts: countsOf(rows), saved: false });
        if (added.length) toast.success(`${NUMBER.format(added.length)} student${added.length === 1 ? "" : "s"} ready — saved when you create the varg`);
        else toast.show("No students could be added — see the rows below", "bad");
      }
    } catch (err) {
      const fileIssue = err.details?.find((d) => d.field === "file")?.message;
      setFileError(err.status === 413 ? "The file is larger than 5 MB. Split it into smaller files." : fileIssue || errorMessage(err, "Could not read the file"));
    } finally {
      setBusy("");
    }
  }

  async function download(kind, format) {
    setBusy(`${kind}-${format}`);
    try {
      if (kind === "template") {
        await api.download(`/admin/vargs/students/template?format=${format}`, `amrut-varg-students-template.${format}`);
      } else {
        await api.download(`/admin/vargs/${vargId}/students/export?format=${format}`, `amrut-varg-${vargId}-students.${format}`);
      }
    } catch (err) {
      toast.error(errorMessage(err, "Could not download the file"));
    } finally {
      setBusy("");
    }
  }

  function remove(student) {
    if (!saved) {
      onStagedChange?.(staged.filter((s) => s.key !== student.id));
      return;
    }
    confirm({
      title: "Delete student",
      message: `Delete "${student.full_name}" from this varg?`,
      subMessage: "The student is removed from the list and the downloads. The record is kept, and can be uploaded again.",
      tone: "danger",
      confirmLabel: "Delete",
      errorText: "Could not delete the student",
      onConfirm: async () => {
        await api.del(`/admin/vargs/${vargId}/students/${student.id}`);
        setStudents((rows) => rows.filter((s) => s.id !== student.id));
        toast.success("Student deleted");
      },
    });
  }

  const problems = result ? result.rows.filter((r) => !r.ok) : [];
  const off = disabled || Boolean(busy);

  return (
    <section className="a-card a-panel av-students">
      <header className="a-panel-head">
        <h2 className="a-panel-title">Students ({NUMBER.format(list.length)})</h2>
        <p className="a-panel-desc">
          {saved
            ? "Each upload is saved straight away and adds to the list below. Students already listed are skipped."
            : "Uploaded students are checked now and saved when you create the varg."}
        </p>
      </header>
      <div className="a-panel-body">
        <div className="av-students-toolbar">
          <input ref={input} type="file" accept=".xlsx,.csv" className="sr-only" onChange={upload} disabled={off} />
          <button type="button" className="a-btn a-btn-primary a-btn-sm" onClick={() => input.current?.click()} disabled={off}>
            <Upload size={14} /> {busy === "upload" ? "Uploading…" : "Bulk Upload (Excel / CSV)"}
          </button>
          <span className="av-students-group">
            <span className="a-text-xs a-text-muted">Sample template</span>
            <button type="button" className="a-btn a-btn-secondary a-btn-sm" onClick={() => download("template", "xlsx")} disabled={off}>
              <FileSpreadsheet size={14} /> .xlsx
            </button>
            <button type="button" className="a-btn a-btn-secondary a-btn-sm" onClick={() => download("template", "csv")} disabled={off}>
              <FileSpreadsheet size={14} /> .csv
            </button>
          </span>
          {saved && (
            <span className="av-students-group">
              <span className="a-text-xs a-text-muted">Bulk Download</span>
              <button type="button" className="a-btn a-btn-secondary a-btn-sm" onClick={() => download("export", "xlsx")} disabled={off || !students.length}>
                <Download size={14} /> .xlsx
              </button>
              <button type="button" className="a-btn a-btn-secondary a-btn-sm" onClick={() => download("export", "csv")} disabled={off || !students.length}>
                <Download size={14} /> .csv
              </button>
            </span>
          )}
        </div>
        <p className="a-field-note">
          Columns: Sr. No. · Class · Full Name · Mobile Number · Date of Birth (DD-MM-YYYY) · Category · Pramukh Name.
          {" "}Class, Full Name and Date of Birth are required. Up to 1,000 students and 5 MB per file.
        </p>
        {fileError && <p className="a-field-error" role="alert">{fileError}</p>}

        {result && (
          <div className="av-students-result" aria-live="polite">
            <div className="av-students-result-head">
              <span className="a-font-bold">Upload summary — {result.file}</span>
              <button type="button" className="a-btn a-btn-ghost a-btn-sm" onClick={() => setResult(null)} aria-label="Dismiss the upload summary">
                <X size={14} />
              </button>
            </div>
            <div className="av-students-stats">
              <span><strong>{NUMBER.format(result.counts.total)}</strong> rows read</span>
              <span className="is-ok"><strong>{NUMBER.format(result.counts.valid)}</strong> {result.saved ? "uploaded" : "added to the list"}</span>
              <span className="is-warn"><strong>{NUMBER.format(result.counts.duplicates)}</strong> skipped (duplicate)</span>
              <span className="is-bad"><strong>{NUMBER.format(result.counts.failed)}</strong> failed</span>
            </div>
            {problems.length > 0 && (
              <div className="av-import-table">
                <table className="a-table">
                  <thead>
                    <tr><th>Row</th><th>Sr. No.</th><th>Full Name</th><th>Date of Birth</th><th>Why it was not uploaded</th></tr>
                  </thead>
                  <tbody>
                    {problems.map((r) => (
                      <tr key={r.row} className="is-invalid">
                        <td data-label="Row" title="The row number in the spreadsheet">{r.row}</td>
                        <td data-label="Sr. No.">{r.values.sr_no || "—"}</td>
                        <td data-label="Full Name">{r.values.full_name || "—"}</td>
                        <td data-label="Date of Birth">{r.values.date_of_birth || "—"}</td>
                        <td data-label="Why">
                          <ul className="av-import-errors">
                            {r.errors.map((e, i) => <li key={i}>{e.message}</li>)}
                          </ul>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {loading ? (
          <p className="a-text-muted a-text-sm">Loading students…</p>
        ) : list.length ? (
          <div className="a-table-scroll av-students-table">
            <table className="a-table">
              <thead>
                <tr>
                  <th>Sr. No.</th>
                  {COLUMNS.map((c) => <th key={c.key}>{c.label}</th>)}
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {list.map((s, i) => (
                  <tr key={s.id}>
                    <td className="a-tabular">{i + 1}</td>
                    {COLUMNS.map((c) => <td key={c.key}>{s[c.key] || <span className="td-muted">—</span>}</td>)}
                    <td className="td-actions">
                      <button type="button" className="a-action-btn danger" onClick={() => remove(s)} disabled={disabled}
                              title={saved ? "Delete student" : "Remove from the list"} aria-label={`Delete ${s.full_name}`}>
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="a-text-muted a-text-sm">No students yet. Download the sample template, fill it in, and upload it here.</p>
        )}
        {!saved && list.length > 0 && (
          <p className="a-field-note">Not saved yet — these students are saved when you create the varg.</p>
        )}
      </div>
    </section>
  );
}
