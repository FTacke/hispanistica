/**
 * Normalisation of ORCID work records into the site's publication model.
 * Pure functions, no I/O, so that the sync (network) and the checks (offline) share one code path.
 *
 * Classification rule (decided by the owner): the NATIVE ORCID work type is authoritative.
 * The BibTeX entry type is never used to classify a work (a book review is exported as @article).
 * Where ORCID only says "book", the contributor roles decide between monograph and edited volume;
 * that inference is recorded in `typeSource` so it stays visible and reviewable.
 */
import { createHash } from 'node:crypto';
import { parseBibtex, clean, verbatim, splitNames, hasLatexResidue } from './bibtex.mjs';
import { cleanText, cleanBibtex } from './text.mjs';

/** ORCID work type -> site type. `null` means "decide by contributor roles" (see siteType). */
export const TYPE_MAP = {
  'journal-article': 'article',
  'book-chapter': 'chapter',
  'book-review': 'review',
  'data-set': 'dataset',
  'book': null,
  'edited-book': 'edited',
  'journal-issue': 'edited',
  'dissertation-thesis': 'monograph',
  'conference-paper': 'conference',
  'conference-abstract': 'conference',
  'conference-poster': 'conference',
  'report': 'report',
  'working-paper': 'report',
  'preprint': 'preprint',
  'online-resource': 'resource',
  'research-tool': 'resource',
  'software': 'resource',
  'magazine-article': 'other',
  'newsletter-article': 'other',
  'newspaper-article': 'other',
  'encyclopedia-entry': 'other',
  'dictionary-entry': 'other',
  'translation': 'other',
  'lecture-speech': 'other',
  'website': 'other',
  'other': 'other'
};

export const TYPE_LABELS = {
  monograph: 'Monograph',
  edited: 'Edited volume',
  article: 'Journal article',
  chapter: 'Chapter',
  review: 'Book review',
  dataset: 'Research data',
  conference: 'Conference contribution',
  report: 'Report',
  preprint: 'Preprint',
  resource: 'Online resource',
  other: 'Other'
};

export function normalizeDoi(value) {
  if (!value) return null;
  const v = String(value).trim().replace(/^doi:\s*/i, '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();
  return /^10\.\d{4,9}\/\S+$/.test(v) ? v.toLowerCase() : null;
}

const norm = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const hash = (s, n = 8) => createHash('sha1').update(s).digest('hex').slice(0, n);
export const titleKey = (title, year) => `${norm(title)}|${year ?? ''}`;

/**
 * Pick the preferred version of a work group.
 * ORCID marks the preferred version by the HIGHEST display-index (the API lists it first). Version from
 * other sources (typically Crossref) stay attached as `otherVersions`; they never overwrite the preferred one.
 */
export function pickPreferred(summaries) {
  const sorted = summaries
    .map((s, i) => ({ s, i, di: Number(s['display-index']) || 0 }))
    .sort((a, b) => b.di - a.di || a.i - b.i);
  return { preferred: sorted[0].s, others: sorted.slice(1).map((x) => x.s) };
}

/** contributor roles that do not make someone an author; an unstated role or a CRediT role does */
const NOT_AUTHORS = new Set(['editor', 'chair-or-translator', 'support-staff']);
/** An address that can be linked, or null. Line breaks inside it come from wrapped BibTeX. */
function webUrl(value) {
  const u = String(value ?? '').trim().replace(/\s*\n\s*/g, '').replace(/\s/g, '%20');
  return /^https?:\/\/[^/]/i.test(u) ? u : /^www\.[^/]/i.test(u) ? `https://${u}` : null;
}

function roleOf(c) { return (c?.['contributor-attributes']?.['contributor-role'] || '').toLowerCase(); }

export function siteType(orcidType, contributors) {
  if (!(orcidType in TYPE_MAP)) return { type: 'other', source: 'unmapped-orcid-type' };
  const mapped = TYPE_MAP[orcidType];
  if (mapped) return { type: mapped, source: 'orcid-native' };
  const roles = (contributors || []).map(roleOf).filter(Boolean);
  if (roles.length && roles.every((r) => r === 'editor')) return { type: 'edited', source: 'orcid-contributor-roles' };
  return { type: 'monograph', source: roles.length ? 'orcid-contributor-roles' : 'orcid-native-default' };
}

export function stableId({ doi, title, year, type, container, pages }) {
  if (doi) return doi;
  const slug = norm(title).split(' ').slice(0, 5).join('-');
  return `nd-${year ?? 'xxxx'}-${slug}-${hash([norm(title), year, type, norm(container), pages].join('|'), 6)}`;
}

const extId = (w, type) => (w?.['external-ids']?.['external-id'] || []).filter((e) => e['external-id-type'] === type);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const realDay = (y, mo, d) => mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate();

/** Date of a BibTeX record: `date = {YYYY-MM[-DD]}`, else `year` and `month`. Anything else gives no month. */
function bibtexDate(f) {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(String(f.date ?? '').trim());
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
    const [year, month] = [Number(m[1]), Number(m[2])];
    return { year, month, day: m[3] && realDay(year, month, Number(m[3])) ? Number(m[3]) : null };
  }
  const raw = String(f.month ?? '').trim().toLowerCase();
  const month = /^\d{1,2}$/.test(raw) ? Number(raw) : MONTHS.indexOf(raw.slice(0, 3)) + 1;
  return { year: Number(f.year) || null, month: month >= 1 && month <= 12 ? month : null, day: null };
}

