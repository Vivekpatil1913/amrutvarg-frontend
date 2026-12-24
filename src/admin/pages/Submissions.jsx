import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Eye, Search, Trash2, FileSpreadsheet } from "lucide-react";
import { useList, useMutation, useDebounce } from "../hooks/useApi.js";
import { api } from "../api/client.js";
import { DataTable } from "../components/ui/DataTable.jsx";
import { ConfirmModal } from "../components/ui/Modal.jsx";
import { Badge } from "../components/ui/Badge.jsx";
import { useToast } from "../components/ui/Toast.jsx";
import { errorMessage } from "../lib/errors.js";
import StudentImport from "../components/StudentImport.jsx";
import EntrySourceBadge, { EntrySourceFilter } from "../components/EntrySourceBadge.jsx";

const FORM_TYPES = ["", "participant", "organizer", "leader"];
const FORM_TYPE_LABEL = { participant: "Student registration", organizer: "Organizer", leader: "Leader" };
const STUDENT_TYPE_LABEL = { school: "शालेय (School)", college: "महाविद्यालयीन (College)" };

export default function Submissions() {
  const navigate = useNavigate();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [params] = useSearchParams();
  // Dashboard tiles link here pre-filtered, e.g. ?form_type=participant.
  const [formType, setFormType] = useState(() => (FORM_TYPES.includes(params.get("form_type")) ? params.get("form_type") : ""));
  const [confirmId, setConfirmId] = useState(null);
  const [entrySource, setEntrySource] = useState("");
  const [studentType, setStudentType] = useState("");
  const [importing, setImporting] = useState(false);
  const debouncedSearch = useDebounce(search);
  const { mutate, loading: saving } = useMutation();

  const { data, meta, loading, error, refetch } = useList(
    "/admin/submissions",
    { page, limit, search: debouncedSearch, form_type: formType, entry_source: entrySource, student_type: studentType },
    [page, limit, debouncedSearch, formType, entrySource, studentType]
  );

  async function handleDelete() {
    await mutate(async () => {
      await api.del(`/admin/submissions/${confirmId}`);
      toast.success("Submission moved to trash");
      setConfirmId(null);
      refetch();
    }).catch((err) => {
      setConfirmId(null);
      toast.error(errorMessage(err, "Could not delete that submission"));
    });
  }


  const columns = [
    {
      key: "form_type", label: "Form",
      render: (v, row) => (
        <>
          <Badge tone="neutral">{FORM_TYPE_LABEL[v] || v}</Badge>
          {row.student_type ? <span className="a-row-sub">{STUDENT_TYPE_LABEL[row.student_type]}</span> : null}
        </>
      ),
    },
    { key: "submitter_name", label: "Name", render: (v) => <span className="td-bold">{v || "—"}</span> },
    { key: "is_imported", label: "Entry Source", render: (v) => <EntrySourceBadge imported={v} /> },
    { key: "submitted_at", label: "Submitted", render: (v) => new Date(v).toLocaleDateString("en-IN") + " " + new Date(v).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) },
  ];

  const toolbar = (
    <>
      <div className="a-search-wrap">
        <Search className="a-search-icon" size={16} />
        <input className="a-search" placeholder="Search submissions…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      </div>
      <select className="a-select" value={formType} onChange={(e) => { setFormType(e.target.value); setPage(1); }}>
        <option value="">All forms</option>
        {FORM_TYPES.slice(1).map((t) => <option key={t} value={t}>{FORM_TYPE_LABEL[t]}</option>)}
      </select>
      <select className="a-select" aria-label="Student type" value={studentType} onChange={(e) => { setStudentType(e.target.value); setPage(1); }}>
        <option value="">All students</option>
        <option value="school">School students</option>
        <option value="college">College students</option>
      </select>
      <EntrySourceFilter value={entrySource} onChange={(v) => { setEntrySource(v); setPage(1); }} />
      <div className="a-toolbar-right">
        <button data-write className="a-btn a-btn-primary" onClick={() => setImporting(true)}>
          <FileSpreadsheet size={15} /> Bulk Import Students
        </button>
      </div>
    </>
  );

  return (
    <>
      <div className="a-page-header">
        <div>
          <h1 className="a-page-title">Form Submissions</h1>
          <p className="a-page-desc">Participant, organizer, and leader registrations</p>
        </div>
      </div>

      <DataTable columns={columns} rows={data} loading={loading} error={error} meta={meta} onPage={setPage} onPageSize={(n) => { setLimit(n); setPage(1); }} toolbar={toolbar}
        actions={(row) => (
          <>
            <button className="a-action-btn" onClick={() => navigate(`/admin/submissions/${row.id}`)} title="View">
              <Eye size={15} />
            </button>
            <button data-write className="a-action-btn danger" onClick={() => setConfirmId(row.id)} title="Delete">
                <Trash2 size={15} />
              </button>
          </>
        )}
      />

      <StudentImport open={importing} onClose={() => setImporting(false)} onImported={refetch} />

      <ConfirmModal
        open={!!confirmId}
        onClose={() => setConfirmId(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete Submission"
        message="Delete this submission?"
        subMessage="This is somebody's registration. It will be moved to the trash and can be restored later."
      />
    </>
  );
}
