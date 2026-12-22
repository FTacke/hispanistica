/** Talks of the site: data/editorial/talks.json is the only list; the Talks page and the home page read it from here. */
import doc from '../../data/editorial/talks.json';
import { listed, type Talk } from '../lib/talks';

export const talks: Talk[] = listed(doc.talks as Talk[]);
export const talkHref = (t: Talk) => `/talks/#talk-${t.id}`;
