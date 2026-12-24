import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * Research notes and short project updates share one collection, so nothing is maintained twice:
 * a project page lists its updates/notes from the same files that feed the Research Notes index.
 * `draft` and `illustrative` entries are only built in development (and, drafts only, in `--mode drafts`), never in a
 * release build.
 */
const notes = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/notes' }),
  // strict: a misspelled field name stops the build instead of being ignored
  schema: z.strictObject({
    title: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    kind: z.enum(['note', 'update']).default('note'),
    /** one or two sentences for lists and the project pages */
    summary: z.string(),
    /** italic standfirst under the title (notes only) */
    dek: z.string().optional(),
    /** project slugs, see src/data/site.ts */
    projects: z.array(z.string()).default([]),
    /** theme ids, see data/editorial/themes.json */
    themes: z.array(z.string()).default([]),
    /** research package of the note's figures: a folder in src/data/research-notes (docs/research-notes.md) */
    package: z.string().optional(),
    /** may appear in the "Updates" block of the home page (published entries only) */
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
    /** made-up example data: layout demonstration only, never published */
    illustrative: z.boolean().default(false)
  })
});

export const collections = { notes };
