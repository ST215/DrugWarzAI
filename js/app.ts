// ============================================
// DRUG WARZ - Main Application
// ============================================

import type { GameState, GameEvent } from './types.ts';

import {
  createGameState, buyDrug, sellDrug, travel, stayNight, payDebt, depositBank, withdrawBank,
  buyWeapon, buyAmmo, buyProperty, applyCityItem, hireTeammate, assignDrugsToTeammate, collectFromTeammate, collectAllTeammates, autoAssignTeammates,
  combatAction, saveGame, loadGame, deleteSave, getHighScores, addHighScore, calculateScore,
  interactDealer, payTribute, bulkDeal, borrowLoan, huntTeammate, requestConsignment, repayConsignment,
  applyEventChoice, buyPrecursor, startCook, upgradeLab,
  cutTies, makePeace, buyOutPlug, upgradeTerritory, retire, getBulkDiscount, getMaxFront, getBuyoutCost,
  getFlightRisk, getLoanSharkThresholds,
} from './game.ts';

import { CITY_ITEMS, NPC_DEALERS, DRUGS, LOCATIONS, LOCATION_COORDS } from './data.ts';

import {
  renderTitleScreen, renderModeScreen, renderHUD, renderGameNav, renderMarket,
  renderInventory, renderTravel, renderShop, renderTeammates, renderDealers, renderFinance,
  renderCombat, renderAssignTeammateOverlay, renderEvent, renderGameOver,
  renderHighScores, renderHighScoresInline, renderHelp, renderTechStack, renderStats,
  renderTradeSheet, moneyShort,
} from './ui.ts';

import {
  animateScreenIn, animateScreenOut, staggerIn, flashElement, shake, pulse,
  animateEventIn, animateEventOut, showToast, playBuy, playSell, playTravel, playAlert, playCook,
  ParticleBackground, tickerFlash, animateTravelModal, animateCounter,
} from './animations.ts';

declare global {
  interface Window {
    __DRUGWARZ_DEBUG__?: { getState: () => GameState | null; setState: (s: GameState) => void };
  }
}

// ---- DOM ----
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const screens: Record<string, HTMLElement> = {
  title: $('#screen-title'),
  mode: $('#screen-mode'),
  game: $('#screen-game'),
  gameover: $('#screen-gameover'),
  scores: $('#screen-scores'),
  help: $('#screen-help'),
};
const hud = $('#game-hud');
const gameNav = $('#game-nav');
const gameContent = $('#game-content');
const eventOverlay = $('#event-overlay');
const eventModal = $('.event-modal');
const toastContainer = $('#toast-container');
const techContainer = $('#tech-container');

// ---- State ----
let state: GameState | null = null;
let activeTab: string = 'market';
let previousCash: number = 0;
let eventQueue: GameEvent[] = [];
let processingEvent: boolean = false;
let currentScreen: string | null = null;
/** Last tab+day we animated, so trades don't replay the entrance animation */
let lastAnimated = '';

// ---- Particles ----
const particleBg = new ParticleBackground($('#particles-canvas') as HTMLCanvasElement);
particleBg.init(35);

// ---- Tech Stack (footer) ----
renderTechStack(techContainer);

// ---- Screen Management ----
async function showScreen(name: string): Promise<void> {
  if (currentScreen && screens[currentScreen]) {
    await animateScreenOut(screens[currentScreen]);
  }
  hud.style.display = (name === 'game') ? '' : 'none';
  // The "Built With" footer is for the menus, not the middle of a deal
  techContainer.style.display = (name === 'game') ? 'none' : '';
  document.body.classList.toggle('in-game', name === 'game');
  currentScreen = name;
  window.scrollTo({ top: 0 });
  animateScreenIn(screens[name]);
}

