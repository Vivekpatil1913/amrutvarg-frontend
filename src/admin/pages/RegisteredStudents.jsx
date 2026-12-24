import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Eye, GraduationCap, Pencil, RefreshCw, Search, Trash2 } from "lucide-react";
import { api, buildQuery } from "../api/client.js";
import { useDebounce } from "../hooks/useApi.js";
import { useCanEdit } from "../context/AdminAuthContext.jsx";
import { DataTable } from "../components/ui/DataTable.jsx";
import { Modal, ConfirmModal } from "../components/ui/Modal.jsx";
import { Field, fieldErrors } from "../components/ui/FormBits.jsx";
import { useToast } from "../components/ui/Toast.jsx";
import { vargLabel } from "../components/StudentsTable.jsx";
import { errorMessage } from "../lib/errors.js";

// Registered Students: every school student on record, from both places a
// student is registered — the Register Student form (and the Form
// Submissions Excel import), and an Amrut Varg's student sheet uploaded by
// Excel bulk import — with View, Update and Delete on each.
//
// The CMS (backend src/modules/students/registered.routes.js) confines the
// list to the signed-in officer's jurisdiction. A Viewer reads only: the
// Update and Delete controls are hidden here and refused (403) by the CMS.

const ENDPOINT = "/admin/registered-students";
const AGE = { min: 1, max: 100 };
const MOBILE = /^[6-9]\d{9}$/;
const OTHER_CASTE = "OTHER";
const SOURCE_LABEL = { registration: "Register Student", varg_sheet: "Varg bulk import" };
const GENDER_LABEL = { MALE: "Male", FEMALE: "Female", OTHER: "Other" };

const dash = <span className="td-muted" aria-label="Not given">-</span>;
const show = (v) => (v === null || v === undefined || String(v).trim() === "" ? dash : v);
const keyOf = (s) => `${s.source}-${s.id}`;

// DD-MM-YYYY ⇄ YYYY-MM-DD for the date input.
const toIso = (dmy) => {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(dmy || "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
};
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function Line({ label, value }) {
  const empty = value === null || value === undefined || String(value).trim() === "";
  return (
    <div className="a-line">
      <span className="a-line-label">{label}</span>
      <div className={`a-line-value${empty ? " is-empty" : ""}`}>{empty ? "-" : value}</div>
    </div>
  );
}

function VargCell({ s }) {
  return (
    <>
      {vargLabel(s)}
      <span className="a-row-sub">
        #{s.varg_id}{s.district_en || s.district_mr ? ` · ${s.district_en || s.district_mr}` : ""}
      </span>
    </>
  );
}

// ── View ────────────────────────────────────────────────────────────────────

function ViewModal({ target, onClose, onEdit, canEdit }) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  useEffect(() => {
    if (!target) return undefined;
    let live = true;
    setState({ loading: true, data: null, error: null });
    api.get(`${ENDPOINT}/${target.source}/${target.id}`)
      .then((res) => live && setState({ loading: false, data: res.data, error: null }))
      .catch((e) => live && setState({ loading: false, data: null, error: errorMessage(e) }));
    return () => { live = false; };
  }, [target]);
  const s = state.data;
  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title="Student details"
      footer={
        <>
          <button className="a-btn a-btn-secondary" onClick={onClose}>Close</button>
          {canEdit && s && (
            <button data-write className="a-btn a-btn-primary" onClick={() => onEdit(s)}>
              <Pencil size={15} /> Edit
            </button>
          )}
        </>
      }
    >
      {state.loading ? <p className="a-text-muted a-text-sm">Loading…</p>
        : state.error ? <div className="dash-error" role="alert">{state.error}</div>
        : s && (
          <div className="av-student-view">
            <Line label="Sr. No." value={s.sr_no} />
            <Line label="Amrut Varg / Batch" value={`${vargLabel(s)} (#${s.varg_id})`} />
            <Line label="Full Name" value={s.full_name} />
            <Line label="Class / Standard" value={s.class_name} />
            <Line label="Leader" value={s.leader} />
            <Line label="Mobile No." value={s.mobile} />
            <Line label="Date of Birth" value={s.date_of_birth} />
            <Line label="Category / Caste" value={s.category} />
            <Line label="Age" value={s.age} />
            {s.source === "registration" && (
              <>
                <Line label="Parent / Guardian" value={s.parent_guardian_name} />
                <Line label="Gender" value={GENDER_LABEL[s.gender] || s.gender} />
              </>
            )}
            <Line label="District" value={[s.district_en || s.district_mr, s.taluka].filter(Boolean).join(", ")} />
            <Line label="Registered through" value={`${SOURCE_LABEL[s.source]}${s.source === "registration" && s.entry === "imported" ? " (Excel import)" : ""}`} />
          </div>
        )}
    </Modal>
  );
}

