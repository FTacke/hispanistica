/**
 * Stable identity of works across synchronisations, and the definition of a "substantive" change. Pure functions.
 *
 * The work id is the key of all editorial data (themes, projects, open access, "Recent"). It is derived from the DOI,
 * or from title/year/… for works without DOI, and would therefore change when a DOI is added or a title corrected.
 * A work that is recognised as one of the previous snapshot keeps its previous id; the DOI is a separate field.
 */
import { stableId, titleKey } from './model.mjs';

const preferredCode = (w) => w.orcid?.putCode;
const allCodes = (w) => [w.orcid?.putCode, ...(w.orcid?.otherVersions ?? []).map((o) => o.putCode)].filter((c) => c != null);

/**
 * Match new records to previous works and carry the previous ids over (mutates `records`).
 * Returns { records (matched first, so that deduplication prefers them), matched: Map, removed, kept }.
 */
export function carryOverIds(previous, records) {
  const free = new Set(previous);
  const matched = new Map();
  const how = new Map();
  const pass = (label, find) => {
    for (const r of records) {
      if (matched.has(r)) continue;
      const hit = find(r, [...free]);
      if (hit) { matched.set(r, hit); how.set(r, label); free.delete(hit); }
    }
  };
  pass('put-code', (r, left) => left.find((p) => preferredCode(p) != null && preferredCode(p) === preferredCode(r)));
  pass('id', (r, left) => left.find((p) => p.id === r.id));
  pass('work group', (r, left) => { const codes = new Set(allCodes(r)); return left.find((p) => allCodes(p).some((c) => codes.has(c))); });
  pass('doi', (r, left) => r.doi && left.find((p) => p.doi === r.doi));
  pass('title and year', (r, left) => {
    const k = titleKey(r.title, r.year);
    const same = left.filter((p) => titleKey(p.title, p.year) === k);
    const twins = records.filter((x) => !matched.has(x) && titleKey(x.title, x.year) === k);
    return same.length === 1 && twins.length === 1 ? same[0] : null;
  });

  const kept = [];
  for (const [r, p] of matched) {
    if (r.id === p.id) continue;
    const what = ['doi', 'title', 'year', 'type', 'container', 'pages'].filter((f) => (r[f] ?? null) !== (p[f] ?? null));
    const computed = r.id;
    r.id = p.id;
    if (what.length || how.get(r) !== 'put-code') kept.push({ id: p.id, computed, title: r.title, changed: what, matchedBy: how.get(r) });
  }
  // A new work whose DOI is the id of another work (which once carried that DOI by mistake) gets an id without DOI.
  const taken = new Map([...matched.keys()].map((r) => [r.id, r]));
  for (const r of records) {
    const holder = !matched.has(r) && taken.get(r.id);
    if (holder && holder.doi !== r.doi) r.id = stableId({ ...r, doi: null });
  }
  return { records: [...records.filter((r) => matched.has(r)), ...records.filter((r) => !matched.has(r))], matched, removed: [...free], kept };
}

/** A work without its volatile fields (record timestamps, display indexes) and with order-independent lists. */
export function stable(work) {
  const { orcid, ...rest } = work;
  if (!orcid) return rest;
  const { lastModified, displayIndex, externalIds = [], otherVersions = [], ...o } = orcid;
  return {
    ...rest,
    orcid: {
      ...o,
      externalIds: [...externalIds].sort(),
      otherVersions: otherVersions.map(({ displayIndex: _, ...v }) => v).sort((a, b) => a.putCode - b.putCode)
    }
  };
}

/** Canonical JSON (sorted keys), so that key order never counts as a difference. */
export const canonical = (v) =>
  JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));

/** Ids added, removed and substantively changed between two work lists. */
export function diffWorks(previous = [], next = []) {
  const a = new Map(previous.map((w) => [w.id, canonical(stable(w))]));
  const b = new Map(next.map((w) => [w.id, canonical(stable(w))]));
  return {
    added: [...b.keys()].filter((k) => !a.has(k)),
    removed: [...a.keys()].filter((k) => !b.has(k)),
    changed: [...b.keys()].filter((k) => a.has(k) && a.get(k) !== b.get(k))
  };
}
