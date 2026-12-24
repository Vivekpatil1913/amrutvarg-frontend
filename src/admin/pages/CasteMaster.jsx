import { useState } from "react";
import { Plus, Pencil, Trash2, Search } from "lucide-react";
import { useList, useMutation, useDebounce } from "../hooks/useApi.js";
import { api } from "../api/client.js";
import { DataTable } from "../components/ui/DataTable.jsx";
import { Modal, ConfirmModal } from "../components/ui/Modal.jsx";
import { Switch } from "../components/ui/Badge.jsx";
import { Field, fieldErrors } from "../components/ui/FormBits.jsx";
import { useToast } from "../components/ui/Toast.jsx";
import { errorMessage } from "../lib/errors.js";

// Caste Master — the bilingual list behind the public Student Registration
// form's "प्रवर्ग / जात" dropdown. Both names are mandatory. The form adds its
// own 'Other' (इतर) option, so it is never a row here.

const EMPTY = { caste_name_mr: "", caste_name_en: "", is_active: true, display_order: 0 };

function validate(form) {
  const e = {};
  if (!form.caste_name_mr.trim()) e.caste_name_mr = "Caste name (Marathi) is required";
  if (!form.caste_name_en.trim()) e.caste_name_en = "Caste name (English) is required";
  if (form.display_order !== "" && !/^\d+$/.test(String(form.display_order))) e.display_order = "Enter a whole number";
  return e;
}

