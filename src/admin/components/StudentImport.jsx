import { useState } from "react";
import { Download, FileSpreadsheet, UploadCloud, CheckCircle2, AlertTriangle, X, School, GraduationCap } from "lucide-react";
import { Modal } from "./ui/Modal.jsx";
import { Badge } from "./ui/Badge.jsx";
import { useToast } from "./ui/Toast.jsx";
import ImportSummary from "./ImportSummary.jsx";
import { api } from "../api/client.js";
import { errorMessage } from "../lib/errors.js";
import { IMPORT } from "../lib/vargActivities.js";
import { STUDENT_TYPES, STUDENT_IMPORT_COLUMNS, studentColumnLabel } from "../lib/studentImport.js";

// Bulk import of student registrations (विद्यार्थी नोंदणी) from Excel, for
// school students (शालेय विद्यार्थी) or college students (महाविद्यालयीन
// विद्यार्थी), in three steps:
//   choose  pick the student type, download its template, confirm the
//           declaration, choose the filled sheet
//   review  the server's check of every row, duplicates included — nothing
//           is written yet
//   done    the Import Summary Report, and what was skipped and why
//
// The sheet is uploaded again to import and checked again there, so the
// result never rests on a check made earlier.

const NUMBER = new Intl.NumberFormat("en-IN");
const ENDPOINT = "/admin/submissions/import";
const DECLARATION = "मी खात्री देतो की या सर्व विद्यार्थ्यांचे घोषणापत्र/संमती प्राप्त झाली आहे";

const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

function sheetProblem(file) {
  if (!file.name.toLowerCase().endsWith(IMPORT.ext)) {
    return /\.(xls|csv)$/i.test(file.name)
      ? "Old .xls and .csv files cannot be imported. Open the file in Excel and use Save As → Excel Workbook (.xlsx)."
      : "Choose an Excel workbook (.xlsx).";
  }
  if (file.size > IMPORT.maxBytes) return `That file is ${mb(file.size)} — the limit is ${mb(IMPORT.maxBytes)}. Split it into smaller files.`;
  if (!file.size) return "That file is empty.";
  return "";
}

const isDuplicate = (r) => r.errors.length > 0 && r.errors.every((e) => e.kind === "duplicate");