/**
 * Publication date, in this order: the structured ORCID date; where it is incomplete, the BibTeX date if it agrees with
 * what ORCID states; otherwise what is there. Nothing is filled in. Contradictions are reported, ORCID wins.
 */
export function publicationDate(structured, f = {}) {
  const num = (k) => Number(structured?.[k]?.value) || null;
  const s = { year: num('year'), month: num('month'), day: null };
  s.day = s.month ? num('day') : null;
  const b = bibtexDate(f);
  const agrees = ['year', 'month', 'day'].every((k) => !s[k] || !b[k] || s[k] === b[k]);
  const year = s.year || b.year;
  const shown = (d) => [d.year, d.month, d.day].filter(Boolean).map((x) => String(x).padStart(2, '0')).join('-');
  if (!agrees) return { year, month: s.month, day: s.day, fromBibtex: false, conflict: `orcid=${shown(s)};bibtex=${shown(b)}` };
  const month = s.month || b.month;
  const day = s.day || (month && b.month === month ? b.day : null);
  return { year, month, day, fromBibtex: month !== s.month || day !== s.day, conflict: null };
}

/** Normalise one preferred work (full record) plus its group metadata. */
export function normalizeWork({ full, summary, others = [], groupIds = [] }) {
  const issues = [];
  const citation = full?.citation?.['citation-type'] === 'bibtex' ? full.citation['citation-value'] : null;
  const bib = citation ? parseBibtex(citation)[0] : null;
  const f = bib?.fields ?? {};
  if (citation && !bib) issues.push('bibtex-unparseable');
  if (!citation) issues.push('no-bibtex-citation');

  const orcidType = full?.type ?? summary.type;
  const contributors = full?.contributors?.contributor ?? [];
  const { type, source: typeSource } = siteType(orcidType, contributors);
  if (typeSource === 'unmapped-orcid-type') issues.push(`unmapped-orcid-type:${orcidType}`);

  // DOI: ORCID external id (relationship "self") leads; BibTeX is a fallback and is flagged.
  const orcidDois = extId(full, 'doi');
  const selfDoi = orcidDois.find((e) => e['external-id-relationship'] === 'self') ?? orcidDois.find((e) => !e['external-id-relationship']);
  let doi = normalizeDoi(selfDoi?.['external-id-normalized']?.value ?? selfDoi?.['external-id-value']);
  const containerDoi = normalizeDoi(orcidDois.find((e) => e['external-id-relationship'] === 'part-of')?.['external-id-value']);
  const bibDoi = normalizeDoi(verbatim(f.doi));
  let doiSource = doi ? 'orcid' : null;
  if (!doi && bibDoi) { doi = bibDoi; doiSource = 'bibtex'; issues.push('doi-only-in-bibtex'); }
  if (doi && bibDoi && doi !== bibDoi) issues.push(`doi-conflict:orcid=${doi};bibtex=${bibDoi}`);

  // Title and container come from the BibTeX citation, which has the complete form; ORCID's own fields are the fallback.
  // A correction made in only one of the two places is reported.
  const orcidTitle = full?.title?.title?.value || summary.title?.title?.value || '';
  const orcidSubtitle = full?.title?.subtitle?.value || '';
  const withSubtitle = orcidSubtitle ? `${orcidTitle}${/[.!?…]\s*$/.test(orcidTitle) ? ' ' : ': '}${orcidSubtitle}` : orcidTitle;
  const rawTitle = clean(f.title) || withSubtitle;
  const name = cleanText(rawTitle);
  const title = name.plain;
  const plain = (s) => norm(cleanText(s).plain);
  if (f.title && orcidTitle && ![orcidTitle, withSubtitle].some((t) => plain(t) === norm(title))) issues.push(`title-differs:orcid=${withSubtitle};bibtex=${title}`);
  if (name.markup && rawTitle.includes('*')) issues.push('asterisk-lost-in-title-with-italics');
  const subtitle = cleanText(orcidSubtitle || null).plain;
  const pubDate = full?.['publication-date'] ?? summary['publication-date'] ?? {};
  const date = publicationDate(pubDate, f);
  const { year, month, day } = date;
  if (date.conflict) issues.push(`date-conflict:${date.conflict}`);
  if (f.year && year && Number(f.year) !== year) issues.push(`year-mismatch:orcid=${year};bibtex=${f.year}`);

  // a person with several contributor roles is listed once per role
  const names = (has) => [...new Set(contributors.filter((c) => has(roleOf(c))).map((c) => clean(c['credit-name']?.value)).filter(Boolean))];
  const authors = f.author ? splitNames(f.author) : names((role) => !NOT_AUTHORS.has(role));
  const editors = f.editor ? splitNames(f.editor) : names((role) => role === 'editor');
  if (!authors.length && !editors.length) issues.push('no-authors-or-editors');

  const bibContainer = cleanText(clean(f.journal || f.booktitle)).plain;
  const orcidContainer = cleanText(full?.['journal-title']?.value ?? '').plain;
  const container = bibContainer || orcidContainer || null;
  if (bibContainer && orcidContainer && norm(bibContainer) !== norm(orcidContainer)) issues.push(`container-differs:orcid=${orcidContainer};bibtex=${bibContainer}`);
  if (!container && ['article', 'chapter', 'review'].includes(type)) issues.push('no-journal-or-book-title');
  if (hasLatexResidue([title, container, ...authors, ...editors, clean(f.publisher), clean(f.series)].join(' '))) issues.push('latex-residue-in-bibtex');

  const givenUrls = [full?.url?.value, verbatim(f.url)].filter(Boolean);
  const url = givenUrls.map(webUrl).find(Boolean) ?? null;
  if (givenUrls.length && !url) issues.push(`unusable-url:${givenUrls[0]}`);
  const rec = {
    id: stableId({ doi, title, year, type, container, pages: clean(f.pages) }),
    doi,
    doiSource,
    ...(containerDoi ? { containerDoi } : {}),
    type,
    typeSource,
    orcidType,
    title,
    ...(name.markup ? { titleMarkup: name.markup } : {}),
    ...(subtitle ? { subtitle } : {}),
    authors,
    editors,
    year,
    ...(month ? { month } : {}),
    ...(day ? { day } : {}),
    ...(date.fromBibtex ? { dateSource: 'bibtex' } : {}),
    container,
    volume: clean(f.volume) || null,
    number: clean(f.number) || null,
    pages: clean(f.pages) || null,
    series: clean(f.series) || null,
    publisher: clean(f.publisher) || null,
    place: clean(f.address) || null,
    edition: clean(f.edition) || null,
    isbn: extId(full, 'isbn').map((e) => e['external-id-value']),
    issn: extId(full, 'issn').map((e) => e['external-id-value']),
    url,
    language: full?.['language-code'] ?? null,
    /** free text of the ORCID/BibTeX record; kept for editorial review, never rendered as is */
    note: cleanText(clean(f.note)).plain || null,
    bibtex: citation ? cleanBibtex(citation.trim()) : null,
    bibtexKey: bib?.key ?? null,
    bibtexType: bib?.type ?? null,
    orcid: {
      putCode: full?.['put-code'] ?? summary['put-code'],
      source: full?.source?.['source-name']?.value ?? summary.source?.['source-name']?.value ?? null,
      displayIndex: Number(summary['display-index']) || 0,
      lastModified: full?.['last-modified-date']?.value ?? summary['last-modified-date']?.value ?? null,
      externalIds: groupIds,
      otherVersions: others.map((o) => ({
        putCode: o['put-code'],
        source: o.source?.['source-name']?.value ?? null,
        orcidType: o.type,
        title: o.title?.title?.value ?? null,
        displayIndex: Number(o['display-index']) || 0
      }))
    },
    issues
  };
  if (rec.orcid.otherVersions.some((o) => o.orcidType !== orcidType)) rec.issues.push('other-version-differs-in-type');
  return rec;
}

/** Deduplicate by id; report (never silently merge) near-duplicates by normalised title and year. */
export function finalize(records) {
  const report = { duplicateIds: [], nearDuplicates: [] };
  const seen = new Map();
  const out = [];
  for (const r of records) {
    if (seen.has(r.id)) {
      report.duplicateIds.push({ id: r.id, kept: seen.get(r.id).orcid.putCode, dropped: r.orcid.putCode, title: r.title });
      continue;
    }
    seen.set(r.id, r);
    out.push(r);
  }
  const byTitle = new Map();
  for (const r of out) {
    const k = titleKey(r.title, r.year);
    byTitle.set(k, [...(byTitle.get(k) ?? []), r]);
  }
  for (const [k, list] of byTitle) if (list.length > 1) report.nearDuplicates.push({ key: k, ids: list.map((r) => r.id) });
  out.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || (b.month ?? 0) - (a.month ?? 0) || a.title.localeCompare(b.title, 'de'));
  return { records: out, report };
}
