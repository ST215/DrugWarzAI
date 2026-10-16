// ============================================
// DRUG WARZ - UI Renderer
// ============================================

import { DRUGS, LOCATIONS, WEAPONS, PROPERTIES, CITY_ITEMS, TEAMMATE_TYPES, NPC_DEALERS, LOAN_SHARK, TECH_STACK, HELP_SECTIONS, PRECURSORS, RECIPES, LAB_UPGRADES, TERRITORY_LEVELS, PLUG_BUYOUT_TRUST } from './data.ts';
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
  getBankInterest,
  getLoanSharkThresholds,
  getWealthPressure,
  getWealthEventChance,
  calculateScore,
  isKingpin,
} from './game.ts';
import type { GameState, EncounterType, GameEvent, HighScoreEntry, NetWorthEntry } from './types.ts';

// ---- Helpers ----
function $(sel: string, parent: Document | HTMLElement = document): HTMLElement | null { return parent.querySelector(sel); }
function money(n: number): string { return '$' + Math.round(n).toLocaleString(); }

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
    <h1 class="game-title">DRUG <span class="warz">WARZ</span></h1>
    <p class="title-subtitle">Buy Low. Sell High. Survive.</p>
    <p class="title-tagline">A classic reimagined for the modern browser. No frameworks. Pure code.</p>
    <div class="title-buttons">
      <button class="btn btn-primary btn-full" id="btn-new-game">New Game</button>
      <button class="btn btn-full" id="btn-continue" style="display:none">Continue</button>
      <button class="btn btn-full" id="btn-high-scores">High Scores</button>
      <button class="btn btn-full" id="btn-help-title">How to Play</button>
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
export function renderModeScreen(container: HTMLElement, handlers: { onSelectMode: (mode: string) => void; onBack: () => void }): void {
  container.innerHTML = `
    <h2 style="font-size:1.6rem;font-weight:800;">Choose Your Hustle</h2>
    <div class="mode-cards">
      <div class="mode-card" id="mode-classic">
        <div class="mode-icon">&#9200;</div>
        <div class="mode-title">Classic</div>
        <div class="mode-desc">30 days to make your fortune. Pay off your debt, stack cash, and get out alive.</div>
      </div>
      <div class="mode-card" id="mode-endless">
        <div class="mode-icon">&#9854;</div>
        <div class="mode-title">Endless</div>
        <div class="mode-desc">No time limit. Build an empire at your own pace. See how high you can climb.</div>
      </div>
    </div>
    <button class="btn" id="btn-back-title" style="margin-top:1.5rem;">Back</button>
  `;
  $('#mode-classic', container)!.addEventListener('click', () => handlers.onSelectMode('classic'));
  $('#mode-endless', container)!.addEventListener('click', () => handlers.onSelectMode('endless'));
  $('#btn-back-title', container)!.addEventListener('click', handlers.onBack);
}