export default function CasteMaster() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const debouncedSearch = useDebounce(search);

  // null: closed; { id: null }: add; { id }: edit.
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirmRow, setConfirmRow] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const { mutate, loading: deleting } = useMutation();

  const { data, meta, loading, error, refetch } = useList(
    "/admin/castes",
    { page, limit, search: debouncedSearch, status },
    [page, limit, debouncedSearch, status]
  );

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function openAdd() {
    setForm(EMPTY);
    setErrors({});
    setEditing({ id: null });
  }

  function openEdit(row) {
    setForm({
      caste_name_mr: row.caste_name_mr,
      caste_name_en: row.caste_name_en,
      is_active: row.is_active,
      display_order: row.display_order ?? 0,
    });
    setErrors({});
    setEditing({ id: row.id });
  }

  async function save(e) {
    e?.preventDefault();
    const local = validate(form);
    setErrors(local);
    if (Object.keys(local).length) return;
    setSaving(true);
    const body = {
      caste_name_mr: form.caste_name_mr.trim(),
      caste_name_en: form.caste_name_en.trim(),
      is_active: form.is_active,
      display_order: Number(form.display_order || 0),
    };
    try {
      if (editing.id) {
        await api.put(`/admin/castes/${editing.id}`, body);
        toast.success(`Caste "${body.caste_name_en}" updated`);
      } else {
        await api.post("/admin/castes", body);
        toast.success(`Caste "${body.caste_name_en}" added`);
      }
      setEditing(null);
      refetch();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err, "Could not save the caste"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(row) {
    setBusyId(row.id);
    try {
      await api.patch(`/admin/castes/${row.id}/status`, { is_active: !row.is_active });
      toast.success(`"${row.caste_name_en}" ${row.is_active ? "deactivated" : "activated"}`);
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, "Could not change the status"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete() {
    await mutate(async () => {
      await api.del(`/admin/castes/${confirmRow.id}`);
      toast.success(`Caste "${confirmRow.caste_name_en}" deleted`);
      setConfirmRow(null);
      refetch();
    }).catch((err) => {
      setConfirmRow(null);
      toast.error(errorMessage(err, "Could not delete that caste"));
    });
  }

  const columns = [
    { key: "display_order", label: "Order", render: (v) => <span className="a-tabular">{v ?? 0}</span> },
    { key: "caste_name_mr", label: "Caste Name (Marathi)", render: (v) => <span className="td-bold">{v}</span> },
    { key: "caste_name_en", label: "Caste Name (English)", render: (v) => v },
    { key: "usage_count", label: "Registrations", render: (v) => <span className="a-tabular">{v ?? 0}</span> },
    {
      key: "is_active", label: "Status",
      render: (v, row) => <Switch on={v} disabled={busyId === row.id} onToggle={() => toggleActive(row)} />,
    },
  ];

  const toolbar = (
    <>
      <div className="a-search-wrap">
        <Search className="a-search-icon" size={16} />
        <input className="a-search" placeholder="Search castes…" value={search}
               onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      </div>
      <select className="a-select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
        <option value="">All statuses</option>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </select>
      <div className="a-toolbar-right">
        <button data-write className="a-btn a-btn-primary" onClick={openAdd}>
          <Plus size={16} /> Add caste
        </button>
      </div>
    </>
  );

  return (
    <>
      <div className="a-page-header">
        <div>
          <h1 className="a-page-title">Caste Master</h1>
          <p className="a-page-desc">
            Castes offered in the Student Registration form&apos;s &ldquo;प्रवर्ग / जात&rdquo; dropdown, in Marathi and English. The form adds &ldquo;Other (इतर)&rdquo; itself.
          </p>
        </div>
      </div>

      <DataTable
        columns={columns} rows={data} loading={loading} error={error} meta={meta}
        onPage={setPage} onPageSize={(n) => { setLimit(n); setPage(1); }} toolbar={toolbar}
        actions={(row) => (
          <>
            <button data-write className="a-action-btn" onClick={() => openEdit(row)} title="Edit">
              <Pencil size={15} />
            </button>
            <button data-write className="a-action-btn danger" onClick={() => setConfirmRow(row)} title="Delete">
              <Trash2 size={15} />
            </button>
          </>
        )}
      />

      <Modal
        open={!!editing}
        onClose={() => !saving && setEditing(null)}
        title={editing?.id ? "Edit Caste" : "Add Caste"}
        footer={
          <>
            <button className="a-btn a-btn-ghost" onClick={() => setEditing(null)} disabled={saving}>Cancel</button>
            <button className="a-btn a-btn-primary" onClick={save} disabled={saving}>
              {saving ? "Saving…" : editing?.id ? "Save changes" : "Add caste"}
            </button>
          </>
        }
      >
        <form onSubmit={save} noValidate>
          <Field label="Caste Name (Marathi) — जातीचे नाव (मराठी)" required error={errors.caste_name_mr}>
            <input className="a-input" lang="mr" maxLength={120} value={form.caste_name_mr}
                   onChange={(e) => set({ caste_name_mr: e.target.value })} placeholder="उदा. ब्राह्मण" autoFocus />
          </Field>
          <Field label="Caste Name (English)" required error={errors.caste_name_en}>
            <input className="a-input" maxLength={120} value={form.caste_name_en}
                   onChange={(e) => set({ caste_name_en: e.target.value })} placeholder="e.g. Brahmin" />
          </Field>
          <div className="a-form-grid a-form-grid-2">
            <Field label="Display order" error={errors.display_order} hint={editing?.id ? "Lower numbers appear first" : "Leave 0 to add at the end"}>
              <input className="a-input" type="number" min={0} step={1} value={form.display_order}
                     onChange={(e) => set({ display_order: e.target.value })} />
            </Field>
            <Field label="Status">
              <label className="a-check" style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40 }}>
                <Switch on={form.is_active} onToggle={() => set({ is_active: !form.is_active })} />
                {form.is_active ? "Active — shown in the form" : "Inactive — hidden from the form"}
              </label>
            </Field>
          </div>
          {/* Lets Enter submit from either text input. */}
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
      </Modal>

      <ConfirmModal
        open={!!confirmRow}
        onClose={() => setConfirmRow(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Caste"
        message={confirmRow ? `Delete "${confirmRow.caste_name_mr} / ${confirmRow.caste_name_en}"?` : ""}
        subMessage="This cannot be undone. Registrations that already chose it keep the caste name they were submitted with. To only hide it from the form, switch it to Inactive instead."
      />
    </>
  );
}
