// ============================================
// DRUG WARZ - UI Renderer
// ============================================

import { DRUGS, LOCATIONS, WEAPONS, PROPERTIES, CITY_ITEMS, PLUG_TYPES, NPC_DEALERS, LOAN_SHARK, TECH_STACK, HELP_SECTIONS } from './data.ts';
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
} from './game.ts';
import type { GameState, EncounterType, GameEvent, HighScoreEntry, NetWorthEntry } from './types.ts';

// ---- Helpers ----
function $(sel: string, parent: Document | HTMLElement = document): HTMLElement | null { return parent.querySelector(sel); }
function money(n: number): string { return '$' + Math.round(n).toLocaleString(); }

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
export function renderHUD(hudEl: HTMLElement, state: GameState): void {
  const healthPct = (state.health / state.maxHealth) * 100;
  const healthClass = healthPct < 25 ? 'danger' : healthPct < 50 ? 'warning' : '';
  const heatPct = state.heat;
  const heatClass = heatPct >= 70 ? 'critical' : '';
  const dayLabel = state.mode === 'classic' ? `${state.day}/${state.maxDays}` : `${state.day}`;

  hudEl.innerHTML = `
    <div class="hud-grid">
      <div class="hud-item">
        <div class="hud-label">Cash</div>
        <div class="hud-value cash" id="hud-cash">${money(state.cash)}</div>
      </div>
      <div class="hud-item">
        <div class="hud-label">Bank</div>
        <div class="hud-value">${money(state.bank)}</div>
      </div>
      <div class="hud-item">
        <div class="hud-label">Debt</div>
        <div class="hud-value debt">${state.debt > 0 ? money(state.debt) : 'PAID'}</div>
      </div>
      <div class="hud-item">
        <div class="hud-label">Day</div>
        <div class="hud-value">${dayLabel}</div>
      </div>
      <div class="hud-item">
        <div class="hud-label">Location</div>
        <div class="hud-value location">${state.location.name}</div>
      </div>
      <div class="hud-item">
        <div class="hud-label">Health</div>
        <div class="hud-value health">${state.health}%</div>
        <div class="health-bar-container"><div class="health-bar ${healthClass}" style="width:${healthPct}%"></div></div>
      </div>
      <div class="hud-item">
        <div class="hud-label">Fed Heat</div>
        <div class="hud-value" style="color:var(--orange)">${heatPct}%</div>
        <div class="heat-bar-container"><div class="heat-bar ${heatClass}" style="width:${heatPct}%"></div></div>
      </div>
      <div class="hud-item">
        <div class="hud-label">Net Worth</div>
        <div class="hud-value">${money(getNetWorth(state))}</div>
      </div>
    </div>
  `;
}

// ---- Game Nav ----
export function renderGameNav(navEl: HTMLElement, activeTab: string, handlers: { onTabChange: (tab: string) => void }): void {
  const tabs = [
    { id: 'market', label: 'Market' },
    { id: 'inventory', label: 'Inventory' },
    { id: 'travel', label: 'Travel' },
    { id: 'shop', label: 'Shop' },
    { id: 'team', label: 'Team' },
    { id: 'plugs', label: 'Plugs' },
    { id: 'finance', label: 'Bank' },
    { id: 'stats', label: 'Stats' },
    { id: 'help', label: '?' },
  ];
  navEl.innerHTML = '';
  // Home link
  const homeLink = document.createElement('a');
  homeLink.href = '/';
  homeLink.className = 'nav-home-link';
  homeLink.textContent = 'DRUG WARZ';
  navEl.appendChild(homeLink);
  for (const tab of tabs) {
    const btn = document.createElement('button');
    btn.className = `nav-btn ${tab.id === activeTab ? 'active' : ''}`;
    btn.textContent = tab.label;
    btn.addEventListener('click', () => handlers.onTabChange(tab.id));
    navEl.appendChild(btn);
  }
}

