/**
 * Reviews of the owner's books (data/editorial/book-reviews.json): order and link labels. Pure functions.
 * `doi` is the DOI of the review itself, `issueDoi` that of the whole issue; the two are never mixed up.
 */
export type UrlType = 'article' | 'record' | 'issue' | 'volume';

export interface BookReview {
  /** "Family, Given" */
  author: string;
  year: number;
  journal: string;
  volume: string;
  issue?: string;
  pages: string;
  doi?: string;
  issueDoi?: string;
  url?: string;
  urlType?: UrlType;
  /** a further full text of the review */
  pdf?: string;
}

/** A link to a whole issue or volume says so. */
const URL_LABELS: Record<UrlType, string> = { article: 'Read review', record: 'Read review', issue: 'Journal issue', volume: 'Journal volume' };

export function reviewLinks(r: BookReview): { label: string; href: string }[] {
  const links: { label: string; href: string }[] = [];
  if (r.doi) links.push({ label: 'DOI', href: `https://doi.org/${r.doi}` });
  else if (r.issueDoi) links.push({ label: URL_LABELS.issue, href: `https://doi.org/${r.issueDoi}` });
  else if (r.url) links.push({ label: URL_LABELS[r.urlType ?? 'article'], href: r.url });
  if (r.pdf) links.push({ label: 'PDF', href: r.pdf });
  return links;
}

/** Oldest first; within a year by family name. */
export const sortReviews = (reviews: BookReview[]) => [...reviews].sort((a, b) => a.year - b.year || a.author.localeCompare(b.author, 'de'));
