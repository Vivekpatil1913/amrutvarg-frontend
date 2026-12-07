import { useEffect, useRef, useState } from "react";
import { Camera, Lock, X } from "lucide-react";
import { Modal } from "./ui/Modal.jsx";
import { Field, fieldErrors } from "./ui/FormBits.jsx";
import { useToast } from "./ui/Toast.jsx";
import { api } from "../api/client.js";
import { errorMessage } from "../lib/errors.js";
import { lockedPlace } from "../lib/roles.js";
import { useAdminAuth } from "../context/AdminAuthContext.jsx";
import { FREQUENCY } from "../lib/vargActivities.js";
import { useMaster } from "../../data/useMasters.js";
import {
  checkActivityPhoto, ACTIVITY_PHOTO_MIN, ACTIVITY_PHOTO_MAX, ACTIVITY_PHOTO_MAX_BYTES,
  ACTIVITY_PHOTO_TYPES, ACTIVITY_PHOTO_EXTS,
} from "../../services/vargActivities.js";

// Adds an Amrut Varg activity record from the admin panel (`record` null), or
// edits one. The public form's fields and rules; photographs come with a new
// record, and are added to an existing one with the Photos action.
//
// A district manager's division and district are filled in and locked, and a
// division manager's division; the CMS refuses any other place anyway.

const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
const MOBILE = /^[6-9][0-9]{9}$/;
const PHOTO_ERRORS = {
  photoType: "Photos must be JPG, PNG or WEBP images.",
  photoSize: `Each photo must be ${mb(ACTIVITY_PHOTO_MAX_BYTES)} or smaller.`,
};

const blank = (lock) => ({
  division_id: lock.divisionId, district_id: lock.districtId, taluka_id: "", taluka: "",
  institution_name: "", incharge_name: "", incharge_mobile: "", participant_count: "",
  frequency: "", description: "",
});

const fromRecord = (r) => ({
  division_id: String(r.division_id ?? ""), district_id: String(r.district_id ?? ""),
  taluka_id: r.taluka_id ? String(r.taluka_id) : "", taluka: r.taluka ?? "",
  institution_name: r.institution_name ?? "", incharge_name: r.incharge_name ?? "",
  incharge_mobile: r.incharge_mobile ?? "", participant_count: String(r.participant_count ?? ""),
  frequency: r.frequency ?? "", description: r.description ?? "",
});

function validate(v, photos, creating) {
  const e = {};
  if (!v.division_id) e.division_id = "Choose the division";
  if (!v.district_id) e.district_id = "Choose the district";
  if (!v.taluka.trim()) e.taluka = "Taluka is required";
  if (!v.institution_name.trim()) e.institution_name = "School / institution name is required";
  if (!v.incharge_name.trim()) e.incharge_name = "Pramukh name is required";
  if (!MOBILE.test(v.incharge_mobile.trim())) e.incharge_mobile = "Enter a valid 10-digit mobile number";
  if (!/^\d+$/.test(v.participant_count.trim()) || Number(v.participant_count) < 1) e.participant_count = "Enter at least 1 student";
  if (!v.frequency) e.frequency = "Choose the frequency";
  if (v.description.length > 2000) e.description = "At most 2000 characters";
  if (creating && photos.length < ACTIVITY_PHOTO_MIN) e.photos = `Add at least ${ACTIVITY_PHOTO_MIN} photograph`;
  return e;
}

