// ============================================
// DRUG WARZ - UI Renderer
// ============================================

import { DRUGS, LOCATIONS, WEAPONS, PROPERTIES, CITY_ITEMS, TEAMMATE_TYPES, NPC_DEALERS, LOAN_SHARK, TECH_STACK, HELP_SECTIONS, PRECURSORS, RECIPES, LAB_UPGRADES, TERRITORY_LEVELS, PLUG_BUYOUT_TRUST, LENDERS, SECURITY_TIERS, PACE_CONFIG } from './data.ts';
import { icon } from './icons.ts';
import { ARCS, storyRecap } from './arcs.ts';
import { cityThumb } from './scenes.ts';
import { translationNote } from './i18n.ts';
import type { IconName } from './icons.ts';
import {
  getInventoryCount,
  getInventorySpace,
  getInventoryValue,
  getNetWorth,
  getDrugById,
  getOwnedProperties,
  getDailyPropertyIncome,
  getAvgCost,
  getPriceChange,
  getSessionHighLow,
  getMaxLoan,
  getLoanInterestRate,
  hasLabAt,
  getLabLevel,
  getPrecursorCount,
  getPriceSignal,
  getStockPurity,
  purityMultiplier,
  getTerritoryDiscount,
  getTerritoryLevel,
  getTerritoryIncome,
  getPlugTrust,
  getBulkDiscount,
  getBuyoutCost,
  getPeaceCost,
  getFlightRisk,
  getFleeChance,
  getBribeCost,
  getBankInterest,
  getLoanSharkThresholds,
  getWealthPressure,
  getWealthEventChance,
  calculateScore,
  isKingpin,
  getAvailableLenders,
  getLenderMaxLoan,
  getLenderRate,
  getCurrentLender,
  getLoanDaysLeft,
  isLenderHostile,
  getSecurity,
  estimateWinChance,
  getDepositFee,
  getStoryPerks,
} from './game.ts';
import type { NightReport } from './game.ts';
import type { GameState, EncounterType, GameEvent, HighScoreEntry, NetWorthEntry, FeedKind, FeedTone, ChoiceOutcome, Pace } from './types.ts';

// ---- Helpers ----
function $(sel: string, parent: Document | HTMLElement = document): HTMLElement | null { return parent.querySelector(sel); }
function money(n: number): string { return '$' + Math.round(n).toLocaleString(); }
function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
}

/** Feed/event category → icon */
export const KIND_ICON: Record<FeedKind, IconName> = {
  trade: 'trade', travel: 'travel', street: 'street', combat: 'combat', plug: 'plugs', crew: 'crew', money: 'money',
  lender: 'lender', heat: 'heat', territory: 'territory', cook: 'cook', milestone: 'milestone', market: 'market', news: 'news',
};

const KIND_LABEL: Record<FeedKind, string> = {
  trade: 'Trade', travel: 'Travel', street: 'Street', combat: 'Danger', plug: 'Plugs', crew: 'Crew', money: 'Money',
  lender: 'Lender', heat: 'Heat', territory: 'Turf', cook: 'Lab', milestone: 'Milestone', market: 'Market', news: 'News',
};

/** Older engine events don't carry a kind; infer one from their type */
const TYPE_KIND: Record<string, FeedKind> = {
  price: 'market', windfall: 'money', loss: 'street', heat: 'heat', encounter: 'street', government_strike: 'heat',
  wealth_event: 'money', milestone: 'milestone', loan_shark: 'lender', lender: 'lender', lender_collect: 'lender',
  teammate: 'crew', cook: 'cook', turf_war: 'territory', consignment_warning: 'plug', consignment_default: 'plug',
  consignment_intercept: 'heat', city_stay: 'street', interactive: 'street', combat: 'combat', security: 'money',
};

export function eventKind(e: GameEvent): FeedKind {
  return e.kind || TYPE_KIND[e.type] || 'news';
}

function eventTone(e: GameEvent): FeedTone {
  if (e.type === 'milestone' || e.type === 'windfall') return 'good';
  if (['government_strike', 'consignment_default', 'consignment_intercept', 'loss', 'wealth_event'].includes(e.type)) return 'bad';
  if (/BUSTED|FLED|DISASTER|SEIZED|QUIT|LOST|WRITE-OFF/i.test(e.title)) return 'bad';
  if (['loan_shark', 'lender', 'lender_collect', 'heat', 'turf_war', 'consignment_warning'].includes(e.type)) return 'warn';
  return 'info';
}

function chipsHtml(chips?: string[]): string {
  if (!chips || chips.length === 0) return '';
  return `<div class="chips">${chips.map(c => {
    const neg = c.startsWith('-') || /^debt \+|^\+\d+ heat/.test(c);
    const pos = c.startsWith('+') && !/heat$/.test(c) || /^bank \+|^-\d+ heat|^debt -/.test(c);
    return `<span class="chip ${pos ? 'pos' : neg ? 'neg' : ''}">${escapeHtml(c)}</span>`;
  }).join('')}</div>`;
}

// Market sort state
let _marketSortKey: 'name' | 'price' | 'range' | 'purity' = 'name';
let _marketSortDir: 'asc' | 'desc' = 'asc';

// AbortController to prevent event listener stacking on re-renders
let _listenerAC: AbortController | null = null;
function freshSignal(): AbortSignal {
  if (_listenerAC) _listenerAC.abort();
  _listenerAC = new AbortController();
  return _listenerAC.signal;
}

function sparklineSVG(dataPoints: number[]): string {
  if (!dataPoints || dataPoints.length < 2) return '';
  const w = 60, h = 22;
  const max = Math.max(...dataPoints);
  const min = Math.min(...dataPoints);
  const range = max - min || 1;
  const pts = dataPoints.map((v, i) => {
    const x = (i / (dataPoints.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 2) - 1;
    return `${x},${y}`;
  });
  return `<span class="sparkline"><svg viewBox="0 0 ${w} ${h}"><path d="M${pts.join('L')}"/></svg></span>`;
}

// ---- Title Screen ----
export function renderTitleScreen(container: HTMLElement, handlers: { hasSave: boolean; onNewGame: () => void; onContinue: () => void; onHighScores: () => void; onHelp: () => void }): void {
  container.innerHTML = `
    <div class="title-sign">
      <h1 class="game-title" aria-label="Drug Warz"><span>DRUG</span> <span class="warz">WARZ</span></h1>
      <p class="title-subtitle">Buy Low. Sell High. Survive.</p>
    </div>
    <div class="title-buttons">
      <button class="btn btn-primary btn-full" id="btn-new-game">New Game</button>
      <button class="btn btn-full" id="btn-continue" style="display:none">Continue</button>
      <button class="btn btn-full" id="btn-high-scores">High Scores</button>
      <button class="btn btn-full" id="btn-help-title">How to Play</button>
      <p class="title-tagline">A classic reimagined for the modern browser. No frameworks. Pure code.</p>
      ${translationNote() ? `<p class="title-tagline title-note">${translationNote()}</p>` : ''}
    </div>
  `;
  $('#btn-new-game', container)!.addEventListener('click', handlers.onNewGame);
  $('#btn-high-scores', container)!.addEventListener('click', handlers.onHighScores);
  $('#btn-help-title', container)!.addEventListener('click', handlers.onHelp);
  if (handlers.hasSave) {
    const btn = $('#btn-continue', container)!;
    btn.style.display = '';
    btn.addEventListener('click', handlers.onContinue);
  }
}

// ---- Mode Select ----
export function renderModeScreen(container: HTMLElement, handlers: { onSelectMode: (mode: string, pace: Pace) => void; onBack: () => void }): void {
  let pace: Pace = 'street';
  try { pace = (localStorage.getItem('drugwarz_pace') as Pace) || 'street'; } catch { /* private mode */ }
  if (!PACE_CONFIG[pace]) pace = 'street';
  container.innerHTML = `
    <h2 class="mode-heading">Choose Your Hustle</h2>
    <div class="pace-picker" role="radiogroup" aria-label="Action level">
      <div class="pace-label">1 · How much action?</div>
      <div class="pace-options">
        ${(Object.keys(PACE_CONFIG) as Pace[]).map(p => `
          <button class="pace-option ${p === pace ? 'active' : ''}" role="radio" aria-checked="${p === pace}" data-pace="${p}">
            <span class="pace-name">${PACE_CONFIG[p].label}</span>
            <span class="pace-blurb">${PACE_CONFIG[p].blurb}</span>
          </button>`).join('')}
      </div>
    </div>
    <div class="pace-label mode-step">2 · Pick a mode to start</div>
    <div class="mode-cards">
      <button class="mode-card" id="mode-classic">
        <div class="mode-icon">&#9200;</div>
        <div class="mode-title">Classic</div>
        <div class="mode-desc">30 days to make your fortune. Pay off Vinnie, stack cash, and get out alive.</div>
      </button>
      <button class="mode-card" id="mode-endless">
        <div class="mode-icon">&#9854;</div>
        <div class="mode-title">Endless</div>
        <div class="mode-desc">No time limit. Take over every city, borrow from people richer than you, chase a billion.</div>
      </button>
    </div>
    <button class="btn" id="btn-back-title">Back</button>
  `;
  container.querySelectorAll<HTMLElement>('[data-pace]').forEach(btn => btn.addEventListener('click', () => {
    pace = btn.dataset.pace as Pace;
    try { localStorage.setItem('drugwarz_pace', pace); } catch { /* private mode */ }
    container.querySelectorAll<HTMLElement>('[data-pace]').forEach(b => {
      const on = b.dataset.pace === pace;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', String(on));
    });
  }));
  $('#mode-classic', container)!.addEventListener('click', () => handlers.onSelectMode('classic', pace));
  $('#mode-endless', container)!.addEventListener('click', () => handlers.onSelectMode('endless', pace));
  $('#btn-back-title', container)!.addEventListener('click', handlers.onBack);
}

// ---- HUD ----
/** Compact money for tight spaces: $950, $12.4K, $3.2M, $1.05B */
export function moneyShort(n: number): string {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  // Round first, then pick the unit, so $999,999 reads $1.00M (not $1000.0K)
  const units: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [size, unit] of units) {
    const digits = unit === 'K' ? 1 : a >= size * 10 ? 1 : 2;
    const rounded = Number((a / size).toFixed(digits));
    if (unit === 'K' ? a >= 1e4 : rounded >= 1) {
      if (rounded >= 1000 && unit !== 'T') continue;
      return `${sign}$${rounded.toFixed(rounded >= 10 ? 1 : digits)}${unit}`;
    }
  }
  return `${sign}$${Math.round(a).toLocaleString()}`;
}

export function renderHUD(hudEl: HTMLElement, state: GameState): void {
  const healthPct = (state.health / state.maxHealth) * 100;
  const healthClass = healthPct < 25 ? 'danger' : healthPct < 50 ? 'warning' : '';
  const heatClass = state.heat >= 70 ? 'critical' : '';
  const dayLabel = state.mode === 'classic' ? `${state.day}/${state.maxDays}` : `${state.day}`;
  const daysLeft = state.mode === 'classic' ? state.maxDays - state.day : Infinity;
  const territories = Object.keys(state.territories || {}).length;
  const unread = unreadCount(state);

  hudEl.innerHTML = `
    <div class="hud">
      <div class="hud-row">
        <div class="hud-stat"><span class="hud-label">Cash</span><span class="hud-value cash" id="hud-cash">${moneyShort(state.cash)}</span></div>
        <div class="hud-stat"><span class="hud-label">Bank</span><span class="hud-value bank">${moneyShort(state.bank)}</span></div>
        <div class="hud-stat"><span class="hud-label">Debt</span><span class="hud-value ${state.debt > 0 ? 'debt' : 'paid'}">${state.debt > 0 ? moneyShort(state.debt) : 'PAID'}</span></div>
        <div class="hud-stat"><span class="hud-label">Net Worth</span><span class="hud-value">${moneyShort(getNetWorth(state))}</span></div>
      </div>
      <div class="hud-row hud-status">
        <div class="hud-chip location" title="Location">📍 ${state.location.name}${territories > 0 && state.territories[state.location.id] ? ' 🏴' : ''}</div>
        <div class="hud-chip ${daysLeft <= 3 ? 'urgent' : ''}" title="Day">📅 ${dayLabel}</div>
        <div class="hud-meter" title="Health">
          <span class="hud-meter-label">❤️ <span class="health">${state.health}</span></span>
          <div class="health-bar-container"><div class="health-bar ${healthClass}" style="width:${healthPct}%"></div></div>
        </div>
        <div class="hud-meter" title="Federal heat">
          <span class="hud-meter-label">🔥 <span class="heat">${state.heat}</span></span>
          <div class="heat-bar-container"><div class="heat-bar ${heatClass}" style="width:${state.heat}%"></div></div>
        </div>
        ${loanChip(state)}
        <button class="hud-feed" id="hud-feed" aria-label="Open the feed${unread > 0 ? ` (${unread} new)` : ''}" title="Feed">
          ${icon('phone')}${unread > 0 ? `<span class="hud-feed-badge">${unread > 99 ? '99+' : unread}</span>` : ''}
        </button>
      </div>
    </div>
  `;
}

/** Unread feed entries since you last opened it */
export function unreadCount(state: GameState): number {
  return Math.max(0, (state.eventsLog?.length || 0) - (state.feedSeen ?? 0));
}

function loanChip(state: GameState): string {
  const lender = getCurrentLender(state);
  const days = getLoanDaysLeft(state);
  if (!lender || days == null) return '';
  const hunted = isLenderHostile(state, lender.id);
  const label = hunted ? 'HUNTED' : days < 0 ? `${-days}d late` : days === 0 ? 'due today' : `${days}d`;
  const cls = hunted || days < 0 ? 'late' : days <= 2 ? 'soon' : '';
  return `<button class="hud-loan ${cls}" data-goto-tab="finance" title="${lender.name}: ${moneyShort(state.debt)} owed">${lender.emoji} ${label}</button>`;
}

// ---- Game Nav ----
export const GAME_TABS: readonly { id: string; label: string; icon: IconName }[] = [
  { id: 'market', label: 'Market', icon: 'market' },
  { id: 'inventory', label: 'Stash', icon: 'stash' },
  { id: 'travel', label: 'Travel', icon: 'travel' },
  { id: 'plugs', label: 'Plugs', icon: 'plugs' },
  { id: 'team', label: 'Crew', icon: 'crew' },
  { id: 'shop', label: 'Shop', icon: 'shop' },
  { id: 'finance', label: 'Bank', icon: 'bank' },
  { id: 'story', label: 'Story', icon: 'story' },
  { id: 'stats', label: 'Stats', icon: 'stats' },
];

