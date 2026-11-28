import { useEffect, useState } from 'react';

const CMS_API = import.meta.env.VITE_CMS_API;

// Active castes from the Caste Master, for the Student Registration form's
// "प्रवर्ग / जात" dropdown. Fetched once per page load and shared by every
// form that asks. The form appends its own 'Other' (इतर) option, so this list
// holds only the master rows.

// Value the form sends for the 'Other' option. Mirrors OTHER_CASTE in the
// CMS's submission.schema.js.
export const OTHER_CASTE = 'OTHER';

let cache = null;
let inFlight = null;

function load() {
  if (cache) return Promise.resolve(cache);
  if (inFlight) return inFlight;
  if (!CMS_API) return Promise.resolve({ rows: [], failed: true });
  inFlight = fetch(`${CMS_API}/public/castes`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then(({ data }) => {
      cache = { rows: Array.isArray(data) ? data : [], failed: false };
      return cache;
    })
    // Not cached, so the next form open tries again.
    .catch(() => ({ rows: [], failed: true }))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

// { castes, loading, failed }
export function useCastes() {
  const [state, setState] = useState(() => (cache ? { castes: cache.rows, loading: false, failed: false } : { castes: [], loading: true, failed: false }));

  useEffect(() => {
    let alive = true;
    load().then(({ rows, failed }) => {
      if (alive) setState({ castes: rows, loading: false, failed });
    });
    return () => {
      alive = false;
    };
  }, []);

  return state;
}

// The caste's name in the portal's current language, falling back to the
// other language when one is blank.
export const casteLabel = (row, lang) =>
  (lang === 'en' ? row.caste_name_en || row.caste_name_mr : row.caste_name_mr || row.caste_name_en) || '';
