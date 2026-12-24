// The students of an Amrut Varg with all eight fields of the bulk-import
// sheet, in sheet order. Shared by the varg's Add / Edit page, its read-only
// view and the Leaders page. A field not given (the four optional ones, and
// every field of rows saved before it was stored) shows as a dash.

export const STUDENT_COLUMNS = [
  { key: "sr_no", label: "Sr. No.", className: "a-tabular" },
  { key: "class_name", label: "Class" },
  { key: "full_name", label: "Full Name", className: "td-bold" },
  { key: "pramukh_name", label: "Leader" },
  { key: "mobile", label: "Mobile No.", className: "a-tabular" },
  { key: "date_of_birth", label: "Date of Birth", className: "a-tabular" },
  { key: "category", label: "Category" },
  { key: "age", label: "Age", className: "a-tabular" },
];

const blank = (v) => v === null || v === undefined || String(v).trim() === "";
const dash = <span className="td-muted" aria-label="Not given">-</span>;

// Sr. No. as uploaded; rows saved before it was stored show their position.
const srNoOf = (s, i) => (blank(s.sr_no) ? i + 1 : s.sr_no);

export const vargLabel = (s) => [s.school_name, s.varg_name].filter(Boolean).join(" · ") || `Varg #${s.varg_id}`;

/**
 * `students`: rows as the CMS returns them. `showVarg` adds a column naming
 * each student's varg (search results span several). `actions(student)`
 * renders a last cell of buttons.
 */
export default function StudentsTable({ students, showVarg = false, onVarg, actions, offset = 0 }) {
  return (
    <div className="a-table-scroll av-students-table">
      <table className="a-table">
        <thead>
          <tr>
            {STUDENT_COLUMNS.map((c) => <th key={c.key}>{c.label}</th>)}
            {showVarg && <th>Amrut Varg</th>}
            {actions && <th><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody>
          {students.map((s, i) => (
            <tr key={s.id}>
              {STUDENT_COLUMNS.map((c) => {
                const v = c.key === "sr_no" ? srNoOf(s, offset + i) : s[c.key];
                return <td key={c.key} data-label={c.label} className={c.className}>{blank(v) ? dash : v}</td>;
              })}
              {showVarg && (
                <td data-label="Amrut Varg">
                  {onVarg ? (
                    <button type="button" className="av-link-btn" onClick={() => onVarg(s)} title="Show only this varg's students">
                      {vargLabel(s)}
                    </button>
                  ) : vargLabel(s)}
                  <span className="a-row-sub">
                    #{s.varg_id}{s.district_en || s.district_mr ? ` · ${s.district_en || s.district_mr}` : ""}
                  </span>
                </td>
              )}
              {actions && <td className="td-actions">{actions(s)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
