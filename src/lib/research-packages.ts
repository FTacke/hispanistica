/**
 * The publication packages of Research Notes, as imported by scripts/research-notes/import.mjs into
 * src/data/research-notes/<id>/. Read at build time only; a file reaches the built site only through a page or the
 * asset route (pages/research-notes/), and only for a note that is shown.
 */
export interface Fact { id: string; value: string; label: string; group?: string }
export interface FigureEntry {
  id: string;
  type: string;
  static: { default: { light: string; dark: string; width: number; height: number } };
}
export interface Manifest { id: string; public_base: string; figures: FigureEntry[] }

const manifests = import.meta.glob<Manifest>('/src/data/research-notes/*/note.json', { eager: true, import: 'default' });
const factFiles = import.meta.glob<{ facts: Fact[] }>('/src/data/research-notes/*/facts.json', { eager: true, import: 'default' });
const documents = import.meta.glob<any>('/src/data/research-notes/*/figures/*.figure.json', { eager: true, import: 'default' });
const graphics = import.meta.glob<string>('/src/data/research-notes/*/figures/*.svg', { eager: true, query: '?raw', import: 'default' });

const folder = (id: string) => `/src/data/research-notes/${id}`;

export function packageManifest(id: string): Manifest {
  const m = manifests[`${folder(id)}/note.json`];
  if (!m) throw new Error(`No research package "${id}" in src/data/research-notes (npm run note:import).`);
  return m;
}
export const packageFacts = (id: string): Fact[] => {
  const f = factFiles[`${folder(id)}/facts.json`];
  if (!f) throw new Error(`No facts.json of the research package "${id}".`);
  return f.facts;
};
export const figureDocument = (id: string, figure: string) => documents[`${folder(id)}/figures/${figure}.figure.json`];

/** The static graphics of a package, by the path below its public base. */
export function packageGraphics(id: string): { file: string; svg: string }[] {
  return packageManifest(id).figures.flatMap((f) =>
    [f.static.default.light, f.static.default.dark].map((file) => ({ file, svg: graphics[`${folder(id)}/${file}`] })));
}
