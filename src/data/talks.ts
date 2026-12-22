/** Talks of the site: data/editorial/talks.json is the only list; every page that shows talks reads it from here. */
import doc from '../../data/editorial/talks.json';
import { listed, type Talk } from '../lib/talks';

export const talks: Talk[] = listed(doc.talks as Talk[]);
export const talkHref = (t: Talk) => `/talks/#talk-${t.id}`;
export const talksByTopic = (topics: string[]) => talks.filter((t) => topics.some((id) => t.topics.includes(id)));
export const talksByProject = (slug: string) => talks.filter((t) => t.projects?.includes(slug));
/** URL of the Talks page with a filter applied, same meaning as pubsUrl() for publications. */
export function talksUrl(f: { topic?: string[]; project?: string }): string {
  const q = new URLSearchParams();
  if (f.topic?.length) q.set('topic', f.topic.join(','));
  if (f.project) q.set('project', f.project);
  const s = q.toString().replace(/%2C/g, ',');
  return `/talks/${s ? '?' + s : ''}`;
}