export function renderGameNav(navEl: HTMLElement, activeTab: string, handlers: { onTabChange: (tab: string) => void }, badges: Record<string, boolean> = {}): void {
  navEl.innerHTML = '';
  const homeLink = document.createElement('a');
  homeLink.href = '/';
  homeLink.className = 'nav-home-link';
  homeLink.textContent = 'DRUG WARZ';
  navEl.appendChild(homeLink);
  for (const tab of GAME_TABS) {
    const btn = document.createElement('button');
    btn.className = `nav-btn ${tab.id === activeTab ? 'active' : ''}`;
    btn.dataset.tab = tab.id;
    btn.setAttribute('aria-label', tab.label);
    btn.innerHTML = `<span class="nav-icon" aria-hidden="true">${icon(tab.icon)}</span><span class="nav-label">${tab.label}</span>${badges[tab.id] ? '<span class="nav-badge"></span>' : ''}`;
    btn.addEventListener('click', () => handlers.onTabChange(tab.id));
    navEl.appendChild(btn);
  }
}

// ---- Market ----
/** Cheap/pricey chip vs the drug's world average */
function priceSignalChip(drugId: string, price: number): string {
  const z = getPriceSignal(drugId, price);
  if (z <= -1) return '<span class="deal-chip cheap" title="Well below the world average">CHEAP</span>';
  if (z <= -0.5) return '<span class="deal-chip low" title="Below the world average">LOW</span>';
  if (z >= 1) return '<span class="deal-chip pricey" title="Well above the world average">PRICEY</span>';
  if (z >= 0.5) return '<span class="deal-chip high" title="Above the world average">HIGH</span>';
  return '';
}

function purityColor(purity: number): string {
  return purity >= 70 ? 'var(--green)' : purity >= 50 ? 'var(--yellow)' : 'var(--red)';
}

/** Max you can buy right now, after territory discount */
export function getMaxBuy(state: GameState, drugId: string): number {
  const price = state.prices[drugId] || 0;
  if (price <= 0) return 0;
  const unit = price * getTerritoryDiscount(state, state.location.id);
  return Math.max(0, Math.min(getInventorySpace(state), Math.floor(state.cash / unit)));
}

export function renderMarket(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const signal = freshSignal();
  // Latest feed line; tap to open the full feed
  const latest = (state.eventsLog || []).slice(-1)[0];
  const logHtml = latest
    ? `<button class="feed-peek tone-${latest.tone || 'info'}" data-open-feed>${icon(KIND_ICON[latest.kind || 'news'])}<span class="feed-peek-text">${escapeHtml(latest.event)}</span><span class="feed-peek-more">Feed${unreadCount(state) > 0 ? ` · ${unreadCount(state)} new` : ''}</span></button>`
    : '';

  const sortedDrugs = [...DRUGS].sort((a, b) => {
    let cmp = 0;
    switch (_marketSortKey) {
      case 'price': cmp = (state.prices[a.id] || 0) - (state.prices[b.id] || 0); break;
      case 'range': cmp = getPriceSignal(a.id, state.prices[a.id]) - getPriceSignal(b.id, state.prices[b.id]); break;
      case 'purity': cmp = (state.purity?.[a.id] || 0) - (state.purity?.[b.id] || 0); break;
      default: cmp = a.name.localeCompare(b.name);
    }
    return _marketSortDir === 'desc' ? -cmp : cmp;
  });
  // What you're holding floats to the top
  sortedDrugs.sort((a, b) => Number((state.inventory[b.id] || 0) > 0) - Number((state.inventory[a.id] || 0) > 0));

  let rows = '';
  for (const drug of sortedDrugs) {
    const price = state.prices[drug.id];
    const owned = state.inventory[drug.id] || 0;
    const history = state.priceHistory?.[drug.id] || [];
    const { change, pct } = getPriceChange(state, drug.id);
    const purity = state.purity?.[drug.id];
    const maxBuy = getMaxBuy(state, drug.id);

    let priceClass = 'price-stable', arrow = '';
    if (history.length > 0) {
      if (change > 0) { priceClass = 'price-up'; arrow = '▲'; }
      else if (change < 0) { priceClass = 'price-down'; arrow = '▼'; }
    }
    const changeHtml = history.length > 0 && change !== 0
      ? `<span class="bloomberg-change ${change >= 0 ? 'change-up' : 'change-down'}" title="vs. your last visit">${arrow} ${Math.abs(pct).toFixed(0)}%</span>`
      : '<span class="bloomberg-change change-new" title="No earlier price here">new</span>';

    let positionHtml = '<span class="pos-empty">—</span>';
    if (owned > 0) {
      const avgCost = getAvgCost(state, drug.id);
      const sellValue = price * owned * purityMultiplier(getStockPurity(state, drug.id));
      const pnl = sellValue - avgCost * owned;
      const pnlPct = avgCost > 0 ? (pnl / (avgCost * owned)) * 100 : 0;
      positionHtml = `
        <div class="bloomberg-position">
          <span class="pos-qty">${owned} held <span class="pos-purity" style="color:${purityColor(getStockPurity(state, drug.id))}">${getStockPurity(state, drug.id)}%</span></span>
          ${avgCost > 0 ? `<span class="pos-pnl ${pnl >= 0 ? 'pnl-profit' : 'pnl-loss'}">${pnl >= 0 ? '+' : ''}${moneyShort(pnl)} (${pnl >= 0 ? '+' : ''}${pnlPct.toFixed(0)}%)</span>` : ''}
        </div>`;
    }

    rows += `
      <tr class="${drug.category === 'extreme' ? 'drug-extreme' : ''}${owned > 0 ? ' held' : ''}" data-drug="${drug.id}">
        <td class="col-drug">
          <div class="drug-name">
            <span class="drug-emoji">${drug.emoji}</span>
            <div class="drug-label">
              <span>${drug.name} ${priceSignalChip(drug.id, price)}</span>
              <span class="drug-category">${drug.category}${purity ? ` · <span class="drug-purity" style="color:${purityColor(purity)}" title="Street purity here">${purity}% pure</span>` : ''}</span>
            </div>
          </div>
        </td>
        <td class="col-price">
          <div class="bloomberg-price-cell">
            <span class="price ${priceClass}">${money(price)}</span>
            ${changeHtml}
          </div>
        </td>
        <td class="col-trend">${sparklineSVG([...history, price])}</td>
        <td class="col-position">${positionHtml}</td>
        <td class="col-trade">
          <div class="drug-actions">
            <button class="btn btn-small btn-success" data-action="buy" data-drug="${drug.id}" ${maxBuy <= 0 ? 'disabled' : ''}>Buy</button>
            <button class="btn btn-small btn-danger" data-action="sell" data-drug="${drug.id}" ${owned <= 0 ? 'disabled' : ''}>Sell</button>
          </div>
        </td>
      </tr>`;
  }

  const discount = getTerritoryDiscount(state, state.location.id);
  const territoryBadge = discount < 1 ? `<span class="territory-badge">🏴 Your turf: -${Math.round((1 - discount) * 100)}% buys</span>` : '';
  const sortLabel = (key: typeof _marketSortKey, label: string) =>
    `<th class="sortable${_marketSortKey === key ? ' sorted' : ''}" data-sort="${key}">${label}${_marketSortKey === key ? (_marketSortDir === 'asc' ? ' ▲' : ' ▼') : ''}</th>`;

  const turf = getTerritoryLevel(state, state.location.id);
  container.innerHTML = `
    <div class="city-banner" style="--city:${state.location.color}">
      <canvas data-city="${state.location.id}" data-heat="${state.heat}" aria-hidden="true"></canvas>
      <div class="city-banner-text">
        <div class="city-name">${state.location.name}</div>
        <div class="city-sub">${state.location.description}</div>
      </div>
      <div class="city-banner-tags">
        ${turf ? `<span class="city-tag yours">🏴 ${turf.name}</span>` : ''}
        ${state.heat >= 85 ? '<span class="city-tag hot" title="Heat is very high: raids and strikes are likely">Wanted</span>' : state.heat >= 55 ? '<span class="city-tag warm" title="Heat is climbing">Sirens</span>' : ''}
      </div>
    </div>
    ${logHtml}
    <div class="market-bar">
      <div class="inventory-stats">
        🎒 ${getInventoryCount(state)}/${state.inventorySize} · ${moneyShort(getInventoryValue(state))} ${territoryBadge}
      </div>
      <div class="market-bar-actions">
        <button class="btn btn-small" id="btn-stay-night" title="Stay in ${state.location.name} overnight: lay low (extra heat cooling), prices drift.">🌙 Lay low</button>
      </div>
    </div>
    <div class="market-table-wrapper">
    <table class="market-table bloomberg">
      <thead><tr>
        ${sortLabel('name', 'Drug')}
        ${sortLabel('price', 'Price')}
        ${sortLabel('range', 'Trend')}
        <th>Holding</th>
        <th></th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
    </div>
    <p class="market-hint">Tap a drug to trade. <span class="deal-chip cheap">CHEAP</span>/<span class="deal-chip pricey">PRICEY</span> compare with the world average. Prices remember where they were — a cheap market tends to stay cheap for a few days.</p>
  `;

  container.querySelector('#btn-stay-night')!.addEventListener('click', () => handlers.onStayNight?.(), { signal });

  container.querySelectorAll<HTMLElement>('[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort as typeof _marketSortKey;
      if (_marketSortKey === key) _marketSortDir = _marketSortDir === 'asc' ? 'desc' : 'asc';
      else { _marketSortKey = key; _marketSortDir = key === 'name' ? 'asc' : 'desc'; }
      renderMarket(container, state, handlers);
    }, { signal });
  });

  container.querySelector('.market-table tbody')!.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const btn = target.closest('[data-action]') as HTMLElement | null;
    const row = target.closest('tr[data-drug]') as HTMLElement | null;
    if (!row) return;
    const drugId = row.dataset.drug!;
    if (btn) {
      if ((btn as HTMLButtonElement).disabled) return;
      handlers.onOpenTrade?.(drugId, btn.dataset.action);
      return;
    }
    // Tapping the row opens the sheet on whichever side makes sense
    const side = (state.inventory[drugId] || 0) > 0 ? 'sell' : 'buy';
    if (side === 'buy' && getMaxBuy(state, drugId) <= 0) return;
    handlers.onOpenTrade?.(drugId, side);
  }, { signal });
}

// ---- Trade Sheet ----
/** Bottom-sheet trade ticket: slider, presets, live preview, one big confirm */
export function renderTradeSheet(modal: HTMLElement, state: GameState, drugId: string, initialSide: 'buy' | 'sell', handlers: { onConfirm: (side: 'buy' | 'sell', qty: number) => void; onClose: () => void }): void {
  const drug = getDrugById(drugId)!;
  const price = state.prices[drugId];
  const owned = state.inventory[drugId] || 0;
  const maxBuy = getMaxBuy(state, drugId);
  const discount = getTerritoryDiscount(state, state.location.id);
  let side: 'buy' | 'sell' = initialSide === 'sell' && owned > 0 ? 'sell' : maxBuy > 0 ? 'buy' : 'sell';
  let qty = 0;
  const maxFor = () => (side === 'buy' ? maxBuy : owned);

  const previewHtml = (): string => {
    const avgCost = getAvgCost(state, drugId);
    if (side === 'buy') {
      const total = Math.round(price * qty * discount);
      const curQty = state.costBasis?.[drugId]?.totalQty || 0;
      const curCost = state.costBasis?.[drugId]?.totalCost || 0;
      const newAvg = qty > 0 ? Math.round((curCost + total) / (curQty + qty)) : 0;
      const purity = state.purity?.[drugId] ?? 50;
      return `
        <div class="ts-line"><span>Cost</span><b>${money(total)}</b></div>
        ${discount < 1 ? `<div class="ts-line"><span>Turf discount</span><b class="pnl-profit">-${Math.round((1 - discount) * 100)}%</b></div>` : ''}
        <div class="ts-line"><span>Street purity</span><b style="color:${purityColor(purity)}">${purity}% · sells at ${purityMultiplier(purity).toFixed(2)}x</b></div>
        ${qty > 0 && owned > 0 ? `<div class="ts-line"><span>New avg cost</span><b>${money(newAvg)}</b></div>` : ''}
        <div class="ts-line"><span>Cash after</span><b>${money(state.cash - total)}</b></div>`;
    }
    const purity = getStockPurity(state, drugId);
    const total = Math.round(price * qty * purityMultiplier(purity));
    const pnl = total - Math.round(avgCost * qty);
    return `
      <div class="ts-line"><span>You get</span><b>${money(total)}</b></div>
      <div class="ts-line"><span>Your purity</span><b style="color:${purityColor(purity)}">${purity}% · ${purityMultiplier(purity).toFixed(2)}x</b></div>
      ${avgCost > 0 && qty > 0 ? `<div class="ts-line"><span>Profit</span><b class="${pnl >= 0 ? 'pnl-profit' : 'pnl-loss'}">${pnl >= 0 ? '+' : ''}${money(pnl)}</b></div>` : ''}`;
  };

  /** Update numbers without rebuilding the inputs (keeps slider drags and typing smooth) */
  const refresh = (source?: HTMLElement) => {
    qty = Math.max(0, Math.min(maxFor(), Math.floor(qty) || 0));
    const input = modal.querySelector('#ts-qty') as HTMLInputElement;
    const slider = modal.querySelector('#ts-slider') as HTMLInputElement;
    if (input && input !== source) input.value = String(qty);
    if (slider && slider !== source) slider.value = String(qty);
    modal.querySelector('#ts-preview')!.innerHTML = previewHtml();
    const confirm = modal.querySelector('#ts-confirm') as HTMLButtonElement;
    confirm.disabled = qty <= 0;
    confirm.textContent = `${side === 'buy' ? 'Buy' : 'Sell'} ${qty.toLocaleString()}`;
  };

  const draw = () => {
    const max = maxFor();
    const presets: [string, number][] = side === 'buy'
      ? [['1', 1], ['¼', Math.floor(max / 4)], ['½', Math.floor(max / 2)], ['Max', max]]
      : [['1', 1], ['½', Math.floor(max / 2)], ['All', max]];
    modal.className = 'event-modal trade-sheet';
    modal.innerHTML = `
      <div class="ts-header">
        <div class="ts-drug">${drug.emoji} <b>${drug.name}</b> ${priceSignalChip(drugId, price)}</div>
        <div class="ts-price">${money(price)}</div>
      </div>
      <div class="ts-sub">Holding ${owned} · Space ${getInventorySpace(state)} · Cash ${money(state.cash)}</div>
      <div class="ts-tabs" role="tablist">
        <button class="ts-tab ${side === 'buy' ? 'active buy' : ''}" data-side="buy" role="tab" ${maxBuy <= 0 ? 'disabled' : ''}>Buy</button>
        <button class="ts-tab ${side === 'sell' ? 'active sell' : ''}" data-side="sell" role="tab" ${owned <= 0 ? 'disabled' : ''}>Sell</button>
      </div>
      <div class="ts-qty">
        <button class="btn qty-btn" data-step="-1" aria-label="Less">−</button>
        <input type="number" inputmode="numeric" class="qty-input ts-input" id="ts-qty" min="0" max="${max}" aria-label="Quantity">
        <button class="btn qty-btn" data-step="1" aria-label="More">+</button>
      </div>
      <input type="range" class="ts-slider" id="ts-slider" min="0" max="${max}" ${max <= 0 ? 'disabled' : ''} aria-label="Quantity slider">
      <div class="ts-presets">${presets.map(([label, v]) => `<button class="btn btn-small btn-preset" data-set="${v}">${label}</button>`).join('')}</div>
      <div class="ts-preview" id="ts-preview"></div>
      <div class="ts-actions">
        <button class="btn" id="ts-cancel">Cancel</button>
        <button class="btn ${side === 'buy' ? 'btn-success' : 'btn-danger'} ts-confirm" id="ts-confirm"></button>
      </div>
    `;
    refresh();
  };

  qty = maxFor();
  draw();

  modal.onclick = (e) => {
    const t = e.target as HTMLElement;
    const tab = t.closest('[data-side]') as HTMLButtonElement | null;
    if (tab) { if (!tab.disabled) { side = tab.dataset.side as 'buy' | 'sell'; qty = maxFor(); draw(); } return; }
    const step = t.closest('[data-step]') as HTMLElement | null;
    if (step) { qty += parseInt(step.dataset.step!); refresh(); return; }
    const set = t.closest('[data-set]') as HTMLElement | null;
    if (set) { qty = parseInt(set.dataset.set!); refresh(); return; }
    if (t.closest('#ts-cancel')) { handlers.onClose(); return; }
    if (t.closest('#ts-confirm') && qty > 0) handlers.onConfirm(side, qty);
  };
  modal.oninput = (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'ts-slider' || t.id === 'ts-qty') { qty = parseInt(t.value) || 0; refresh(t); }
  };
}

