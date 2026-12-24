import { useEffect, useState } from "react";
import { Download, Eye, EyeOff, Search, Trash2, ExternalLink, FileSpreadsheet, ImagePlus, SlidersHorizontal, Image as ImageIcon, Pencil, Plus } from "lucide-react";
import { useList, useMutation, useDebounce } from "../hooks/useApi.js";
import { api, buildQuery } from "../api/client.js";
import { DataTable } from "../components/ui/DataTable.jsx";
import { ConfirmModal } from "../components/ui/Modal.jsx";
import { Badge } from "../components/ui/Badge.jsx";
import { useToast } from "../components/ui/Toast.jsx";
import VargActivityImport from "../components/VargActivityImport.jsx";
import VargActivityPhotos from "../components/VargActivityPhotos.jsx";
import VargActivityForm from "../components/VargActivityForm.jsx";
import { useAdminAuth } from "../context/AdminAuthContext.jsx";
import EntrySourceBadge, { EntrySourceFilter } from "../components/EntrySourceBadge.jsx";
import { errorMessage } from "../lib/errors.js";
import { fmtStamp, lockedPlace } from "../lib/roles.js";
import { useMaster } from "../../data/useMasters.js";
import { mediaSrc } from "../../services/mediaUrl.js";
import { ACTIVITY_PHOTO_MAX } from "../../services/vargActivities.js";
import { FREQUENCY, exportFileName } from "../lib/vargActivities.js";

// Amrut Varg activity records filed from the public 'Amrut Varg' portal or
// imported from Excel, confined by the CMS to the signed-in officer's
// jurisdiction. The export uses the same filters as the table, so the CSV
// holds exactly what is listed (every page of it).
//
// An imported record has no photographs and stays hidden until one is added
// ("Photo pending"); it cannot be shown before that.

const CMS_API = import.meta.env.VITE_CMS_API || "http://localhost:4000/api/v1";
const NUMBER_FORMAT = new Intl.NumberFormat("en-IN");

// The Amrut Varg Pramukh is always shown in bold red, with the role named.
function PramukhName({ name, compact = false }) {
  return (
    <span className="av-pramukh">
      <span className="av-pramukh-name">{name}</span>
      {!compact && <span className="av-pramukh-role">Amrut Varg Pramukh (प्रमुख)</span>}
    </span>
  );
}

