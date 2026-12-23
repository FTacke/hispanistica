/**
 * Static graphics of the research packages: /research-notes/<package id>/figures/<name>.svg.
 * Only packages of notes that are shown get files. That is why they are not in public/: a release build must not
 * contain anything of a draft.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { getNotes } from '../../../lib/notes';
import { packageGraphics } from '../../../lib/research-packages';

export const getStaticPaths: GetStaticPaths = async () => {
  const ids = new Set((await getNotes()).map((n) => n.data.package).filter((x): x is string => Boolean(x)));
  return [...ids].flatMap((note) => packageGraphics(note).map(({ file, svg }) => ({ params: { note, file }, props: { svg } })));
};

export const GET: APIRoute = ({ props }) => new Response(props.svg, { headers: { 'content-type': 'image/svg+xml' } });