// ── Edit ────────────────────────────────────────────────────────────────────

function registrationForm(f) {
  return {
    amrutVargId: f.amrutVargId ? String(f.amrutVargId) : "",
    name: f.name || "",
    parentGuardianName: f.parentGuardianName || "",
    gender: f.gender || "",
    standard: f.standard ? String(f.standard) : "",
    dateOfBirth: f.dateOfBirth || "",
    casteId: f.casteId === OTHER_CASTE ? OTHER_CASTE : f.casteId ? String(f.casteId) : "",
    otherCasteName: f.otherCasteName || "",
    contactNumber: f.contactNumber || "",
    age: f.age === null || f.age === undefined ? "" : String(f.age),
  };
}

function sheetForm(f) {
  return {
    varg_id: f.varg_id ? String(f.varg_id) : "",
    sr_no: f.sr_no === null || f.sr_no === undefined ? "" : String(f.sr_no),
    class_name: f.class_name || "",
    full_name: f.full_name || "",
    pramukh_name: f.pramukh_name || "",
    mobile: f.mobile || "",
    date_of_birth: toIso(f.date_of_birth),
    category: f.category || "",
    age: f.age === null || f.age === undefined ? "" : String(f.age),
  };
}

function checkAge(age, errors) {
  if (age !== "" && !(/^\d+$/.test(age) && Number(age) >= AGE.min && Number(age) <= AGE.max)) {
    errors.age = `Enter a whole number from ${AGE.min} to ${AGE.max}`;
  }
}

