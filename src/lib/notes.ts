import { getCollection, type CollectionEntry } from 'astro:content';
import { parseDate, recencyWindow, type Window } from './recency';

export type Note = CollectionEntry<'notes'>;

/**
 * `--mode drafts` (npm run dev:drafts, build:drafts) shows drafts exactly as they will look when published, menu and
 * home page included. A release build never uses it, and check-dist fails on a build that contains a draft.
 */
export const draftPreview = import.meta.env.MODE === 'drafts';

/** Published entries (all entries in development, so drafts and the format demo can be previewed), newest first. */
export async function getNotes(filter: { project?: string; kind?: 'note' | 'update'; publishedOnly?: boolean } = {}): Promise<Note[]> {
  const all = await getCollection('notes', ({ data }) => {
    if (!data.illustrative && (!data.draft || draftPreview)) return true;
    // plain development lists drafts and the format demo, except where only published entries count
    return import.meta.env.DEV && !draftPreview && !filter.publishedOnly;
  });
  return all
    .filter((n) => (!filter.project || n.data.projects.includes(filter.project)) && (!filter.kind || n.data.kind === filter.kind))
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

/** URL of the Research Notes list with a filter applied, same meaning as pubsUrl() and talksUrl(). */
export function notesUrl(f: { topic?: string[]; project?: string }): string {
  const q = new URLSearchParams();
  if (f.topic?.length) q.set('topic', f.topic.join(','));
  if (f.project) q.set('project', f.project);
  const s = q.toString().replace(/%2C/g, ',');
  return `/notes/${s ? '?' + s : ''}`;
}

/** Research notes (not project updates) on any of the topics, published ones only. */
export async function notesByTopic(topics: string[]): Promise<Note[]> {
  return (await getNotes({ kind: 'note', publishedOnly: true })).filter((n) => n.data.themes.some((t) => topics.includes(t)));
}

export const kindLabel = { note: 'Research note', update: 'Project update' } as const;
export const fmtDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const isDemo = (n: Note) => n.data.draft || n.data.illustrative;
/** Time span of the "New" mark of a note, by the same rule as for publications. */
export const noteWindow = (n: Note): Window => recencyWindow(parseDate(n.data.date.toISOString().slice(0, 10))!)!;
