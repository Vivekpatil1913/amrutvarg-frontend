import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, ChevronRight, Clock3, XCircle } from "lucide-react";
import { monthLabel, niceTicks, num, pct } from "../../lib/dashboardAnalytics.js";

// The dashboard's charts, drawn by hand (the admin has no chart library).
//
// They follow one set of rules: thin bars with a 4px rounded end and a square
// base, 2px lines, hairline solid grids, values in text colours (never the
// series colour), a legend wherever there are two or more series, a tooltip on
// hover and on keyboard focus, and every value also readable without hovering
// (labels at the bar ends, the legend, or the table view). Colours come from
// CSS variables in admin.css (.va), checked for colour-blind separation and
// contrast in light and dark.

// ── Tooltip ────────────────────────────────────────────────────────────────

export function Tooltip({ tip }) {
  if (!tip) return null;
  return (
    <div className="va-tip" role="status" style={{ left: tip.x, top: tip.y }}>
      <strong className="va-tip-title">{tip.title}</strong>
      {tip.rows.map((r) => (
        <span key={r.label} className="va-tip-row">
          {r.swatch ? <i className={`va-key va-key--line ${r.swatch}`} /> : null}
          <b>{r.value}</b>
          <span>{r.label}</span>
        </span>
      ))}
      {tip.hint ? <em className="va-tip-hint">{tip.hint}</em> : null}
    </div>
  );
}

// Keeps a tooltip inside its chart: positioned from the pointer, flipped to
// the left of it near the right edge.
function placeTip(box, x, y, width = 220) {
  const left = x + 14 + width > box.width ? Math.max(4, x - width - 14) : x + 14;
  return { x: left, y: Math.max(4, y - 12) };
}

// ── Horizontal bars, one or two series, click to drill in ──────────────────

/**
 * rows    [{ id, name, sub?, values: { [seriesKey]: number } }]
 * series  [{ key, label, cls }]   cls picks the colour (va-fill--all, …)
 * onPick  row → void, or null when the rows cannot be drilled into
 */
export function HBarChart({ rows, series, onPick, pickHint, label }) {
  const box = useRef(null);
  const [tip, setTip] = useState(null);
  const [hot, setHot] = useState(null);
  const max = Math.max(0, ...rows.flatMap((r) => series.map((s) => Number(r.values[s.key]) || 0)));
  const ticks = niceTicks(max, 4);
  const top = ticks.at(-1) || 1;

  const tipFor = (row) => ({
    title: row.name,
    rows: series.map((s) => ({ label: s.label, value: num(row.values[s.key]), swatch: s.cls })),
    hint: onPick ? pickHint : null,
  });
  const show = (row, e) => {
    const r = box.current.getBoundingClientRect();
    setHot(row.id);
    setTip({ ...tipFor(row), ...placeTip(r, e.clientX - r.left, e.clientY - r.top) });
  };
  const focus = (row, e) => {
    const r = box.current.getBoundingClientRect();
    const t = e.currentTarget.getBoundingClientRect();
    setHot(row.id);
    setTip({ ...tipFor(row), ...placeTip(r, t.left - r.left + t.width * 0.5, t.top - r.top) });
  };
  const hide = () => { setHot(null); setTip(null); };

  return (
    <div className="va-hbar" ref={box} role="group" aria-label={label}>
      <div className="va-hbar-rows">
        <div className="va-hbar-grid" aria-hidden="true">
          {ticks.map((t) => <i key={t} style={{ left: `${(t / top) * 100}%` }} />)}
        </div>
        {rows.map((row) => {
          const Tag = onPick ? "button" : "div";
          const aria = `${row.name}: ${series.map((s) => `${num(row.values[s.key])} ${s.label.toLowerCase()}`).join(", ")}`;
          return (
            <Tag
              key={row.id}
              type={onPick ? "button" : undefined}
              className={`va-hbar-row${hot === row.id ? " is-hot" : ""}${hot && hot !== row.id ? " is-dim" : ""}`}
              onClick={onPick ? () => { hide(); onPick(row); } : undefined}
              onPointerMove={(e) => show(row, e)}
              onPointerLeave={hide}
              onFocus={(e) => focus(row, e)}
              onBlur={hide}
              aria-label={onPick ? `${aria}. ${pickHint}` : aria}
              tabIndex={onPick ? undefined : 0}
            >
              <span className="va-hbar-name" title={row.name}>
                {row.name}
                {row.sub ? <small>{row.sub}</small> : null}
              </span>
              <span className="va-hbar-plot">
                {series.map((s) => {
                  const v = Number(row.values[s.key]) || 0;
                  return (
                    <span key={s.key} className="va-hbar-line">
                      <span className={`va-hbar-bar ${s.cls}`} style={{ width: `${(v / top) * 100}%` }} />
                      <span className="va-hbar-value">{num(v)}</span>
                    </span>
                  );
                })}
              </span>
              {onPick ? <ChevronRight size={14} className="va-hbar-go" aria-hidden="true" /> : <span />}
            </Tag>
          );
        })}
      </div>
      <div className="va-hbar-axis" aria-hidden="true">
        <span />
        <span className="va-hbar-ticks">
          {ticks.map((t) => <span key={t} style={{ left: `${(t / top) * 100}%` }}>{num(t)}</span>)}
        </span>
        <span />
      </div>
      <Tooltip tip={tip} />
    </div>
  );
}

