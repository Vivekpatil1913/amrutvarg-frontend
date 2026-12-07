// Shared by the Amrut Varg Activities list, its Excel import and photo
// dialogs, and the dashboard's export card.

export const FREQUENCY = {
  DAILY: { label: "Daily", tone: "ok" },
  WEEKLY: { label: "Weekly", tone: "info" },
  MONTHLY: { label: "Monthly", tone: "accent" },
};

// The server names the file too, but Content-Disposition is not readable
// across origins, so the browser is given the same name directly.
export const exportFileName = () => `amrut-varg-activities-${new Date().toISOString().slice(0, 10)}.csv`;

// ── Excel import ────────────────────────────────────────────────────────────
// The server is the judge of every row; these limits only spare an upload
// that would certainly be refused.

export const IMPORT = {
  maxBytes: 5 * 1024 * 1024,
  maxRows: 1000,
  ext: ".xlsx",
  templateName: "amrut-varg-activities-import-template.xlsx",
};

// The sheet's columns as the preview and the error report name them, in the
// sheet's order. `required` mirrors the public form.
export const IMPORT_COLUMNS = [
  { key: "division", label: "Division", required: true },
  { key: "district", label: "District", required: true },
  { key: "taluka", label: "Taluka", required: true },
  { key: "institution_name", label: "School / Institute / Location", required: true },
  { key: "incharge_name", label: "AMRUT Varg Head", required: true },
  { key: "incharge_mobile", label: "Varg Head Contact Number", required: true },
  { key: "participant_count", label: "Student / Participant Count", required: true },
  { key: "frequency", label: "Frequency (दैनिक / साप्ताहिक / मासिक)", required: true },
  { key: "description", label: "Description", required: false },
];

export const columnLabel = (key) => IMPORT_COLUMNS.find((c) => c.key === key)?.label ?? key;
