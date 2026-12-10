// @ts-check
import { defineConfig } from 'astro/config';

// Static output only. `base` is intentionally NOT set: the site is served from the
// root of https://kwetuwords.com (custom domain on GitHub Pages).
export default defineConfig({
  site: 'https://kwetuwords.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
