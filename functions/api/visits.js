// GET /api/visits — the homepage visit counters, served from our own domain.
//
// Why a function instead of calling GoatCounter from the browser:
// - Content blockers block goatcounter.com, so many visitors saw no counter.
// - GoatCounter's public counter is cached for an hour or more. If a
//   GOATCOUNTER_TOKEN secret is set (GoatCounter → Settings → API, read
//   access is enough), we read the live total from the API instead.
//
// A second number comes from Cloudflare Web Analytics when a CF_ANALYTICS_TOKEN
// secret is set (a Cloudflare API token with Account → Account Analytics → Read).
// Cloudflare only has data from the day its beacon went in, so it starts lower.
const SITE = 'https://drugwarz.goatcounter.com';
const CF_ACCOUNT = '1ad5362b60e93688abafac843ca44c6d';
const CF_HOST = 'drugwarz.st215.workers.dev';
const CF_SINCE = Date.parse('2026-10-16T00:00:00Z'); // Web Analytics beacon added
const DAY = 86400000;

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

async function goatCounter(env) {
  if (env.GOATCOUNTER_TOKEN) {
    const n = await liveTotal(env.GOATCOUNTER_TOKEN).catch(() => null);
    if (n != null) return { count: n, source: 'live' };
  }
  return { count: await publicTotal().catch(() => null), source: 'public' };
}

// Visits on the production host since the beacon went in, asked for in
// 30-day windows (Web Analytics keeps about six months). The site has had two
// beacons (our snippet and the one Pages injects); each reports the same
// visits to its own site tag, so we take the largest site rather than the sum.
async function cloudflareTotal(token, siteTag) {
  const now = Date.now();
  const windows = [];
  for (let end = now; end > CF_SINCE && end > now - 180 * DAY; end -= 30 * DAY) {
    windows.push([Math.max(CF_SINCE, end - 30 * DAY, now - 180 * DAY), end]);
  }
  const iso = t => new Date(t).toISOString();
  const parts = windows.map(([from, to], i) => {
    const filter = [`requestHost: "${CF_HOST}"`, `datetime_geq: "${iso(from)}"`, `datetime_lt: "${iso(to)}"`];
    if (siteTag) filter.push(`siteTag: "${siteTag}"`);
    return `w${i}: rumPageloadEventsAdaptiveGroups(limit: 10, filter: { ${filter.join(', ')} }) { sum { visits } dimensions { siteTag } }`;
  });
  const query = `{ viewer { accounts(filter: { accountTag: "${CF_ACCOUNT}" }) { ${parts.join(' ')} } } }`;
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const account = data?.data?.viewer?.accounts?.[0];
  if (!account || data.errors?.length) return null;
  const bySite = {};
  for (const rows of Object.values(account)) {
    for (const row of rows || []) {
      const tag = row.dimensions?.siteTag || '?';
      bySite[tag] = (bySite[tag] || 0) + (row.sum?.visits || 0);
    }
  }
  return Math.max(0, ...Object.values(bySite));
}

// Each isolate keeps the last answer for a minute so busy days don't hammer
// either analytics API.
let memo = null;

export async function onRequestGet({ env }) {
  if (!memo || Date.now() - memo.at > 60000) {
    const [goat, cloudflare] = await Promise.all([
      goatCounter(env),
      env.CF_ANALYTICS_TOKEN ? cloudflareTotal(env.CF_ANALYTICS_TOKEN, env.CF_SITE_TAG).catch(() => null) : null,
    ]);
    memo = { at: Date.now(), body: { count: goat.count, source: goat.source, cloudflare } };
  }
  const { body } = memo;
  if (body.count == null) memo = null; // don't hold on to a failure
  return new Response(JSON.stringify(body), {
    status: body.count == null && body.cloudflare == null ? 502 : 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60',
    },
  });
}