// ---- Market Tab (Bloomberg Terminal Style) ----
export function renderMarket(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const signal = freshSignal();
  // Build message log from eventsLog (most recent first, last 8)
  const recentLogs = (state.eventsLog || []).slice(-8).reverse();
  let logHtml = '';
  if (recentLogs.length > 0) {
    const items = recentLogs.map(e => `<div class="msg-log-item"><span class="msg-log-day">Day ${e.day}</span> ${e.event}${e.cashLost ? ` — lost $${e.cashLost.toLocaleString()}` : ''}${e.healthLost ? ` — ${e.healthLost} HP` : ''}</div>`).join('');
    logHtml = `<div class="msg-log">${items}</div>`;
  }

  let rows = '';
  for (const drug of DRUGS) {
    const price = state.prices[drug.id];
    const owned = state.inventory[drug.id] || 0;
    const history = state.priceHistory[drug.id] || [];
    const { change, pct } = getPriceChange(state, drug.id);
    const { high, low } = getSessionHighLow(state, drug.id);
    const purity = state.purity?.[drug.id];

    let priceClass = 'price-stable', arrow = '';
    if (history.length > 0) {
      if (change > 0) { priceClass = 'price-up'; arrow = ' ▲'; }
      else if (change < 0) { priceClass = 'price-down'; arrow = ' ▼'; }
    }
    const isExtreme = drug.category === 'extreme' ? 'drug-extreme' : '';
    const spark = sparklineSVG([...history, price]);
    const maxBuy = Math.min(getInventorySpace(state), Math.floor(state.cash / price));

    // Price change display (vs. previous day)
    const changeSign = change >= 0 ? '+' : '';
    const changeHtml = history.length > 0
      ? `<div class="bloomberg-change ${change >= 0 ? 'change-up' : 'change-down'}">${changeSign}${money(change)} (${changeSign}${pct.toFixed(1)}%) <span class="change-label">vs prev</span></div>`
      : '';

    // Session range
    const rangeHtml = `<div class="bloomberg-range"><span class="range-label">H:</span>${money(high)} <span class="range-label">L:</span>${money(low)}</div>`;

    // Purity display with color coding
    let purityColor = 'var(--red)';
    if (purity >= 70) purityColor = 'var(--green)';
    else if (purity >= 50) purityColor = 'var(--yellow)';
    const purityHtml = purity ? `<span class="drug-purity" style="color:${purityColor}" title="Purity affects sell price">${purity}% pure</span>` : '';

    // Position info (if owned)
    let positionHtml = '';
    let nameColorStyle = '';
    let mobilePnlHtml = '';
    if (owned > 0) {
      const avgCost = getAvgCost(state, drug.id);
      const marketVal = owned * price;
      const costVal = avgCost * owned;
      const pnl = marketVal - costVal;
      const pnlPct = costVal > 0 ? (pnl / costVal) * 100 : 0;
      const pnlClass = pnl >= 0 ? 'pnl-profit' : 'pnl-loss';
      // Color drug name by position: green if profitable, red if underwater
      nameColorStyle = pnl >= 0 ? 'color:var(--green);' : 'color:var(--red);';
      positionHtml = `
        <div class="bloomberg-position">
          <span class="pos-qty">${owned}</span>
          <span class="pos-avg">Avg: ${money(Math.round(avgCost))}</span>
          <span class="pos-pnl ${pnlClass}">${pnl >= 0 ? '+' : ''}${money(Math.round(pnl))} (${pnl >= 0 ? '+' : ''}${pnlPct.toFixed(1)}%)</span>
        </div>`;
      // Compact P&L for mobile (visible when position column is hidden)
      mobilePnlHtml = `<span class="mobile-pnl ${pnlClass}">${pnl >= 0 ? '+' : ''}${money(Math.round(pnl))}</span>`;
    }

    rows += `
      <tr class="${isExtreme}" data-drug="${drug.id}">
        <td>
          <div class="drug-name">
            <span class="drug-emoji">${drug.emoji}</span>
            <div class="drug-label">
              <span${nameColorStyle ? ` style="${nameColorStyle}"` : ''}>${drug.name}</span>
              <span class="drug-category">${drug.category} ${purityHtml}</span>
            </div>
          </div>
        </td>
        <td>
          <div class="bloomberg-price-cell">
            <span class="price ${priceClass}">${money(price)}${arrow}</span>
            ${changeHtml}
            ${mobilePnlHtml}
          </div>
        </td>
        <td>
          <div class="bloomberg-trend">
            ${rangeHtml}
            ${spark}
          </div>
        </td>
        <td>${positionHtml || '<span class="pos-empty">-</span>'}</td>
        <td>
          <div class="drug-actions">
            <button class="btn btn-small qty-btn" data-action="dec" data-drug="${drug.id}">−</button>
            <input type="number" inputmode="numeric" class="qty-input" id="qty-${drug.id}" value="1" min="1" max="${Math.max(maxBuy, owned)}" data-price="${price}">
            <button class="btn btn-small qty-btn" data-action="inc" data-drug="${drug.id}">+</button>
            <button class="btn btn-small btn-success" data-action="buy" data-drug="${drug.id}" ${maxBuy <= 0 ? 'disabled' : ''}>Buy</button>
            <button class="btn btn-small btn-danger" data-action="sell" data-drug="${drug.id}" ${owned <= 0 ? 'disabled' : ''}>Sell</button>
            <button class="btn btn-small btn-max" data-action="setmax" data-drug="${drug.id}" ${maxBuy <= 0 && owned <= 0 ? 'disabled' : ''} title="Sets quantity to max buy or max sell">MAX</button>
          </div>
          <div class="trade-preview" id="preview-${drug.id}"></div>
        </td>
      </tr>`;
  }

  const territoryHere = state.territories?.[state.location.id];
  const territoryBadge = territoryHere ? ' &nbsp;|&nbsp; <span class="territory-badge">🏴 Territory -10% buys</span>' : '';

  container.innerHTML = `
    ${logHtml}
    <div class="market-bar">
      <div class="inventory-stats">
        Carrying: ${getInventoryCount(state)}/${state.inventorySize} &nbsp;|&nbsp; Value: ${money(getInventoryValue(state))}${territoryBadge}
      </div>
      <button class="btn btn-small" id="btn-stay-night" title="Stay in ${state.location.name} overnight. Advances 1 day, refreshes prices.">🌙 Stay the Night</button>
    </div>
    <table class="market-table bloomberg">
      <thead><tr><th>Drug</th><th>Price</th><th>Range</th><th>Position</th><th>Trade</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  // Stay the night button
  container.querySelector('#btn-stay-night')!.addEventListener('click', () => {
    if (handlers.onStayNight) handlers.onStayNight();
  }, { signal });

  // Live trade preview on qty input changes
  container.querySelectorAll<HTMLInputElement>('.qty-input').forEach(input => {
    input.addEventListener('input', () => {
      const drugId = input.id.replace('qty-', '');
      const qty = parseInt(input.value) || 0;
      const price = parseInt(input.dataset.price || '0') || 0;
      const preview = container.querySelector(`#preview-${drugId}`);
      if (preview && qty > 0) {
        const total = qty * price;
        preview.textContent = `${qty} × ${money(price)} = ${money(total)}`;
      } else if (preview) {
        preview.textContent = '';
      }
    }, { signal });
  });

  // Event delegation for market table
  container.querySelector('.market-table')!.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('[data-action]') as HTMLElement | null;
    if (!btn) return;
    const action = btn.dataset.action;
    const drugId = btn.dataset.drug;
    const qtyInput = container.querySelector(`#qty-${drugId}`) as HTMLInputElement;

    if (action === 'inc') {
      qtyInput.value = String(Math.min(parseInt(qtyInput.value || '0') + 1, parseInt(qtyInput.max) || 9999));
      qtyInput.dispatchEvent(new Event('input'));
      return;
    }
    if (action === 'dec') {
      qtyInput.value = String(Math.max(parseInt(qtyInput.value || '2') - 1, 1));
      qtyInput.dispatchEvent(new Event('input'));
      return;
    }
    if (action === 'setmax') {
      const owned = state.inventory[drugId!] || 0;
      if (owned > 0) {
        qtyInput.value = String(owned);
      } else {
        const price = state.prices[drugId!];
        const maxQty = Math.min(getInventorySpace(state), Math.floor(state.cash / price));
        qtyInput.value = String(Math.max(maxQty, 1));
      }
      qtyInput.dispatchEvent(new Event('input'));
      return;
    }

    let qty = parseInt(qtyInput?.value) || 1;
    if (action === 'buy') {
      handlers.onBuy(drugId, qty);
    } else if (action === 'sell') {
      handlers.onSell(drugId, qty);
    }
  }, { signal });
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

      html += `
        <div class="location-card ${isCurrent ? 'current' : ''}" data-loc="${loc.id}" style="--card-color:${loc.color};">
          <div class="location-name">${loc.name}</div>
          <div class="location-desc">${loc.description}</div>
          <div class="location-danger">Danger: <span class="danger-dots">${dangerDots}</span>${emptyDots}</div>
          ${costLabel}
        </div>`;
    }
    html += '</div>';
  }

  container.innerHTML = html;

  container.querySelectorAll<HTMLElement>('.location-card:not(.current)').forEach(card => {
    card.addEventListener('click', () => handlers.onTravel(card.dataset.loc));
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
  }, { signal });
}

