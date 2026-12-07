import { Badge } from "./ui/Badge.jsx";

// How a record was added: by an Excel bulk import, or by hand through a
// public or admin form. Shown on the Amrut Varg, activity and student lists.
export const ENTRY_SOURCES = [
  { value: "", label: "All entries" },
  { value: "imported", label: "Bulk Imported" },
  { value: "manual", label: "Manual Entry" },
];

export default function EntrySourceBadge({ imported }) {
  return imported
    ? <Badge tone="info">Bulk Imported</Badge>
    : <Badge tone="ok">Manual Entry</Badge>;
}

// The filter dropdown that goes with it; `value` is "", "imported" or "manual".
export function EntrySourceFilter({ value, onChange }) {
  return (
    <select className="a-select" aria-label="Entry source" value={value} onChange={(e) => onChange(e.target.value)}>
      {ENTRY_SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
    </select>
  );
}
