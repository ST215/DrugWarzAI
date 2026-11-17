// ============================================
// DRUG WARZ - Game translations
// ============================================
// The game UI is written in English. For /de/, /es/, /pt/ and /fr/ this module
// watches the page and swaps known interface strings for machine-generated
// translations: exact strings from a dictionary, plus patterns for strings
// with numbers or names in them. Story events, the street flavor text and
// engine messages stay in English for now.

import DE from './i18n-de.ts';
import ES from './i18n-es.ts';
import PT from './i18n-pt.ts';
import FR from './i18n-fr.ts';

export type Lang = 'en' | 'de' | 'es' | 'pt' | 'fr';

export interface Locale {
  /** English UI string → translation */
  exact: Record<string, string>;
  /** Pattern id (see PATTERNS) → replacement using $1, $2… */
  patterns: Partial<Record<PatternId, string>>;
  /** Shown on the title screen */
  note: string;
}

/** Strings with numbers or names inside. Captures are carried into the translation. */
const PATTERNS = {
  held: /^([\d,]+) held$/,
  pure: /^(\d+)% pure$/,
  skip: /^Skip (\d+) more — take the safe option$/,
  you: /^You: (.+)$/,
  overnight: /^Overnight · Day (\d+) · (.+)$/,
  day: /^Day (\d+)$/,
  messages: /^(\d+) messages$/,
  run: /^Run (\d+)%$/,
  bribe: /^Bribe (\$.+)$/,
  fightAt: /^Fight · (.+)$/,
  dmgAim: /^(\d+) dmg · (\d+)% aim$/,
  feedNew: /^Feed · (\d+) new$/,
  loanDays: /^(\d+)d$/,
  loanLate: /^(\d+)d late$/,
  dueIn: /^Due in (\d+) days? \(day (\d+)\)$/,
  daysLate: /^(\d+) days? late$/,
  strike: /^· strike (\d)\/3$/,
  upTo: /^Up to (\S+) · ([\d.]+)%\/day · (\d+) days$/,
  perDay: /^([\d.]+)%\/day$/,
  buyTime: /^Buy time \(\+(.+)\)$/,
  payAmount: /^Pay (\$[\d.,]+[KMBT]?)$/,
  hire: /^Hire (\$[\d.,]+[KMBT]?)$/,
  takesCall: /^Takes your call at (.+) net worth$/,
  ifLate: /^If you're late: (.+)$/,
  expand: /^Expand (\$[\d.,]+[KMBT]?)$/,
  tribute: /^Pay tribute (\$[\d.,]+[KMBT]?)$/,
  buyOut: /^Buy them out (\$[\d.,]+[KMBT]?)$/,
  peace: /^Make peace (\$[\d.,]+[KMBT]?)$/,
  plugCities: /^(\d+)\/(\d+) plug cities · (.+)\/day$/,
  collect: /^Collect (\$.+)$/,
  yourCrew: /^Your Crew \((\d+)\)$/,
  travelCost: /^Travel: (.+)$/,
  seenDay: /^seen day (\d+)$/,
  holdingLine: /^Holding ([\d,]+) · Space ([\d,]+) · Cash (.+)$/,
  sellAll: /^Sell All \((.+)\)$/,
  capacity: /^Capacity: (.+)$/,
  tradeConfirm: /^(Buy|Sell) ([\d,]+)$/,
  sellsAt: /^(\d+)% · sells at ([\d.]+)x$/,
  departing: /^Departing (.+)…$/,
  approaching: /^Approaching (.+)…$/,
  arrived: /^Arrived in (.+)$/,
  stackKicker: /^(Street|Danger|Plugs|Crew|Money|Lender|Heat|Turf|Lab|Milestone|Market|News|Trade|Travel|Prologue) · (.+)$/,
  arcKicker: /^(.+) · Chapter (\d+) of (\d+)$/,
  arcEnd: /^(.+) — the end$/,
  storyCount: /^(\d+) of (\d+) storylines found · (\d+) finished$/,
  chapters: /^(\d+) chapters$/,
  chapterOf: /^Chapter (\d+) of (\d+)$/,
  sortHeader: /^(Drug|Price|Trend|Holding) ([▲▼])$/,
  daysRemaining: /^(\d+) days? remaining$/,
  ownedCount: /^\((\d+) owned\)$/,
  usedToday: /^(\d+)\/3 used today$/,
  unpaid: /^Unpaid (\d+) days? — they're getting restless$/,
  trust: /^Trust (\d+)\/100$/,
  cashOnHand: /^Cash on hand: (\$[\d,]+)$/,
  cashOnHandIncome: /^Cash on hand: (\$[\d,]+) \| Property income: (\$[\d,]+)\/day$/,
  interest: /^Interest: 1\.5%\/day on the first \$100K, 0\.5% to \$1M, 0\.1% above$/,
  interestEarning: /^Interest: 1\.5%\/day on the first \$100K, 0\.5% to \$1M, 0\.1% above · earning (\$[\d,]+)\/day$/,
  specialty: /^Specialty (.+) · ally for (\d+)%\+ off bulk$/,
  secStats: /^\+(\d+) damage\/round · soaks (\d+)% · (.+)\/day$/,
  crewStats: /^Sells (\d+)%\/day · Loyalty (\d+)% · Bust (\d+)%\/day · (.+)\/day$/,
  propsIn: /^🏠 Properties in (.+)$/,
  armor: /^🦺 Armor: (\d+)$/,
  region: /^(\S+) (United States|Latin America|Europe|Middle East & Asia|West Africa)$/u,
} as const;