// ---- Team Tab (formerly Plugs) ----
export function renderPlugs(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const signal = freshSignal();
  // Hire section
  let hireRows = '';
  for (const pt of PLUG_TYPES) {
    hireRows += `
      <div class="shop-item">
        <div class="shop-item-info">
          <span style="font-size:1.3rem;">${pt.emoji}</span>
          <div>
            <div class="shop-item-name">${pt.name}</div>
            <div class="shop-item-desc">${pt.description}</div>
            <div class="shop-item-stats">Speed: ${Math.round(pt.sellSpeed * 100)}% | Loyalty: ${Math.round(pt.loyalty * 100)}% | Daily: ${money(pt.dailyPay)}</div>
          </div>
        </div>
        <button class="btn btn-small btn-primary" data-hire="${pt.id}" ${pt.hireCost > state.cash ? 'disabled' : ''}>${money(pt.hireCost)}</button>
      </div>`;
  }

  // Active plugs
  let plugRows = '';
  if (state.plugs.length === 0) {
    plugRows = '<div class="inventory-empty">No underlings. Hire some muscle.</div>';
  } else {
    for (const plug of state.plugs) {
      const pt = PLUG_TYPES.find(p => p.id === plug.type);
      const drugName = plug.drugId ? (getDrugById(plug.drugId)?.name || plug.drugId) : 'None';
      const statusColors = { idle: 'var(--text-secondary)', working: 'var(--green)', busted: 'var(--red)', fled: 'var(--orange)' };

      const fledInfo = plug.status === 'fled' && plug.huntAvailable
        ? `Stole ${money(plug.stolenEarnings || 0)}. Can be hunted down.`
        : '';
      plugRows += `
        <div class="shop-item">
          <div class="shop-item-info">
            <span style="font-size:1.3rem;">${pt?.emoji || '👤'}</span>
            <div>
              <div class="shop-item-name">${plug.name} <span style="color:${statusColors[plug.status]};font-size:0.8rem;">[${plug.status}]</span></div>
              <div class="shop-item-stats">${plug.status === 'working' ? `Selling: ${drugName} (${plug.drugQty} left) | Earned: ${money(plug.earnings)}` : plug.status === 'idle' ? 'Waiting for product' : fledInfo}</div>
            </div>
          </div>
          <div style="display:flex;gap:4px;">
            ${plug.status === 'idle' ? `<button class="btn btn-small btn-primary" data-assign-plug="${plug.id}">Assign</button>` : ''}
            ${plug.earnings > 0 ? `<button class="btn btn-small btn-success" data-collect-plug="${plug.id}">Collect ${money(plug.earnings)}</button>` : ''}
            ${plug.status === 'fled' && plug.huntAvailable ? `<button class="btn btn-small btn-warning" data-hunt-plug="${plug.id}">Hunt Down</button>` : ''}
          </div>
        </div>`;
    }
  }

  const hasIdlePlugs = state.plugs.some(p => p.status === 'idle');
  const hasInventory = Object.keys(state.inventory).some(id => state.inventory[id] > 0);

  container.innerHTML = `
    <div class="shop-section">
      <h3>Hire Underlings</h3>
      <div class="shop-grid">${hireRows}</div>
    </div>
    <div class="shop-section">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--space-md);padding-bottom:var(--space-sm);border-bottom:1px solid var(--border);">
        <h3 style="margin:0;border:0;padding:0;">Your Crew (${state.plugs.length})</h3>
        <button class="btn btn-small btn-primary" id="btn-auto-assign" ${!hasIdlePlugs || !hasInventory ? 'disabled' : ''}>Auto-Assign</button>
      </div>
      <div class="shop-grid">${plugRows}</div>
    </div>
  `;

  // Assign overlay for plugs
  container.addEventListener('click', (e) => {
    const hireBtn = (e.target as HTMLElement).closest('[data-hire]') as HTMLElement | null;
    if (hireBtn) return handlers.onHirePlug(hireBtn.dataset.hire);

    const collectBtn = (e.target as HTMLElement).closest('[data-collect-plug]') as HTMLElement | null;
    if (collectBtn) return handlers.onCollectPlug(collectBtn.dataset.collectPlug);

    const assignBtn = (e.target as HTMLElement).closest('[data-assign-plug]') as HTMLElement | null;
    if (assignBtn) return handlers.onAssignPlug(assignBtn.dataset.assignPlug);

    const huntBtn = (e.target as HTMLElement).closest('[data-hunt-plug]') as HTMLElement | null;
    if (huntBtn && handlers.onHuntPlug) return handlers.onHuntPlug(huntBtn.dataset.huntPlug);

    const autoBtn = (e.target as HTMLElement).closest('#btn-auto-assign');
    if (autoBtn && handlers.onAutoAssign) return handlers.onAutoAssign();
  }, { signal });
}

