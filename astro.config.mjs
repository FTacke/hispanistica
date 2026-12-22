import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://hispanistica.com',
  base: '/',
  // Routing: every URL of the previous site still exists (see docs/architecture.md). Aliases only:
  redirects: {
    '/projects/corapan-pilot': '/projects/corapan/',
    // short address printed in the Games.Hispanistica web app
    '/games': '/projects/games/',
    // the former Approach page is part of the Research page
    '/approach': '/research/'
  },
  // Pages that carry noindex stay out of the sitemap (the privacy page is a draft awaiting legal review).
  integrations: [sitemap({ filter: (page) => !page.endsWith('/datenschutz/') })],
  build: {
    assets: 'assets'
  },
  // Whitespace handling of Astro 4-6. The newer default ('jsx') drops spaces between inline elements.
  compressHTML: true,
  markdown: {
    shikiConfig: {
      theme: 'github-light'
    }
  }
});