// ── Lines over time, with a crosshair ──────────────────────────────────────

const H = 250;
const MIN_W = 300;
const M = { left: 44, right: 18, top: 14, bottom: 34 };

/**
 * points  [{ month: "YYYY-MM" | "YYYY", [seriesKey]: number }]
 * series  [{ key, label, cls }]
 */
export function LineChart({ points, series, label }) {
  const box = useRef(null);
  const [at, setAt] = useState(null);
  // Drawn at the card's real width, so the axis text stays 11px on a phone
  // instead of shrinking with a scaled-down picture.
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(MIN_W, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = points.length;
  const max = Math.max(0, ...points.flatMap((p) => series.map((s) => Number(p[s.key]) || 0)));
  const ticks = niceTicks(max, 4);
  const top = ticks.at(-1) || 1;
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const x = (i) => M.left + (n <= 1 ? plotW / 2 : (plotW / (n - 1)) * i);
  const y = (v) => M.top + plotH - ((Number(v) || 0) / top) * plotH;
  // About one month label per 46px.
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 46))));

  const paths = series.map((s) => ({
    ...s,
    d: points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[s.key]).toFixed(1)}`).join(" "),
  }));

  const pick = (clientX) => {
    const r = box.current.querySelector("svg").getBoundingClientRect();
    const vx = ((clientX - r.left) / r.width) * W;
    if (n <= 1) return 0;
    const i = Math.round(((vx - M.left) / plotW) * (n - 1));
    return Math.min(n - 1, Math.max(0, i));
  };
  const onKey = (e) => {
    if (!n) return;
    if (e.key === "ArrowRight") { e.preventDefault(); setAt((i) => Math.min(n - 1, (i ?? -1) + 1)); }
    if (e.key === "ArrowLeft") { e.preventDefault(); setAt((i) => Math.max(0, (i ?? n) - 1)); }
    if (e.key === "Home") { e.preventDefault(); setAt(0); }
    if (e.key === "End") { e.preventDefault(); setAt(n - 1); }
  };

  let tip = null;
  if (at != null && points[at]) {
    const p = points[at];
    const leftPct = (x(at) / W) * 100;
    const total = series.reduce((sum, s) => sum + (Number(p[s.key]) || 0), 0);
    tip = {
      title: monthLabel(p.month, true),
      rows: [
        ...series.map((s) => ({ label: s.label, value: num(p[s.key]), swatch: s.cls })),
        { label: "Total", value: num(total) },
      ],
      x: W < 520 ? 4 : leftPct > 62 ? `calc(${leftPct}% - 14rem)` : `calc(${leftPct}% + 0.9rem)`,
      y: 6,
    };
  }

  return (
    <div className="va-line" ref={box}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${label}. Use the left and right arrow keys to read each ${n && points[0].month.length === 4 ? "year" : "month"}.`}
        tabIndex={0}
        onKeyDown={onKey}
        onFocus={() => setAt((i) => i ?? n - 1)}
        onBlur={() => setAt(null)}
        onPointerMove={(e) => setAt(pick(e.clientX))}
        onPointerLeave={() => setAt(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} className={t === 0 ? "va-axis-base" : "va-axis-grid"} />
            <text x={M.left - 8} y={y(t) + 3.5} textAnchor="end" className="va-axis-text">{num(t)}</text>
          </g>
        ))}
        {points.map((p, i) => (i % every === 0 || i === n - 1) && (
          <g key={p.month}>
            <text x={x(i)} y={H - M.bottom + 16} textAnchor="middle" className="va-axis-text">{monthLabel(p.month)}</text>
            {p.month.length === 7 && (i === 0 || p.month.endsWith("-01")) ? (
              <text x={x(i)} y={H - M.bottom + 29} textAnchor="middle" className="va-axis-text va-axis-year">{p.month.slice(0, 4)}</text>
            ) : null}
          </g>
        ))}
        {at != null ? <line x1={x(at)} x2={x(at)} y1={M.top} y2={M.top + plotH} className="va-crosshair" /> : null}
        {paths.map((s) => <path key={s.key} d={s.d} className={`va-stroke ${s.cls}`} />)}
        {series.map((s) => {
          const i = at ?? n - 1;
          if (i < 0 || !points[i]) return null;
          return <circle key={s.key} cx={x(i)} cy={y(points[i][s.key])} r="4" className={`va-dot ${s.cls}`} />;
        })}
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}