// ---- Inventory Tab (Portfolio Analytics) ----
export function renderInventory(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const signal = freshSignal();
  const count = getInventoryCount(state);
  const drugIds = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
  const totalValue = getInventoryValue(state);

  // Calculate total cost basis and P&L
  let totalCostBasis = 0;
  for (const drugId of drugIds) {
    const avgCost = getAvgCost(state, drugId);
    totalCostBasis += avgCost * state.inventory[drugId];
  }
  const totalPnl = totalValue - totalCostBasis;
  const totalPnlPct = totalCostBasis > 0 ? (totalPnl / totalCostBasis) * 100 : 0;

  // Category breakdown
  const categories: Record<string, number> = { low: 0, mid: 0, high: 0, extreme: 0 };
  const categoryColors: Record<string, string> = { low: 'var(--green)', mid: 'var(--yellow)', high: 'var(--orange)', extreme: 'var(--red)' };
  for (const drugId of drugIds) {
    const drug = getDrugById(drugId);
    if (!drug) continue;
    const val = state.inventory[drugId] * (state.prices[drugId] || 0);
    categories[drug.category] = (categories[drug.category] || 0) + val;
  }
  const catTotal = Object.values(categories).reduce((s, v) => s + v, 0) || 1;

  // Category breakdown bar
  let breakdownBar = '';
  let breakdownLegend = '';
  for (const [cat, val] of Object.entries(categories)) {
    if (val <= 0) continue;
    const pct = (val / catTotal) * 100;
    breakdownBar += `<div class="breakdown-segment" style="width:${pct}%;background:${categoryColors[cat]};"></div>`;
    breakdownLegend += `<span class="breakdown-legend-item"><span class="legend-dot" style="background:${categoryColors[cat]}"></span>${cat}: ${money(val)}</span>`;
  }

  // Capacity bar
  const capacityPct = (count / state.inventorySize) * 100;
  const capacityClass = capacityPct > 90 ? 'cap-full' : capacityPct > 70 ? 'cap-high' : '';

  // Weapon/Armor bar
  const armorHtml = state.armor > 0 ? `🦺 Armor: ${state.armor}` : '🦺 No Armor';

  // Inventory cards
  let cardsHtml = '';
  if (drugIds.length === 0) {
    cardsHtml = '<div class="inventory-empty">Your pockets are empty. Hit the market.</div>';
  } else {
    cardsHtml = '<div class="inv-card-grid">';
    for (const drugId of drugIds) {
      const drug = getDrugById(drugId);
      if (!drug) continue;
      const qty = state.inventory[drugId];
      const currentPrice = state.prices[drugId] || 0;
      const avgCost = getAvgCost(state, drugId);
      const marketVal = qty * currentPrice;
      const costVal = avgCost * qty;
      const pnl = marketVal - costVal;
      const pnlPct = costVal > 0 ? (pnl / costVal) * 100 : 0;
      const portfolioPct = totalValue > 0 ? (marketVal / totalValue) * 100 : 0;

      cardsHtml += `
        <div class="inventory-card" style="--card-color:${categoryColors[drug.category]}">
          <div class="inv-card-header">
            <span>${drug.emoji} ${drug.name}</span>
            <span class="drug-category">${drug.category}</span>
          </div>
          <div class="inv-card-data">
            <div class="inv-stat"><span class="inv-stat-label">Qty</span><span class="inv-stat-value">${qty}</span></div>
            <div class="inv-stat"><span class="inv-stat-label">Avg Cost</span><span class="inv-stat-value">${money(Math.round(avgCost))}</span></div>
            <div class="inv-stat"><span class="inv-stat-label">Price</span><span class="inv-stat-value">${money(currentPrice)}</span></div>
            <div class="inv-stat"><span class="inv-stat-label">Mkt Value</span><span class="inv-stat-value">${money(marketVal)}</span></div>
            <div class="inv-stat"><span class="inv-stat-label">P&L</span><span class="inv-stat-value ${pnl >= 0 ? 'pnl-profit' : 'pnl-loss'}">${pnl >= 0 ? '+' : ''}${money(Math.round(pnl))} (${pnl >= 0 ? '+' : ''}${pnlPct.toFixed(1)}%)</span></div>
            <div class="inv-stat"><span class="inv-stat-label">Portfolio</span><span class="inv-stat-value">${portfolioPct.toFixed(1)}%</span></div>
          </div>
          <button class="btn btn-small btn-danger btn-full" data-sellall="${drugId}" style="margin-top:8px;">Sell All (${money(marketVal)})</button>
        </div>`;
    }
    cardsHtml += '</div>';
  }

  container.innerHTML = `
    <div class="portfolio-header">
      <div class="portfolio-summary">
        <div class="portfolio-stat">
          <span class="portfolio-label">Portfolio Value</span>
          <span class="portfolio-value">${money(totalValue)}</span>
        </div>
        <div class="portfolio-stat">
          <span class="portfolio-label">Cost Basis</span>
          <span class="portfolio-value">${money(Math.round(totalCostBasis))}</span>
        </div>
        <div class="portfolio-stat">
          <span class="portfolio-label">Total P&L</span>
          <span class="portfolio-value ${totalPnl >= 0 ? 'pnl-profit' : 'pnl-loss'}">${totalPnl >= 0 ? '+' : ''}${money(Math.round(totalPnl))} (${totalPnl >= 0 ? '+' : ''}${totalPnlPct.toFixed(1)}%)</span>
        </div>
      </div>
      <div class="portfolio-capacity">
        <div class="cap-label">Capacity: ${count}/${state.inventorySize}</div>
        <div class="cap-bar-container"><div class="cap-bar ${capacityClass}" style="width:${capacityPct}%"></div></div>
      </div>
      ${drugIds.length > 0 ? `
        <div class="portfolio-breakdown">
          <div class="breakdown-bar">${breakdownBar}</div>
          <div class="breakdown-legend">${breakdownLegend}</div>
        </div>` : ''}
    </div>
    <div class="inv-equip-bar">
      <span>${state.weapon.emoji} ${state.weapon.name} (DMG: ${state.weapon.damage})</span>
      <span>${armorHtml}</span>
    </div>
    ${cardsHtml}
  `;

  container.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('[data-sellall]') as HTMLElement | null;
    if (!btn) return;
    const drugId = btn.dataset.sellall!;
    const qty = state.inventory[drugId] || 0;
    if (qty > 0) handlers.onSell(drugId, qty);
  }, { signal });
}

// ---- Travel Tab ----

export function renderTravel(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  // Group by region
  const regions = [
    { id: 'usa', label: 'United States', emoji: '🇺🇸' },
    { id: 'latam', label: 'Latin America', emoji: '🌎' },
    { id: 'europe', label: 'Europe', emoji: '🇪🇺' },
    { id: 'asia', label: 'Middle East & Asia', emoji: '🌏' },
    { id: 'africa', label: 'West Africa', emoji: '🌍' },
  ];

  let html = '';
  for (const region of regions) {
    const locs = LOCATIONS.filter(l => l.region === region.id);
    if (locs.length === 0) continue;
    html += `<h3 style="margin:1rem 0 0.5rem;font-size:1rem;">${region.emoji} ${region.label}</h3>`;
    html += '<div class="location-grid">';
    for (const loc of locs) {
      const isCurrent = loc.id === state.location.id;
      let travelCost = loc.travelCost || 0;
      if (state.hasSpeedBoat && loc.region !== 'usa') travelCost = Math.round(travelCost * 0.5);
      const costLabel = travelCost > 0 ? `<div style="margin-top:4px;font-size:0.75rem;color:var(--yellow);">Travel: ${money(travelCost)}</div>` : '';
      const dangerDots = '●'.repeat(Math.min(loc.dangerLevel, 10));
      const emptyDots = '○'.repeat(Math.max(10 - loc.dangerLevel, 0));
      const badges: string[] = [];
      const territory = getTerritoryLevel(state, loc.id);
      if (territory) badges.push(`<span class="loc-badge yours">🏴 ${territory.name}</span>`);
      for (const d of NPC_DEALERS.filter(n => n.location === loc.id)) {
        const st = state.dealers[d.id]?.status;
        if (st === 'allied') badges.push(`<span class="loc-badge ally">🤝 ${d.name}</span>`);
        else if (st === 'hostile') badges.push(`<span class="loc-badge hostile">⚔️ ${d.name}</span>`);
        else if (st === 'neutral') badges.push(`<span class="loc-badge plug">${d.emoji} ${d.name}</span>`);
      }
      const crew = state.teammates.filter(t => t.location === loc.id && t.status !== 'fled').length;
      if (crew > 0) badges.push(`<span class="loc-badge crew">👥 ${crew}</span>`);
      const lastSeen = state.markets?.[loc.id];
      if (lastSeen && !isCurrent) badges.push(`<span class="loc-badge seen">seen day ${lastSeen.day}</span>`);

      html += `
        <div class="location-card ${isCurrent ? 'current' : ''}" data-loc="${loc.id}" style="--card-color:${loc.color};" ${isCurrent ? '' : 'role="button" tabindex="0"'}>
          <div class="location-thumb" style="background-image:url(${cityThumb(loc.id)})"></div>
          <div class="location-name">${loc.name}</div>
          <div class="location-desc">${loc.description}</div>
          <div class="location-danger">Danger: <span class="danger-dots">${dangerDots}</span>${emptyDots}</div>
          ${costLabel}
          ${badges.length ? `<div class="loc-badges">${badges.join('')}</div>` : ''}
        </div>`;
    }
    html += '</div>';
  }

  container.innerHTML = html;

  container.querySelectorAll<HTMLElement>('.location-card:not(.current)').forEach(card => {
    card.addEventListener('click', () => handlers.onTravel(card.dataset.loc));
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handlers.onTravel(card.dataset.loc); } });
  });
}

