/**
 * One rule for the "New" mark of the publication list and the "Updates" block of the home page: ten calendar months
 * from publication. A window runs from `from` (inclusive) to `until` (exclusive), both ISO days (YYYY-MM-DD).
 *
 * The build computes the windows; the browser only compares them with today's date (components/RecencyScript.astro),
 * so marks start and expire without a new deployment. Pure functions, tested in tests/recency.test.mjs.
 */
export const RECENT_MONTHS = 10;

export interface DateParts { year: number; month?: number; day?: number }
export interface Window { from: string; until: string }

/** Today's date in Europe/Berlin as YYYY-MM-DD (the browser script does the same). */
export const berlinDay = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Editorial date override "YYYY-MM" or "YYYY-MM-DD"; anything else (also a bare year) is null. */
export function parseDate(value: string | undefined): DateParts | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value ?? '');
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]), day = m[3] ? Number(m[3]) : undefined;
  if (month < 1 || month > 12 || (day !== undefined && (day < 1 || day > daysIn(year, month)))) return null;
  return { year, month, ...(day ? { day } : {}) };
}

/**
 * The window of a publication date. Without a month there is no window: a bare year never makes a work "new".
 * With a month but no day the window starts on the first of that month.
 */
export function recencyWindow({ year, month, day }: DateParts): Window | null {
  if (!month) return null;
  const start = day ?? 1;
  const index = month - 1 + RECENT_MONTHS;
  const endYear = year + Math.floor(index / 12), endMonth = (index % 12) + 1;
  return {
    from: `${year}-${pad(month)}-${pad(start)}`,
    until: `${endYear}-${pad(endMonth)}-${pad(Math.min(start, daysIn(endYear, endMonth)))}`
  };
}

/** Current on `today`: published (not in the future) and not yet expired. */
export const isCurrent = (w: Window | null, today: string) => w !== null && w.from <= today && today < w.until;

/** Reviews, research data and introductions do not enter "Updates" by themselves. */
export const isSecondary = (type: string, title: string) =>
  type === 'review' || type === 'dataset' || /^(einleitung|introducción|introduction|presentación|vorwort|preface)\b/i.test(title);

export interface Candidate {
  id: string;
  title: string;
  window: Window | null;
  /** left out unless named in the priority list */
  secondary?: boolean;
  /** ahead of the other entries, behind the priority list (featured notes) */
  featured?: boolean;
}

/**
 * Candidates for "Updates" in display order: the priority list first (in its order), then featured entries, then the
 * newest. Entries that are excluded, undated or already expired on `today` are dropped. Future ones stay: the browser
 * shows them once their date has come, and applies the limit of entries at that moment.
 */
export function recentCandidates<T extends Candidate>(
  items: T[], today: string, { priority = [], exclude = [] }: { priority?: string[]; exclude?: string[] } = {}
): (T & { window: Window })[] {
  const rank = (x: T) => (priority.includes(x.id) ? priority.indexOf(x.id) : priority.length);
  return items
    .filter((x): x is T & { window: Window } => x.window !== null && today < x.window.until)
    .filter((x) => !exclude.includes(x.id) && (!x.secondary || priority.includes(x.id)))
    .sort((a, b) =>
      rank(a) - rank(b) || Number(b.featured ?? false) - Number(a.featured ?? false) ||
      b.window.from.localeCompare(a.window.from) || a.title.localeCompare(b.title, 'de'));
}