function RowsTable({ type, rows }) {
  return (
    <div className="av-import-table">
      <table className="a-table">
        <thead>
          <tr>
            <th>Row</th>
            <th>Student</th>
            <th>Varg / Location</th>
            <th>Date of Birth</th>
            <th>{type === "school" ? "Class" : "Mobile"}</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.row} className={r.errors.length ? "is-invalid" : ""}>
              <td className="td-muted" data-label="Sheet row">{r.row}</td>
              <td className="td-bold av-import-school">
                {r.values.name || "—"}
                {r.values.parentGuardianName ? <span className="a-text-muted a-text-sm" style={{ display: "block" }}>{r.values.parentGuardianName}</span> : null}
              </td>
              <td className="a-text-sm" data-label="Varg">{r.values.varg || "—"}</td>
              <td data-label="Date of Birth">{r.values.dateOfBirth || "—"}</td>
              <td data-label={type === "school" ? "Class" : "Mobile"}>{(type === "school" ? r.values.standard : r.values.mobile) || "—"}</td>
              <td className="av-import-status">
                {!r.errors.length ? <Badge tone="ok">Ready</Badge> : (
                  <>
                    <Badge tone={isDuplicate(r) ? "warn" : "bad"}>{isDuplicate(r) ? "Duplicate" : "Error"}</Badge>
                    <ul className="av-import-errors">
                      {r.errors.map((e) => (
                        <li key={e.field + e.message}><strong>{studentColumnLabel(type, e.field)}:</strong> {e.message}</li>
                      ))}
                    </ul>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function StudentImport({ open, onClose, onImported }) {
  const toast = useToast();
  const [type, setType] = useState("school");
  const [step, setStep] = useState("choose");
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState("");
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(""); // template-school | template-college | check | import
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [onlyErrors, setOnlyErrors] = useState(false);

  const working = busy === "check" || busy === "import";
  const typeInfo = STUDENT_TYPES.find((t) => t.value === type);
  const report = {
    title: `विद्यार्थी नोंदणी — ${typeInfo.label}`,
    columns: STUDENT_IMPORT_COLUMNS[type].map(({ key, label }) => ({ key, label })),
    onError: (err) => toast.error(errorMessage(err, "Could not build the report")),
  };

  function reset() {
    setStep("choose");
    setFile(null);
    setFileError("");
    setPreview(null);
    setResult(null);
    setOnlyErrors(false);
  }

  function close() {
    if (working) return;
    reset();
    setDeclared(false);
    onClose();
  }

  function choose(picked) {
    if (!picked) return;
    const problem = sheetProblem(picked);
    setFileError(problem);
    setFile(problem ? null : picked);
  }

  async function downloadTemplate(t) {
    setBusy(`template-${t}`);
    try {
      await api.download(`${ENDPOINT}/template.xlsx?type=${t}`, `student-registration-${t}-import-template.xlsx`);
    } catch (err) {
      toast.error(errorMessage(err, "Could not download the template"));
    } finally {
      setBusy("");
    }
  }

  async function send(path) {
    const form = new FormData();
    form.append("type", type);
    form.append("declaration", declared ? "true" : "false");
    form.append("file", file);
    return (await api.post(path, form)).data;
  }

  function failed(err, fallback) {
    const fileIssue = err.details?.find((d) => d.field === "file")?.message
      || (err.status === 413 ? `The file is larger than the server accepts (${mb(IMPORT.maxBytes)}).` : "");
    if (fileIssue) {
      setStep("choose");
      setFileError(fileIssue);
      setFile(null);
    } else {
      toast.error(errorMessage(err, fallback));
    }
  }

  async function check() {
    if (!file || !declared) return;
    setBusy("check");
    try {
      setPreview(await send(`${ENDPOINT}/preview`));
      setOnlyErrors(false);
      setStep("review");
    } catch (err) {
      failed(err, "Could not check the file");
    } finally {
      setBusy("");
    }
  }

  async function runImport() {
    setBusy("import");
    try {
      const data = await send(ENDPOINT);
      setResult(data);
      setStep("done");
      if (data.imported) {
        toast.success(`${NUMBER.format(data.imported)} student${data.imported === 1 ? "" : "s"} imported`);
        onImported?.();
      }
    } catch (err) {
      failed(err, "The import failed. Nothing was saved — please try again.");
    } finally {
      setBusy("");
    }
  }

  const spinner = (
    <svg className="a-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );

  // ── Step 1: choose ────────────────────────────────────────────────────────
  const chooseBody = (
    <div className="av-import">
      <div className="av-import-types" role="radiogroup" aria-label="Student type">
        {STUDENT_TYPES.map((t) => {
          const Icon = t.value === "school" ? School : GraduationCap;
          return (
            <label key={t.value} className={`av-import-type${type === t.value ? " is-selected" : ""}`}>
              <span className="av-import-type-head">
                <input type="radio" name="student-type" value={t.value} checked={type === t.value}
                       onChange={() => { setType(t.value); setFile(null); setFileError(""); }} disabled={working} />
                <Icon size={16} aria-hidden="true" /> {t.label}
              </span>
              <span className="a-text-muted a-text-xs">{t.hint}</span>
              <button
                type="button"
                className="a-btn a-btn-secondary a-btn-sm"
                onClick={(e) => { e.preventDefault(); downloadTemplate(t.value); }}
                disabled={busy === `template-${t.value}`}
              >
                {busy === `template-${t.value}` ? spinner : <Download size={14} />} Download Sample Excel Template (.xlsx)
              </button>
            </label>
          );
        })}
      </div>

      <p className="a-text-muted a-text-sm">
        <strong>Required:</strong> {STUDENT_IMPORT_COLUMNS[type].filter((c) => c.required).map((c) => c.label).join(", ")}.{" "}
        <strong>Optional:</strong> {STUDENT_IMPORT_COLUMNS[type].filter((c) => !c.required).map((c) => c.label).join(", ") || "—"}.
        The template’s Lists sheet has the Varg IDs and caste names. Students already registered — in this file or earlier — are skipped as duplicates.
      </p>

      <label
        className={`av-dropzone${dragging ? " is-dragging" : ""}${fileError ? " is-invalid" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files?.[0]); }}
      >
        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }}
          disabled={working}
        />
        {file ? (
          <span className="av-dropzone-file">
            <FileSpreadsheet size={22} aria-hidden="true" />
            <span>
              <strong>{file.name}</strong>
              <span className="a-text-muted a-text-xs">{mb(file.size)} · {typeInfo.label}</span>
            </span>
            <button type="button" className="a-action-btn" onClick={(e) => { e.preventDefault(); setFile(null); }} aria-label="Remove file" disabled={working}>
              <X size={15} />
            </button>
          </span>
        ) : (
          <>
            <UploadCloud size={26} aria-hidden="true" />
            <strong className="av-on-pointer">Drop the {typeInfo.label} Excel file here, or click to choose</strong>
            <strong className="av-on-touch">Tap to choose the Excel file</strong>
            <span className="a-text-muted a-text-xs">
              .xlsx only · up to {mb(IMPORT.maxBytes)} · up to {NUMBER.format(IMPORT.maxRows)} rows
            </span>
          </>
        )}
      </label>
      {fileError ? <p className="av-import-file-error" role="alert"><AlertTriangle size={14} /> {fileError}</p> : null}

      <label className={`av-import-declaration${declared ? " is-checked" : ""}`}>
        <input type="checkbox" className="a-checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} disabled={working} />
        <span>
          <strong>{DECLARATION}</strong>
          <span className="a-text-muted a-text-xs" style={{ display: "block" }}>
            I confirm that the declaration / consent of every student in this file has been received. It is recorded as accepted on each imported registration.
          </span>
        </span>
      </label>
    </div>
  );

  // ── Step 2: review ────────────────────────────────────────────────────────
  const shown = preview ? (onlyErrors ? preview.rows.filter((r) => r.errors.length) : preview.rows) : [];
  const reviewBody = preview && (
    <div className="av-import">
      <div className="av-import-summary">
        <span className="av-import-file"><FileSpreadsheet size={16} aria-hidden="true" /> {preview.file} · {typeInfo.label} · sheet “{preview.sheet}”</span>
      </div>
      <ImportSummary result={preview} {...report} />
      {preview.summary.invalid ? (
        <div className="a-notice a-notice-warn">
          <AlertTriangle size={18} aria-hidden="true" />
          <div className="a-notice-body">
            <p className="a-notice-title">
              {preview.summary.valid
                ? `${NUMBER.format(preview.summary.invalid)} row${preview.summary.invalid === 1 ? "" : "s"} will be skipped`
                : "No row can be imported yet"}
            </p>
            <p>Duplicates and rows with errors are never saved. Fix them in the sheet and upload it again, or import the ready rows now.</p>
          </div>
        </div>
      ) : (
        <div className="a-notice a-notice-ok">
          <CheckCircle2 size={18} aria-hidden="true" />
          <div className="a-notice-body"><p className="a-notice-title">Every row is ready to import</p></div>
        </div>
      )}
      {preview.summary.invalid && preview.summary.valid ? (
        <label className="a-checkbox-label">
          <input type="checkbox" className="a-checkbox" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} />
          Show only rows that will be skipped
        </label>
      ) : null}
      <RowsTable type={type} rows={shown} />
    </div>
  );

  // ── Step 3: done ──────────────────────────────────────────────────────────
  const skippedRows = result ? result.rows.filter((r) => r.errors.length) : [];
  const doneBody = result && (
    <div className="av-import">
      <ImportSummary result={result} done {...report} />
      {result.imported ? (
        <div className="a-notice a-notice-ok">
          <CheckCircle2 size={18} aria-hidden="true" />
          <div className="a-notice-body">
            <p className="a-notice-title">{NUMBER.format(result.imported)} student{result.imported === 1 ? "" : "s"} registered as “Bulk Imported”</p>
            <p>They appear in Student Registrations with the Bulk Imported badge.</p>
          </div>
        </div>
      ) : (
        <div className="a-notice a-notice-bad">
          <AlertTriangle size={18} aria-hidden="true" />
          <div className="a-notice-body">
            <p className="a-notice-title">Nothing was imported</p>
            <p>No row passed the checks — the sheet may have changed, or the students were registered meanwhile.</p>
          </div>
        </div>
      )}
      {skippedRows.length ? <RowsTable type={type} rows={skippedRows} /> : null}
    </div>
  );

  const footer =
    step === "choose" ? (
      <>
        <button type="button" className="a-btn a-btn-ghost" onClick={close} disabled={working}>Cancel</button>
        <button
          type="button"
          className="a-btn a-btn-primary"
          onClick={check}
          disabled={!file || !declared || working}
          title={!declared ? "Confirm the declaration first" : undefined}
        >
          {busy === "check" ? <>{spinner} Checking…</> : "Upload & Import Excel"}
        </button>
      </>
    ) : step === "review" ? (
      <>
        <button type="button" className="a-btn a-btn-ghost av-import-back" onClick={reset} disabled={working}>Choose another file</button>
        <button type="button" className="a-btn a-btn-ghost" onClick={close} disabled={working}>Cancel</button>
        <button type="button" className="a-btn a-btn-primary" onClick={runImport} disabled={!preview?.summary.valid || !declared || working}>
          {busy === "import"
            ? <>{spinner} Importing…</>
            : `Import ${NUMBER.format(preview?.summary.valid ?? 0)} student${preview?.summary.valid === 1 ? "" : "s"}`}
        </button>
      </>
    ) : (
      <>
        <button type="button" className="a-btn a-btn-ghost av-import-back" onClick={reset}>Import another file</button>
        <button type="button" className="a-btn a-btn-primary" onClick={close}>Done</button>
      </>
    );

  return (
    <Modal open={open} onClose={close} title="Bulk Import Students (विद्यार्थी नोंदणी)" size={step === "choose" ? "lg" : "xl"} className="av-sheet" footer={footer}>
      {step === "choose" ? chooseBody : step === "review" ? reviewBody : doneBody}
    </Modal>
  );
}
