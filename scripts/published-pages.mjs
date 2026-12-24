/**
 * Published addresses that every build must contain; scripts/check-dist.mjs stops a release without one of them.
 * Add a new page or note here. A page that moves gets a redirect instead (astro.config.mjs).
 */
export const REQUIRED = [
  '/', '/impressum/', '/datenschutz/', '/research/', '/talks/', '/teaching/', '/publications/',
  '/projects/corapan/', '/projects/marele/', '/projects/promat/', '/projects/linguistik/',
  '/projects/games/', '/projects/', '/projects/dfg-pluricentricity/', '/projects/mares/',
  '/projects/corapan-research/', '/projects/copre-pan/', '/projects/panhispanic-media-corpora/',
  '/notes/', '/notes/the-new-corapan-2026-release/'
];
