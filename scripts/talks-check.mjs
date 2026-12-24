/** Schema check of data/editorial/talks.json (used by check-data.mjs). Pure function. */
const TYPES = ['keynote', 'plenary-talk', 'invited-talk', 'conference-talk', 'workshop-talk', 'lecture', 'talk'];
const FIELDS = ['id', 'title', 'date', 'dateEnd', 'type', 'status', 'event', 'section', 'institution', 'location', 'mode', 'coSpeakers', 'recurrence', 'topics', 'projects', 'links']; // as in src/lib/talks.ts
const STATUS = ['held', 'scheduled', 'cancelled'];
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const berlinDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function checkTalks(talks, themes, today = berlinDay(), projects = null) {
  const errors = [], warnings = [];
  const ids = new Set(), seen = new Set();
  for (const t of talks) {
    const at = `talks: ${t.id ?? '(no id)'}`;
    if (!/^[a-z0-9-]+$/.test(t.id ?? '')) errors.push(`${at}: id must be lower case letters, digits and hyphens`);
    if (ids.has(t.id)) errors.push(`${at}: duplicate id`);
    ids.add(t.id);
    for (const f of Object.keys(t)) if (!FIELDS.includes(f)) errors.push(`${at}: unknown field "${f}"`);
    for (const f of ['title', 'event']) if (typeof t[f] !== 'string' || !t[f]) errors.push(`${at}: no ${f}`);
    const title = String(t.title ?? '');
    if (/\*/.test(title.replace(/\*[^*\s](?:[^*]*[^*\s])?\*/g, ''))) errors.push(`${at}: unbalanced *italics* in the title`);
    if (/<[a-z/]|\]\(|`/i.test(title)) errors.push(`${at}: the title allows *italics* only, no other markup`);
    const key = `${title.replace(/\*/g, '').toLowerCase()}|${t.date}`;
    if (seen.has(key)) errors.push(`${at}: same title and date as another talk`);
    seen.add(key);
    if (!isDay(t.date)) errors.push(`${at}: "date" must be YYYY-MM-DD`);
    if (t.dateEnd !== undefined && (!isDay(t.dateEnd) || t.dateEnd < t.date)) errors.push(`${at}: "dateEnd" must be a day from "date" on`);
    if (!TYPES.includes(t.type)) errors.push(`${at}: unknown type "${t.type}"`);
    if (!STATUS.includes(t.status)) errors.push(`${at}: status must be one of ${STATUS.join(', ')}`);
    if (!Array.isArray(t.topics)) errors.push(`${at}: "topics" is not a list`);
    else for (const x of t.topics) if (!themes.has(x)) errors.push(`${at}: unknown topic "${x}"`);
    if (t.projects !== undefined && !Array.isArray(t.projects)) errors.push(`${at}: "projects" is not a list`);
    else if (projects) for (const x of t.projects ?? []) if (!projects.has(x)) errors.push(`${at}: unknown project "${x}"`);
    if (t.coSpeakers !== undefined && !Array.isArray(t.coSpeakers)) errors.push(`${at}: "coSpeakers" is not a list`);
    if (t.recurrence && !(t.recurrence.untilYear >= Number(String(t.date).slice(0, 4)))) errors.push(`${at}: "recurrence.untilYear" lies before the first date`);
    for (const [kind, href] of Object.entries(t.links ?? {})) {
      if (!['slides', 'video', 'website'].includes(kind)) errors.push(`${at}: unknown link "${kind}"`);
      else if (!/^(https:\/\/|\/)/.test(href)) errors.push(`${at}: link "${kind}" must be an https address or a site path`);
    }
    if (t.status === 'scheduled' && (t.dateEnd ?? t.date) < today) warnings.push(`${at}: announced date has passed; set status to held or cancelled`);
  }
  return { errors, warnings };
}