export type PatternId = keyof typeof PATTERNS;

const LOCALES: Record<Exclude<Lang, 'en'>, Locale> = { de: DE, es: ES, pt: PT, fr: FR };

function detectLang(): Lang {
  const m = window.location.pathname.match(/^\/(en|de|es|pt|fr)\//);
  if (m) return m[1] as Lang;
  const html = document.documentElement.lang;
  return (['de', 'es', 'pt', 'fr'].includes(html) ? html : 'en') as Lang;
}

let lang: Lang = 'en';
let locale: Locale | null = null;

export function getLang(): Lang { return lang; }

/** Translate one UI string (returns it unchanged if unknown) */
export function t(text: string): string {
  if (!locale) return text;
  const key = text.trim();
  if (!key) return text;
  const exact = locale.exact[key];
  if (exact !== undefined) return text.replace(key, exact);
  for (const id of Object.keys(PATTERNS) as PatternId[]) {
    const tpl = locale.patterns[id];
    if (!tpl) continue;
    const m = key.match(PATTERNS[id]);
    if (!m) continue;
    // Translate captured words that are themselves UI strings (e.g. "Street" in a kicker)
    const out = tpl.replace(/\$(\d)/g, (_, n) => {
      const part = m[Number(n)] ?? '';
      return locale!.exact[part] ?? part;
    });
    return text.replace(key, out);
  }
  return text;
}

/** One line under the title explaining the translation */
export function translationNote(): string {
  return locale?.note ?? '';
}

const ATTRS = ['title', 'placeholder', 'aria-label'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'CANVAS', 'svg', 'SVG']);

function translateNode(node: Node): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const v = node.nodeValue || '';
    if (/[A-Za-z]/.test(v)) {
      const next = t(v);
      if (next !== v) node.nodeValue = next;
    }
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  if (SKIP.has(el.tagName)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) { const next = t(v); if (next !== v) el.setAttribute(a, next); }
  }
  for (const child of Array.from(el.childNodes)) translateNode(child);
}

/** Start translating the page (no-op for English) */
export function initI18n(): void {
  lang = detectLang();
  if (lang === 'en') return;
  locale = LOCALES[lang];
  translateNode(document.body);
  new MutationObserver(mutations => {
    for (const m of mutations) {
      if (m.type === 'characterData') translateNode(m.target);
      else m.addedNodes.forEach(n => translateNode(n));
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