// ---- Navigation ----
function goToTitle(): void {
  const hasSave = !!loadGame();
  renderTitleScreen(screens.title, {
    hasSave,
    onNewGame: goToModeSelect,
    onContinue: () => {
      state = loadGame();
      if (state) { previousCash = state.cash; activeTab = 'market'; showScreen('game'); renderGame(); }
    },
    onHighScores: goToHighScores,
    onHelp: () => {
      renderHelp(screens.help, { onBack: goToTitle });
      showScreen('help');
    },
  });
  showScreen('title');
}

function goToModeSelect(): void {
  renderModeScreen(screens.mode, {
    onSelectMode: (mode) => {
      state = createGameState(mode);
      previousCash = state.cash;
      activeTab = 'market';
      showScreen('game');
      renderGame();
      showToast(toastContainer, `${mode === 'classic' ? 'Classic' : 'Endless'} mode. Good luck.`, 'info');
    },
    onBack: goToTitle,
  });
  showScreen('mode');
}

function goToHighScores(): void {
  renderHighScores(screens.scores, getHighScores(), { onBack: goToTitle });
  showScreen('scores');
}

function goToGameOver(): void {
  if (!state) return;
  deleteSave();
  state.score = calculateScore(state);
  renderGameOver(screens.gameover, state, {
    onSaveScore: (name, score, mode, days) => {
      const scores = addHighScore(name, score, mode, days);
      const el = screens.gameover.querySelector('#highscore-list');
      if (el) renderHighScoresInline(el as HTMLElement, scores);
      showToast(toastContainer, 'Score saved!', 'success');
    },
    onPlayAgain: goToModeSelect,
    onMainMenu: goToTitle,
  });
  showScreen('gameover');
}

// ---- Game Rendering ----
function renderGame(): void {
  if (!state) return;
  renderHUD(hud, state);
  // Animate cash counter if changed
  if (state.cash !== previousCash) {
    const cashEl = document.getElementById('hud-cash');
    if (cashEl) animateCounter(cashEl, previousCash, state.cash, 600, moneyShort);
    previousCash = state.cash;
  }
  renderNav();
  renderTab();
  saveGame(state);
}

/** Nav dots for things that need you: fronts coming due, crew with a pile of cash */
function renderNav(): void {
  if (!state) return;
  const s = state;
  const badges = {
    plugs: s.consignments.some(c => c.dueDay - s.day <= 1),
    team: s.teammates.some(t => getFlightRisk(t) >= 0.05 || (t.status === 'fled' && t.huntAvailable)),
    finance: s.debt > getLoanSharkThresholds(s).warning,
  };
  renderGameNav(gameNav, activeTab, {
    onTabChange: (tab) => { activeTab = tab; renderNav(); renderTab(); window.scrollTo({ top: 0 }); },
  }, badges);
}

