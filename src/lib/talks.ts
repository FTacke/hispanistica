/**
 * Pure rules of the talks list: order, date labels, venue line and the "Upcoming" window. The data live in
 * data/editorial/talks.json (loaded by src/data/talks.ts); tested in tests/talks.test.mjs.
 */
import type { Window } from './recency.ts';

export type TalkType = 'keynote' | 'plenary-talk' | 'invited-talk' | 'conference-talk' | 'workshop-talk' | 'lecture' | 'talk';
/** Only exceptions are written down: whether a talk is still ahead or has been held follows from its date. */
export type TalkStatus = 'cancelled' | 'postponed';

export interface Talk {
  id: string;
  title: string;
  /** ISO day; with dateEnd the event ran over the range and the day of the talk is not recorded */
  date: string;
  dateEnd?: string;
  type: TalkType;
  status?: TalkStatus;
  event: string;
  section?: string;
  institution?: string;
  location?: string;
  mode?: 'online';
  coSpeakers?: string[];
  /** given repeatedly; only the first date and the last year are known */
  recurrence?: { frequency: 'annual'; untilYear: number };
  /** research lines, shared with the publications */
  topics: string[];
  /** slugs of the projects the talk belongs to */
  projects?: string[];
  /** web address or site path (also a future HTML presentation of the site) */
  links?: { slides?: string; video?: string; website?: string };
}

/** Only these formats are named; ordinary conference and colloquium talks are not labelled. */
export const formatLabels: Partial<Record<TalkType, string>> = { keynote: 'Keynote', 'plenary-talk': 'Plenary talk', 'invited-talk': 'Invited talk' };
export const linkLabels = { slides: 'Slides', video: 'Video', website: 'Conference website' } as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayOf = (iso: string) => Number(iso.slice(8, 10));
const monthOf = (iso: string) => MONTHS[Number(iso.slice(5, 7)) - 1];

/** "11 Nov", "10–12 Jul", "30 Sep – 2 Oct"; with the year for lists that are not grouped by year. */
export function dateLabel(t: Pick<Talk, 'date' | 'dateEnd'>, withYear = false): string {
  const end = t.dateEnd && t.dateEnd !== t.date ? t.dateEnd : null;
  const label = !end ? `${dayOf(t.date)} ${monthOf(t.date)}`
    : monthOf(end) === monthOf(t.date) ? `${dayOf(t.date)}–${dayOf(end)} ${monthOf(end)}`
    : `${dayOf(t.date)} ${monthOf(t.date)} – ${dayOf(end)} ${monthOf(end)}`;
  return withYear ? `${label} ${(end ?? t.date).slice(0, 4)}` : label;
}

/** Event, then institution and place; a line never starts with the dot. */
export const venue = (t: Pick<Talk, 'event' | 'institution' | 'location' | 'mode'>) =>
  [t.event, [t.institution, t.location].filter(Boolean).join(', '), t.mode === 'online' ? 'Online' : ''].filter(Boolean).join('\u00a0· ');

/** Cancelled talks, and postponed ones without a new date, are not shown anywhere; newest first. */
export const listed = <T extends Pick<Talk, 'status' | 'date' | 'title'>>(talks: T[]) =>
  talks.filter((t) => !t.status).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'de'));

const nextDay = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);

/**
 * "Upcoming": up to and including the (last) event day; from the next day on the talk counts as held. A cancellation or
 * an open postponement goes before the date.
 */
export const upcomingWindow = (t: Pick<Talk, 'date' | 'dateEnd' | 'status'>): Window | null =>
  t.status ? null : { from: '0000-01-01', until: nextDay(t.dateEnd ?? t.date) };

/** Titles may mark object language and titles of works with *asterisks*; nothing else is markup. */
export function titleParts(title: string): { text: string; italic: boolean }[] {
  return title.split(/\*([^*]+)\*/).map((text, i) => ({ text, italic: i % 2 === 1 })).filter((p) => p.text);
}
/** The title without markup, for metadata, search and exports. */
export const plainTitle = (title: string) => titleParts(title).map((p) => p.text).join('');