// ── Application status ring ────────────────────────────────────────────────

export const STATUS_PARTS = [
  { key: "approved", label: "Approved", note: "Actioned", cls: "va-status--good", Icon: CheckCircle2 },
  { key: "pending", label: "Pending", note: "New + Reviewed", cls: "va-status--warn", Icon: Clock3 },
  { key: "rejected", label: "Rejected", note: "Archived", cls: "va-status--bad", Icon: XCircle },
];

export function StatusDonut({ totals }) {
  const [hot, setHot] = useState(null);
  const total = STATUS_PARTS.reduce((s, p) => s + (Number(totals[p.key]) || 0), 0);
  const R = 62;
  const C = 2 * Math.PI * R;
  const GAP = 2;
  const nonZero = STATUS_PARTS.filter((p) => totals[p.key] > 0).length;
  let offset = 0;

  return (
    <div className="va-donut">
      <svg viewBox="0 0 160 160" role="img" aria-label={`Applications by status: ${STATUS_PARTS.map((p) => `${num(totals[p.key])} ${p.label.toLowerCase()}`).join(", ")}`}>
        <circle cx="80" cy="80" r={R} className="va-donut-track" />
        {total > 0 && STATUS_PARTS.map((p) => {
          const v = Number(totals[p.key]) || 0;
          if (!v) return null;
          const len = (v / total) * C;
          const dash = nonZero > 1 ? Math.max(0.5, len - GAP) : len;
          const seg = (
            <circle
              key={p.key}
              cx="80" cy="80" r={R}
              className={`va-donut-seg ${p.cls}${hot && hot !== p.key ? " is-dim" : ""}`}
              strokeDasharray={`${dash} ${C - dash}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 80 80)"
              onPointerEnter={() => setHot(p.key)}
              onPointerLeave={() => setHot(null)}
            />
          );
          offset += len;
          return seg;
        })}
        <text x="80" y="78" textAnchor="middle" className="va-donut-value">{num(total)}</text>
        <text x="80" y="96" textAnchor="middle" className="va-donut-caption">{total === 1 ? "application" : "applications"}</text>
      </svg>
      <ul className="va-status-list">
        {STATUS_PARTS.map(({ key, label, note, cls, Icon }) => (
          <li
            key={key}
            className={`${cls}${hot === key ? " is-hot" : hot ? " is-dim" : ""}`}
            onPointerEnter={() => setHot(key)}
            onPointerLeave={() => setHot(null)}
          >
            <i className="va-key va-key--box" aria-hidden="true" />
            <Icon size={15} className="va-status-icon" aria-hidden="true" />
            <span className="va-status-name">{label}<small>{note}</small></span>
            <strong>{num(totals[key])}</strong>
            <span className="va-status-share">{pct(totals[key], total)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// One ratio against its whole: the unfilled track is a lighter step of the
// same blue.
export function Meter({ label, value, whole, note }) {
  const share = pct(value, whole);
  return (
    <div className="va-meter">
      <div className="va-meter-head">
        <span>{label}</span>
        <strong>{num(value)} <small>of {num(whole)}</small></strong>
      </div>
      <div className="va-meter-track" role="meter" aria-valuemin={0} aria-valuemax={whole || 0} aria-valuenow={value} aria-label={`${label}: ${num(value)} of ${num(whole)}`}>
        <span style={{ width: `${whole ? (value / whole) * 100 : 0}%` }} />
      </div>
      <small className="va-meter-note">{note ?? `${share}% of all Amrut Vargs`}</small>
    </div>
  );
}

// ── Comparison: one bar column per figure, rows sortable ───────────────────

/**
 * columns  [{ key, label }]
 * rows     [{ id, name, sub?, muted?, ...values }]
 * total    { ...values } or null
 */
export function CompareTable({ columns, rows, extra = [], total, onPick, pickLabel, nameLabel }) {
  const [sort, setSort] = useState({ key: null, dir: "desc" });
  const sorted = useMemo(() => {
    if (!sort.key) return rows;
    const k = sort.key;
    return [...rows].sort((a, b) => {
      const d = (Number(a[k]) || 0) - (Number(b[k]) || 0);
      return (sort.dir === "asc" ? d : -d) || String(a.name).localeCompare(String(b.name));
    });
  }, [rows, sort]);
  const max = Object.fromEntries(columns.map((c) => [c.key, Math.max(0, ...rows.map((r) => Number(r[c.key]) || 0))]));
  const toggle = (key) => setSort((s) => (s.key === key ? { key, dir: s.dir === "desc" ? "asc" : "desc" } : { key, dir: "desc" }));

  return (
    <div className="va-compare-scroll">
      <table className="va-compare">
        <thead>
          <tr>
            <th scope="col" className="va-compare-name">{nameLabel}</th>
            {columns.map((c) => (
              <th key={c.key} scope="col" aria-sort={sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                <button type="button" onClick={() => toggle(c.key)} title={`Sort by ${c.label.toLowerCase()}`}>
                  {c.label}
                  {sort.key === c.key ? (sort.dir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : null}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.id}>
              <th scope="row" className="va-compare-name">
                {onPick ? (
                  <button type="button" onClick={() => onPick(r)} title={pickLabel}>
                    <span>{r.name}</span>
                    {r.sub ? <small>{r.sub}</small> : null}
                    <ChevronRight size={13} aria-hidden="true" />
                  </button>
                ) : (
                  <span className="va-compare-static"><span>{r.name}</span>{r.sub ? <small>{r.sub}</small> : null}</span>
                )}
              </th>
              {columns.map((c) => {
                const v = Number(r[c.key]) || 0;
                return (
                  <td key={c.key}>
                    <span className="va-cell">
                      <span className="va-cell-value">{num(v)}</span>
                      <span className="va-cell-track" aria-hidden="true">
                        <span style={{ width: max[c.key] ? `${(v / max[c.key]) * 100}%` : 0 }} />
                      </span>
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
          {extra.map((r) => (
            <tr key={r.id} className="is-muted">
              <th scope="row" className="va-compare-name"><span className="va-compare-static"><span>{r.name}</span>{r.sub ? <small>{r.sub}</small> : null}</span></th>
              {columns.map((c) => <td key={c.key}><span className="va-cell-value">{num(r[c.key])}</span></td>)}
            </tr>
          ))}
        </tbody>
        {total ? (
          <tfoot>
            <tr>
              <th scope="row" className="va-compare-name">Total</th>
              {columns.map((c) => <td key={c.key}><span className="va-cell-value">{num(total[c.key])}</span></td>)}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

// A plain table: the accessible twin of a chart.
export function DataTable({ columns, rows, caption }) {
  return (
    <div className="va-compare-scroll">
      <table className="va-table">
        <caption className="va-sr-only">{caption}</caption>
        <thead>
          <tr>{columns.map((c) => <th key={c.key} scope="col" className={c.numeric ? "is-num" : ""}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id ?? i}>
              {columns.map((c) => <td key={c.key} className={c.numeric ? "is-num" : ""}>{c.numeric ? num(r[c.key]) : c.render ? c.render(r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
