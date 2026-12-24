/** Talks of the site: data/editorial/talks.json is the only list; every page that shows talks reads it from here. */
import doc from '../../data/editorial/talks.json';
import { listed, type Talk } from '../lib/talks';

export const talks: Talk[] = listed(doc.talks as Talk[]);
export const talkHref = (t: Talk) => `/talks/#talk-${t.id}`;
export const talksByTopic = (topics: string[]) => talks.filter((t) => topics.some((id) => t.topics.includes(id)));
export const talksByProject = (slug: string) => talks.filter((t) => t.projects?.includes(slug));
