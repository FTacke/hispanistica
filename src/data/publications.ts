/**
 * Publication model of the site. Layers (never merged on disk):
 *   data/orcid/works.json            ORCID snapshot (bibliographic base data, leading source; scripts/orcid/sync.mjs)
 *   data/editorial/curation.json     themes, project links, extra links (editorial layer)
 *   data/oa/*, data/editorial/oa-manual.json   open-access information (see ./oa.ts)
 * Works without a curation entry are still listed (no theme), so new ORCID works never disappear.
 */
import snapshot from '../../data/orcid/works.json';
import curation from '../../data/editorial/curation.json';
import themeDoc from '../../data/editorial/themes.json';
import { oaFor, type OaInfo } from './oa';
import { parseDate, recencyWindow, type Window } from '../lib/recency';
import { parseNote, type Hint } from '../lib/bibnote';

export type PubType = 'monograph' | 'edited' | 'article' | 'chapter' | 'review' | 'dataset' | 'conference' | 'report' | 'preprint' | 'resource' | 'other';

export interface Publication {
  id: string;
  anchor: string;
  type: PubType;
  orcidType: string;
  title: string;
  /** the title with italics as *…*, only where the source has them */
  titleMarkup?: string;
  authors: string[];
  editors: string[];
  year: number;
  month?: number;
  day?: number;
  /** time span of the "New" mark and of "Recent"; null if only the year is known */
  window: Window | null;
  container: string | null;
  volume: string | null;
  number: string | null;
  pages: string | null;
  series: string | null;
  publisher: string | null;
  place: string | null;
  doi: string | null;
  url: string | null;
  bibtex: string | null;
  themes: string[];
  projects: string[];
  links: { label: string; href: string }[];
  curated: boolean;
  oa: OaInfo;
  /** other publications of the same work (second publication, reprint, translation) */
  hints: Hint[];
}

export const typeLabels: Record<PubType, string> = {
  monograph: 'Monograph', edited: 'Edited volume', article: 'Journal article', chapter: 'Chapter', review: 'Review',
  dataset: 'Research data', conference: 'Conference contribution', report: 'Report', preprint: 'Preprint', resource: 'Online resource', other: 'Other'
};
export const typePlural: Record<PubType, string> = {
  monograph: 'Monographs', edited: 'Edited volumes', article: 'Articles', chapter: 'Chapters', review: 'Reviews',
  dataset: 'Research data', conference: 'Conference contributions', report: 'Reports', preprint: 'Preprints', resource: 'Online resources', other: 'Other'
};
/** Display order of the type facet. */
export const typeOrder: PubType[] = ['monograph', 'edited', 'article', 'chapter', 'review', 'dataset', 'conference', 'report', 'preprint', 'resource', 'other'];

export const themes = (themeDoc as any).themes as { id: string; label: string; area: string }[];
export const themeLabel = (id: string) => themes.find((t) => t.id === id)?.label ?? id;

const items = (curation as any).items as Record<string, { themes?: string[]; projects?: string[]; links?: { label: string; href: string }[]; published?: string }>;
const known = new Set(themes.map((t) => t.id));

export const publications: Publication[] = (snapshot as any).works.map((w: any): Publication => {
  const c = items[w.id];
  const note = parseNote(w.note);
  return {
    id: w.id,
    anchor: 'pub-' + String(w.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    type: w.type, orcidType: w.orcidType, title: w.title, titleMarkup: w.titleMarkup, authors: w.authors, editors: w.editors, year: w.year, month: w.month, day: w.day,
    // the editorial date only dates the mark and "Recent"; the citation keeps the ORCID year
    window: recencyWindow(parseDate(c?.published) ?? { year: w.year, month: w.month, day: w.day }),
    container: w.container, volume: w.volume, number: w.number, pages: w.pages, series: w.series, publisher: w.publisher, place: w.place,
    doi: w.doi, url: w.url, bibtex: w.bibtex,
    themes: (c?.themes ?? []).filter((t) => known.has(t)),
    projects: c?.projects ?? [],
    links: c?.links ?? [],
    curated: Boolean(c),
    oa: oaFor(w.id, note.openAccess),
    hints: note.hints
  };
});

export const syncedAt: string = (snapshot as any).meta.fetchedAt;
export const orcidId: string = (snapshot as any).meta.orcid;

export const pubById = (id: string) => publications.find((p) => p.id === id);
/** Strict: a content typo (unknown work id) must fail the build instead of silently dropping an entry. */
export const pubsById = (ids: string[]) => ids.map((id) => {
  const p = pubById(id);
  if (!p) throw new Error(`Unknown work id in site content: ${id}`);
  return p;
});
export const pubHref = (p: Publication) => (p.doi ? `https://doi.org/${p.doi}` : p.url);
export const byTopic = (t: string | string[]) => {
  const ids = Array.isArray(t) ? t : [t];
  return publications.filter((p) => ids.some((id) => p.themes.includes(id)));
};
export const byProject = (slug: string) => publications.filter((p) => p.projects.includes(slug));

/**
 * URL of the publications page with a filter applied (research lines, project pages, teaching).
 * `topic` may name several topics (comma-separated in the URL: any of them matches).
 */
export function pubsUrl(f: { topic?: string | string[]; project?: string; type?: string }): string {
  const q = new URLSearchParams();
  if (f.topic && f.topic.length) q.set('topic', Array.isArray(f.topic) ? f.topic.join(',') : f.topic);
  if (f.type) q.set('type', f.type);
  if (f.project) q.set('project', f.project);
  const s = q.toString().replace(/%2C/g, ',');
  return `/publications/${s ? '?' + s : ''}`;
}

/** Newest first; month and day optional. */
export const newestFirst = (a: Publication, b: Publication) => b.year - a.year || (b.month ?? 0) - (a.month ?? 0) || (b.day ?? 0) - (a.day ?? 0) || a.title.localeCompare(b.title, 'de');