// ---- Shop Tab (Weapons, Properties, Items) ----
export function renderShop(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const signal = freshSignal();
  // Weapons
  let weaponRows = '';
  for (const w of WEAPONS) {
    if (w.id === 'fists') continue;
    const owned = state.weapon.id === w.id;
    weaponRows += `
      <div class="shop-item">
        <div class="shop-item-info">
          <span style="font-size:1.3rem;">${w.emoji}</span>
          <div>
            <div class="shop-item-name">${w.name} ${owned ? '<span style="color:var(--green);">(Equipped)</span>' : ''}</div>
            <div class="shop-item-desc">${w.description}</div>
            <div class="shop-item-stats">DMG: ${w.damage} | ACC: ${Math.round(w.accuracy * 100)}%</div>
          </div>
        </div>
        <button class="btn btn-small btn-primary" data-buy-weapon="${w.id}" ${owned || w.price > state.cash ? 'disabled' : ''}>${money(w.price)}</button>
      </div>`;
  }

  // Properties
  const ownedHere = state.properties[state.location.id] || [];
  let propRows = '';
  for (const p of PROPERTIES) {
    const owned = ownedHere.includes(p.id);
    propRows += `
      <div class="shop-item">
        <div class="shop-item-info">
          <span style="font-size:1.3rem;">${p.emoji}</span>
          <div>
            <div class="shop-item-name">${p.name} ${owned ? '<span style="color:var(--green);">(Owned here)</span>' : ''}</div>
            <div class="shop-item-desc">${p.description}</div>
            <div class="shop-item-stats">+${p.storageBonus} storage | +${money(p.incomePerDay)}/day</div>
          </div>
        </div>
        <button class="btn btn-small btn-primary" data-buy-property="${p.id}" ${owned || p.price > state.cash ? 'disabled' : ''}>${money(p.price)}</button>
      </div>`;
  }

  // City items — with owned badges, cooldown timers, and purchase limits
  let itemRows = '';
  for (const item of CITY_ITEMS) {
    let badge = '';
    let statusNote = '';
    let itemDisabled = item.price > state.cash;

    if (item.effect === 'bribe_discount') {
      if (state.hasBribeKit) { badge = '<span style="color:var(--green);font-size:0.8rem;font-weight:700;"> OWNED</span>'; itemDisabled = true; }
    } else if (item.effect === 'travel_discount') {
      if (state.hasSpeedBoat) { badge = '<span style="color:var(--green);font-size:0.8rem;font-weight:700;"> OWNED</span>'; itemDisabled = true; }
    } else if (item.effect === 'heat_reduce') {
      const cooldownKey = `lastHeatReduce_${item.id}` as keyof typeof state;
      const lastUse = (state as any)[cooldownKey] as number | undefined;
      if (lastUse != null) {
        const daysLeft = 3 - (state.day - lastUse);
        if (daysLeft > 0) { statusNote = `<div class="shop-item-stats" style="color:var(--orange);">Cooldown: ${daysLeft} day${daysLeft > 1 ? 's' : ''}</div>`; itemDisabled = true; }
      }
      if (state.heatReduceUses > 0) {
        const eff = Math.max(0, Math.round(100 * Math.pow(0.85, state.heatReduceUses)));
        statusNote += `<div class="shop-item-stats" style="color:var(--text-muted);">Effectiveness: ${eff}%</div>`;
      }
    } else if (item.effect === 'heal') {
      const usedToday = (state.lastMedkitDay === state.day) ? (state.medkitsUsedToday || 0) : 0;
      if (usedToday >= 3) { statusNote = `<div class="shop-item-stats" style="color:var(--orange);">Max 3/day reached</div>`; itemDisabled = true; }
      else { statusNote = `<div class="shop-item-stats">${usedToday}/3 used today</div>`; }
    } else if (item.effect === 'armor') {
      statusNote = `<div class="shop-item-stats">Current armor: ${state.armor}/100</div>`;
    }

    itemRows += `
      <div class="shop-item">
        <div class="shop-item-info">
          <span style="font-size:1.3rem;">${item.emoji}</span>
          <div>
            <div class="shop-item-name">${item.name}${badge}</div>
            <div class="shop-item-desc">${item.description}</div>
            ${statusNote}
          </div>
        </div>
        <button class="btn btn-small btn-primary" data-buy-item="${item.id}" ${itemDisabled ? 'disabled' : ''}>${money(item.price)}</button>
      </div>`;
  }

  const propIncome = getDailyPropertyIncome(state);
  const ownedProps = getOwnedProperties(state);

  // Ammo display
  const weapon = state.weapon;
  const hasAmmoWeapon = weapon.ammoCapacity && weapon.ammoCapacity > 0;
  const ammoInfo = hasAmmoWeapon
    ? `| Ammo: ${state.ammo}/${weapon.ammoCapacity}`
    : '';
  const ammoSection = hasAmmoWeapon
    ? `<div class="shop-item" style="border-color:var(--text-secondary);">
        <div class="shop-item-info">
          <span style="font-size:1.3rem;">🎯</span>
          <div>
            <div class="shop-item-name">Reload ${weapon.name}</div>
            <div class="shop-item-desc">Refill to ${weapon.ammoCapacity} rounds.</div>
            <div class="shop-item-stats">Current: ${state.ammo}/${weapon.ammoCapacity}</div>
          </div>
        </div>
        <button class="btn btn-small btn-primary" data-buy-ammo ${state.ammo >= (weapon.ammoCapacity || 0) || (weapon.ammoCost || 0) > state.cash ? 'disabled' : ''}>${money(weapon.ammoCost || 0)}</button>
      </div>`
    : '';

  // Cook Lab section (only if player owns a lab at current location)
  let labSection = '';
  const hasLab = hasLabAt(state, state.location.id);
  if (hasLab) {
    const labLevel = getLabLevel(state, state.location.id);
    const upgrade = LAB_UPGRADES.find(u => u.level === labLevel) || LAB_UPGRADES[0];
    const nextUpgrade = LAB_UPGRADES.find(u => u.level === labLevel + 1);
    const activeJobs = (state.cookJobs || []).filter(j => j.locationId === state.location.id);
    const allJobs = state.cookJobs || [];

    // Active cook jobs
    let jobRows = '';
    for (const job of allJobs) {
      const recipe = RECIPES.find(r => r.id === job.recipeId);
      if (!recipe) continue;
      const loc = LOCATIONS.find(l => l.id === job.locationId);
      const progress = ((job.totalDays - job.daysRemaining) / job.totalDays) * 100;
      const isHere = job.locationId === state.location.id;
      jobRows += `
        <div class="shop-item" style="border-left:3px solid var(--accent);">
          <div class="shop-item-info">
            <span style="font-size:1.3rem;">${recipe.emoji}</span>
            <div style="flex:1;">
              <div class="shop-item-name">${recipe.name}${!isHere ? ` <span style="color:var(--text-muted);font-size:0.8rem;">@ ${loc?.name || job.locationId}</span>` : ''}</div>
              <div class="cook-progress-bar"><div class="cook-progress-fill" style="width:${progress}%;"></div></div>
              <div class="shop-item-stats">${job.daysRemaining} day${job.daysRemaining !== 1 ? 's' : ''} remaining</div>
            </div>
          </div>
        </div>`;
    }

    // Recipe cards
    let recipeRows = '';
    const precursorInv = state.precursorInventory || {};
    for (const recipe of RECIPES) {
      const reqs = recipe.precursors.map(req => {
        const p = PRECURSORS.find(pr => pr.id === req.id);
        const have = precursorInv[req.id] || 0;
        const met = have >= req.qty;
        return `<span style="color:${met ? 'var(--green)' : 'var(--red)'};">${met ? '✓' : '✗'} ${req.qty}x ${p?.name || req.id} (${have})</span>`;
      }).join(' ');
      const allMet = recipe.precursors.every(req => (precursorInv[req.id] || 0) >= req.qty);
      const atCapacity = activeJobs.length >= upgrade.maxConcurrent;
      const cookTime = Math.max(1, recipe.cookDays - upgrade.cookTimeReduction);
      const drug = getDrugById(recipe.outputDrug);
      recipeRows += `
        <div class="shop-item">
          <div class="shop-item-info">
            <span style="font-size:1.3rem;">${recipe.emoji}</span>
            <div>
              <div class="shop-item-name">${recipe.name} → ${drug?.emoji || ''} ${drug?.name || recipe.outputDrug}</div>
              <div class="shop-item-desc">${recipe.description}</div>
              <div class="shop-item-stats">${reqs}</div>
              <div class="shop-item-stats">Yield: ~${recipe.baseYield} | Purity: ${recipe.minPurity}-${recipe.maxPurity}% | ${cookTime} day${cookTime !== 1 ? 's' : ''} | ${recipe.difficulty}</div>
            </div>
          </div>
          <button class="btn btn-small btn-primary" data-start-cook="${recipe.id}" ${!allMet || atCapacity ? 'disabled' : ''}>Cook</button>
        </div>`;
    }

    // Precursor shop
    let precursorRows = '';
    const availablePrecursors = PRECURSORS.filter(p => p.availableAt.includes(state.location.id));
    for (const p of availablePrecursors) {
      const price = state.precursorPrices?.[p.id];
      if (!price) continue;
      const owned = precursorInv[p.id] || 0;
      const space = getInventorySpace(state) - getPrecursorCount(state);
      precursorRows += `
        <div class="shop-item">
          <div class="shop-item-info">
            <span style="font-size:1.3rem;">${p.emoji}</span>
            <div>
              <div class="shop-item-name">${p.name}${owned > 0 ? ` <span style="color:var(--green);font-size:0.8rem;">(${owned} owned)</span>` : ''}</div>
              <div class="shop-item-desc">${p.description}</div>
              <div class="shop-item-stats">Heat: ${'🔥'.repeat(p.heat)}</div>
            </div>
          </div>
          <div style="display:flex;gap:4px;align-items:center;">
            <button class="btn btn-small btn-primary" data-buy-precursor="${p.id}" data-precursor-qty="1" ${price > state.cash || space < 1 ? 'disabled' : ''}>${money(price)}</button>
            <button class="btn btn-small" data-buy-precursor="${p.id}" data-precursor-qty="5" ${price * 5 > state.cash || space < 5 ? 'disabled' : ''}>5x</button>
          </div>
        </div>`;
    }

    const upgradeBtn = nextUpgrade
      ? `<button class="btn btn-small btn-primary" data-upgrade-lab ${nextUpgrade.price > state.cash ? 'disabled' : ''}>Upgrade to ${nextUpgrade.emoji} ${nextUpgrade.name} (${money(nextUpgrade.price)})</button>`
      : '<span style="color:var(--green);font-size:0.8rem;">MAX LEVEL</span>';

    labSection = `
    <div class="shop-section">
      <h3>🧫 Cook Lab — ${upgrade.emoji} ${upgrade.name} (Level ${labLevel})
        <span style="font-size:0.8rem;color:var(--text-secondary);font-weight:400;">Cooks: ${activeJobs.length}/${upgrade.maxConcurrent} | Total cooked: ${state.totalCooks || 0}</span>
      </h3>
      <div style="margin-bottom:var(--space-md);">${upgradeBtn}</div>
      ${allJobs.length > 0 ? `<h4 style="margin:var(--space-md) 0 var(--space-sm);color:var(--text-secondary);">Active Cooks</h4><div class="shop-grid">${jobRows}</div>` : ''}
      <h4 style="margin:var(--space-md) 0 var(--space-sm);color:var(--text-secondary);">Recipes</h4>
      <div class="shop-grid">${recipeRows}</div>
      ${precursorRows ? `<h4 style="margin:var(--space-md) 0 var(--space-sm);color:var(--text-secondary);">Lab Supplies in ${state.location.name}</h4><div class="shop-grid">${precursorRows}</div>` : ''}
    </div>`;
  }

  container.innerHTML = `
    <div class="shop-section">
      <h3>🔫 Weapons <span style="font-size:0.8rem;color:var(--text-secondary);font-weight:400;">Current: ${state.weapon.emoji} ${state.weapon.name} ${ammoInfo}</span></h3>
      ${ammoSection}
      <div class="shop-grid">${weaponRows}</div>
    </div>
    <div class="shop-section">
      <h3>🏠 Properties in ${state.location.name} <span style="font-size:0.8rem;color:var(--text-secondary);font-weight:400;">Income: ${money(propIncome)}/day | Owned: ${ownedProps.length}</span></h3>
      <div class="shop-grid">${propRows}</div>
    </div>
    <div class="shop-section">
      <h3>🛒 Items <span style="font-size:0.8rem;color:var(--text-secondary);font-weight:400;">Armor: ${state.armor}/100</span></h3>
      <div class="shop-grid">${itemRows}</div>
    </div>
    ${labSection}
  `;

  container.addEventListener('click', (e) => {
    const wBtn = (e.target as HTMLElement).closest('[data-buy-weapon]') as HTMLElement | null;
    if (wBtn) return handlers.onBuyWeapon(wBtn.dataset.buyWeapon);
    const aBtn = (e.target as HTMLElement).closest('[data-buy-ammo]') as HTMLElement | null;
    if (aBtn) return handlers.onBuyAmmo();
    const pBtn = (e.target as HTMLElement).closest('[data-buy-property]') as HTMLElement | null;
    if (pBtn) return handlers.onBuyProperty(pBtn.dataset.buyProperty);
    const iBtn = (e.target as HTMLElement).closest('[data-buy-item]') as HTMLElement | null;
    if (iBtn) return handlers.onBuyItem(iBtn.dataset.buyItem);
    // Cook lab handlers
    const cookBtn = (e.target as HTMLElement).closest('[data-start-cook]') as HTMLElement | null;
    if (cookBtn) return handlers.onStartCook(cookBtn.dataset.startCook);
    const precursorBtn = (e.target as HTMLElement).closest('[data-buy-precursor]') as HTMLElement | null;
    if (precursorBtn) return handlers.onBuyPrecursor(precursorBtn.dataset.buyPrecursor, parseInt(precursorBtn.dataset.precursorQty || '1', 10));
    const upgradeBtn = (e.target as HTMLElement).closest('[data-upgrade-lab]') as HTMLElement | null;
    if (upgradeBtn) return handlers.onUpgradeLab();
  }, { signal });
}

// ---- Team Tab (Teammates) ----
export function renderTeammates(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const signal = freshSignal();
  // Hire section
  let hireRows = '';
  for (const pt of TEAMMATE_TYPES) {
    hireRows += `
      <div class="shop-item">
        <div class="shop-item-info">
          <span style="font-size:1.3rem;">${pt.emoji}</span>
          <div>
            <div class="shop-item-name">${pt.name}</div>
            <div class="shop-item-desc">${pt.description}</div>
            <div class="shop-item-stats">Sells ${Math.round(pt.sellSpeed * 100)}%/day · Loyalty ${Math.round(pt.loyalty * 100)}% · Bust ${Math.round(pt.bustChance * 100)}%/day · ${money(pt.dailyPay)}/day</div>
          </div>
        </div>
        <button class="btn btn-small btn-primary" data-hire="${pt.id}" ${pt.hireCost > state.cash ? 'disabled' : ''}>${money(pt.hireCost)}</button>
      </div>`;
  }

  // Active teammates
  let teammateRows = '';
  if (state.teammates.length === 0) {
    teammateRows = '<div class="inventory-empty">No teammates. Hire some muscle.</div>';
  } else {
    for (const tm of state.teammates) {
      const pt = TEAMMATE_TYPES.find(p => p.id === tm.type);
      const drugName = tm.drugId ? (getDrugById(tm.drugId)?.name || tm.drugId) : 'None';
      const statusColors = { idle: 'var(--text-secondary)', working: 'var(--green)', busted: 'var(--red)', fled: 'var(--orange)' };

      const fledInfo = tm.status === 'fled' && tm.huntAvailable
        ? `Stole ${money(tm.stolenEarnings || 0)}. Can be hunted down.`
        : '';
      const tmCity = LOCATIONS.find(l => l.id === tm.location);
      const tmCityName = tmCity?.name || tm.location;
      const isRemote = tm.location !== state.location.id;
      const transitInfo = tm.transitDays ? ` | 📦 In transit (${tm.transitDays}d)` : '';
      const risk = getFlightRisk(tm);
      const riskLabel = risk <= 0 ? '' : risk < 0.03 ? 'low' : risk < 0.08 ? 'medium' : 'high';
      const riskHtml = riskLabel
        ? `<div class="flight-risk ${riskLabel}">💰 ${money(tm.earnings)} uncollected · flight risk ${riskLabel} (${(risk * 100).toFixed(1)}%/day)</div>`
        : '';
      const unpaidHtml = (tm.unpaidDays || 0) > 0 ? `<div class="flight-risk high">Unpaid ${tm.unpaidDays} day${tm.unpaidDays === 1 ? '' : 's'} — they're getting restless</div>` : '';
      const locationBadge = isRemote
        ? `<span style="color:var(--orange);font-size:0.75rem;"> 📍${tmCityName}</span>`
        : `<span style="color:var(--text-muted);font-size:0.75rem;"> 📍${tmCityName}</span>`;
      teammateRows += `
        <div class="shop-item">
          <div class="shop-item-info">
            <span style="font-size:1.3rem;">${pt?.emoji || '👤'}</span>
            <div>
              <div class="shop-item-name">${tm.name} <span style="color:${statusColors[tm.status]};font-size:0.8rem;">[${tm.status}]</span>${locationBadge}</div>
              <div class="shop-item-stats">${tm.status === 'working' ? `Selling: ${drugName} (${tm.drugQty} left)${transitInfo}` : tm.status === 'idle' ? `Waiting for product${transitInfo}` : fledInfo}${tm.tenure ? ` · ${tm.tenure}d on crew` : ''}</div>
              ${riskHtml}${unpaidHtml}
            </div>
          </div>
          <div style="display:flex;gap:4px;">
            ${tm.status === 'idle' ? `<button class="btn btn-small btn-primary" data-assign-teammate="${tm.id}">Assign</button>` : ''}
            ${tm.earnings > 0 ? `<button class="btn btn-small btn-success" data-collect-teammate="${tm.id}">Collect ${money(tm.earnings)}</button>` : ''}
            ${tm.status === 'fled' && tm.huntAvailable ? `<button class="btn btn-small btn-warning" data-hunt-teammate="${tm.id}">Hunt Down</button>` : ''}
          </div>
        </div>`;
    }
  }

  const hasIdleTeammates = state.teammates.some(p => p.status === 'idle');
  const hasInventory = Object.keys(state.inventory).some(id => state.inventory[id] > 0);
  const hasCollectable = state.teammates.some(p => p.earnings > 0);

  container.innerHTML = `
    <p class="tab-intro">Crew sell product while you travel. Their cash sits with them until you collect — the bigger the pile, the more tempting it is to run. Loyalty grows the longer they stay on payroll.</p>
    <div class="shop-section">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:var(--space-md);padding-bottom:var(--space-sm);border-bottom:1px solid var(--border);">
        <h3 style="margin:0;border:0;padding:0;">Your Crew (${state.teammates.length})</h3>
        <div style="display:flex;gap:6px;">
          ${hasCollectable ? `<button class="btn btn-small btn-success" id="btn-collect-all">Collect All</button>` : ''}
          <button class="btn btn-small btn-primary" id="btn-auto-assign" ${!hasIdleTeammates || !hasInventory ? 'disabled' : ''}>Auto-Assign</button>
        </div>
      </div>
      <div class="shop-grid">${teammateRows}</div>
    </div>
    <div class="shop-section">
      <h3>Hire Crew</h3>
      <div class="shop-grid">${hireRows}</div>
    </div>
  `;

  // Assign overlay for teammates
  container.addEventListener('click', (e) => {
    const hireBtn = (e.target as HTMLElement).closest('[data-hire]') as HTMLElement | null;
    if (hireBtn) return handlers.onHireTeammate(hireBtn.dataset.hire);

    const collectBtn = (e.target as HTMLElement).closest('[data-collect-teammate]') as HTMLElement | null;
    if (collectBtn) return handlers.onCollectTeammate(collectBtn.dataset.collectTeammate);

    const assignBtn = (e.target as HTMLElement).closest('[data-assign-teammate]') as HTMLElement | null;
    if (assignBtn) return handlers.onAssignTeammate(assignBtn.dataset.assignTeammate);

    const huntBtn = (e.target as HTMLElement).closest('[data-hunt-teammate]') as HTMLElement | null;
    if (huntBtn && handlers.onHuntTeammate) return handlers.onHuntTeammate(huntBtn.dataset.huntTeammate);

    const collectAllBtn = (e.target as HTMLElement).closest('#btn-collect-all');
    if (collectAllBtn && handlers.onCollectAll) return handlers.onCollectAll();

    const autoBtn = (e.target as HTMLElement).closest('#btn-auto-assign');
    if (autoBtn && handlers.onAutoAssign) return handlers.onAutoAssign();
  }, { signal });
}

