import { getCollection, type CollectionEntry } from 'astro:content';
import { parseDate, recencyWindow, type Window } from './recency';

export type Note = CollectionEntry<'notes'>;

/** Published entries (all entries in development, so drafts and the format demo can be previewed), newest first. */
export async function getNotes(filter: { project?: string; kind?: 'note' | 'update'; publishedOnly?: boolean } = {}): Promise<Note[]> {
  const all = await getCollection('notes', ({ data }) => (import.meta.env.DEV && !filter.publishedOnly) || (!data.draft && !data.illustrative));
  return all
    .filter((n) => (!filter.project || n.data.projects.includes(filter.project)) && (!filter.kind || n.data.kind === filter.kind))
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export const kindLabel = { note: 'Research note', update: 'Project update' } as const;
export const fmtDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const isDemo = (n: Note) => n.data.draft || n.data.illustrative;
/** Time span of the "New" mark of a note, by the same rule as for publications. */
export const noteWindow = (n: Note): Window => recencyWindow(parseDate(n.data.date.toISOString().slice(0, 10))!)!;