// ---- HUD ----
/** Compact money for tight spaces: $950, $12.4K, $3.2M, $1.05B */
export function moneyShort(n: number): string {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  // Round first, then pick the unit, so $999,999 reads $1.00M (not $1000.0K)
  const units: [number, string][] = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [size, unit] of units) {
    const digits = unit === 'K' ? 1 : a >= size * 10 ? 1 : 2;
    const rounded = Number((a / size).toFixed(digits));
    if (unit === 'K' ? a >= 1e4 : rounded >= 1) {
      if (rounded >= 1000 && unit !== 'B') continue;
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
      </div>
    </div>
  `;
}

// ---- Game Nav ----
export const GAME_TABS = [
  { id: 'market', label: 'Market', icon: '📈' },
  { id: 'inventory', label: 'Stash', icon: '🎒' },
  { id: 'travel', label: 'Travel', icon: '✈️' },
  { id: 'plugs', label: 'Plugs', icon: '🤝' },
  { id: 'team', label: 'Crew', icon: '👥' },
  { id: 'shop', label: 'Shop', icon: '🛒' },
  { id: 'finance', label: 'Bank', icon: '🏦' },
  { id: 'stats', label: 'Stats', icon: '📊' },
  { id: 'help', label: 'Help', icon: '❔' },
] as const;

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
    btn.innerHTML = `<span class="nav-icon" aria-hidden="true">${tab.icon}</span><span class="nav-label">${tab.label}</span>${badges[tab.id] ? '<span class="nav-badge"></span>' : ''}`;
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
  const recentLogs = (state.eventsLog || []).slice(-6).reverse();
  const logHtml = recentLogs.length > 0
    ? `<details class="msg-log"><summary>Recent: Day ${recentLogs[0].day} — ${recentLogs[0].event}</summary>${recentLogs.slice(1).map(e => `<div class="msg-log-item"><span class="msg-log-day">Day ${e.day}</span> ${e.event}${e.cashLost ? ` — lost ${money(e.cashLost)}` : ''}</div>`).join('')}</details>`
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

  container.innerHTML = `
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
  container.innerHTML = `
    <div class="finance-grid">
      <div class="finance-card">
        <h3>Bank</h3>
        <div class="finance-amount" style="color:var(--accent)">${money(state.bank)}</div>
        <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:0.4rem;">Cash on hand: ${money(state.cash)}${propIncome > 0 ? ` | Property income: ${money(propIncome)}/day` : ''}</p>
        <p style="font-size:0.75rem;color:var(--orange);margin-bottom:0.25rem;">20% laundering fee on deposits</p>
        <p style="font-size:0.75rem;color:var(--text-muted);margin-bottom:0.75rem;">Interest: 1.5%/day on the first $100K, 0.5% to $1M, 0.1% above${state.bank > 0 ? ` · earning ${money(getBankInterest(state.bank))}/day` : ''}</p>
        <div class="finance-input-group">
          <input type="number" inputmode="numeric" class="finance-input" id="bank-amount" placeholder="Amount" min="1">
          <button class="btn btn-small btn-success" id="btn-deposit">Deposit</button>
          <button class="btn btn-small" id="btn-withdraw">Withdraw</button>
        </div>
        <div style="display:flex;gap:4px;margin-top:4px;">
          <button class="btn btn-small btn-full" id="btn-deposit-all">Deposit All</button>
          <button class="btn btn-small btn-full" id="btn-withdraw-all">Withdraw All</button>
        </div>
      </div>
      <div class="finance-card">
        <h3>Loan Shark</h3>
        <div class="finance-amount" style="color:var(--red)">${state.debt > 0 ? money(state.debt) : 'PAID OFF'}</div>
        <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:0.5rem;">Interest: ${Math.round((state.currentInterestRate || LOAN_SHARK.interestRate) * 100)}% per day${state.loansRepaid > 0 ? ` | Loans repaid: ${state.loansRepaid}` : ''}</p>
        <p style="font-size:0.75rem;color:var(--text-secondary);margin-bottom:0.75rem;">${(() => {
          const { warning, violence } = getLoanSharkThresholds(state);
          if (state.debt > violence) return '🚨 Enforcers are coming. They take 60% of your cash — and beat you if that isn\'t enough.';
          if (state.debt > warning) return `Getting impatient. Enforcers come at ${money(violence)}.`;
          if (state.debt > 0) return `Pay it off early. Warnings at ${money(warning)}, enforcers at ${money(violence)}.`;
          return state.loansRepaid > 0 ? 'Need more cash? Borrow again — bigger stakes.' : 'You are free.';
        })()}</p>
        ${state.debt > 0 ? `
          <div class="finance-input-group">
            <input type="number" inputmode="numeric" class="finance-input" id="debt-amount" placeholder="Amount" min="1">
            <button class="btn btn-small btn-danger" id="btn-pay-debt">Pay</button>
          </div>
          <button class="btn btn-small btn-full btn-danger" id="btn-pay-all" style="margin-top:4px;">Pay Max</button>
        ` : `
          <div style="margin-top:8px;">
            <p style="font-size:0.75rem;color:var(--text-muted);margin-bottom:6px;">Max loan: ${money(getMaxLoan(state))} (based on net worth)</p>
            <div class="finance-input-group">
              <input type="number" inputmode="numeric" class="finance-input" id="loan-amount" placeholder="Amount" min="5000" max="${getMaxLoan(state)}" value="${Math.min(5000, getMaxLoan(state))}">
              <button class="btn btn-small btn-warning" id="btn-borrow">Borrow</button>
            </div>
            <div id="loan-rate-preview" style="font-size:0.75rem;color:var(--orange);margin-top:4px;">Rate: ${Math.round(getLoanInterestRate(state, 5000) * 100)}% daily</div>
            <div style="display:flex;gap:4px;margin-top:6px;">
              <button class="btn btn-small btn-full btn-warning" data-loan-preset="25">25%</button>
              <button class="btn btn-small btn-full btn-warning" data-loan-preset="50">50%</button>
              <button class="btn btn-small btn-full btn-warning" data-loan-preset="100">Max</button>
            </div>
          </div>
        `}
      </div>
    </div>
    ${(() => {
      const nw = getNetWorth(state);
      const pressure = getWealthPressure(nw);
      return pressure > 0 ? `
        <div class="finance-card pressure-card">
          <h3>Mo Money, Mo Problems</h3>
          <div class="pressure-bar"><div style="width:${Math.round(pressure * 100)}%"></div></div>
          <p style="font-size:0.8rem;color:var(--text-secondary);">Your money draws attention: ~${Math.round(getWealthEventChance(nw) * 100)}% daily chance of lawyers, raids, seizures and shakedowns. Cash on hand is the easiest target — banks and property are harder to touch.</p>
        </div>` : '';
    })()}
    <div class="finance-card retire-card">
      <h3>Walk Away</h3>
      <p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:0.75rem;">${state.mode === 'endless' ? 'Endless has no finish line. Retire whenever you like to lock in your score.' : 'Cash out early and lock in your score now.'} Score today: <b>${calculateScore(state).toLocaleString()}</b></p>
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
  }

  // Dynamic loan controls (when debt is 0)
  if (state.debt <= 0) {
    const loanInput = $('#loan-amount', container) as HTMLInputElement | null;
    const ratePreview = $('#loan-rate-preview', container);
    const maxLoan = getMaxLoan(state);

    if (loanInput) {
      loanInput.addEventListener('input', () => {
        const amt = parseInt(loanInput.value) || 5000;
        const rate = getLoanInterestRate(state, Math.min(amt, maxLoan));
        if (ratePreview) ratePreview.textContent = `Rate: ${Math.round(rate * 100)}% daily`;
      }, { signal });
    }

    $('#btn-borrow', container)?.addEventListener('click', () => {
      const amt = parseInt(loanInput?.value || '0') || 0;
      if (amt > 0 && handlers.onBorrowLoan) handlers.onBorrowLoan(amt);
    }, { signal });

    container.addEventListener('click', (e) => {
      const presetBtn = (e.target as HTMLElement).closest('[data-loan-preset]') as HTMLElement | null;
      if (presetBtn && loanInput) {
        const pct = parseInt(presetBtn.dataset.loanPreset!);
        const amt = pct === 100 ? maxLoan : Math.round(maxLoan * (pct / 100));
        loanInput.value = String(Math.max(5000, amt));
        loanInput.dispatchEvent(new Event('input'));
      }
    }, { signal });
  }
}

// ---- Combat UI ----
export function renderCombat(overlay: HTMLElement, state: GameState): void {
  const combat = state.combat;
  if (!combat) return;
  const enc = combat.encounter;
  const hpPct = Math.max(0, (combat.enemyHP / combat.enemyMaxHP) * 100);
  const canBribe = enc.bribeCost > 0;
  const bribeCost = Math.round(state.cash * enc.bribeCost * (state.hasBribeKit ? 0.5 : 1));
  const fleePct = Math.round(getFleeChance(state) * 100);
  const law = enc.bribeCost > 0;
  const modal = $('.event-modal', overlay)!;
  modal.className = 'event-modal combat-modal';
  modal.onclick = null;
  modal.oninput = null;

  modal.innerHTML = `
    <div class="event-title danger">${enc.emoji} ${enc.name}</div>
    <div style="margin-bottom:1rem;">
      <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:4px;">Enemy HP</div>
      <div class="health-bar-container" style="height:8px;margin-bottom:4px;">
        <div class="health-bar ${hpPct < 25 ? 'danger' : hpPct < 50 ? 'warning' : ''}" style="width:${hpPct}%"></div>
      </div>
      <div style="font-size:0.85rem;">${combat.enemyHP}/${combat.enemyMaxHP}</div>
    </div>
    <div class="combat-log" style="background:var(--bg-input);border-radius:6px;padding:0.75rem;margin-bottom:1rem;max-height:120px;overflow-y:auto;font-size:0.85rem;text-align:left;">
      ${combat.log.map(l => `<div>${l}</div>`).join('')}
    </div>
    <div class="combat-you">You: ❤️ ${state.health}${state.armor > 0 ? ` · 🦺 ${state.armor}` : ''} · ${state.weapon.emoji} ${state.weapon.name}${state.weapon.ammoCapacity ? ` (${state.ammo}/${state.weapon.ammoCapacity})` : ''}</div>
    <div class="combat-actions">
      <button class="btn btn-danger" id="combat-fight">⚔️ Fight</button>
      <button class="btn" id="combat-run">🏃 Run ${fleePct}%</button>
      <button class="btn btn-warning" id="combat-bribe" ${!canBribe || bribeCost > state.cash ? 'disabled' : ''}>💵 Bribe${canBribe ? ` ${moneyShort(bribeCost)}` : ''}</button>
      <button class="btn" id="combat-surrender" title="${law ? 'Lose your stash and 15% of your cash. -15 heat.' : 'Hand over your stash and 25% of your cash.'}">🏳️ ${law ? 'Surrender' : 'Give up stash'}</button>
    </div>
    <div class="combat-hint">Each failed run makes the next more likely. Giving up costs your stash, not your life.</div>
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
export function renderEvent(overlay: HTMLElement, eventData: GameEvent): void {
  const isStrike = eventData.type === 'government_strike';
  const titleClass = isStrike ? 'danger' :
    eventData.type === 'milestone' ? 'success' :
    eventData.type === 'loan_shark' || eventData.type === 'turf_war' ? 'warning' :
    eventData.type === 'windfall' || eventData.type === 'teammate' ? (eventData.title.includes('BUSTED') || eventData.title.includes('FLED') ? 'danger' : 'success') : 'info';

  const modal = $('.event-modal', overlay)!;
  modal.className = `event-modal ${isStrike ? 'government-strike' : ''} ${eventData.type === 'milestone' ? 'milestone' : ''}`;
  modal.onclick = null;
  modal.oninput = null;

  // Render choice buttons if event has choices, otherwise show Continue
  let buttonsHtml: string;
  if (eventData.choices && eventData.choices.length > 0) {
    buttonsHtml = `<div class="event-choices">${eventData.choices.map((c, i) =>
      `<button class="btn btn-primary event-choice-btn" data-choice-idx="${i}">${c.label}</button>`
    ).join('')}</div>`;
  } else {
    buttonsHtml = `<button class="btn btn-primary" id="btn-dismiss-event">Continue</button>`;
  }

  modal.innerHTML = `
    <div class="event-title ${titleClass}">${eventData.title}</div>
    <div class="event-message">${eventData.message}</div>
    ${eventData.details?.length ? `<div class="event-details">${eventData.details.join('<br>')}</div>` : ''}
    ${buttonsHtml}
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
      <div class="stat-card"><div class="stat-label">Net Worth</div><div class="stat-value">${money(netWorth)}</div></div>
      <div class="stat-card"><div class="stat-label">Days</div><div class="stat-value">${state.day}</div></div>
      <div class="stat-card"><div class="stat-label">Health</div><div class="stat-value">${state.health}%</div></div>
      <div class="stat-card"><div class="stat-label">Peak Cash</div><div class="stat-value">${money(state.highestCash)}</div></div>
      <div class="stat-card"><div class="stat-label">Kills</div><div class="stat-value">${state.kills}</div></div>
      <div class="stat-card"><div class="stat-label">Properties</div><div class="stat-value">${getOwnedProperties(state).length}</div></div>
      <div class="stat-card"><div class="stat-label">Gov Strikes</div><div class="stat-value">${state.governmentStrikes}</div></div>
      <div class="stat-card"><div class="stat-label">Territory</div><div class="stat-value">${territories}/${NPC_DEALERS.length}${state.kingpin ? ' 👑' : ''}</div></div>
    </div>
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

  // Draw net worth chart in game over stats if available
  const history = state.stats?.netWorthHistory || [];
  if (history.length >= 1) {
    requestAnimationFrame(() => {
      const canvas = container.querySelector('#stats-chart') as HTMLCanvasElement | null;
      if (canvas) drawNetWorthChart(canvas, history);
    });
  }

  $('#btn-save-score', container)!.addEventListener('click', () => {
    const name = ($('#player-name', container) as HTMLInputElement).value.trim() || 'ANON';
    handlers.onSaveScore(name, state.score, state.mode, state.day);
  });
  $('#btn-play-again', container)!.addEventListener('click', handlers.onPlayAgain);
  $('#btn-main-menu', container)!.addEventListener('click', handlers.onMainMenu);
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
  let h = '<h2 style="margin-bottom:1rem;">How to Play</h2>';
  for (const section of HELP_SECTIONS) {
    h += `
      <div class="help-section">
        <h3 class="help-title">${section.title}</h3>
        <p class="help-content">${section.content}</p>
      </div>`;
  }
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

export function renderStats(container: HTMLElement, state: GameState): void {
  container.innerHTML = `
    <h2 style="margin-bottom:var(--space-md);">Empire Stats</h2>
    ${generateStatsHTML(state)}
  `;

  const history = state.stats?.netWorthHistory || [];
  if (history.length >= 1) {
    requestAnimationFrame(() => {
      const canvas = container.querySelector('#stats-chart') as HTMLCanvasElement | null;
      if (canvas) drawNetWorthChart(canvas, history);
    });
  }
}

function drawNetWorthChart(canvas: HTMLCanvasElement, history: NetWorthEntry[]): void {
  const ctx = canvas.getContext('2d')!;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement!.getBoundingClientRect();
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
