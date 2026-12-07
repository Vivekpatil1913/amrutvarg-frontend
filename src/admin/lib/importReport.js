import { api } from "../api/client.js";

// Shared by the Excel imports (Amrut Varg activities, school and college
// students): the outcome counts and the downloadable error / skipped rows
// report.

// A row skipped only because it repeats another record is a duplicate; any
// other problem is a validation failure.
export const isDuplicateRow = (r) => r.errors.length > 0 && r.errors.every((e) => e.kind === "duplicate");

// Total read, imported (or ready), skipped as duplicates, failed validation.
export function importCounts(summary, imported = null) {
  const total = summary?.total ?? 0;
  const duplicates = summary?.duplicates ?? 0;
  const failed = summary?.failed ?? Math.max(0, (summary?.invalid ?? 0) - duplicates);
  return { total, ready: summary?.valid ?? 0, imported: imported ?? summary?.valid ?? 0, duplicates, failed };
}

// "students-may-errors.xlsx" from "students-may.xlsx".
export const reportName = (file) => `${String(file || "import").replace(/\.xlsx$/i, "")}-error-report.xlsx`;

/**
 * Downloads the .xlsx report of every row that was not imported, with its
 * values and the exact reasons. `columns` is [{ key, label }] in sheet order.
 */
export function downloadErrorReport({ title, columns, rows, file }) {
  return api.downloadPost(
    "/admin/import-report.xlsx",
    {
      title,
      columns,
      rows: rows
        .filter((r) => r.errors.length)
        .map((r) => ({ row: r.row, values: r.values, errors: r.errors.map(({ field, message, kind }) => ({ field, message, kind })) })),
    },
    reportName(file)
  );
}
