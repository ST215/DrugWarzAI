// Worker entry: /api/visits runs the visit counter (formerly a Pages Function in
// functions/api/visits.js); every other path is served from the built site.
import { onRequestGet } from '../functions/api/visits.js';

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/visits' && request.method === 'GET') {
      return onRequestGet({ request, env, ctx });
    }
    return env.ASSETS.fetch(request);
  },
};
