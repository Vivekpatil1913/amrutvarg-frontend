import { useState } from "react";
import { Download } from "lucide-react";
import { importCounts, downloadErrorReport } from "../lib/importReport.js";

const NUMBER = new Intl.NumberFormat("en-IN");

// The Import Summary Report shown after a sheet is checked or imported:
// rows read, imported (or ready to import), skipped as duplicates, failed
// validation — with the error / skipped rows report when any row was left out.
export default function ImportSummary({ result, done = false, title, columns, onError }) {
  const [busy, setBusy] = useState(false);
  const c = importCounts(result.summary, done ? result.imported : null);
  const left = c.duplicates + c.failed;

  async function download() {
    setBusy(true);
    try {
      await downloadErrorReport({ title, columns, rows: result.rows, file: result.file });
    } catch (err) {
      onError?.(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="av-import-report-box">
      <div className="a-stat-grid av-import-stats">
        <div className="a-stat-tile"><span className="a-stat-label">Total rows read</span><strong className="a-stat-value">{NUMBER.format(c.total)}</strong></div>
        <div className="a-stat-tile av-stat-ok">
          <span className="a-stat-label">{done ? "Successfully imported" : "Ready to import"}</span>
          <strong className="a-stat-value">{NUMBER.format(c.imported)}</strong>
        </div>
        <div className="a-stat-tile av-stat-warn"><span className="a-stat-label">Skipped (duplicate)</span><strong className="a-stat-value">{NUMBER.format(c.duplicates)}</strong></div>
        <div className="a-stat-tile av-stat-bad"><span className="a-stat-label">Failed (validation error)</span><strong className="a-stat-value">{NUMBER.format(c.failed)}</strong></div>
      </div>
      {left ? (
        <button type="button" className="a-btn a-btn-secondary a-btn-sm av-import-report" onClick={download} disabled={busy}>
          <Download size={14} /> {busy ? "Preparing…" : "Download Error / Skipped Rows Report (.xlsx)"}
        </button>
      ) : null}
    </div>
  );
}
