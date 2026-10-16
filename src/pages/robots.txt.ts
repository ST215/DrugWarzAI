import type { APIContext } from 'astro';
export function GET(context: APIContext) {
  const site = context.site!.toString().replace(/\/$/, '');
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap-index.xml\n`, { headers: { 'Content-Type': 'text/plain' } });
}