export default function VargActivitiesList() {
  const toast = useToast();
  const { user } = useAdminAuth();
  // A district manager's list is their district, a division manager's their
  // division: the filters start there and cannot be moved off it.
  const lock = lockedPlace(user);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [divisionId, setDivisionId] = useState(lock.divisionId);
  const [districtId, setDistrictId] = useState(lock.districtId);
  const [frequency, setFrequency] = useState("");
  const [photoStatus, setPhotoStatus] = useState("");
  const [entrySource, setEntrySource] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [photoRecord, setPhotoRecord] = useState(null);
  const [editing, setEditing] = useState(null); // null closed, "new", or a record
  const debounced = useDebounce(search);
  const { mutate, loading: saving } = useMutation();

  const divisions = useMaster("vibhags");
  const districts = useMaster("districts", "vibhag_id", divisionId ? Number(divisionId) : null);

  const filters = { search: debounced, division_id: divisionId, district_id: districtId, frequency, photo_status: photoStatus, entry_source: entrySource };
  const { data, meta, loading, error, refetch } = useList(
    "/admin/varg-activities",
    { page, limit, ...filters },
    [page, limit, debounced, divisionId, districtId, frequency, photoStatus, entrySource]
  );
  // useList keeps only data and meta; the filtered totals are read alongside.
  const [summary, setSummary] = useState(null);
  const summaryQuery = buildQuery({ ...filters, limit: 1 });
  useEffect(() => {
    let alive = true;
    api.get(`/admin/varg-activities${summaryQuery}`)
      .then((res) => alive && setSummary(res.summary))
      .catch(() => alive && setSummary(null));
    return () => { alive = false; };
  }, [summaryQuery, data]);

  async function exportCsv() {
    setExporting(true);
    try {
      await api.download(`/admin/varg-activities/export.csv${buildQuery(filters)}`, exportFileName());
    } catch (err) {
      toast.error(errorMessage(err, "Could not export the CSV"));
    } finally {
      setExporting(false);
    }
  }

  async function toggleActive(row) {
    await mutate(async () => {
      await api.patch(`/admin/varg-activities/${row.id}`, { is_active: !row.is_active });
      toast.success(row.is_active ? "Hidden from the public repository" : "Shown in the public repository");
      refetch();
    }).catch((err) => toast.error(errorMessage(err, "Could not update that record")));
  }

  async function handleDelete() {
    await mutate(async () => {
      await api.del(`/admin/varg-activities/${confirmId}`);
      toast.success("Activity record deleted");
      setConfirmId(null);
      refetch();
    }).catch((err) => {
      setConfirmId(null);
      toast.error(errorMessage(err, "Could not delete that record"));
    });
  }

  const columns = [
    {
      key: "institution_name",
      label: "School / Institution",
      className: "av-cell-school",
      render: (v, row) => (
        <span>
          <span className="td-bold td-truncate" title={v}>{v}</span>
          <span className="a-text-muted a-text-sm">{[row.taluka, row.district_en || row.district_mr, row.division_en || row.division_mr].filter(Boolean).join(", ")}</span>
        </span>
      ),
    },
    {
      key: "incharge_name",
      label: "Pramukh (In-charge)",
      render: (v, row) => (
        <span>
          <PramukhName name={v} />
          {row.incharge_mobile ? <span className="a-text-muted a-text-sm">{row.incharge_mobile}</span> : null}
        </span>
      ),
    },
    { key: "participant_count", label: "Students", render: (v) => <strong>{NUMBER_FORMAT.format(v)}</strong> },
    { key: "frequency", label: "Frequency", render: (v) => <Badge tone={FREQUENCY[v]?.tone}>{FREQUENCY[v]?.label || v}</Badge> },
    {
      key: "photos",
      label: "Photos",
      render: (v) => (
        <span className="av-thumbs">
          {(Array.isArray(v) ? v : []).slice(0, 3).map((p) => {
            const src = mediaSrc(CMS_API, p.url);
            return src ? (
              <a key={p.url} href={src} target="_blank" rel="noopener noreferrer" title={p.originalName}>
                <img src={src} alt="" loading="lazy" />
              </a>
            ) : null;
          })}
          {Array.isArray(v) && v.length > 3 ? <span className="a-text-muted a-text-sm">+{v.length - 3}</span> : null}
          {!Array.isArray(v) || !v.length ? <Badge tone="warn"><ImageIcon size={12} /> Photo pending</Badge> : null}
        </span>
      ),
    },
    { key: "is_active", label: "Public", render: (v) => (v ? <Badge tone="ok">Shown</Badge> : <Badge tone="neutral">Hidden</Badge>) },
    {
      key: "created_at",
      label: "Submitted / Source",
      render: (v, row) => (
        <span className="av-submitted">
          <span>{fmtStamp(v)}</span>
          <EntrySourceBadge imported={row.is_imported} />
        </span>
      ),
    },
  ];

  const hasPhotos = (row) => Array.isArray(row.photos) && row.photos.length > 0;

  const reset = (fn) => (e) => { fn(e.target.value); setPage(1); };
  const activeFilters = [lock.division ? "" : divisionId, lock.district ? "" : districtId, frequency, photoStatus, entrySource].filter(Boolean).length;

  // On a phone the filters fold away behind one button, so the records are not
  // pushed off the screen; its count keeps a folded filter from going unseen.
  const toolbar = (
    <>
      <div className="a-search-wrap">
        <Search className="a-search-icon" size={16} />
        <input className="a-search" placeholder="School, Pramukh, taluka…" value={search} onChange={reset(setSearch)} />
      </div>
      <button
        type="button"
        className="a-btn a-btn-secondary av-filter-toggle"
        aria-expanded={filtersOpen}
        aria-controls="av-filters"
        onClick={() => setFiltersOpen((open) => !open)}
      >
        <SlidersHorizontal size={15} /> Filters{activeFilters ? ` (${activeFilters})` : ""}
      </button>
      <div id="av-filters" className={`av-filters${filtersOpen ? " is-open" : ""}`}>
        <select className="a-select" aria-label="Division" value={divisionId} disabled={lock.division} onChange={(e) => { setDivisionId(e.target.value); setDistrictId(""); setPage(1); }}>
          {!lock.division && <option value="">All divisions</option>}
          {divisions.map((d) => <option key={d.id} value={d.id}>{d.name_en || d.name_mr}</option>)}
        </select>
        <select className="a-select" aria-label="District" value={districtId} onChange={reset(setDistrictId)} disabled={lock.district || !divisionId}>
          {!lock.district && <option value="">All districts</option>}
          {districts.map((d) => <option key={d.id} value={d.id}>{d.name_en || d.name_mr}</option>)}
        </select>
        <select className="a-select" aria-label="Frequency" value={frequency} onChange={reset(setFrequency)}>
          <option value="">Any frequency</option>
          {Object.entries(FREQUENCY).map(([value, f]) => <option key={value} value={value}>{f.label}</option>)}
        </select>
        <select className="a-select" aria-label="Photo status" value={photoStatus} onChange={reset(setPhotoStatus)}>
          <option value="">All photos</option>
          <option value="pending">Photo pending</option>
          <option value="added">Has photos</option>
        </select>
        <EntrySourceFilter value={entrySource} onChange={(v) => { setEntrySource(v); setPage(1); }} />
      </div>
      <div className="a-toolbar-right av-toolbar-actions">
        <a className="a-btn a-btn-secondary" href="/amrut-varg" target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Public page</a>
        <button data-write className="a-btn a-btn-secondary" onClick={() => setImporting(true)}>
          <FileSpreadsheet size={15} /> Import Excel
        </button>
        <button data-write className="a-btn a-btn-secondary" onClick={() => setEditing("new")}>
          <Plus size={15} /> Add Activity
        </button>
        <button className="a-btn a-btn-primary" onClick={exportCsv} disabled={exporting}>
          <Download size={15} /> {exporting ? "Exporting…" : "Export to CSV"}
        </button>
      </div>
    </>
  );

  return (
    <>
      <div className="a-page-header">
        <div>
          <h1 className="a-page-title">Amrut Varg Activities</h1>
          <p className="a-page-desc">Activity records filed from the public “Amrut Varg” portal or imported from Excel. The export follows the filters below.</p>
        </div>
      </div>

      {summary?.photo_pending > 0 && photoStatus !== "pending" && (
        <div className="a-notice a-notice-warn av-pending-note">
          <ImagePlus size={18} aria-hidden="true" />
          <div className="a-notice-body">
            <p className="a-notice-title">
              {NUMBER_FORMAT.format(summary.photo_pending)} record{summary.photo_pending === 1 ? " is" : "s are"} waiting for photographs
            </p>
            <p>Imported records stay hidden until a photo is added.</p>
          </div>
          <button className="a-btn a-btn-secondary a-btn-sm" onClick={() => { setPhotoStatus("pending"); setPage(1); }}>Show them</button>
        </div>
      )}

      {summary && (
        <div className="a-stat-grid av-summary">
          <div className="a-stat-tile"><span className="a-stat-label">Records</span><strong className="a-stat-value">{NUMBER_FORMAT.format(summary.records)}</strong></div>
          <div className="a-stat-tile"><span className="a-stat-label">Students / participants</span><strong className="a-stat-value">{NUMBER_FORMAT.format(summary.participants)}</strong></div>
          <div className="a-stat-tile"><span className="a-stat-label">Districts covered</span><strong className="a-stat-value">{NUMBER_FORMAT.format(summary.districts)}</strong></div>
          <div className="a-stat-tile av-stat-triple">
            <span className="a-stat-label">Daily · Weekly · Monthly</span>
            <strong className="a-stat-value">{summary.daily} · {summary.weekly} · {summary.monthly}</strong>
          </div>
        </div>
      )}

      {/* Below 1280px each row reads as a card; the buttons then carry their
          text, because a touch screen has no tooltip to explain an icon. */}
      <div className="av-activities">
        <DataTable
          columns={columns}
          rows={data}
          loading={loading}
          error={error}
          meta={meta}
          onPage={setPage}
          onPageSize={(n) => { setLimit(n); setPage(1); }}
          toolbar={toolbar}
          actions={(row) => (
            <>
              <button data-write className="a-action-btn" onClick={() => setEditing(row)} title="Edit" aria-label="Edit">
                <Pencil size={15} /><span className="av-action-text">Edit</span>
              </button>
              {(row.photos?.length ?? 0) < ACTIVITY_PHOTO_MAX && (
                <button data-write className="a-action-btn" onClick={() => setPhotoRecord(row)} title="Add photos" aria-label="Add photos">
                  <ImagePlus size={15} /><span className="av-action-text">Photos</span>
                </button>
              )}
              <button
                data-write
                className="a-action-btn"
                onClick={() => toggleActive(row)}
                disabled={saving || (!row.is_active && !hasPhotos(row))}
                title={row.is_active ? "Hide from public repository" : hasPhotos(row) ? "Show in public repository" : "Add a photo before showing this record"}
                aria-label={row.is_active ? "Hide from public repository" : "Show in public repository"}
              >
                {row.is_active ? <EyeOff size={15} /> : <Eye size={15} />}
                <span className="av-action-text">{row.is_active ? "Hide" : "Show"}</span>
              </button>
              <button data-write className="a-action-btn danger" onClick={() => setConfirmId(row.id)} title="Delete" aria-label="Delete">
                <Trash2 size={15} /><span className="av-action-text">Delete</span>
              </button>
            </>
          )}
        />
      </div>
      <VargActivityImport
        open={importing}
        onClose={() => setImporting(false)}
        onImported={refetch}
        onShowPending={() => { setImporting(false); setPhotoStatus("pending"); setPage(1); }}
      />
      <VargActivityPhotos
        record={photoRecord}
        onClose={() => setPhotoRecord(null)}
        onSaved={() => { setPhotoRecord(null); refetch(); }}
      />
      <VargActivityForm
        open={Boolean(editing)}
        record={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); refetch(); }}
      />
      <ConfirmModal
        open={!!confirmId}
        onClose={() => setConfirmId(null)}
        onConfirm={handleDelete}
        loading={saving}
        title="Delete activity record"
        message="Delete this Amrut Varg activity record?"
        subMessage="It is removed from the public repository and from exports."
      />
    </>
  );
}
