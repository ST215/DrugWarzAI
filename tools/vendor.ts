// Copy browser libraries out of node_modules into public/vendor.
// Cloudflare Pages uploads skip node_modules, so the game can't load them from there.
import { mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files: Record<string, string> = {
  'node_modules/animejs/dist/bundles/anime.esm.min.js': 'public/vendor/anime.esm.min.js',
};
for (const [from, to] of Object.entries(files)) {
  mkdirSync(dirname(join(root, to)), { recursive: true });
  copyFileSync(join(root, from), join(root, to));
}
