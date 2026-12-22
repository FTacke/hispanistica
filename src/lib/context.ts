/**
 * Bibliographic context of a work where no full citation is shown (home page): publisher or issuing institution for
 * books, journal for articles and reviews, volume for chapters, repository for research data. Nothing is invented:
 * without the metadata there is no context. Titles of journals and volumes are set in italics.
 */
export function bibContext(w: { type: string; container: string | null; publisher: string | null; doi: string | null }): { text: string; italic: boolean } | null {
  if ((w.type === 'monograph' || w.type === 'edited') && w.publisher) return { text: w.publisher, italic: false };
  if (w.type === 'dataset') {
    const repository = w.publisher ?? (w.doi?.startsWith('10.5281/') ? 'Zenodo' : null);
    return repository ? { text: repository, italic: false } : null;
  }
  return w.container ? { text: w.container, italic: true } : null;
}