function renderTab(): void {
  if (!state) return;
  const animKey = `${activeTab}:${state.day}`;
  const animate = animKey !== lastAnimated;
  lastAnimated = animKey;
  const handlers = {
    onBuy: handleBuy, onSell: handleSell, onTravel: handleTravel, onStayNight: handleStayNight,
    onDeposit: handleDeposit, onWithdraw: handleWithdraw, onPayDebt: handlePayDebt,
    onBuyWeapon: handleBuyWeapon, onBuyAmmo: handleBuyAmmo, onBuyProperty: handleBuyProperty, onBuyItem: handleBuyItem,
    onHireTeammate: handleHireTeammate, onAssignTeammate: handleAssignTeammate, onCollectTeammate: handleCollectTeammate,
    onAutoAssign: handleAutoAssign, onCollectAll: handleCollectAll,
    onDealerInteract: handleDealerInteract, onPayTribute: handlePayTribute, onBulkDeal: handleBulkDeal,
    onBorrowLoan: handleBorrowLoan, onHuntTeammate: handleHuntTeammate,
    onRequestConsignment: handleRequestConsignment, onRepayConsignment: handleRepayConsignment,
    onBuyPrecursor: handleBuyPrecursor, onStartCook: handleStartCook, onUpgradeLab: handleUpgradeLab,
    onOpenTrade: handleOpenTrade, onBuyOut: handleBuyOut, onMakePeace: handleMakePeace, onCutTies: handleCutTies,
    onUpgradeTerritory: handleUpgradeTerritory, onRetire: handleRetire,
  };

  switch (activeTab) {
    case 'market':
      renderMarket(gameContent, state, handlers);
      if (animate) {
        staggerIn(gameContent, 'tbody tr');
        requestAnimationFrame(() => tickerFlash(gameContent));
      }
      break;
    case 'inventory':
      renderInventory(gameContent, state, handlers);
      break;
    case 'travel':
      renderTravel(gameContent, state, handlers);
      if (animate) staggerIn(gameContent, '.location-card');
      break;
    case 'shop':
      renderShop(gameContent, state, handlers);
      break;
    case 'team':
      renderTeammates(gameContent, state, handlers);
      break;
    case 'plugs':
      renderDealers(gameContent, state, handlers);
      break;
    case 'finance':
      renderFinance(gameContent, state, handlers);
      break;
    case 'stats':
      renderStats(gameContent, state);
      break;
    case 'help':
      renderHelp(gameContent);
      break;
  }
}

// ---- Trade Handlers ----
function handleBuy(drugId: string, qty: number): void {
  if (!state) return;
  const result = buyDrug(state, drugId, qty);
  if (result.success) {
    playBuy();
    const displayMsg = result.flavorMessage || result.message;
    showToast(toastContainer, displayMsg, 'success');
    state.eventsLog.push({ day: state.day, event: displayMsg });
    const row = gameContent.querySelector(`tr[data-drug="${drugId}"]`);
    if (row) flashElement(row as HTMLElement, 'rgba(52,199,89,0.15)');
  } else {
    shake(gameContent);
    showToast(toastContainer, result.message, 'error');
  }
  renderGame();
}

function handleSell(drugId: string, qty: number): void {
  if (!state) return;
  const result = sellDrug(state, drugId, qty);
  if (result.success) {
    playSell();
    const displayMsg = result.flavorMessage || result.message;
    showToast(toastContainer, displayMsg, 'success');
    state.eventsLog.push({ day: state.day, event: displayMsg });
    const cashEl = document.getElementById('hud-cash');
    if (cashEl) pulse(cashEl);
  } else {
    shake(gameContent);
    showToast(toastContainer, result.message, 'error');
  }
  renderGame();
}

/** Shared modal reset so one dialog's handlers never leak into the next */
function resetModal(): HTMLElement {
  eventModal.onclick = null;
  eventModal.oninput = null;
  eventModal.className = 'event-modal';
  return eventModal;
}

function closeModal(): Promise<void> {
  resetModal();
  return animateEventOut(eventOverlay, eventModal);
}

/** In-game confirm (browser confirm() would block the page) */
function confirmAction(title: string, message: string, confirmLabel: string, onYes: () => void, danger = true): void {
  const modal = resetModal();
  modal.innerHTML = `
    <div class="event-title ${danger ? 'danger' : 'warning'}">${title}</div>
    <div class="event-message">${message}</div>
    <div class="modal-actions">
      <button class="btn" id="confirm-no">Cancel</button>
      <button class="btn ${danger ? 'btn-danger' : 'btn-warning'}" id="confirm-yes">${confirmLabel}</button>
    </div>`;
  animateEventIn(eventOverlay, eventModal);
  modal.querySelector('#confirm-no')!.addEventListener('click', () => closeModal(), { once: true });
  modal.querySelector('#confirm-yes')!.addEventListener('click', async () => { await closeModal(); onYes(); }, { once: true });
}

