// GET /api/visits — the homepage visit counter, served from our own domain.
//
// Why a function instead of calling GoatCounter from the browser:
// - Content blockers block goatcounter.com, so many visitors saw no counter.
// - GoatCounter's public counter is cached for an hour or more. If a
//   GOATCOUNTER_TOKEN secret is set (GoatCounter → Settings → API, read
//   access is enough), we read the live total from the API instead.
const SITE = 'https://drugwarz.goatcounter.com';

async function liveTotal(token) {
  const res = await fetch(`${SITE}/api/v0/stats/total?start=2020-01-01T00:00:00Z`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const n = Number(data.total ?? data.total_count);
  return Number.isFinite(n) ? n : null;
}

async function publicTotal() {
  const res = await fetch(`${SITE}/counter/TOTAL.json`);
  if (!res.ok) return null;
  const data = await res.json();
  const n = Number(String(data.count ?? '').replace(/[^0-9]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function onRequestGet({ env }) {
  let count = null;
  let source = 'public';
  try {
    if (env.GOATCOUNTER_TOKEN) {
      count = await liveTotal(env.GOATCOUNTER_TOKEN);
      if (count != null) source = 'live';
    }
    if (count == null) count = await publicTotal();
  } catch {
    count = null;
  }
  return new Response(JSON.stringify({ count, source }), {
    status: count == null ? 502 : 200,
    headers: {
      'Content-Type': 'application/json',
      // Cheap to call, but no need to hit GoatCounter on every page view
      'Cache-Control': 'public, max-age=60',
    },
  });
}
