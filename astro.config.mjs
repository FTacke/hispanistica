import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://hispanistica.com',
  base: '/',
  // Routing: every URL of the previous site still exists (see docs/content-guide.md, "URLs"). Aliases only:
  redirects: {
    '/projects/corapan-pilot': '/projects/corapan/'
  },
  build: {
    assets: 'assets'
  },
  markdown: {
    shikiConfig: {
      theme: 'github-light'
    }
  }
});