// ---- Trade sheet ----
function handleOpenTrade(drugId: string, side: string): void {
  if (!state) return;
  const modal = resetModal();
  renderTradeSheet(modal, state, drugId, side === 'sell' ? 'sell' : 'buy', {
    onClose: () => closeModal(),
    onConfirm: (s, qty) => {
      // Trade first so the HUD updates under the closing sheet
      if (s === 'buy') handleBuy(drugId, qty);
      else handleSell(drugId, qty);
      closeModal();
    },
  });
  animateEventIn(eventOverlay, eventModal);
}

// ---- Plug relationships & territory ----
function handleBuyOut(dealerId: string): void {
  if (!state) return;
  const dealer = NPC_DEALERS.find(d => d.id === dealerId)!;
  confirmAction(`${dealer.emoji} Buy out ${dealer.name}?`,
    `${moneyShort(getBuyoutCost(dealer))} and ${LOCATIONS.find(l => l.id === dealer.location)?.name} is yours: daily income and cheaper buys.`,
    'Make the offer', () => {
      const r = buyOutPlug(state!, dealerId);
      showToast(toastContainer, r.message, r.success ? 'success' : 'error', 4000);
      if (r.success) playBuy();
      renderGame();
    }, false);
}
function handleMakePeace(dealerId: string): void {
  if (!state) return;
  const r = makePeace(state, dealerId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}
function handleCutTies(dealerId: string): void {
  if (!state) return;
  const dealer = NPC_DEALERS.find(d => d.id === dealerId)!;
  confirmAction(`Cut ties with ${dealer.name}?`, 'You go back to neutral. Trust resets to zero.', 'Walk away', () => {
    const r = cutTies(state!, dealerId);
    showToast(toastContainer, r.message, r.success ? 'info' : 'error');
    renderGame();
  }, false);
}
function handleUpgradeTerritory(locationId: string): void {
  if (!state) return;
  const r = upgradeTerritory(state, locationId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}
function handleRetire(): void {
  if (!state) return;
  confirmAction('Retire?', `Walk away on day ${state.day} and lock in a score of ${calculateScore(state).toLocaleString()}. This ends the run.`, 'Retire', () => {
    const r = retire(state!);
    if (r.success) goToGameOver();
  }, false);
}

// ---- Stay the Night ----
function handleStayNight(): void {
  if (!state) return;
  const result = stayNight(state);
  if (!result.success) return;

  if (result.events.length > 0) eventQueue.push(...result.events);

  const stayMsg = result.flavorMessage || `Laid low in ${state.location.name}. Day ${state.day}.`;
  state.eventsLog.push({ day: state.day, event: stayMsg });
  activeTab = 'market';
  renderGame();
  showToast(toastContainer, stayMsg, 'info');

  if (eventQueue.length > 0) processEventQueue();
  if (state?.gameOver && eventQueue.length === 0) goToGameOver();
}

// ---- Travel ----
async function handleTravel(locationId: string): Promise<void> {
  // Pre-check: can we afford travel?
  const newLoc = LOCATIONS.find(l => l.id === locationId);
  let travelCost = (newLoc as any)?.travelCost || 0;
  if (state!.hasSpeedBoat && newLoc?.region !== 'usa') travelCost = Math.round(travelCost * 0.5);
  if (travelCost > state!.cash) {
    showToast(toastContainer, `Not enough cash! Travel costs $${travelCost.toLocaleString()}.`, 'error');
    return;
  }
  if (!state) return;
  if (locationId === state.location.id) return;

  playTravel();

  // Animate travel
  const fromCity = state.location.name;
  const fromId = state.location.id;
  const fromCoords = LOCATION_COORDS[fromId];
  const toCoords = LOCATION_COORDS[locationId];
  const toCity = newLoc?.name || locationId;

  await animateTravelModal(eventOverlay, fromCity, toCity, fromCoords, toCoords);

  // Execute actual game logic
  const result = travel(state, locationId);

  if (!result.success) {
    showToast(toastContainer, result.message || 'Cannot travel there.', 'error');
    return;
  }

  // Separate combat events from regular events
  const combatEvents = result.events.filter(e => e.type === 'combat');
  const otherEvents = result.events.filter(e => e.type !== 'combat');

  if (otherEvents.length > 0) eventQueue.push(...otherEvents);

  const travelMsg = result.flavorMessage || `Arrived in ${state.location.name}. Day ${state.day}.`;
  state.eventsLog.push({ day: state.day, event: travelMsg });
  activeTab = 'market';
  renderGame();
  showToast(toastContainer, travelMsg, 'info');

  // Handle combat first, then other events
  if (combatEvents.length > 0) {
    showCombat();
  } else if (eventQueue.length > 0) {
    processEventQueue();
  }

  if (state?.gameOver && combatEvents.length === 0 && eventQueue.length === 0) {
    goToGameOver();
  }
}

// ---- Finance ----
function handleDeposit(amount: number): void {
  if (!state) return;
  const r = depositBank(state, amount);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}
function handleWithdraw(amount: number): void {
  if (!state) return;
  const r = withdrawBank(state, amount);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}
function handlePayDebt(amount: number): void {
  if (!state) return;
  const r = payDebt(state, amount);
  if (r.success) { showToast(toastContainer, r.message, 'success'); if (state.debt <= 0) pulse(hud); }
  else showToast(toastContainer, r.message, 'error');
  renderGame();
}

// ---- Shop ----
function handleBuyWeapon(weaponId: string): void {
  if (!state) return;
  const r = buyWeapon(state, weaponId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}
function handleBuyAmmo(): void {
  if (!state) return;
  const r = buyAmmo(state);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}
function handleBuyProperty(propertyId: string): void {
  if (!state) return;
  const r = buyProperty(state, propertyId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}
function handleBuyItem(itemId: string): void {
  if (!state) return;
  const item = CITY_ITEMS.find(i => i.id === itemId);
  if (!item) return;
  const r = applyCityItem(state, item);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}

// ---- Cook Lab / Manufacturing ----
function handleBuyPrecursor(precursorId: string, qty: number): void {
  if (!state) return;
  const r = buyPrecursor(state, precursorId, qty);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}
function handleStartCook(recipeId: string): void {
  if (!state) return;
  const r = startCook(state, recipeId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playCook();
  renderGame();
}
function handleUpgradeLab(): void {
  if (!state) return;
  const r = upgradeLab(state);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}

// ---- Team (Teammates) ----
function handleCollectAll(): void {
  if (!state) return;
  const r = collectAllTeammates(state);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playSell();
  renderGame();
}
function handleAutoAssign(): void {
  if (!state) return;
  const r = autoAssignTeammates(state);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}
function handleHireTeammate(teammateTypeId: string): void {
  if (!state) return;
  const r = hireTeammate(state, teammateTypeId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}
function handleCollectTeammate(teammateId: string): void {
  if (!state) return;
  const r = collectFromTeammate(state, teammateId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playSell();
  renderGame();
}
function handleHuntTeammate(teammateId: string): void {
  if (!state) return;
  const r = huntTeammate(state, teammateId);
  showToast(toastContainer, r.message, r.success ? 'warning' : 'error');
  renderGame();
}
function handleAssignTeammate(teammateId: string): void {
  if (!state) return;
  renderAssignTeammateOverlay(eventOverlay, state, teammateId, {
    onConfirmAssign: (tmId, drugId, qty) => {
      const r = assignDrugsToTeammate(state!, tmId, drugId, qty);
      showToast(toastContainer, r.message, r.success ? 'success' : 'error');
      animateEventOut(eventOverlay, eventModal);
      renderGame();
    },
  });
  animateEventIn(eventOverlay, eventModal);

  // Dismiss button
  const dismissBtn = eventModal.querySelector('#btn-dismiss-event');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => animateEventOut(eventOverlay, eventModal), { once: true });
  }
}

// ---- NPC Dealers ----
function handleDealerInteract(dealerId: string, action: string): void {
  if (!state) return;
  const dealer = NPC_DEALERS.find(d => d.id === dealerId);
  if (action === 'confront' && dealer && state.dealers[dealerId]?.status === 'allied') {
    confirmAction(`Betray ${dealer.name}?`, 'Their crew is caught off guard, but every other plug you work with hears about it (-25 trust). +10 heat. Win and the city is yours.', 'Do it', () => runDealerInteract(dealerId, action));
    return;
  }
  runDealerInteract(dealerId, action);
}

function runDealerInteract(dealerId: string, action: string): void {
  if (!state) return;
  const r = interactDealer(state, dealerId, action);
  if (r.combat) {
    showToast(toastContainer, r.message, 'warning');
    renderGame();
    showCombat();
  } else {
    // Show dialogue in event overlay
    if (!r.success) { showToast(toastContainer, r.message, 'error'); return; }
    const dealer = NPC_DEALERS.find(d => d.id === dealerId);
    const modal = resetModal();
    modal.innerHTML = `
      <div class="event-title info">${dealer?.emoji || ''} ${dealer?.name || 'Dealer'}</div>
      <div class="event-message">${r.message}</div>
      <button class="btn btn-primary" id="btn-dismiss-event">Close</button>
    `;
    animateEventIn(eventOverlay, eventModal);
    modal.querySelector('#btn-dismiss-event')?.addEventListener('click', () => {
      animateEventOut(eventOverlay, eventModal);
    }, { once: true });
  }
}

function handlePayTribute(dealerId: string): void {
  if (!state) return;
  const r = payTribute(state, dealerId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}

function handleBulkDeal(dealerId: string): void {
  if (!state) return;
  const dealer = NPC_DEALERS.find(d => d.id === dealerId);
  if (!dealer) return;
  // Show bulk deal overlay with the dealer's specialty drug
  const drug = DRUGS.find(d => d.id === dealer.specialDrug);
  const price = state.prices[dealer.specialDrug];
  const discount = getBulkDiscount(state, dealer);
  const discountedPrice = Math.round(price * discount);
  const owned = state.inventory[dealer.specialDrug] || 0;
  const modal = resetModal();
  const invCount = Object.values(state.inventory).reduce((s, q) => s + q, 0);
  const maxBuy = Math.max(0, Math.min(state.inventorySize - invCount, Math.floor(state.cash / Math.max(1, discountedPrice))));

  modal.innerHTML = `
    <div class="event-title info">${dealer.emoji} Bulk Deal with ${dealer.name}</div>
    <div class="event-message">
      ${drug?.emoji || ''} <strong>${drug?.name}</strong> — Street $${price.toLocaleString()} · Bulk $${discountedPrice.toLocaleString()} (${Math.round((1 - discount) * 100)}% off, 85% pure)
      <br>You own ${owned} · can buy ${maxBuy}
      <br><small>Selling to ${dealer.name} pays street price with no heat.</small>
    </div>
    <div style="display:flex;gap:8px;align-items:center;justify-content:center;margin-bottom:1rem;">
      <input type="number" inputmode="numeric" class="finance-input" id="bulk-qty" placeholder="Qty" min="1" value="${Math.max(1, maxBuy || owned)}" style="max-width:120px;">
    </div>
    <div style="display:flex;gap:8px;justify-content:center;">
      <button class="btn btn-success" id="bulk-buy" ${maxBuy <= 0 ? 'disabled' : ''}>Buy</button>
      <button class="btn btn-danger" id="bulk-sell" ${owned <= 0 ? 'disabled' : ''}>Sell</button>
      <button class="btn" id="btn-dismiss-event">Cancel</button>
    </div>
  `;
  animateEventIn(eventOverlay, eventModal);

  modal.querySelector('#bulk-buy')?.addEventListener('click', () => {
    const qty = parseInt((modal.querySelector('#bulk-qty') as HTMLInputElement).value) || 1;
    const r = bulkDeal(state!, dealerId, dealer.specialDrug, qty, 'buy');
    showToast(toastContainer, r.message, r.success ? 'success' : 'error');
    if (r.success) playBuy();
    animateEventOut(eventOverlay, eventModal);
    renderGame();
  }, { once: true });

  modal.querySelector('#bulk-sell')?.addEventListener('click', () => {
    const qty = parseInt((modal.querySelector('#bulk-qty') as HTMLInputElement).value) || 1;
    const r = bulkDeal(state!, dealerId, dealer.specialDrug, qty, 'sell');
    showToast(toastContainer, r.message, r.success ? 'success' : 'error');
    if (r.success) playSell();
    animateEventOut(eventOverlay, eventModal);
    renderGame();
  }, { once: true });

  modal.querySelector('#btn-dismiss-event')?.addEventListener('click', () => {
    animateEventOut(eventOverlay, eventModal);
  }, { once: true });
}

// ---- Consignment ----
function handleRequestConsignment(dealerId: string): void {
  if (!state) return;
  const dealer = NPC_DEALERS.find(d => d.id === dealerId);
  if (!dealer) return;
  const drug = DRUGS.find(d => d.id === dealer.specialDrug);
  const maxQty = getMaxFront(state, dealer);
  const modal = resetModal();
  modal.innerHTML = `
    <div class="event-title info">${dealer.emoji} Get Fronted by ${dealer.name}</div>
    <div class="event-message">
      ${drug?.emoji || ''} <strong>${drug?.name}</strong> on consignment — you owe street price + 30% within 5 days.
      <br>Up to ${maxQty} units (grows with trust). Pay on time: +10 trust. Miss it by 3 days: war.
    </div>
    <div style="display:flex;gap:8px;align-items:center;justify-content:center;margin-bottom:1rem;">
      <input type="number" inputmode="numeric" class="finance-input" id="consign-qty" placeholder="Qty" min="1" max="${maxQty}" value="${maxQty}" style="max-width:120px;">
    </div>
    <div style="display:flex;gap:8px;justify-content:center;">
      <button class="btn btn-warning" id="consign-confirm">Get Fronted</button>
      <button class="btn" id="btn-dismiss-event">Cancel</button>
    </div>
  `;
  animateEventIn(eventOverlay, eventModal);

  modal.querySelector('#consign-confirm')?.addEventListener('click', () => {
    const qty = parseInt((modal.querySelector('#consign-qty') as HTMLInputElement).value) || 1;
    const r = requestConsignment(state!, dealerId, qty);
    showToast(toastContainer, r.message, r.success ? 'success' : 'error');
    animateEventOut(eventOverlay, eventModal);
    renderGame();
  }, { once: true });

  modal.querySelector('#btn-dismiss-event')?.addEventListener('click', () => {
    animateEventOut(eventOverlay, eventModal);
  }, { once: true });
}

function handleRepayConsignment(dealerId: string): void {
  if (!state) return;
  const r = repayConsignment(state, dealerId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}

// ---- Loan ----
function handleBorrowLoan(amount: number): void {
  if (!state) return;
  const r = borrowLoan(state, amount);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}

// ---- Combat ----
function showCombat(): void {
  if (!state?.combat) return;
  playAlert();
  renderCombat(eventOverlay, state);
  animateEventIn(eventOverlay, eventModal);
  bindCombatButtons();
}

function bindCombatButtons(): void {
  const fightBtn = eventModal.querySelector('#combat-fight');
  const runBtn = eventModal.querySelector('#combat-run');
  const bribeBtn = eventModal.querySelector('#combat-bribe');
  const surrenderBtn = eventModal.querySelector('#combat-surrender');

  const handleAction = (action: string): void => {
    if (!state) return;
    const result = combatAction(state, action);
    if (!result) return;

    if (result.result !== 'continue') {
      // Combat over — the engine already handled loot, stats and any territory takeover
      const modal = resetModal();
      const resultTitle = { win: 'VICTORY', fled: 'ESCAPED', bribed: 'BRIBED', surrendered: 'SURRENDERED' }[result.result];
      const resultClass = result.result === 'win' ? 'success' : result.result === 'surrendered' ? 'warning' : 'info';
      modal.innerHTML = `
        <div class="event-title ${resultClass}">${resultTitle}</div>
        <div class="combat-log" style="background:var(--bg-input);border-radius:6px;padding:0.75rem;margin-bottom:1rem;font-size:0.85rem;text-align:left;">
          ${result.log.map(l => `<div>${l}</div>`).join('')}
        </div>
        <button class="btn btn-primary" id="btn-dismiss-event">Continue</button>
      `;
      modal.querySelector('#btn-dismiss-event')?.addEventListener('click', async () => {
        await animateEventOut(eventOverlay, eventModal);
        renderGame();
        if (state?.gameOver) { goToGameOver(); return; }
        if (eventQueue.length > 0) processEventQueue();
      }, { once: true });
    } else if (result.result === 'continue') {
      // Still fighting
      renderCombat(eventOverlay, state);
      bindCombatButtons();
      if (state?.gameOver) {
        // Dead
        setTimeout(async () => {
          await animateEventOut(eventOverlay, eventModal);
          goToGameOver();
        }, 1500);
      }
    }
  };

  fightBtn?.addEventListener('click', () => handleAction('fight'), { once: true });
  runBtn?.addEventListener('click', () => handleAction('run'), { once: true });
  bribeBtn?.addEventListener('click', () => handleAction('bribe'), { once: true });
  surrenderBtn?.addEventListener('click', () => handleAction('surrender'), { once: true });
}

// ---- Event Queue ----
function processEventQueue(onAllDone?: () => void): void {
  if (processingEvent || eventQueue.length === 0) { if (onAllDone) onAllDone(); return; }
  processingEvent = true;

  const event = eventQueue.shift()!;
  if (event.type === 'combat') {
    // Fights get the combat screen; its Continue button resumes the queue
    processingEvent = false;
    if (state?.combat) { showCombat(); return; }
    processEventQueue(onAllDone);
    return;
  }
  playAlert();
  renderEvent(eventOverlay, event);
  animateEventIn(eventOverlay, eventModal);

  const afterDismiss = async () => {
    await animateEventOut(eventOverlay, eventModal);
    processingEvent = false;
    renderGame();
    if (state?.gameOver) { eventQueue = []; goToGameOver(); return; }
    if (eventQueue.length > 0) processEventQueue(onAllDone);
    else if (onAllDone) onAllDone();
  };

  const dismissBtn = eventModal.querySelector('#btn-dismiss-event');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', afterDismiss, { once: true });
  }

  // Handle interactive event choice buttons
  const choiceBtns = eventModal.querySelectorAll<HTMLElement>('.event-choice-btn');
  if (choiceBtns.length > 0 && event.choices) {
    choiceBtns.forEach(btn => {
      btn.addEventListener('click', async () => {
        const idx = parseInt(btn.dataset.choiceIdx || '0');
        const choice = event.choices![idx];
        if (choice && state) {
          const result = applyEventChoice(state, choice.effect, choice.params);
          // Show result as a follow-up event
          if (result.events && result.events.length > 0) {
            eventQueue.unshift(...result.events);
          }
          showToast(toastContainer, result.message);

        }
        await afterDismiss();
      }, { once: true });
    });
  }
}

// ---- Debug Hook (localhost only) ----
if (location.hostname === 'localhost') {
  window.__DRUGWARZ_DEBUG__ = {
    getState: () => state,
    setState: (s) => { state = s; renderGame(); },
  };
}

// ---- Start ----
goToTitle();