// ---- Plugs Tab (NPC Dealers) ----
export function renderDealers(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const signal = freshSignal();
  const currentLocId = state.location.id;
  const localDealers = NPC_DEALERS.filter(d => d.location === currentLocId);
  const otherDealers = NPC_DEALERS.filter(d => d.location !== currentLocId);

  let localHtml = '';
  if (localDealers.length === 0) {
    localHtml = '<div class="inventory-empty">No major dealers operate in this city.</div>';
  } else {
    for (const dealer of localDealers) {
      const rel = state.dealers[dealer.id] || { status: 'neutral' };
      const statusColors = { neutral: 'var(--text-secondary)', allied: 'var(--green)', hostile: 'var(--red)', defeated: 'var(--purple)' };
      const drug = DRUGS.find(d => d.id === dealer.specialDrug);
      const isDefeated = rel.status === 'defeated';
      const territoryInfo = state.territories?.[dealer.location];
      const statusLabel = isDefeated ? 'TERRITORY YOURS' : rel.status;
      const confrontLabel = rel.status === 'hostile' ? 'Attack' : 'Confront';
      const showConfront = rel.status !== 'allied' && rel.status !== 'defeated';
      localHtml += `
        <div class="shop-item">
          <div class="shop-item-info">
            <span style="font-size:1.5rem;">${dealer.emoji}</span>
            <div>
              <div class="shop-item-name">${dealer.name} <span style="color:${statusColors[rel.status]};font-size:0.8rem;">[${statusLabel}]</span></div>
              <div class="shop-item-desc">${isDefeated ? (dealer.dialogues?.defeated || 'Their operation is finished.') : dealer.personality}</div>
              <div class="shop-item-stats">Specialty: ${drug?.emoji || ''} ${drug?.name || dealer.specialDrug} | Discount: ${Math.round((1 - dealer.bulkDiscount) * 100)}%${territoryInfo ? ' | 🏴 10% territory discount on all buys' : ''}</div>
            </div>
          </div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;">
            <button class="btn btn-small" data-dealer-approach="${dealer.id}">Talk</button>
            ${rel.status === 'neutral' ? `<button class="btn btn-small btn-primary" data-dealer-tribute="${dealer.id}" ${dealer.tributeCost > state.cash ? 'disabled' : ''}>Tribute ${money(dealer.tributeCost)}</button>` : ''}
            ${rel.status === 'allied' ? `<button class="btn btn-small btn-success" data-dealer-bulk="${dealer.id}">Bulk Deal</button>` : ''}
            ${showConfront ? `<button class="btn btn-small btn-danger" data-dealer-confront="${dealer.id}">${confrontLabel}</button>` : ''}
          </div>
        </div>`;
    }
  }

  let globalHtml = '';
  for (const dealer of otherDealers) {
    const rel = state.dealers[dealer.id] || { status: 'neutral' };
    const statusColors = { neutral: 'var(--text-secondary)', allied: 'var(--green)', hostile: 'var(--red)', defeated: 'var(--purple)' };
    const loc = LOCATIONS.find(l => l.id === dealer.location);
    globalHtml += `
      <div class="shop-item" style="opacity:0.7;">
        <div class="shop-item-info">
          <span style="font-size:1.3rem;">${dealer.emoji}</span>
          <div>
            <div class="shop-item-name">${dealer.name} <span style="color:${statusColors[rel.status]};font-size:0.8rem;">[${rel.status}]</span></div>
            <div class="shop-item-stats">Location: ${loc?.name || dealer.location} | Specialty: ${dealer.specialDrug}</div>
          </div>
        </div>
      </div>`;
  }

  container.innerHTML = `
    <div class="shop-section">
      <h3>Dealers in ${state.location.name}</h3>
      <div class="shop-grid">${localHtml}</div>
    </div>
    <div class="shop-section">
      <h3>Known Dealers Worldwide</h3>
      <div class="shop-grid">${globalHtml}</div>
    </div>
  `;

  container.addEventListener('click', (e) => {
    const approachBtn = (e.target as HTMLElement).closest('[data-dealer-approach]') as HTMLElement | null;
    if (approachBtn && handlers.onDealerInteract) {
      return handlers.onDealerInteract(approachBtn.dataset.dealerApproach, 'approach');
    }
    const tributeBtn = (e.target as HTMLElement).closest('[data-dealer-tribute]') as HTMLElement | null;
    if (tributeBtn && handlers.onPayTribute) {
      return handlers.onPayTribute(tributeBtn.dataset.dealerTribute);
    }
    const bulkBtn = (e.target as HTMLElement).closest('[data-dealer-bulk]') as HTMLElement | null;
    if (bulkBtn && handlers.onBulkDeal) {
      return handlers.onBulkDeal(bulkBtn.dataset.dealerBulk);
    }
    const confrontBtn = (e.target as HTMLElement).closest('[data-dealer-confront]') as HTMLElement | null;
    if (confrontBtn && handlers.onDealerInteract) {
      return handlers.onDealerInteract(confrontBtn.dataset.dealerConfront, 'confront');
    }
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
        <p style="font-size:0.75rem;color:var(--orange);margin-bottom:0.75rem;">30% laundering fee on deposits</p>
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
        <p style="font-size:0.75rem;color:var(--text-secondary);margin-bottom:0.75rem;">${state.debt > 20000 ? 'The loan shark is sending enforcers!' : state.debt > 10000 ? 'Getting impatient...' : state.debt > 0 ? 'Pay it off early.' : state.loansRepaid > 0 ? 'Need more cash? Borrow again — bigger stakes.' : 'You are free.'}</p>
        ${state.debt > 0 ? `
          <div class="finance-input-group">
            <input type="number" inputmode="numeric" class="finance-input" id="debt-amount" placeholder="Amount" min="1">
            <button class="btn btn-small btn-danger" id="btn-pay-debt">Pay</button>
          </div>
          <button class="btn btn-small btn-full btn-danger" id="btn-pay-all" style="margin-top:4px;">Pay Max</button>
        ` : `
          <div style="display:flex;flex-direction:column;gap:4px;margin-top:8px;">
            ${LOAN_SHARK.loanTiers.map((tier, i) => {
              const netWorth = state.cash + state.bank - state.debt;
              const disabled = (i === 0 && (state.loansRepaid || 0) < 1) ||
                (i === 1 && netWorth < 20000) ||
                (i === 2 && netWorth < 50000) ||
                (i === 3 && netWorth < 100000);
              return `<button class="btn btn-small btn-full btn-warning" data-borrow="${tier.amount}" ${disabled ? 'disabled' : ''}>Borrow ${tier.label} (${Math.round(tier.interestRate * 100)}% daily)</button>`;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;

  $('#btn-deposit', container)!.addEventListener('click', () => { const a = parseInt(($('#bank-amount', container) as HTMLInputElement).value) || 0; if (a > 0) handlers.onDeposit(a); }, { signal });
  $('#btn-withdraw', container)!.addEventListener('click', () => { const a = parseInt(($('#bank-amount', container) as HTMLInputElement).value) || 0; if (a > 0) handlers.onWithdraw(a); }, { signal });
  $('#btn-deposit-all', container)!.addEventListener('click', () => handlers.onDeposit(state.cash), { signal });
  $('#btn-withdraw-all', container)!.addEventListener('click', () => handlers.onWithdraw(state.bank), { signal });

  if (state.debt > 0) {
    $('#btn-pay-debt', container)?.addEventListener('click', () => { const a = parseInt(($('#debt-amount', container) as HTMLInputElement).value) || 0; if (a > 0) handlers.onPayDebt(a); }, { signal });
    $('#btn-pay-all', container)?.addEventListener('click', () => handlers.onPayDebt(state.cash), { signal });
  }

  // Borrow buttons (when debt is 0)
  container.addEventListener('click', (e) => {
    const borrowBtn = (e.target as HTMLElement).closest('[data-borrow]') as HTMLElement | null;
    if (borrowBtn && handlers.onBorrowLoan) {
      handlers.onBorrowLoan(parseInt(borrowBtn.dataset.borrow!));
    }
  }, { signal });
}

// ---- Combat UI ----
export function renderCombat(overlay: HTMLElement, state: GameState): void {
  const combat = state.combat;
  if (!combat) return;
  const enc = combat.encounter;
  const hpPct = Math.max(0, (combat.enemyHP / combat.enemyMaxHP) * 100);
  const canBribe = enc.bribeCost > 0;
  const modal = $('.event-modal', overlay)!;
  modal.className = 'event-modal';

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
    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
      <button class="btn btn-danger" id="combat-fight">Fight (${state.weapon.emoji} ${state.weapon.name}${state.weapon.ammoCapacity ? ` ${state.ammo}/${state.weapon.ammoCapacity}` : ''})</button>
      <button class="btn" id="combat-run">Run (${Math.round(enc.fleeChance * 100)}%)</button>
      <button class="btn btn-warning" id="combat-bribe" ${!canBribe ? 'disabled' : ''}>Bribe</button>
    </div>
  `;
}

// ---- Assign Plug Overlay ----
export function renderAssignPlugOverlay(overlay: HTMLElement, state: GameState, plugId: string, handlers: Record<string, (...args: any[]) => void>): void {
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
      <div class="shop-item" style="cursor:pointer;" data-give-drug="${drugId}" data-plug-id="${plugId}">
        <div class="shop-item-info">
          <span>${drug.emoji}</span>
          <div>
            <div class="shop-item-name">${drug.name} (x${qty})</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:4px;">
          <input type="number" inputmode="numeric" class="qty-input" value="${qty}" min="1" max="${qty}" style="width:60px;" data-assign-qty="${drugId}" onclick="event.stopPropagation()">
          <button class="btn btn-small btn-success" data-confirm-assign="${drugId}" data-plug="${plugId}">Give</button>
        </div>
      </div>`;
  }

  modal.innerHTML = `
    <div class="event-title info">Assign Product</div>
    <div class="shop-grid" style="max-height:300px;overflow-y:auto;">${options}</div>
    <button class="btn" id="btn-dismiss-event" style="margin-top:1rem;">Cancel</button>
  `;

  modal.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('[data-confirm-assign]') as HTMLElement | null;
    if (!btn) return;
    const drugId = btn.dataset.confirmAssign;
    const pid = btn.dataset.plug;
    const qtyInput = modal.querySelector(`[data-assign-qty="${drugId}"]`) as HTMLInputElement | null;
    const qty = parseInt(qtyInput?.value ?? '1') || 1;
    handlers.onConfirmAssign(pid, drugId, qty);
  });
}

// ---- Event Overlay ----
export function renderEvent(overlay: HTMLElement, eventData: GameEvent): void {
  const isStrike = eventData.type === 'government_strike';
  const titleClass = isStrike ? 'danger' :
    eventData.type === 'loan_shark' ? 'warning' :
    eventData.type === 'windfall' || eventData.type === 'plug' ? (eventData.title.includes('BUSTED') || eventData.title.includes('FLED') ? 'danger' : 'success') : 'info';

  const modal = $('.event-modal', overlay)!;
  modal.className = `event-modal ${isStrike ? 'government-strike' : ''}`;
  modal.innerHTML = `
    <div class="event-title ${titleClass}">${eventData.title}</div>
    <div class="event-message">${eventData.message}</div>
    ${eventData.details?.length ? `<div class="event-details">${eventData.details.join('<br>')}</div>` : ''}
    <button class="btn btn-primary" id="btn-dismiss-event">Continue</button>
  `;
}

// ---- Game Over ----
export function renderGameOver(container: HTMLElement, state: GameState, handlers: Record<string, (...args: any[]) => void>): void {
  const netWorth = getNetWorth(state);
  container.innerHTML = `
    <div class="gameover-title">GAME OVER</div>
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
    </div>
    <div class="highscore-input">
      <input type="text" id="player-name" placeholder="Your name" maxlength="12">
      <button class="btn btn-primary" id="btn-save-score">Save</button>
    </div>
    <div id="highscore-list"></div>
    <div style="margin-top:1.5rem;display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;">
      <button class="btn btn-primary" id="btn-play-again">Play Again</button>
      <button class="btn" id="btn-main-menu">Main Menu</button>
    </div>
  `;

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
export function renderStats(container: HTMLElement, state: GameState): void {
  const stats = state.stats || {};
  const netWorth = getNetWorth(state);
  const profit = (stats.totalRevenue || 0) - (stats.totalSpent || 0);
  const ownedProps = getOwnedProperties(state);
  const alliedDealers = Object.values(state.dealers || {}).filter(d => d.status === 'allied').length;
  const defeatedDealers = Object.values(state.dealers || {}).filter(d => d.status === 'defeated').length;

  // Find most profitable drug (by volume sold — use eventsLog heuristic or totalSells)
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

  // Net worth chart data
  const history = stats.netWorthHistory || [];
  const hasChart = history.length >= 2;

  container.innerHTML = `
    <h2 style="margin-bottom:var(--space-md);">Empire Stats</h2>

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

    <h3 style="margin:var(--space-lg) 0 var(--space-sm);font-size:1rem;">Message Log</h3>
    <div class="stats-full-log">
      ${(state.eventsLog || []).slice().reverse().map(e =>
        `<div class="msg-log-item"><span class="msg-log-day">Day ${e.day}</span> ${e.event}${e.cashLost ? ` — lost $${e.cashLost.toLocaleString()}` : ''}${e.healthLost ? ` — ${e.healthLost} HP` : ''}</div>`
      ).join('')}
      ${(state.eventsLog || []).length === 0 ? '<div style="color:var(--text-muted);padding:1rem;text-align:center;">No events yet.</div>' : ''}
    </div>
  `;

  // Draw net worth chart
  if (hasChart) {
    const canvas = container.querySelector('#stats-chart') as HTMLCanvasElement | null;
    if (canvas) drawNetWorthChart(canvas, history);
  }
}

function drawNetWorthChart(canvas: HTMLCanvasElement, history: NetWorthEntry[]): void {
  const ctx = canvas.getContext('2d')!;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement!.getBoundingClientRect();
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
  const points = values.map((v, i) => ({
    x: padding.left + (i / (values.length - 1)) * chartW,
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