function EditModal({ student, onClose, onSaved }) {
  const toast = useToast();
  const isSheet = student?.source === "varg_sheet";
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [vargs, setVargs] = useState([]);
  const [castes, setCastes] = useState([]);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    if (!student) return;
    setForm(student.source === "varg_sheet" ? sheetForm(student.fields) : registrationForm(student.fields));
    setErrors({});
    api.get(`${ENDPOINT}/options`).then((res) => setVargs(res.data?.vargs || [])).catch(() => setVargs([]));
    if (student.source === "registration") {
      api.get("/public/castes").then((res) => setCastes(res.data || [])).catch(() => setCastes([]));
    }
  }, [student]);

  // The student's own varg stays choosable even if it is no longer active.
  const vargOptions = student && !vargs.some((v) => v.id === student.varg_id)
    ? [{ id: student.varg_id, school_name: student.school_name, varg_name: student.varg_name, district_en: student.district_en, district_mr: student.district_mr, taluka: student.taluka }, ...vargs]
    : vargs;

  async function save(e) {
    e.preventDefault();
    const local = {};
    let body;
    if (isSheet) {
      if (!form.varg_id) local.varg_id = "Choose the varg";
      if (!/^\d+$/.test(form.sr_no.trim()) || Number(form.sr_no) < 1) local.sr_no = "Sr. No. must be a whole number such as 1, 2, 3";
      if (!form.class_name.trim()) local.class_name = "Class is required";
      if (!form.full_name.trim()) local.full_name = "Full Name is required";
      if (!form.pramukh_name.trim()) local.pramukh_name = "Leader is required";
      if (form.mobile.trim() && !MOBILE.test(form.mobile.trim())) local.mobile = "Mobile No. must be 10 digits starting with 6-9";
      if (form.date_of_birth && form.date_of_birth >= todayIso()) local.date_of_birth = "Must be in the past";
      checkAge(form.age.trim(), local);
      body = {
        ...form,
        varg_id: Number(form.varg_id),
        sr_no: form.sr_no.trim(),
        mobile: form.mobile.trim(),
        age: form.age.trim(),
      };
    } else {
      if (!form.amrutVargId) local.amrutVargId = "Choose the varg";
      if (!form.name.trim()) local.name = "Name is required";
      if (!form.parentGuardianName.trim()) local.parentGuardianName = "Required";
      if (!form.gender) local.gender = "Required";
      if (!form.standard) local.standard = "Required";
      if (form.dateOfBirth && form.dateOfBirth >= todayIso()) local.dateOfBirth = "Must be in the past";
      if (form.contactNumber.trim() && !MOBILE.test(form.contactNumber.trim())) local.contactNumber = "Enter a valid 10-digit mobile number";
      if (form.casteId === OTHER_CASTE && !form.otherCasteName.trim()) local.otherCasteName = "Enter the caste name";
      checkAge(form.age.trim(), local);
      body = {
        amrutVargId: Number(form.amrutVargId),
        name: form.name.trim(),
        parentGuardianName: form.parentGuardianName.trim(),
        gender: form.gender,
        standard: form.standard,
        dateOfBirth: form.dateOfBirth || null,
        casteId: !form.casteId ? null : form.casteId === OTHER_CASTE ? OTHER_CASTE : Number(form.casteId),
        otherCasteName: form.casteId === OTHER_CASTE ? form.otherCasteName.trim() : undefined,
        contactNumber: form.contactNumber.trim() || null,
        age: form.age.trim() === "" ? null : Number(form.age),
      };
    }
    setErrors(local);
    if (Object.keys(local).length) return;
    setSaving(true);
    try {
      const res = await api.put(`${ENDPOINT}/${student.source}/${student.id}`, body);
      toast.success("Student updated");
      onSaved(res.data);
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      if (!Object.keys(fields).length) toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const optional = "Optional";
  return (
    <Modal
      open={Boolean(student && form)}
      onClose={() => { if (!saving) onClose(); }}
      title={`Edit student${student ? ` — ${student.full_name}` : ""}`}
      size="lg"
      footer={
        <>
          <button className="a-btn a-btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="a-btn a-btn-primary" type="submit" form="av-student-edit" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </>
      }
    >
      {form && (
        <form id="av-student-edit" onSubmit={save} noValidate>
          <div className="a-form-grid a-form-grid-2">
            <Field label="Amrut Varg (batch)" required error={isSheet ? errors.varg_id : errors.amrutVargId}>
              <select className="a-input" aria-label="Amrut Varg (batch)" value={isSheet ? form.varg_id : form.amrutVargId}
                      onChange={(e) => set(isSheet ? { varg_id: e.target.value } : { amrutVargId: e.target.value })}>
                <option value="">Select…</option>
                {vargOptions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.school_name || `Varg #${v.id}`} — {v.district_en || v.district_mr}{v.taluka ? `, ${v.taluka}` : ""}
                  </option>
                ))}
              </select>
            </Field>

            {isSheet ? (
              <>
                <Field label="Sr. No." required error={errors.sr_no}>
                  <input className="a-input" aria-label="Sr. No." inputMode="numeric" value={form.sr_no} onChange={(e) => set({ sr_no: e.target.value })} />
                </Field>
                <Field label="Full Name" required error={errors.full_name}>
                  <input className="a-input" aria-label="Full Name" maxLength={150} value={form.full_name} onChange={(e) => set({ full_name: e.target.value })} />
                </Field>
                <Field label="Class" required error={errors.class_name}>
                  <input className="a-input" aria-label="Class" maxLength={50} value={form.class_name} onChange={(e) => set({ class_name: e.target.value })} />
                </Field>
                <Field label="Leader" required error={errors.pramukh_name}>
                  <input className="a-input" aria-label="Leader" maxLength={150} value={form.pramukh_name} onChange={(e) => set({ pramukh_name: e.target.value })} />
                </Field>
                <Field label="Mobile No." error={errors.mobile} hint={optional}>
                  <input className="a-input" aria-label="Mobile No." inputMode="numeric" maxLength={10} value={form.mobile} onChange={(e) => set({ mobile: e.target.value })} />
                </Field>
                <Field label="Date of Birth" error={errors.date_of_birth} hint={optional}>
                  <input className="a-input" aria-label="Date of Birth" type="date" max={todayIso()} value={form.date_of_birth} onChange={(e) => set({ date_of_birth: e.target.value })} />
                </Field>
                <Field label="Category" error={errors.category} hint={optional}>
                  <input className="a-input" aria-label="Category" maxLength={100} value={form.category} onChange={(e) => set({ category: e.target.value })} />
                </Field>
                <Field label="Age" error={errors.age} hint={optional}>
                  <input className="a-input" aria-label="Age" type="number" min={AGE.min} max={AGE.max} step={1} value={form.age} onChange={(e) => set({ age: e.target.value })} />
                </Field>
              </>
            ) : (
              <>
                <Field label="Student Name" required error={errors.name}>
                  <input className="a-input" aria-label="Student Name" maxLength={255} value={form.name} onChange={(e) => set({ name: e.target.value })} />
                </Field>
                <Field label="Parent / Guardian Name" required error={errors.parentGuardianName}>
                  <input className="a-input" aria-label="Parent / Guardian Name" maxLength={255} value={form.parentGuardianName} onChange={(e) => set({ parentGuardianName: e.target.value })} />
                </Field>
                <Field label="Gender" required error={errors.gender}>
                  <select className="a-input" aria-label="Gender" value={form.gender} onChange={(e) => set({ gender: e.target.value })}>
                    <option value="">Select…</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option>
                  </select>
                </Field>
                <Field label="Standard" required error={errors.standard}>
                  <select className="a-input" aria-label="Standard" value={form.standard} onChange={(e) => set({ standard: e.target.value })}>
                    <option value="">Select…</option>
                    {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={String(i + 1)}>{i + 1}</option>)}
                  </select>
                </Field>
                <Field label="Date of Birth" error={errors.dateOfBirth} hint={optional}>
                  <input className="a-input" aria-label="Date of Birth" type="date" max={todayIso()} value={form.dateOfBirth} onChange={(e) => set({ dateOfBirth: e.target.value })} />
                </Field>
                <Field label="Category / Caste (प्रवर्ग / जात)" error={errors.casteId} hint={optional}>
                  <select className="a-input" aria-label="Category / Caste" value={form.casteId} onChange={(e) => set({ casteId: e.target.value })}>
                    <option value="">Select…</option>
                    {castes.map((c) => <option key={c.id} value={String(c.id)}>{c.caste_name_mr} / {c.caste_name_en}</option>)}
                    <option value={OTHER_CASTE}>इतर / Other</option>
                  </select>
                </Field>
                {form.casteId === OTHER_CASTE && (
                  <Field label="Caste name" required error={errors.otherCasteName}>
                    <input className="a-input" aria-label="Caste name" maxLength={120} value={form.otherCasteName} onChange={(e) => set({ otherCasteName: e.target.value })} />
                  </Field>
                )}
                <Field label="Student / Guardian Contact Number" error={errors.contactNumber} hint={optional}>
                  <input className="a-input" aria-label="Contact Number" inputMode="numeric" maxLength={10} value={form.contactNumber} onChange={(e) => set({ contactNumber: e.target.value })} />
                </Field>
                <Field label="Age" error={errors.age} hint={optional}>
                  <input className="a-input" aria-label="Age" type="number" min={AGE.min} max={AGE.max} step={1} value={form.age} onChange={(e) => set({ age: e.target.value })} />
                </Field>
              </>
            )}
          </div>
          {!isSheet && <p className="a-text-sm a-text-muted">The Leader of a registered student is the Pramukh of the varg chosen above.</p>}
        </form>
      )}
    </Modal>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