export default function VargActivityForm({ open, record = null, onClose, onSaved }) {
  const toast = useToast();
  const { user } = useAdminAuth();
  const lock = lockedPlace(user);
  const creating = !record;
  const inputRef = useRef(null);

  const [v, setV] = useState(() => blank(lock));
  const [photos, setPhotos] = useState([]); // { file, url }
  const [errors, setErrors] = useState({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => {
    if (!open) return undefined;
    setV(record ? fromRecord(record) : blank(lockedPlace(user)));
    setPhotos([]);
    setErrors({});
    setTried(false);
    return () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url));
  }, [open, record, user]);

  const divisions = useMaster("vibhags");
  const districts = useMaster("districts", "vibhag_id", v.division_id ? Number(v.division_id) : null);
  const talukas = useMaster("talukas", "district_id", v.district_id ? Number(v.district_id) : null);
  const talukaList = Boolean(v.district_id) && talukas.length > 0;

  const set = (patch) => setV((cur) => {
    const next = { ...cur, ...patch };
    if (tried) setErrors(validate(next, photos, creating));
    return next;
  });

  function onPick(e) {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    if (!files.length) return;
    if (photos.length + files.length > ACTIVITY_PHOTO_MAX) {
      setErrors((x) => ({ ...x, photos: `At most ${ACTIVITY_PHOTO_MAX} photographs` }));
      return;
    }
    const problem = files.map((f) => checkActivityPhoto(f, PHOTO_ERRORS)).find(Boolean);
    if (problem) { setErrors((x) => ({ ...x, photos: problem })); return; }
    setErrors((x) => { const { photos: _p, ...rest } = x; return rest; });
    setPhotos((list) => [...list, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  }

  function removePhoto(i) {
    setPhotos((list) => {
      URL.revokeObjectURL(list[i].url);
      return list.filter((_, j) => j !== i);
    });
  }

  function close() {
    if (!busy) onClose();
  }

  async function save() {
    setTried(true);
    const found = validate(v, photos, creating);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const fields = { ...v, taluka: v.taluka.trim(), incharge_mobile: v.incharge_mobile.trim(), participant_count: v.participant_count.trim() };
      if (creating) {
        const form = new FormData();
        Object.entries(fields).forEach(([k, val]) => form.append(k, String(val ?? "").trim()));
        photos.forEach((p) => form.append("photos", p.file));
        await api.post("/admin/varg-activities", form);
        toast.success("Activity record added");
      } else {
        await api.put(`/admin/varg-activities/${record.id}`, fields);
        toast.success("Activity record updated");
      }
      onSaved();
    } catch (err) {
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      toast.error(err.status === 413
        ? "Those photos are too large to send together. Add one now and the rest with the Photos action."
        : errorMessage(err, creating ? "Could not add the record" : "Could not save the record"));
    } finally {
      setBusy(false);
    }
  }

  const err = (k) => errors[k];
  const lockHint = (on) => (on ? <span className="a-field-help av-locked"><Lock size={12} /> Fixed to your jurisdiction</span> : null);

  return (
    <Modal
      open={open}
      onClose={close}
      title={creating ? "Add Amrut Varg activity" : "Edit Amrut Varg activity"}
      size="lg"
      className="av-sheet"
      footer={
        <>
          <button type="button" className="a-btn a-btn-ghost" onClick={close} disabled={busy}>Cancel</button>
          <button type="button" className="a-btn a-btn-primary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : creating ? "Add record" : "Save changes"}
          </button>
        </>
      }
    >
      <div className="av-activity-form">
      <div className="a-form-grid a-form-grid-2">
        <Field label="Division" required error={err("division_id")}>
          <select className="a-input" aria-label="Division" value={v.division_id} disabled={lock.division}
                  onChange={(e) => set({ division_id: e.target.value, district_id: "", taluka_id: "", taluka: "" })}>
            <option value="">Choose…</option>
            {divisions.map((d) => <option key={d.id} value={d.id}>{d.name_en || d.name_mr}</option>)}
          </select>
          {lockHint(lock.division)}
        </Field>
        <Field label="District" required error={err("district_id")}>
          <select className="a-input" aria-label="District" value={v.district_id} disabled={lock.district || !v.division_id}
                  onChange={(e) => set({ district_id: e.target.value, taluka_id: "", taluka: "" })}>
            <option value="">{v.division_id ? "Choose…" : "Choose the division first"}</option>
            {districts.map((d) => <option key={d.id} value={d.id}>{d.name_en || d.name_mr}</option>)}
          </select>
          {lockHint(lock.district)}
        </Field>
        <Field label="Taluka" required error={err("taluka")}>
          {talukaList ? (
            <select className="a-input" aria-label="Taluka" value={v.taluka_id}
                    onChange={(e) => {
                      const t = talukas.find((x) => String(x.id) === e.target.value);
                      set({ taluka_id: e.target.value, taluka: t ? t.name_mr : "" });
                    }}>
              <option value="">Choose…</option>
              {talukas.map((t) => <option key={t.id} value={t.id}>{t.name_en ? `${t.name_en} (${t.name_mr})` : t.name_mr}</option>)}
            </select>
          ) : (
            <input className="a-input" aria-label="Taluka" value={v.taluka} maxLength={100} disabled={!v.district_id}
                   placeholder={v.district_id ? "Type the taluka" : "Choose the district first"}
                   onChange={(e) => set({ taluka_id: "", taluka: e.target.value })} />
          )}
        </Field>
        <Field label="School / Institution" required error={err("institution_name")}>
          <input className="a-input" aria-label="School / Institution" value={v.institution_name} maxLength={300}
                 onChange={(e) => set({ institution_name: e.target.value })} />
        </Field>
        <Field label="Amrut Varg Pramukh (Head) name" required error={err("incharge_name")}>
          <input className="a-input" aria-label="Pramukh name" value={v.incharge_name} maxLength={200}
                 onChange={(e) => set({ incharge_name: e.target.value })} />
        </Field>
        <Field label="Pramukh contact number" required error={err("incharge_mobile")}>
          <input className="a-input" aria-label="Pramukh contact number" value={v.incharge_mobile} inputMode="numeric" maxLength={10}
                 onChange={(e) => set({ incharge_mobile: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label="Number of students" required error={err("participant_count")}>
          <input className="a-input" aria-label="Number of students" value={v.participant_count} inputMode="numeric" maxLength={6}
                 onChange={(e) => set({ participant_count: e.target.value.replace(/\D/g, "") })} />
        </Field>
        <Field label="Frequency" required error={err("frequency")}>
          <select className="a-input" aria-label="Frequency" value={v.frequency} onChange={(e) => set({ frequency: e.target.value })}>
            <option value="">Choose…</option>
            {Object.entries(FREQUENCY).map(([value, f]) => <option key={value} value={value}>{f.label}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Description" error={err("description")} hint={`${v.description.length} / 2000`}>
        <textarea className="a-input" aria-label="Description" rows={3} maxLength={2000} value={v.description}
                  onChange={(e) => set({ description: e.target.value })} />
      </Field>

      {creating ? (
        <Field label="Photographs" required error={err("photos")}
               hint={`${ACTIVITY_PHOTO_MIN} to ${ACTIVITY_PHOTO_MAX} JPG, PNG or WEBP images, ${mb(ACTIVITY_PHOTO_MAX_BYTES)} each.`}>
          <input ref={inputRef} type="file" multiple hidden onChange={onPick}
                 accept={[...ACTIVITY_PHOTO_TYPES, ...ACTIVITY_PHOTO_EXTS].join(",")} />
          <div>
            <button type="button" className="a-btn a-btn-secondary a-btn-sm" onClick={() => inputRef.current?.click()}
                    disabled={busy || photos.length >= ACTIVITY_PHOTO_MAX}>
              <Camera size={14} /> Choose photos
            </button>
            {photos.length ? (
              <ul className="av-photo-picks">
                {photos.map((p, i) => (
                  <li key={p.url}>
                    <img src={p.url} alt={p.file.name} />
                    <span className="a-text-xs a-text-muted">{mb(p.file.size)}</span>
                    <button type="button" onClick={() => removePhoto(i)} aria-label={`Remove ${p.file.name}`} disabled={busy}>
                      <X size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Field>
      ) : (
        <p className="a-text-muted a-text-sm">Photographs are added with the Photos action in the list.</p>
      )}
      </div>
    </Modal>
  );
}
