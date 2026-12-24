import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { existsSync } from 'node:fs';
import { appendFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { privacyReviewed } from './src/data/privacy.ts';
import { readNotes } from './scripts/orcid/site-refs.mjs';

const hasNotes = (await readNotes('.')).some((n) => n.data && !n.data.draft && !n.data.illustrative);

// The licence notices of the third-party code in the scripts sent to the browser are written by Vite itself, from the
// packages whose files it bundles (fonts: public/fonts/LICENSE.txt). vega-embed ships two of its dependencies copied
// into its own file, which Vite cannot see; their notices are added from the installed packages.
const NOTICES = 'third-party-licenses.txt';
const copiedNotices = () => ({
  name: 'copied-third-party-notices',
  async writeBundle({ dir }) {
    const file = join(dir, NOTICES);
    if (!existsSync(file)) return;
    for (const [name, licenceFile] of [['fast-json-patch', 'LICENSE.txt'], ['semver', 'LICENSE']]) {
      const { license } = JSON.parse(await readFile(`node_modules/${name}/package.json`, 'utf8'));
      await appendFile(file, `\n## ${name} - copied into vega-embed (${license})\n\n${await readFile(`node_modules/${name}/${licenceFile}`, 'utf8')}`);
    }
  }
});

export default defineConfig({
  site: 'https://hispanistica.com',
  base: '/',
  // Routing: every URL of the previous site still exists (see docs/architecture.md). Aliases only:
  redirects: {
    '/projects/corapan-pilot': '/projects/corapan/',
    // short address printed in the Games.Hispanistica web app
    '/games': '/projects/games/',
    // the former Approach page is part of the Research page
    '/approach': '/research/',
    // addresses of earlier versions of the site
    '/about': '/',
    '/es': '/',
    '/es/about': '/',
    '/es/impressum': '/impressum/',
    '/corapan': '/projects/corapan/',
    '/es/corapan': '/projects/corapan/',
    '/projects/co-ra-pan': '/projects/corapan/',
    '/marele': '/projects/marele/',
    '/es/marele': '/projects/marele/',
    '/projects/mar-ele': '/projects/marele/',
    '/projects/pro-mat': '/projects/promat/',
    '/toolkit': '/projects/linguistik/',
    '/spanisch-toolkit': '/projects/linguistik/',
    '/es/spanisch-toolkit': '/projects/linguistik/',
    '/projects/school': '/projects/linguistik/'
  },
  // Pages that carry noindex stay out of the sitemap (the privacy page until it is released, the empty notes index).
  integrations: [mdx(), sitemap({ filter: (page) => (privacyReviewed || !page.endsWith('/datenschutz/')) && (hasNotes || !page.endsWith('/notes/')) })],
  build: {
    assets: 'assets'
  },
  // Files are named by content hash only: a module of a draft note is compiled too, and its file name must not
  // announce an unpublished note.
  vite: {
    plugins: [copiedNotices()],
    build: { license: { fileName: NOTICES } },
    environments: Object.fromEntries(['client', 'ssr', 'prerender'].map((name) => [name, { build: { rollupOptions: { output: { assetFileNames: 'assets/[hash][extname]' } } } }]))
  },
  // Whitespace handling of Astro 4-6. The newer default ('jsx') drops spaces between inline elements.
  compressHTML: true,
  markdown: {
    shikiConfig: {
      theme: 'github-light'
    }
  }
});
