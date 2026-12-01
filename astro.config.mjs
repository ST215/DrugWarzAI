// Astro builds the website around the game: home, history, blog.
// The game itself is plain TypeScript compiled by tsc into public/js and
// served as-is (see src/pages/game). No framework touches the game.
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://drugwarz.st215.workers.dev',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  // host: true so phones on the same Wi-Fi can open the dev server
  server: { port: 8080, host: true },
  devToolbar: { enabled: false },
  integrations: [
    mdx(),
    sitemap({
      // The /en/ copies duplicate the root pages
      filter: (page) => !/\/en\//.test(page),
    }),
  ],
  markdown: {
    shikiConfig: { theme: 'github-dark-dimmed' },
  },
});