// ---- Plugs Tab ----
const STATUS_LABEL: Record<string, string> = { neutral: 'Neutral', allied: 'Allied', hostile: 'At war', defeated: 'Yours' };

function trustMeter(trust: number): string {
  return `
    <div class="trust">
      <div class="trust-bar"><div style="width:${trust}%"></div><span class="trust-mark" style="left:${PLUG_BUYOUT_TRUST}%"></span></div>
      <span class="trust-label">Trust ${trust}/100${trust < PLUG_BUYOUT_TRUST ? ` · buyout at ${PLUG_BUYOUT_TRUST}` : ' · buyout ready'}</span>
    </div>`;
}

export function renderDealers(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const signal = freshSignal();
  const here = state.location.id;

  // ---- Empire summary ----
  const owned = NPC_DEALERS.filter(d => state.territories?.[d.location]);
  const income = getTerritoryIncome(state);
  let empireRows = '';
  for (const d of owned) {
    const loc = LOCATIONS.find(l => l.id === d.location)!;
    const lvl = getTerritoryLevel(state, d.location)!;
    const next = TERRITORY_LEVELS.find(l => l.level === lvl.level + 1);
    empireRows += `
      <div class="empire-row">
        <div class="empire-city"><b>🏴 ${loc.name}</b><span class="empire-level">Lv ${lvl.level} · ${lvl.name}</span></div>
        <div class="empire-stats">${money(lvl.incomePerDay)}/day · -${Math.round((1 - lvl.discount) * 100)}% buys${lvl.heat ? ` · +${lvl.heat} heat/day` : ''}</div>
        ${next
          ? `<button class="btn btn-small btn-primary" data-territory-upgrade="${d.location}" ${next.upgradeCost > state.cash ? 'disabled' : ''} title="${next.name}: ${money(next.incomePerDay)}/day">Expand ${moneyShort(next.upgradeCost)}</button>`
          : '<span class="empire-max">MAX</span>'}
      </div>`;
  }
  const kingpin = isKingpin(state);
  const empireHtml = `
    <div class="empire-card ${kingpin ? 'kingpin' : ''}">
      <div class="empire-head">
        <div><div class="empire-title">${kingpin ? '👑 Kingpin' : 'Your Territory'}</div><div class="empire-sub">${owned.length}/${NPC_DEALERS.length} plug cities · ${money(income)}/day</div></div>
        <div class="empire-progress"><div style="width:${(owned.length / NPC_DEALERS.length) * 100}%"></div></div>
      </div>
      ${empireRows || `<p class="empire-empty">Take a plug's city — buy them out once they trust you, or beat their crew at their HQ — and it pays you every day. Expand it to grow the income.</p>`}
    </div>`;

  // ---- Plug cards ----
  const plugCard = (dealer: typeof NPC_DEALERS[number]): string => {
    const rel = state.dealers[dealer.id] || { status: 'neutral' as const, lastInteraction: 0 };
    const drug = DRUGS.find(d => d.id === dealer.specialDrug);
    const loc = LOCATIONS.find(l => l.id === dealer.location);
    const isHere = dealer.location === here;
    const trust = getPlugTrust(state, dealer.id);
    const deal = state.consignments.find(c => c.dealerId === dealer.id);
    const status = rel.status;
    const actions: string[] = [];

    if (isHere) {
      actions.push(`<button class="btn btn-small" data-dealer-approach="${dealer.id}">Talk</button>`);
      if (status === 'neutral') {
        actions.push(`<button class="btn btn-small btn-primary" data-dealer-tribute="${dealer.id}" ${dealer.tributeCost > state.cash ? 'disabled' : ''}>Pay tribute ${moneyShort(dealer.tributeCost)}</button>`);
        actions.push(`<button class="btn btn-small btn-danger" data-dealer-confront="${dealer.id}">Hit their HQ</button>`);
      }
      if (status === 'allied') {
        actions.push(`<button class="btn btn-small btn-success" data-dealer-bulk="${dealer.id}">Bulk deal</button>`);
        if (!deal) actions.push(`<button class="btn btn-small btn-warning" data-dealer-consign="${dealer.id}">Get fronted</button>`);
        actions.push(`<button class="btn btn-small btn-primary" data-dealer-buyout="${dealer.id}" ${trust < PLUG_BUYOUT_TRUST || getBuyoutCost(dealer) > state.cash || !!deal ? 'disabled' : ''} title="${trust < PLUG_BUYOUT_TRUST ? `Needs ${PLUG_BUYOUT_TRUST} trust` : 'Take the city without a fight'}">Buy them out ${moneyShort(getBuyoutCost(dealer))}</button>`);
        actions.push(`<button class="btn btn-small btn-danger" data-dealer-confront="${dealer.id}" title="Their crew is caught off guard (weaker), but your other allies lose trust">Betray</button>`);
      }
      if (status === 'hostile') {
        actions.push(`<button class="btn btn-small btn-danger" data-dealer-confront="${dealer.id}">Attack their HQ</button>`);
      }
    }
    // Phone calls work from anywhere
    if (status === 'hostile') actions.push(`<button class="btn btn-small btn-warning" data-dealer-peace="${dealer.id}" ${getPeaceCost(dealer) > state.cash ? 'disabled' : ''}>Make peace ${moneyShort(getPeaceCost(dealer))}</button>`);
    if (status === 'allied' && !deal) actions.push(`<button class="btn btn-small" data-dealer-cut="${dealer.id}">Cut ties</button>`);

    let blurb = dealer.personality;
    if (status === 'defeated') blurb = dealer.dialogues.defeated;
    else if (status === 'hostile') blurb = `${dealer.dialogues.hostile} Their crew may jump you in ${loc?.name}.`;

    const terms = status === 'allied'
      ? `Bulk ${drug?.emoji || ''} ${drug?.name} at ${Math.round((1 - getBulkDiscount(state, dealer)) * 100)}% off · 85% pure · quiet sales`
      : status === 'neutral' ? `Specialty ${drug?.emoji || ''} ${drug?.name} · ally for ${Math.round((1 - dealer.bulkDiscount) * 100)}%+ off bulk` : '';

    const dealHtml = deal ? (() => {
      const daysLeft = deal.dueDay - state.day;
      const urgency = daysLeft <= 1 ? 'urgent' : daysLeft <= 2 ? 'soon' : '';
      return `<div class="front-due ${urgency}">Owe ${money(deal.dealerCut)} by day ${deal.dueDay} (${daysLeft > 0 ? `${daysLeft}d left` : 'OVERDUE'})
        <button class="btn btn-small btn-primary" data-dealer-repay="${dealer.id}" ${state.cash < deal.dealerCut ? 'disabled' : ''}>Repay</button></div>`;
    })() : '';

    return `
      <div class="plug-card status-${status} ${isHere ? 'here' : ''}">
        <div class="plug-head">
          <span class="plug-emoji">${dealer.emoji}</span>
          <div class="plug-id">
            <div class="plug-name">${dealer.name}</div>
            <div class="plug-city">📍 ${loc?.name}${isHere ? ' · here' : ''}</div>
          </div>
          <span class="status-pill ${status}">${STATUS_LABEL[status]}</span>
        </div>
        <div class="plug-blurb">${blurb}</div>
        ${terms ? `<div class="plug-terms">${terms}</div>` : ''}
        ${status === 'allied' ? trustMeter(trust) : ''}
        ${dealHtml}
        ${actions.length ? `<div class="plug-actions">${actions.join('')}</div>` : ''}
      </div>`;
  };

  const local = NPC_DEALERS.filter(d => d.location === here && state.dealers[d.id]?.status !== 'defeated');
  const others = NPC_DEALERS.filter(d => d.location !== here && state.dealers[d.id]?.status !== 'defeated')
    .sort((a, b) => ['allied', 'hostile', 'neutral'].indexOf(state.dealers[a.id].status) - ['allied', 'hostile', 'neutral'].indexOf(state.dealers[b.id].status));

  container.innerHTML = `
    ${empireHtml}
    ${local.length ? `<div class="shop-section"><h3>In ${state.location.name}</h3><div class="plug-grid">${local.map(plugCard).join('')}</div></div>` : ''}
    <div class="shop-section">
      <h3>Plugs worldwide</h3>
      <p class="tab-intro">Pay tribute to ally. Allies sell bulk at a discount and front you product; big buys and on-time repayments build trust. At ${PLUG_BUYOUT_TRUST} trust you can buy them out and the city is yours. Or skip the pleasantries and hit their HQ.</p>
      <div class="plug-grid">${others.map(plugCard).join('')}</div>
    </div>
  `;

  container.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const hit = (attr: string) => (t.closest(`[${attr}]`) as HTMLElement | null)?.getAttribute(attr);
    let id: string | null | undefined;
    if ((id = hit('data-dealer-approach'))) return handlers.onDealerInteract?.(id, 'approach');
    if ((id = hit('data-dealer-tribute'))) return handlers.onPayTribute?.(id);
    if ((id = hit('data-dealer-bulk'))) return handlers.onBulkDeal?.(id);
    if ((id = hit('data-dealer-confront'))) return handlers.onDealerInteract?.(id, 'confront');
    if ((id = hit('data-dealer-consign'))) return handlers.onRequestConsignment?.(id);
    if ((id = hit('data-dealer-repay'))) return handlers.onRepayConsignment?.(id);
    if ((id = hit('data-dealer-buyout'))) return handlers.onBuyOut?.(id);
    if ((id = hit('data-dealer-peace'))) return handlers.onMakePeace?.(id);
    if ((id = hit('data-dealer-cut'))) return handlers.onCutTies?.(id);
    if ((id = hit('data-territory-upgrade'))) return handlers.onUpgradeTerritory?.(id);
  }, { signal });
}

// ---- Finance Tab ----
export function renderFinance(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const signal = freshSignal();
  const propIncome = getDailyPropertyIncome(state);
  const nw = getNetWorth(state);
  const lender = getCurrentLender(state);
  const days = getLoanDaysLeft(state);
  const available = getAvailableLenders(state).filter(l => !isLenderHostile(state, l.id));
  const best = available[available.length - 1] || LENDERS[0];
  const sec = getSecurity(state);
  const nextSec = SECURITY_TIERS.find(t => t.level === (state.security || 0) + 1);

  const loanPanel = lender && days != null ? `
    <div class="loan-current ${isLenderHostile(state, lender.id) ? 'hunted' : days < 0 ? 'late' : days <= 2 ? 'soon' : ''}">
      <div class="lender-head">
        <span class="lender-emoji">${lender.emoji}</span>
        <div><div class="lender-name">${lender.name}</div><div class="lender-title">${lender.title}</div></div>
      </div>
      <div class="finance-amount debt">${money(state.debt)}</div>
      <div class="loan-terms">
        <span>${((state.currentInterestRate || lender.rate) * 100).toFixed(1)}%/day</span>
        <span>${isLenderHostile(state, lender.id) ? '<b>They are hunting you</b>' : days < 0 ? `<b>${-days} day${days < -1 ? 's' : ''} late</b> · strike ${state.loan?.strikes || 0}/3` : days === 0 ? '<b>Due today</b>' : `Due in ${days} day${days > 1 ? 's' : ''} (day ${state.loan?.dueDay})`}</span>
      </div>
      <p class="loan-collectors">If you're late: ${lender.collectors}</p>
      <div class="finance-input-group">
        <input type="number" inputmode="numeric" class="finance-input" id="debt-amount" placeholder="Amount" min="1">
        <button class="btn btn-small btn-danger" id="btn-pay-debt">Pay</button>
      </div>
      <div class="btn-row">
        <button class="btn btn-small btn-danger" id="btn-pay-all" ${state.cash <= 0 ? 'disabled' : ''}>Pay ${state.cash >= state.debt ? 'it all' : `${moneyShort(state.cash)}`}</button>
        <button class="btn btn-small" id="btn-extend" ${(state.loan?.extensions || 0) >= 2 ? 'disabled' : ''} title="10% of the debt as a fee">Buy time (+${moneyShort(Math.round(state.debt * 0.1))})</button>
      </div>
    </div>` : '';

  const ladder = LENDERS.map(l => {
    const unlocked = l.minNetWorth <= 0 || nw >= l.minNetWorth;
    const hostile = isLenderHostile(state, l.id);
    const max = getLenderMaxLoan(state, l);
    const rate = getLenderRate(state, l);
    const rep = state.lenderRep?.[l.id] || 0;
    return `
      <div class="lender-row ${unlocked ? '' : 'locked'} ${hostile ? 'hostile' : ''} ${lender?.id === l.id ? 'current' : ''}">
        <span class="lender-emoji">${unlocked ? l.emoji : icon('lock')}</span>
        <div class="lender-info">
          <div class="lender-name">${l.name}${rep > 0 ? ` <span class="rep">★${Math.min(3, rep)}</span>` : ''}</div>
          <div class="lender-title">${unlocked ? l.blurb : `Takes your call at ${moneyShort(l.minNetWorth)} net worth`}</div>
          ${unlocked ? `<div class="lender-terms">Up to ${moneyShort(max)} · ${(rate * 100).toFixed(1)}%/day · ${l.termDays} days</div>` : ''}
        </div>
        ${hostile ? '<span class="status-pill hostile">Hunting</span>'
          : unlocked && state.debt <= 0 ? `<button class="btn btn-small btn-warning" data-borrow-from="${l.id}">Borrow</button>` : ''}
      </div>`;
  }).join('');

  container.innerHTML = `
    <div class="finance-grid">
      <div class="finance-card">
        <h3>Bank</h3>
        <div class="finance-amount" style="color:var(--accent)">${money(state.bank)}</div>
        <p class="finance-note">Cash on hand: ${money(state.cash)}${propIncome > 0 ? ` | Property income: ${money(propIncome)}/day` : ''}</p>
        <p class="finance-note warn">${Math.round(getDepositFee(state) * 100)}% laundering fee on deposits${getDepositFee(state) < 0.2 ? ' (the clinic)' : ''}</p>
        <p class="finance-note">Interest: 1.5%/day on the first $100K, 0.5% to $1M, 0.1% above${state.bank > 0 ? ` · earning ${money(getBankInterest(state.bank))}/day` : ''}</p>
        <div class="finance-input-group">
          <input type="number" inputmode="numeric" class="finance-input" id="bank-amount" placeholder="Amount" min="1">
          <button class="btn btn-small btn-success" id="btn-deposit">Deposit</button>
          <button class="btn btn-small" id="btn-withdraw">Withdraw</button>
        </div>
        <div class="btn-row">
          <button class="btn btn-small btn-full" id="btn-deposit-all">Deposit All</button>
          <button class="btn btn-small btn-full" id="btn-withdraw-all">Withdraw All</button>
        </div>
      </div>
      <div class="finance-card lenders-card">
        <h3>Lenders</h3>
        ${loanPanel || `<p class="finance-note">${state.loansRepaid > 0 ? 'Debt-free. ' : ''}Who'll lend to you grows with your net worth. Bigger lenders: more money, lower rates, longer terms — and much worse people when you're late.</p>`}
        ${state.debt <= 0 ? `
          <div class="borrow-box" id="borrow-box" data-lender="${best.id}">
            <div class="borrow-label">Borrow from <b id="borrow-lender">${best.name}</b> <span id="borrow-rate">${(getLenderRate(state, best) * 100).toFixed(1)}%/day</span></div>
            <div class="finance-input-group">
              <input type="number" inputmode="numeric" class="finance-input" id="loan-amount" placeholder="Amount" min="5000" value="${Math.min(getLenderMaxLoan(state, best), Math.max(5000, Math.round(getLenderMaxLoan(state, best) / 2)))}">
              <button class="btn btn-small btn-warning" id="btn-borrow">Borrow</button>
            </div>
            <div class="btn-row">
              <button class="btn btn-small btn-full btn-warning" data-loan-preset="25">25%</button>
              <button class="btn btn-small btn-full btn-warning" data-loan-preset="50">50%</button>
              <button class="btn btn-small btn-full btn-warning" data-loan-preset="100">Max</button>
            </div>
          </div>` : ''}
        <div class="lender-ladder">${ladder}</div>
      </div>
    </div>
    <div class="finance-card security-card">
      <h3>${icon('shield')} Security</h3>
      ${sec ? `<p class="finance-note"><b>${sec.emoji} ${sec.name}</b> — fights beside you for ${sec.damage} a round and soaks ${Math.round(sec.reduction * 100)}% of the hits. ${moneyShort(sec.upkeep)}/day; they walk if you miss payroll.</p>`
        : '<p class="finance-note">Nobody watches your back. Once the money gets serious, the people coming for you will be professionals.</p>'}
      ${nextSec ? `
        <div class="security-next">
          <div><b>${nextSec.emoji} ${nextSec.name}</b> <span class="finance-note">${nextSec.description}</span>
          <div class="lender-terms">+${nextSec.damage} damage/round · soaks ${Math.round(nextSec.reduction * 100)}% · ${moneyShort(nextSec.upkeep)}/day</div></div>
          <button class="btn btn-small btn-success" data-buy-security="${nextSec.level}" ${state.cash < nextSec.price ? 'disabled' : ''}>Hire ${moneyShort(nextSec.price)}</button>
        </div>` : '<p class="finance-note">You have the best protection money can buy.</p>'}
    </div>
    ${(() => {
      const pressure = getWealthPressure(nw);
      return pressure > 0 ? `
        <div class="finance-card pressure-card">
          <h3>Mo Money, Mo Problems</h3>
          <div class="pressure-bar"><div style="width:${Math.round(pressure * 100)}%"></div></div>
          <p class="finance-note">Your money draws attention: ~${Math.round(getWealthEventChance(nw) * 100)}% daily chance of lawyers, raids, seizures and shakedowns. Cash on hand is the easiest target — banks and property are harder to touch.</p>
        </div>` : '';
    })()}
    <div class="finance-card retire-card">
      <h3>Walk Away</h3>
      <p class="finance-note">${state.mode === 'endless' ? 'Endless has no finish line. Retire whenever you like to lock in your score.' : 'Cash out early and lock in your score now.'} Score today: <b>${calculateScore(state).toLocaleString()}</b></p>
      <button class="btn btn-small btn-warning" id="btn-retire">Retire &amp; bank the score</button>
    </div>
  `;

  $('#btn-retire', container)?.addEventListener('click', () => handlers.onRetire?.(), { signal });
  $('#btn-deposit', container)!.addEventListener('click', () => { const a = parseInt(($('#bank-amount', container) as HTMLInputElement).value) || 0; if (a > 0) handlers.onDeposit(a); }, { signal });
  $('#btn-withdraw', container)!.addEventListener('click', () => { const a = parseInt(($('#bank-amount', container) as HTMLInputElement).value) || 0; if (a > 0) handlers.onWithdraw(a); }, { signal });
  $('#btn-deposit-all', container)!.addEventListener('click', () => handlers.onDeposit(state.cash), { signal });
  $('#btn-withdraw-all', container)!.addEventListener('click', () => handlers.onWithdraw(state.bank), { signal });

  if (state.debt > 0) {
    $('#btn-pay-debt', container)?.addEventListener('click', () => { const a = parseInt(($('#debt-amount', container) as HTMLInputElement).value) || 0; if (a > 0) handlers.onPayDebt(a); }, { signal });
    $('#btn-pay-all', container)?.addEventListener('click', () => handlers.onPayDebt(state.cash), { signal });
    $('#btn-extend', container)?.addEventListener('click', () => handlers.onExtendLoan?.(), { signal });
  }

  const box = $('#borrow-box', container);
  const loanInput = $('#loan-amount', container) as HTMLInputElement | null;
  const selected = () => LENDERS.find(l => l.id === box?.dataset.lender) || best;
  container.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const from = target.closest('[data-borrow-from]') as HTMLElement | null;
    if (from && box && loanInput) {
      const l = LENDERS.find(x => x.id === from.dataset.borrowFrom)!;
      box.dataset.lender = l.id;
      $('#borrow-lender', container)!.textContent = l.name;
      $('#borrow-rate', container)!.textContent = `${(getLenderRate(state, l) * 100).toFixed(1)}%/day`;
      loanInput.value = String(Math.max(5000, Math.round(getLenderMaxLoan(state, l) / 2)));
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      loanInput.focus({ preventScroll: true });
      return;
    }
    const presetBtn = target.closest('[data-loan-preset]') as HTMLElement | null;
    if (presetBtn && loanInput) {
      const max = getLenderMaxLoan(state, selected());
      const pct = parseInt(presetBtn.dataset.loanPreset!);
      loanInput.value = String(Math.max(5000, pct === 100 ? max : Math.round(max * pct / 100)));
      return;
    }
    const secBtn = target.closest('[data-buy-security]') as HTMLElement | null;
    if (secBtn) handlers.onBuySecurity?.(parseInt(secBtn.dataset.buySecurity!));
  }, { signal });
  $('#btn-borrow', container)?.addEventListener('click', () => {
    const amt = parseInt(loanInput?.value || '0') || 0;
    if (amt > 0) handlers.onBorrowLoan?.(amt, selected().id);
  }, { signal });
}

// ---- Combat UI ----
export function renderCombat(overlay: HTMLElement, state: GameState): void {
  const combat = state.combat;
  if (!combat) return;
  const enc = combat.encounter;
  const foePct = Math.max(0, (combat.enemyHP / combat.enemyMaxHP) * 100);
  const youPct = Math.max(0, (state.health / state.maxHealth) * 100);
  const bribeCost = getBribeCost(state, enc);
  const canBribe = enc.bribeCost > 0;
  const fleePct = Math.round(getFleeChance(state) * 100);
  const law = enc.bribeCost > 0;
  const odds = Math.round(estimateWinChance(state, enc, combat.enemyHP, 240) * 100);
  const sec = getSecurity(state);
  const modal = $('.event-modal', overlay)!;
  modal.className = 'event-modal combat-modal';
  modal.onclick = null;
  modal.oninput = null;
  const recent = combat.log.slice(-6).reverse();

  modal.innerHTML = `
    <div class="ev-scene ev-scene-slim"><canvas data-city="${state.location.id}" data-heat="${law ? 95 : Math.max(state.heat, 60)}" aria-hidden="true"></canvas></div>
    <div class="ev-top"><span class="ev-kicker">${icon('combat')} Fight · ${escapeHtml(state.location.name)}</span>${combat.braced ? '<span class="ev-count">In cover</span>' : ''}</div>
    <div class="cb-versus">
      <div class="cb-side cb-you" id="cb-you">
        <div class="cb-avatar">${state.weapon.emoji}</div>
        <div class="cb-name">You</div>
        <div class="cb-bar"><div class="cb-fill ${youPct < 25 ? 'danger' : youPct < 50 ? 'warning' : ''}" style="width:${youPct}%"></div></div>
        <div class="cb-num">${state.health}<small>/${state.maxHealth}</small></div>
        <div class="cb-meta">${state.weapon.name}${state.weapon.ammoCapacity ? ` · ${state.ammo} rds` : ''}${state.armor > 0 ? ` · 🦺${state.armor}` : ''}${sec ? ` · ${sec.emoji} ${sec.name}` : ''}</div>
      </div>
      <div class="cb-vs">VS</div>
      <div class="cb-side cb-foe" id="cb-foe">
        <div class="cb-avatar">${enc.emoji}</div>
        <div class="cb-name">${escapeHtml(enc.name)}</div>
        <div class="cb-bar"><div class="cb-fill foe" style="width:${foePct}%"></div></div>
        <div class="cb-num">${Math.max(0, combat.enemyHP)}<small>/${combat.enemyMaxHP}</small></div>
        <div class="cb-meta">${enc.enemyDamage} dmg · ${Math.round(enc.enemyAccuracy * 100)}% aim</div>
      </div>
    </div>
    <div class="cb-odds ${odds >= 65 ? 'good' : odds >= 35 ? 'even' : 'bad'}">
      <span>Odds if you fight it out</span>
      <div class="cb-odds-bar"><div style="width:${odds}%"></div></div>
      <b>${odds}%</b>
    </div>
    <div class="cb-log" id="cb-log">${recent.map((l, i) => `<div class="${i === 0 ? 'new' : ''}">${escapeHtml(l)}</div>`).join('')}</div>
    <div class="cb-actions">
      <button class="btn btn-danger cb-act" id="combat-fight">${icon('combat')}<span>Attack</span></button>
      <button class="btn cb-act" id="combat-cover" title="Take most of the next hit off; your next shot is steadier">${icon('cover')}<span>Take cover</span></button>
      <button class="btn cb-act" id="combat-run">${icon('run')}<span>Run ${fleePct}%</span></button>
      <button class="btn btn-warning cb-act" id="combat-bribe" ${!canBribe || bribeCost > state.cash ? 'disabled' : ''}>${icon('bribe')}<span>${canBribe ? `Bribe ${moneyShort(bribeCost)}` : 'No bribes'}</span></button>
      <button class="btn cb-act cb-wide" id="combat-surrender" title="${law ? 'Lose your stash and 15% of your cash. -15 heat.' : 'Hand over your stash and 25% of your cash.'}">${icon('flag')}<span>${law ? 'Surrender' : 'Give up the stash'}</span></button>
    </div>
  `;
}

// ---- Assign Teammate Overlay ----
export function renderAssignTeammateOverlay(overlay: HTMLElement, state: GameState, teammateId: string, handlers: Record<string, (...args: any[]) => void>): void {
  const modal = $('.event-modal', overlay)!;
  modal.className = 'event-modal';
  const drugIds = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);

  if (drugIds.length === 0) {
    modal.innerHTML = `
      <div class="event-title info">Assign Product</div>
      <div class="event-message">You have no drugs to give. Buy some product first.</div>
      <button class="btn btn-primary" id="btn-dismiss-event">Close</button>
    `;
    return;
  }

  let options = '';
  for (const drugId of drugIds) {
    const drug = getDrugById(drugId);
    if (!drug) continue;
    const qty = state.inventory[drugId];
    options += `
      <div class="shop-item" style="cursor:pointer;" data-give-drug="${drugId}" data-teammate-id="${teammateId}">
        <div class="shop-item-info">
          <span>${drug.emoji}</span>
          <div>
            <div class="shop-item-name">${drug.name} (x${qty})</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:4px;">
          <input type="number" inputmode="numeric" class="qty-input" value="${qty}" min="1" max="${qty}" style="width:60px;" data-assign-qty="${drugId}" onclick="event.stopPropagation()">
          <button class="btn btn-small btn-success" data-confirm-assign="${drugId}" data-teammate="${teammateId}">Give</button>
        </div>
      </div>`;
  }

  modal.innerHTML = `
    <div class="event-title info">Assign Product</div>
    <div class="shop-grid" style="max-height:300px;overflow-y:auto;">${options}</div>
    <button class="btn" id="btn-dismiss-event" style="margin-top:1rem;">Cancel</button>
  `;

  modal.onclick = (e) => {
    const btn = (e.target as HTMLElement).closest('[data-confirm-assign]') as HTMLElement | null;
    if (!btn) return;
    const drugId = btn.dataset.confirmAssign;
    const tmId = btn.dataset.teammate;
    const qtyInput = modal.querySelector(`[data-assign-qty="${drugId}"]`) as HTMLInputElement | null;
    const qty = parseInt(qtyInput?.value ?? '1') || 1;
    handlers.onConfirmAssign(tmId, drugId, qty);
  };
}

// ---- Event Overlay ----
export interface EventViewOptions {
  /** 1-based position in tonight's queue */
  index?: number;
  total?: number;
  /** Decisions left after this one that "skip" would auto-answer */
  skippable?: number;
  /** Where you are, so pictures can use the right skyline */
  city?: string;
  /** Set on the outcome card of a storyline's last chapter */
  ending?: { arc: string; title: string; perk?: string; tone: 'good' | 'bad' | 'mixed' };
}

function queueBits(opts: EventViewOptions): { count: string; skip: string } {
  const count = opts.total && opts.total > 1 ? `<span class="ev-count">${opts.index}/${opts.total}</span>` : '';
  const skip = opts.skippable && opts.skippable > 0
    ? `<button class="ev-skip" id="btn-skip-rest">${icon('skip')} Skip ${opts.skippable} more — take the safe option</button>` : '';
  return { count, skip };
}

/** Illustration for cards that don't come from a story scene */
const TYPE_SCENE: Record<string, string> = {
  lender: 'bar', lender_collect: 'alley', turf_war: 'corner', government_strike: 'cops', consignment_default: 'docks',
  security: 'office', milestone: 'street', city_stay: 'street', interactive: 'alley',
};

/** The picture across the top of a card, with the scene's emoji as a badge */
function sceneHeader(e: GameEvent, city?: string): string {
  const scene = e.scene || TYPE_SCENE[e.type];
  if (!scene) return e.icon ? `<div class="ev-icon" aria-hidden="true">${e.icon}</div>` : '';
  return `
    <div class="ev-scene${e.arc ? ' has-arc' : ''}"${e.arc ? ` style="--arc:${e.arc.color}"` : ''}>
      <canvas data-scene="${scene}"${city ? ` data-city="${city}"` : ''} aria-hidden="true"></canvas>
      ${e.icon ? `<span class="ev-badge" aria-hidden="true">${e.icon}</span>` : ''}
      ${e.arc ? `<span class="ev-arc"><span class="ev-arc-who">${escapeHtml(e.arc.who)}</span><span class="ev-pips" aria-label="Chapter ${e.arc.chapter} of ${e.arc.of}">${Array.from({ length: e.arc.of }, (_, i) => `<i class="${i < e.arc!.chapter ? 'on' : ''}"></i>`).join('')}</span></span>` : ''}
    </div>`;
}

export function renderEvent(overlay: HTMLElement, eventData: GameEvent, opts: EventViewOptions = {}): void {
  const kind = eventKind(eventData);
  const tone = eventTone(eventData);
  const modal = $('.event-modal', overlay)!;
  modal.className = `event-modal ev-card tone-${tone} ${eventData.type === 'government_strike' ? 'government-strike' : ''} ${eventData.type === 'milestone' ? 'milestone' : ''} ${eventData.arc ? 'is-arc' : ''}`;
  modal.onclick = null;
  modal.oninput = null;
  const { count, skip } = queueBits(opts);
  const hasChoices = !!eventData.choices?.length;

  const buttons = hasChoices
    ? `<div class="ev-choices">${eventData.choices!.map((c, i) => `
        <button class="ev-choice tone-${c.tone || 'neutral'}" data-choice-idx="${i}" ${c.disabled ? 'disabled' : ''}>
          <span class="ev-choice-label">${escapeHtml(c.label)}</span>
          ${c.hint ? `<span class="ev-choice-hint">${escapeHtml(c.hint)}</span>` : ''}
        </button>`).join('')}</div>`
    : `<button class="btn btn-primary ev-continue" id="btn-dismiss-event">Continue</button>`;

  modal.innerHTML = `
    ${sceneHeader(eventData, opts.city)}
    <div class="ev-top"><span class="ev-kicker">${icon(eventData.arc ? 'story' : KIND_ICON[kind])} ${escapeHtml(eventData.kicker || `${KIND_LABEL[kind]}`)}</span>${count}</div>
    <h2 class="ev-title">${escapeHtml(eventData.title)}</h2>
    <p class="ev-message">${escapeHtml(eventData.message)}</p>
    ${eventData.details?.length ? `<ul class="ev-details">${eventData.details.map(d => `<li>${escapeHtml(d)}</li>`).join('')}</ul>` : ''}
    ${buttons}
    ${skip}
  `;
}

/** What your choice did */
export function renderOutcome(overlay: HTMLElement, eventData: GameEvent, choiceLabel: string, outcome: ChoiceOutcome, opts: EventViewOptions = {}): void {
  const modal = $('.event-modal', overlay)!;
  const tone = outcome.tone || 'info';
  modal.className = `event-modal ev-card ev-outcome tone-${tone} ${eventData.arc ? 'is-arc' : ''}`;
  modal.onclick = null;
  const { count, skip } = queueBits(opts);
  const fight = outcome.events?.some(e => e.type === 'combat');
  modal.innerHTML = `
    ${sceneHeader(eventData, opts.city)}
    <div class="ev-top"><span class="ev-kicker">${icon(eventData.arc ? 'story' : KIND_ICON[eventKind(eventData)])} ${escapeHtml(eventData.title)}</span>${count}</div>
    <div class="ev-chose">You: ${escapeHtml(choiceLabel)}</div>
    <p class="ev-message ev-result">${escapeHtml(outcome.message)}</p>
    ${chipsHtml(outcome.chips)}
    ${opts.ending ? `<div class="ev-ending tone-${opts.ending.tone}"><span class="ev-ending-label">${escapeHtml(opts.ending.arc)} — the end</span><b>${escapeHtml(opts.ending.title)}</b>${opts.ending.perk ? `<span class="ev-ending-perk">${escapeHtml(opts.ending.perk)}</span>` : ''}</div>` : ''}
    <button class="btn ${fight ? 'btn-danger' : 'btn-primary'} ev-continue" id="btn-dismiss-event">${fight ? 'Fight' : 'Continue'}</button>
    ${fight ? '' : skip}
  `;
}

/** One card for everything that happened overnight that needs no decision */
export function renderDigest(overlay: HTMLElement, state: GameState, items: GameEvent[], night: NightReport | null, opts: EventViewOptions = {}): void {
  const modal = $('.event-modal', overlay)!;
  modal.className = 'event-modal ev-card ev-digest';
  modal.onclick = null;
  const { count, skip } = queueBits(opts);
  const summary: string[] = [];
  if (night) {
    if (night.income) summary.push(`+${moneyShort(night.income)} turf & property`);
    if (night.bankInterest) summary.push(`bank +${moneyShort(night.bankInterest)}`);
    if (night.debtInterest) summary.push(`debt +${moneyShort(night.debtInterest)}`);
    if (night.upkeep) summary.push(`-${moneyShort(night.upkeep)} security`);
    if (night.heat) summary.push(`${night.heat > 0 ? '+' : ''}${night.heat} heat`);
  }
  modal.innerHTML = `
    <div class="ev-scene ev-scene-slim"><canvas data-city="${state.location.id}" data-heat="${state.heat}" aria-hidden="true"></canvas></div>
    <div class="ev-top"><span class="ev-kicker">${icon('news')} Overnight · Day ${state.day} · ${escapeHtml(state.location.name)}</span>${count}</div>
    <h2 class="ev-title">Morning Report</h2>
    ${chipsHtml(summary)}
    <ul class="digest-list">
      ${items.map(e => {
        const k = eventKind(e);
        const detail = e.details?.length ? e.details.join(' · ') : '';
        return `<li class="digest-item tone-${eventTone(e)}">
          <span class="digest-ico">${icon(KIND_ICON[k])}</span>
          <div><div class="digest-title">${escapeHtml(e.title)}</div><div class="digest-text">${escapeHtml(e.message)}${detail ? ` <b>${escapeHtml(detail)}</b>` : ''}</div></div>
        </li>`;
      }).join('')}
    </ul>
    <button class="btn btn-primary ev-continue" id="btn-dismiss-event">Got it</button>
    ${skip}
  `;
}

// ---- Feed (the burner phone) ----
export type FeedFilter = 'all' | 'money' | 'danger' | 'business';
const FEED_FILTERS: Record<FeedFilter, { label: string; kinds: FeedKind[] | null }> = {
  all: { label: 'All', kinds: null },
  money: { label: 'Money', kinds: ['trade', 'money', 'lender', 'market'] },
  danger: { label: 'Danger', kinds: ['combat', 'heat', 'street', 'news'] },
  business: { label: 'Business', kinds: ['plug', 'crew', 'territory', 'cook', 'milestone'] },
};

export function renderFeed(panel: HTMLElement, state: GameState, filter: FeedFilter, unreadFrom: number): void {
  const entries = (state.eventsLog || []).map((e, i) => ({ e, i }));
  const kinds = FEED_FILTERS[filter].kinds;
  const shown = entries.filter(({ e }) => !kinds || kinds.includes(e.kind || 'news')).reverse();
  let lastDay = -1;
  const rows: string[] = [];
  for (const { e, i } of shown) {
    if (e.day !== lastDay) {
      lastDay = e.day;
      rows.push(`<li class="feed-day"><span>Day ${e.day}</span>${e.city ? `<span>${escapeHtml(e.city)}</span>` : ''}</li>`);
    }
    rows.push(`<li class="feed-item tone-${e.tone || 'info'} ${i >= unreadFrom ? 'unread' : ''}">
      <span class="feed-ico">${icon(KIND_ICON[e.kind || 'news'])}</span>
      <div class="feed-body"><p>${escapeHtml(e.event)}${e.cashLost ? ` — lost ${money(e.cashLost)}` : ''}</p>${chipsHtml(e.chips)}</div>
    </li>`);
  }
  panel.innerHTML = `
    <div class="feed-top">
      <div class="feed-grip" aria-hidden="true"></div>
      <header class="feed-head">
        <div class="feed-title">${icon('phone')} Burner <span class="feed-sub">${state.eventsLog?.length || 0} messages</span></div>
        <button class="feed-close" id="feed-close" aria-label="Close feed">${icon('close')}</button>
      </header>
    </div>
    <div class="feed-filters" role="tablist">
      ${(Object.keys(FEED_FILTERS) as FeedFilter[]).map(f => `<button class="feed-filter ${f === filter ? 'active' : ''}" role="tab" aria-selected="${f === filter}" data-feed-filter="${f}">${FEED_FILTERS[f].label}</button>`).join('')}
    </div>
    <ol class="feed-list" id="feed-list">
      ${rows.length ? rows.join('') : '<li class="feed-empty">Nothing yet. Make some moves.</li>'}
    </ol>
  `;
}

// ---- Game Over ----
export function renderGameOver(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const netWorth = getNetWorth(state);
  const title = state.retired ? (state.kingpin ? 'KINGPIN RETIRES' : 'RETIRED') : state.health <= 0 ? 'GAME OVER' : "TIME'S UP";
  const territories = Object.keys(state.territories || {}).length;
  container.innerHTML = `
    <div class="gameover-title">${title}</div>
    <div class="gameover-reason">${state.gameOverReason}</div>
    <div class="gameover-stats">
      <div class="stat-card"><div class="stat-label">Score</div><div class="stat-value">${state.score.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Net Worth</div><div class="stat-value">${moneyShort(netWorth)}</div></div>
      <div class="stat-card"><div class="stat-label">Days</div><div class="stat-value">${state.day}</div></div>
      <div class="stat-card"><div class="stat-label">Health</div><div class="stat-value">${state.health}%</div></div>
      <div class="stat-card"><div class="stat-label">Peak Cash</div><div class="stat-value">${moneyShort(state.highestCash)}</div></div>
      <div class="stat-card"><div class="stat-label">Kills</div><div class="stat-value">${state.kills}</div></div>
      <div class="stat-card"><div class="stat-label">Properties</div><div class="stat-value">${getOwnedProperties(state).length}</div></div>
      <div class="stat-card"><div class="stat-label">Gov Strikes</div><div class="stat-value">${state.governmentStrikes}</div></div>
      <div class="stat-card"><div class="stat-label">Territory</div><div class="stat-value">${territories}/${NPC_DEALERS.length}${state.kingpin ? ' 👑' : ''}</div></div>
    </div>
    ${recapHtml(state)}
    <div class="highscore-input">
      <input type="text" id="player-name" placeholder="Your name" maxlength="12">
      <button class="btn btn-primary" id="btn-save-score">Save</button>
    </div>
    <div id="highscore-list"></div>
    <details class="gameover-full-stats" style="margin-top:1.5rem;text-align:left;">
      <summary style="cursor:pointer;font-weight:700;font-size:1.1rem;color:var(--accent);padding:0.5rem 0;">Full Empire Stats</summary>
      ${generateStatsHTML(state)}
    </details>
    <div style="margin-top:1.5rem;display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;">
      <button class="btn btn-primary" id="btn-play-again">Play Again</button>
      <button class="btn" id="btn-main-menu">Main Menu</button>
    </div>
  `;

  // Net worth chart lives in a collapsed <details>; it draws once it has a size
  mountNetWorthChart(container, state.stats?.netWorthHistory || []);

  $('#btn-save-score', container)!.addEventListener('click', () => {
    const name = ($('#player-name', container) as HTMLInputElement).value.trim() || 'ANON';
    handlers.onSaveScore(name, state.score, state.mode, state.day);
  });
  $('#btn-play-again', container)!.addEventListener('click', handlers.onPlayAgain);
  $('#btn-main-menu', container)!.addEventListener('click', handlers.onMainMenu);
}

// ---- Story ----
/** "Where they ended up": one line for each storyline you touched, shown when the run ends */
function recapHtml(state: GameState): string {
  const recap = storyRecap(state.director);
  if (recap.length === 0) return '';
  return `
    <section class="recap">
      <h3 class="recap-title">Where they ended up</h3>
      <ul class="recap-list">
        ${recap.map(r => `
          <li class="recap-item ${r.ending ? `tone-${r.ending.tone}` : 'open'}" style="--arc:${r.arc.color}">
            <span class="recap-ico" aria-hidden="true">${r.arc.icon}</span>
            <div><div class="recap-who">${escapeHtml(r.arc.who)}${r.ending ? ` <span class="recap-ending">${escapeHtml(r.ending.title)}</span>` : ''}</div><p>${escapeHtml(r.text)}</p></div>
          </li>`).join('')}
      </ul>
    </section>`;
}

/** The Story tab: every storyline, how far along it is, and what its ending left you */
export function renderStory(container: HTMLElement, state: GameState): void {
  const arcs = state.director?.arcs || {};
  const started = ARCS.filter(a => (arcs[a.id]?.chapter ?? 0) > 0);
  const finished = started.filter(a => arcs[a.id].status === 'done').length;
  const perks = getStoryPerks(state);
  const lasting: string[] = [];
  for (const a of started) {
    const p = arcs[a.id];
    const perk = p.status === 'done' && p.ending ? a.endings[p.ending]?.perk : undefined;
    if (perk) lasting.push(`<li><span aria-hidden="true">${a.icon}</span> ${escapeHtml(perk)}</li>`);
  }
  if (state.director?.flags?.dog) lasting.push('<li><span aria-hidden="true">🐕</span> Tank barks at anything that moves: better odds when someone breaks in.</li>');
  if (state.director?.flags?.island) lasting.push('<li><span aria-hidden="true">🏝️</span> Your island: heat cools 4 faster every night.</li>');

  // Stories in motion first, then finished ones, then the ones you haven't met
  const rank = (id: string) => { const p = arcs[id]; return !p || p.chapter === 0 ? 2 : p.status === 'done' ? 1 : 0; };
  const cards = [...ARCS].sort((a, b) => rank(a.id) - rank(b.id)).map(a => {
    const p = arcs[a.id];
    const chapter = p?.chapter ?? 0;
    const pips = Array.from({ length: a.chapters }, (_, i) => `<i class="${i < chapter ? 'on' : ''}"></i>`).join('');
    if (!p || chapter === 0) {
      return `
        <article class="arc-card locked" style="--arc:${a.color}">
          <header class="arc-head"><span class="arc-ico" aria-hidden="true">${icon('lock')}</span><div><h3 class="arc-title">???</h3><div class="arc-role">${a.chapters} chapters</div></div></header>
          <p class="arc-tease">${escapeHtml(a.tease)}</p>
        </article>`;
    }
    const ending = p.status === 'done' && p.ending ? a.endings[p.ending] : undefined;
    return `
      <article class="arc-card ${ending ? `done tone-${ending.tone}` : 'active'}" style="--arc:${a.color}">
        <header class="arc-head">
          <span class="arc-ico" aria-hidden="true">${a.icon}</span>
          <div><h3 class="arc-title">${escapeHtml(a.title)}</h3><div class="arc-role">${escapeHtml(a.who)} · ${escapeHtml(a.role)}</div></div>
          <span class="arc-pips" aria-label="Chapter ${chapter} of ${a.chapters}">${pips}</span>
        </header>
        ${ending
          ? `<div class="arc-ending"><span>Ending</span><b>${escapeHtml(ending.title)}</b></div>${ending.perk ? `<p class="arc-perk">${escapeHtml(ending.perk)}</p>` : ''}`
          : p.next ? `<p class="arc-next">${escapeHtml(p.next)}</p>` : ''}
        <ol class="arc-log">
          ${p.log.map(l => `<li><span class="arc-day">Day ${l.day}</span>${escapeHtml(l.text)}</li>`).join('')}
        </ol>
      </article>`;
  }).join('');

  container.innerHTML = `
    <div class="story-head">
      <h2 class="story-title">Story</h2>
      <p class="story-sub">${started.length === 0
        ? 'Nobody knows your name yet. Keep working; people will find you.'
        : `${started.length} of ${ARCS.length} storylines found · ${finished} finished`}</p>
    </div>
    ${lasting.length ? `<section class="story-perks"><h3>What you carry</h3><ul>${lasting.join('')}</ul>${perks.income > 0 ? `<p class="finance-note">Silk's cut tonight: ${moneyShort(perks.income)}</p>` : ''}</section>` : ''}
    <div class="arc-grid">${cards}</div>
  `;
}

// ---- High Scores ----
export function renderHighScores(container: HTMLElement, scores: HighScoreEntry[], handlers: { onBack: () => void }): void {
  let h = '<h2 style="text-align:center;margin-bottom:1rem;">High Scores</h2>';
  if (scores.length === 0) {
    h += '<p style="text-align:center;color:var(--text-muted);">No scores yet.</p>';
  } else {
    h += '<table class="highscore-table"><thead><tr><th>#</th><th>Name</th><th>Score</th><th>Mode</th><th>Days</th></tr></thead><tbody>';
    scores.forEach((s, i) => { h += `<tr><td>${i + 1}</td><td>${s.name}</td><td>${s.score.toLocaleString()}</td><td>${s.mode}</td><td>${s.days}</td></tr>`; });
    h += '</tbody></table>';
  }
  h += '<button class="btn" id="btn-back-scores" style="display:block;margin:1.5rem auto 0;">Back</button>';
  container.innerHTML = h;
  container.querySelector('#btn-back-scores')!.addEventListener('click', handlers.onBack);
}

export function renderHighScoresInline(container: HTMLElement, scores: HighScoreEntry[]): void {
  if (scores.length === 0) return;
  let h = '<table class="highscore-table" style="margin-top:1rem;"><thead><tr><th>#</th><th>Name</th><th>Score</th></tr></thead><tbody>';
  scores.forEach((s, i) => { h += `<tr><td>${i + 1}</td><td>${s.name}</td><td>${s.score.toLocaleString()}</td></tr>`; });
  h += '</tbody></table>';
  container.innerHTML = h;
}

// ---- Help Page ----
export function renderHelp(container: HTMLElement, handlers?: { onBack?: () => void }): void {
  let h = `<h2 style="margin-bottom:1rem;">How to Play</h2>${helpSectionsHtml()}`;
  if (handlers?.onBack) {
    h += '<button class="btn" id="btn-back-help" style="display:block;margin:1.5rem auto 0;">Back</button>';
  }
  container.innerHTML = h;
  if (handlers?.onBack) {
    container.querySelector('#btn-back-help')?.addEventListener('click', handlers.onBack);
  }
}

// ---- Stats Tab ----

/** Generate stats HTML string (shared between stats tab and game over screen) */
function generateStatsHTML(state: GameState): string {
  const stats = state.stats || {};
  const netWorth = getNetWorth(state);
  const profit = (stats.totalRevenue || 0) - (stats.totalSpent || 0);
  const ownedProps = getOwnedProperties(state);
  const alliedDealers = Object.values(state.dealers || {}).filter(d => d.status === 'allied').length;
  const defeatedDealers = Object.values(state.dealers || {}).filter(d => d.status === 'defeated').length;

  let mostTraded = 'N/A';
  const drugCounts: Record<string, number> = {};
  for (const [drugId, qty] of Object.entries(state.inventory || {})) {
    drugCounts[drugId] = (drugCounts[drugId] || 0) + qty;
  }
  if (Object.keys(drugCounts).length > 0) {
    const top = Object.entries(drugCounts).sort((a, b) => b[1] - a[1])[0];
    const drug = getDrugById(top[0]);
    if (drug) mostTraded = `${drug.emoji} ${drug.name}`;
  }

  const history = stats.netWorthHistory || [];
  const hasChart = history.length >= 1;

  return `
    <div class="stats-overview">
      <div class="stats-card">
        <div class="stats-card-label">Net Worth</div>
        <div class="stats-card-value" style="color:var(--green)">${money(netWorth)}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Total Revenue</div>
        <div class="stats-card-value">${money(stats.totalRevenue || 0)}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Total Spent</div>
        <div class="stats-card-value">${money(stats.totalSpent || 0)}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Profit</div>
        <div class="stats-card-value" style="color:${profit >= 0 ? 'var(--green)' : 'var(--red)'}">${profit >= 0 ? '+' : ''}${money(profit)}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Days Survived</div>
        <div class="stats-card-value">${state.day}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Peak Cash</div>
        <div class="stats-card-value">${money(state.highestCash)}</div>
      </div>
    </div>

    ${hasChart ? `
    <div class="stats-chart-container">
      <h3 style="margin-bottom:var(--space-sm);font-size:1rem;">Net Worth Over Time</h3>
      <canvas id="stats-chart" width="800" height="250"></canvas>
    </div>` : ''}

    <h3 style="margin:var(--space-lg) 0 var(--space-sm);font-size:1rem;">Trading Stats</h3>
    <div class="stats-overview">
      <div class="stats-card">
        <div class="stats-card-label">Drugs Bought</div>
        <div class="stats-card-value">${stats.drugsBought || 0}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Drugs Sold</div>
        <div class="stats-card-value">${stats.drugsSold || 0}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Biggest Trade</div>
        <div class="stats-card-value">${money(stats.biggestTrade || 0)}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Holding</div>
        <div class="stats-card-value">${mostTraded}</div>
      </div>
    </div>

    <h3 style="margin:var(--space-lg) 0 var(--space-sm);font-size:1rem;">Fun Stats</h3>
    <div class="stats-overview">
      <div class="stats-card">
        <div class="stats-card-label">Cities Visited</div>
        <div class="stats-card-value">${(stats.citiesVisited || []).length}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Dealers Allied</div>
        <div class="stats-card-value">${alliedDealers}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Dealers Defeated</div>
        <div class="stats-card-value">${defeatedDealers}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Combat W/L/F</div>
        <div class="stats-card-value">${stats.combatsWon || 0}/${stats.combatsLost || 0}/${stats.combatsFled || 0}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Wealth Events</div>
        <div class="stats-card-value">${stats.wealthEventsTriggered || 0}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Properties</div>
        <div class="stats-card-value">${ownedProps.length}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Territories</div>
        <div class="stats-card-value">${Object.keys(state.territories || {}).length}</div>
      </div>
      <div class="stats-card">
        <div class="stats-card-label">Gov Strikes</div>
        <div class="stats-card-value">${state.governmentStrikes || 0}</div>
      </div>
    </div>

    ${(stats.strikeRecords || []).length > 0 ? `
    <h3 style="margin:var(--space-lg) 0 var(--space-sm);font-size:1rem;">Law Enforcement Record</h3>
    <div class="stats-overview">
      ${(() => {
        const records = stats.strikeRecords || [];
        const byType: Record<string, number> = {};
        let totalCashSeized = 0;
        let propertiesForfeited = 0;
        for (const r of records) {
          byType[r.title] = (byType[r.title] || 0) + 1;
          totalCashSeized += r.cashLost;
          if (r.seizedProperty) propertiesForfeited++;
        }
        let html = '';
        for (const [title, count] of Object.entries(byType)) {
          html += `<div class="stats-card"><div class="stats-card-label">${title.replace(/[🚔🏛️🕵️🚨🚁⚖️💀]/g, '').trim()}</div><div class="stats-card-value">${count}</div></div>`;
        }
        html += `<div class="stats-card"><div class="stats-card-label">Total Cash Seized</div><div class="stats-card-value" style="color:var(--red)">${money(totalCashSeized)}</div></div>`;
        if (propertiesForfeited > 0) {
          html += `<div class="stats-card"><div class="stats-card-label">Properties Forfeited</div><div class="stats-card-value" style="color:var(--red)">${propertiesForfeited}</div></div>`;
        }
        return html;
      })()}
    </div>` : ''}

    <h3 style="margin:var(--space-lg) 0 var(--space-sm);font-size:1rem;">Message Log</h3>
    <div class="stats-full-log">
      ${(state.eventsLog || []).slice().reverse().map(e =>
        `<div class="msg-log-item"><span class="msg-log-day">Day ${e.day}</span> ${e.event}${e.cashLost ? ` — lost $${e.cashLost.toLocaleString()}` : ''}${e.healthLost ? ` — ${e.healthLost} HP` : ''}</div>`
      ).join('')}
      ${(state.eventsLog || []).length === 0 ? '<div style="color:var(--text-muted);padding:1rem;text-align:center;">No events yet.</div>' : ''}
    </div>
  `;
}

/** How-to-play sections, used on the title screen's help page and folded under Stats */
function helpSectionsHtml(): string {
  return HELP_SECTIONS.map(section => `
      <div class="help-section">
        <h3 class="help-title">${section.title}</h3>
        <p class="help-content">${section.content}</p>
      </div>`).join('');
}

export function renderStats(container: HTMLElement, state: GameState): void {
  container.innerHTML = `
    <h2 style="margin-bottom:var(--space-md);">Empire Stats</h2>
    ${generateStatsHTML(state)}
    <details class="help-fold" id="help-fold">
      <summary>${icon('help')} How to Play</summary>
      ${helpSectionsHtml()}
    </details>
  `;

  mountNetWorthChart(container, state.stats?.netWorthHistory || []);
}

/** Draw the chart whenever its box gets (or changes) a size — covers hidden tabs and collapsed sections */
function mountNetWorthChart(container: HTMLElement, history: NetWorthEntry[]): void {
  const canvas = container.querySelector('#stats-chart') as HTMLCanvasElement | null;
  if (!canvas?.parentElement) return;
  if (history.length < 2) {
    canvas.replaceWith(Object.assign(document.createElement('p'), {
      className: 'chart-empty', textContent: 'Your net worth chart fills in after a couple of days.',
    }));
    return;
  }
  const draw = () => drawNetWorthChart(canvas, history);
  if (typeof ResizeObserver === 'undefined') { requestAnimationFrame(draw); return; }
  let lastWidth = 0;
  const ro = new ResizeObserver(entries => {
    if (!canvas.isConnected) { ro.disconnect(); return; }
    const w = Math.round(entries[0].contentRect.width);
    if (w >= 10 && w !== lastWidth) { lastWidth = w; draw(); }
  });
  ro.observe(canvas.parentElement);
}

function drawNetWorthChart(canvas: HTMLCanvasElement, history: NetWorthEntry[]): void {
  const ctx = canvas.getContext('2d')!;
  const dpr = window.devicePixelRatio || 1;
  const parent = canvas.parentElement!;
  const pad = parseFloat(getComputedStyle(parent).paddingLeft) + parseFloat(getComputedStyle(parent).paddingRight);
  const rect = { width: parent.clientWidth - (pad || 0) };
  if (rect.width < 10) return; // tab not visible yet
  canvas.width = rect.width * dpr;
  canvas.height = 250 * dpr;
  canvas.style.width = rect.width + 'px';
  canvas.style.height = '250px';
  ctx.scale(dpr, dpr);

  const w = rect.width, h = 250;
  const padding = { top: 20, right: 20, bottom: 30, left: 60 };
  const chartW = w - padding.left - padding.right;
  const chartH = h - padding.top - padding.bottom;

  const values = history.map(h => h.value);
  const maxVal = Math.max(...values, 1);
  const minVal = Math.min(...values, 0);
  const range = maxVal - minVal || 1;

  // Background
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, w, h);

  // Grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padding.top + (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(w - padding.right, y);
    ctx.stroke();

    // Y labels
    const val = maxVal - (range / 4) * i;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('$' + Math.round(val).toLocaleString(), padding.left - 8, y + 4);
  }

  // Points
  const divisor = values.length > 1 ? values.length - 1 : 1;
  const points = values.map((v, i) => ({
    x: padding.left + (i / divisor) * chartW,
    y: padding.top + chartH - ((v - minVal) / range) * chartH,
  }));

  // Area fill gradient
  const grad = ctx.createLinearGradient(0, padding.top, 0, h - padding.bottom);
  grad.addColorStop(0, 'rgba(74,158,255,0.3)');
  grad.addColorStop(1, 'rgba(74,158,255,0.02)');
  ctx.beginPath();
  ctx.moveTo(points[0].x, h - padding.bottom);
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.lineTo(points[points.length - 1].x, h - padding.bottom);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.strokeStyle = '#4a9eff';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Current value dot
  const last = points[points.length - 1];
  ctx.beginPath();
  ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#4a9eff';
  ctx.fill();
}

// ---- Tech Stack ----
export function renderTechStack(container: HTMLElement): void {
  container.innerHTML = `
    <div class="tech-section">
      <h3 class="tech-title">Built With</h3>
      <div class="tech-grid">
        ${TECH_STACK.map(t => `
          <div class="tech-card">
            <div class="tech-icon">${t.icon}</div>
            <div class="tech-name">${t.name}</div>
            <div class="tech-desc">${t.description}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