export default function RegisteredStudents() {
  const navigate = useNavigate();
  const toast = useToast();
  const canEdit = useCanEdit();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || "");
  const q = useDebounce(search.trim(), 350);
  const source = params.get("source") || "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const limit = [10, 25, 50].includes(Number(params.get("limit"))) ? Number(params.get("limit")) : 25;
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const setParam = useCallback((patch) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(patch).forEach(([k, v]) => (v === "" || v === null || v === undefined ? next.delete(k) : next.set(k, String(v))));
      return next;
    }, { replace: true });
  }, [setParams]);

  useEffect(() => {
    if (q !== (params.get("q") || "")) setParam({ q, page: "" });
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await api.get(`${ENDPOINT}${buildQuery({ q: params.get("q") || "", source, page, limit })}`);
      setState({ loading: false, error: null, data: res.data });
    } catch (e) {
      setState({ loading: false, error: errorMessage(e), data: null });
    }
  }, [params, source, page, limit]);

  useEffect(() => { load(); }, [load]);

  const data = state.data;
  const rows = (data?.students || []).map((s) => ({ ...s, rid: s.id, id: keyOf(s) }));
  const p = data?.pagination;
  const meta = { page, pageSize: limit, total: p?.total || 0, totalPages: p?.totalPages || 1 };
  const t = data?.totals;

  // A page left empty by a delete steps back one.
  useEffect(() => {
    if (p && page > 1 && page > p.totalPages) setParam({ page: p.totalPages });
  }, [p, page, setParam]);

  const target = (row) => ({ source: row.source, id: row.rid });

  async function openEdit(row) {
    setViewing(null);
    try {
      const res = row.fields ? { data: row } : await api.get(`${ENDPOINT}/${row.source}/${row.rid ?? row.id}`);
      setEditing(res.data);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function confirmDelete() {
    setBusy(true);
    try {
      await api.del(`${ENDPOINT}/${deleting.source}/${deleting.rid}`);
      toast.success(`${deleting.full_name} deleted`);
      setDeleting(null);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const columns = [
    { key: "sr_no", label: "Sr. No.", render: (v) => show(v) },
    { key: "varg", label: "Amrut Varg / Batch", render: (_, s) => <VargCell s={s} /> },
    {
      key: "full_name", label: "Full Name",
      render: (v, s) => (
        <>
          <strong>{v}</strong>
          <span className="a-row-sub">{SOURCE_LABEL[s.source]}{s.source === "registration" && s.entry === "imported" ? " · Excel" : ""}</span>
        </>
      ),
    },
    { key: "class_name", label: "Class / Standard", render: (v) => show(v) },
    { key: "leader", label: "Leader", render: (v) => show(v) },
    { key: "mobile", label: "Mobile No.", render: (v) => show(v) },
    { key: "date_of_birth", label: "Date of Birth", render: (v) => show(v) },
    { key: "category", label: "Category / Caste", render: (v) => show(v) },
    { key: "age", label: "Age", render: (v) => show(v) },
  ];

  const toolbar = (
    <>
      <div className="a-search-wrap">
        <Search className="a-search-icon" size={16} />
        <input className="a-search" type="search" placeholder="Name, Leader, varg, mobile…" value={search} maxLength={100}
               aria-label="Search students" onChange={(e) => setSearch(e.target.value)} />
      </div>
      <select className="a-select" aria-label="Registered through" value={source} onChange={(e) => setParam({ source: e.target.value, page: "" })}>
        <option value="">All sources</option>
        <option value="registration">Register Student</option>
        <option value="varg_sheet">Varg bulk import</option>
      </select>
    </>
  );

  return (
    <>
      <div className="a-page-header">
        <div>
          <h1 className="a-page-title">Registered Students</h1>
          <p className="a-page-desc">
            Every student registered through Register Student or uploaded to an Amrut Varg by Excel bulk import.
            {t ? ` ${t.students} in all — ${t.registrations} through Register Student, ${t.varg_sheet} by varg bulk import.` : ""}
          </p>
        </div>
        <div className="a-flex a-gap-2">
          {canEdit && (
            <button className="a-btn a-btn-secondary" onClick={() => navigate("/admin/register-student")}>
              <ArrowLeft size={16} /> Back to Register Student
            </button>
          )}
          <button className="a-btn a-btn-secondary" onClick={load} disabled={state.loading}>
            <RefreshCw size={15} className={state.loading ? "a-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      <div className="av-registered">
        <DataTable
          columns={columns}
          rows={rows}
          loading={state.loading}
          error={state.error}
          meta={meta}
          sno={false}
          onPage={(n) => setParam({ page: n })}
          onPageSize={(n) => setParam({ limit: n, page: "" })}
          toolbar={toolbar}
          actions={(row) => (
            <>
              <button className="a-action-btn" onClick={() => setViewing(target(row))} title="View" aria-label={`View ${row.full_name}`}>
                <Eye size={15} />
              </button>
              {canEdit && (
                <>
                  <button data-write className="a-action-btn" onClick={() => openEdit(row)} title="Edit" aria-label={`Edit ${row.full_name}`}>
                    <Pencil size={15} />
                  </button>
                  <button data-write className="a-action-btn danger" onClick={() => setDeleting(row)} title="Delete" aria-label={`Delete ${row.full_name}`}>
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </>
          )}
        />
      </div>

      {!state.loading && !state.error && !rows.length && !params.get("q") && !source && (
        <p className="a-text-muted a-text-sm a-mt-1">
          <GraduationCap size={14} /> No student is registered yet.
        </p>
      )}

      <ViewModal target={viewing} onClose={() => setViewing(null)} onEdit={openEdit} canEdit={canEdit} />
      {canEdit && (
        <EditModal
          student={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
      {canEdit && (
        <ConfirmModal
          open={Boolean(deleting)}
          onClose={() => setDeleting(null)}
          onConfirm={confirmDelete}
          loading={busy}
          title="Delete student"
          message={deleting ? `Delete ${deleting.full_name} (${SOURCE_LABEL[deleting.source]}, ${vargLabel(deleting)})?` : ""}
          subMessage={deleting?.source === "varg_sheet"
            ? "The student leaves this list and the varg's student list and downloads; the record is kept, not erased."
            : undefined}
          confirmLabel="Delete"
          loadingLabel="Deleting…"
        />
      )}
    </>
  );
}
