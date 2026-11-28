import { useMemo, useState } from 'react';
import Modal from './Modal';
import Icon from './Icon';
import { DISTRICTS_BY_DIVISION } from '../data/districts';
import { useDistrictContacts } from '../data/useDistrictContacts';
import { useLanguage } from '../i18n/LanguageContext';
import { STATE_COORDINATOR_PHONE } from '../i18n/translations';

// "कॉल करा" — every Maharashtra district with its District Officer's number,
// each one a tel: link that opens the phone dialer.
//
// Reads the same District Contact (जिल्हा संपर्क) data as the District
// Directory page (CMS /public/contacts, bundled list as fallback), so the two
// can never disagree. A district with no District Manager of its own shows its
// division's Divisional Manager instead of an empty row.

const OFFICER = 'districtManager';
const DIVISIONAL = 'divisionalManager';

// The contact sheet writes Mumbai once for both Mumbai districts.
const ALIASES = { 'मुंबई': ['मुंबई शहर', 'मुंबई उपनगर'] };
// The CMS masters spell Konkan 'कोकण'; the bundled lists use 'कोंकण'.
const DIVISION_ALIASES = { 'कोकण': 'कोंकण', 'मराठवाडा': 'छत्रपती संभाजीनगर' };

// "+91 98765 43210", "098765 43210" -> "9876543210". Anything that is not a
// 10-digit Indian number is dialled as written, digits only.
export function telHref(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.length === 10 ? `tel:+91${digits}` : `tel:${digits}`;
}

const hasPhone = (c) => String(c.phone || '').replace(/\D/g, '').length >= 6;

// Officers per district (Marathi name), deduplicated by phone.
function officersByDistrict(contacts) {
  const map = new Map();
  const add = (district, c, role) => {
    const list = map.get(district) ?? [];
    if (!list.some((o) => o.phone === c.phone)) list.push({ name: c.name, phone: c.phone, role });
    map.set(district, list);
  };
  for (const c of contacts) {
    if (!c.roles.includes(OFFICER) || !hasPhone(c)) continue;
    for (const d of c.districts) (ALIASES[d] ?? [d]).forEach((name) => add(name, c, OFFICER));
  }
  // Fallback: the division's Divisional Manager — the one named for that
  // district if the sheet names districts, else every one in the division.
  const dms = contacts.filter((c) => c.roles.includes(DIVISIONAL) && hasPhone(c));
  for (const [division, districts] of Object.entries(DISTRICTS_BY_DIVISION)) {
    const inDivision = dms.filter((c) => (DIVISION_ALIASES[c.division] ?? c.division) === division);
    for (const d of districts) {
      if (map.get(d)?.length) continue;
      const named = inDivision.filter((c) => c.districts.some((n) => (ALIASES[n] ?? [n]).includes(d)));
      (named.length ? named : inDivision).forEach((c) => add(d, c, DIVISIONAL));
    }
  }
  return map;
}

export default function DistrictCallModal({ open, onClose }) {
  const { t, lang } = useLanguage();
  const c = t.contact.callModal;
  const contacts = useDistrictContacts();
  const [query, setQuery] = useState('');

  const districtName = (mr) => (lang === 'en' ? t.districts[mr] || mr : mr);
  const divisionName = (mr) => (lang === 'en' ? t.divisions[mr] || mr : mr);

  const groups = useMemo(() => {
    const byDistrict = officersByDistrict(contacts);
    const needle = query.trim().toLocaleLowerCase();
    return Object.entries(DISTRICTS_BY_DIVISION)
      .map(([division, districts]) => ({
        division,
        rows: districts
          .map((mr) => ({ mr, officers: byDistrict.get(mr) ?? [] }))
          .filter(({ mr, officers }) => {
            if (!needle) return true;
            const hay = [mr, t.districts[mr], ...officers.map((o) => o.name), ...officers.map((o) => o.phone)]
              .filter(Boolean)
              .join(' ')
              .toLocaleLowerCase();
            return hay.includes(needle);
          }),
      }))
      .filter((g) => g.rows.length);
  }, [contacts, query, t.districts]);

  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <Modal open={open} onClose={close} icon="phone" title={c.title} subtitle={c.desc} size="lg" className="callmodal">
      <div className="callmodal__state">
        <span className="callmodal__state-label">{c.state}</span>
        <span className="callmodal__state-name">{t.contact.cardTitle}</span>
        <a className="callmodal__tel" href={telHref(STATE_COORDINATOR_PHONE)} aria-label={c.callLabel(t.contact.cardTitle, STATE_COORDINATOR_PHONE)}>
          <Icon name="phone" size={15} />
          {STATE_COORDINATOR_PHONE}
        </a>
      </div>

      <div className="callmodal__search">
        <label htmlFor="callmodal-search" className="sr-only">
          {c.search}
        </label>
        <input
          id="callmodal-search"
          className="input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={c.searchPlaceholder}
          autoComplete="off"
        />
        <span className="callmodal__count" aria-live="polite">
          {c.count(total)}
        </span>
      </div>

      {groups.length ? (
        groups.map((g) => (
          <section key={g.division} className="callmodal__group" aria-labelledby={`callmodal-div-${g.division}`}>
            <h3 id={`callmodal-div-${g.division}`} className="callmodal__division">
              {t.directory.division(divisionName(g.division))}
            </h3>
            <table className="callmodal__table">
              <thead className="sr-only">
                <tr>
                  <th scope="col">{c.district}</th>
                  <th scope="col">{c.officer}</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map(({ mr, officers }) => (
                  <tr key={mr}>
                    <th scope="row" className="callmodal__district">
                      {districtName(mr)}
                    </th>
                    <td className="callmodal__officers">
                      {officers.length ? (
                        <ul>
                          {officers.map((o) => (
                            <li key={o.phone} className="callmodal__officer">
                              <span className="callmodal__name">
                                {o.name}
                                {o.role === DIVISIONAL ? <span className="callmodal__role">{c.divisional}</span> : null}
                              </span>
                              <a className="callmodal__tel" href={telHref(o.phone)} aria-label={c.callLabel(o.name, o.phone)}>
                                <Icon name="phone" size={15} />
                                {o.phone}
                              </a>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="callmodal__none">{c.none}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))
      ) : (
        <p className="callmodal__empty">{c.noResults}</p>
      )}
    </Modal>
  );
}
