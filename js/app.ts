// ============================================
// DRUG WARZ - Main Application
// ============================================

import type { GameState, GameEvent, Pace, CombatActionResult } from './types.ts';

import {
  createGameState, buyDrug, sellDrug, travel, stayNight, payDebt, depositBank, withdrawBank,
  buyWeapon, buyAmmo, buyProperty, applyCityItem, hireTeammate, assignDrugsToTeammate, collectFromTeammate, collectAllTeammates, autoAssignTeammates,
  combatAction, saveGame, loadGame, deleteSave, getHighScores, addHighScore, calculateScore,
  interactDealer, payTribute, bulkDeal, borrowLoan, huntTeammate, requestConsignment, repayConsignment,
  applyEventChoice, buyPrecursor, startCook, upgradeLab,
  cutTies, makePeace, buyOutPlug, upgradeTerritory, retire, getBulkDiscount, getMaxFront, getBuyoutCost,
  getFlightRisk, getLoanDaysLeft, getCurrentLender, isLenderHostile,
  resolveEventChoice, skipEvent, getLastNight, extendLoan, buySecurity, previewPlugFight, fireStorylet, logFeed, shortMoney,
} from './game.ts';

import { CITY_ITEMS, NPC_DEALERS, DRUGS, LOCATIONS, LOCATION_COORDS } from './data.ts';

import {
  renderTitleScreen, renderModeScreen, renderHUD, renderGameNav, renderMarket,
  renderInventory, renderTravel, renderShop, renderTeammates, renderDealers, renderFinance,
  renderCombat, renderAssignTeammateOverlay, renderEvent, renderGameOver,
  renderHighScores, renderHighScoresInline, renderHelp, renderTechStack, renderStats,
  renderTradeSheet, moneyShort, renderOutcome, renderDigest, renderFeed, unreadCount, renderStory,
} from './ui.ts';
import { getArc } from './arcs.ts';
import { mountTitle, hydrateScenes } from './scenes.ts';
import { cashBurst, confetti, shotFx } from './fx.ts';
import type { FeedFilter, EventViewOptions } from './ui.ts';
import { initI18n } from './i18n.ts';

import {
  animateScreenIn, animateScreenOut, staggerIn, flashElement, shake, pulse,
  animateEventIn, animateEventOut, showToast, playBuy, playSell, playTravel, playAlert, playCook,
  tickerFlash, animateTravelModal, animateCounter,
  swapCard, swipeToDismiss, floatText, hitFighter, slideBar, combatStinger, openSheet, closeSheet, buzz,
  animateTitle, playNotify, playHit, playTap, playWin, playLose,
} from './animations.ts';

declare global {
  interface Window {
    __DRUGWARZ_DEBUG__?: { getState: () => GameState | null; setState: (s: GameState) => void; story: (id: string) => void };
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
/** The decision card on screen (saved with the game so a reload can't dodge it) */
let currentEvent: GameEvent | null = null;
/** Position in tonight's batch, for the "2/5" counter */
let batchSeen = 0;
let batchTotal = 0;
/** Feed entries already announced with a buzz */
let lastFeedLen = 0;
let currentScreen: string | null = null;
/** Last tab+day we animated, so trades don't replay the entrance animation */
let lastAnimated = '';

// ---- Backdrop: the rain-soaked city behind the menus (off while you play) ----
const backdrop = $('#backdrop') as HTMLCanvasElement;
let stopBackdrop: (() => void) | null = null;
function setBackdrop(on: boolean): void {
  if (on && !stopBackdrop) stopBackdrop = mountTitle(backdrop);
  else if (!on && stopBackdrop) { stopBackdrop(); stopBackdrop = null; }
}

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
  document.body.dataset.screen = name;
  currentScreen = name;
  setBackdrop(name !== 'game');
  document.body.classList.toggle('feed-docked', feedDocked());
  if (name !== 'game' && feedOpen) closeFeed();
  if (feedDocked() && state) { feedUnreadFrom = state.eventsLog.length; refreshFeed(); }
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
      if (state) {
        previousCash = state.cash; activeTab = 'market';
        lastFeedLen = state.eventsLog.length;
        eventQueue = state.pendingEvents || [];
        state.pendingEvents = [];
        batchSeen = 0; batchTotal = eventQueue.length;
        showScreen('game'); renderGame();
        if (state.combat) showCombat();
        else if (eventQueue.length) processEventQueue();
      }
    },
    onHighScores: goToHighScores,
    onHelp: () => {
      renderHelp(screens.help, { onBack: goToTitle });
      showScreen('help');
    },
  });
  showScreen('title');
  animateTitle(screens.title);
}

function goToModeSelect(): void {
  renderModeScreen(screens.mode, {
    onSelectMode: (mode, pace: Pace) => {
      state = createGameState(mode, pace);
      previousCash = state.cash;
      activeTab = 'market';
      eventQueue = []; currentEvent = null; lastFeedLen = 0;
      logFeed(state, `Day 1 in ${state.location.name}. You owe Vinnie ${shortMoney(state.debt)}, due day ${state.loan?.dueDay}.`, 'lender', 'warn');
      state.feedSeen = 0;
      showScreen('game');
      renderGame();
      showToast(toastContainer, `${mode === 'classic' ? 'Classic' : 'Endless'} · ${pace[0].toUpperCase()}${pace.slice(1)}. Good luck.`, 'info');
      // Every run opens on the same night, with one decision
      const opening = fireStorylet(state, 'prologue');
      if (opening) { opening.kicker = `Prologue · ${state.location.name}`; enqueue([opening]); processEventQueue(); }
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
  if (feedOpen || feedDocked()) state.feedSeen = state.eventsLog.length;
  renderHUD(hud, state);
  // Animate cash counter if changed
  if (state.cash !== previousCash) {
    const cashEl = document.getElementById('hud-cash');
    if (cashEl) animateCounter(cashEl, previousCash, state.cash, 600, moneyShort);
    previousCash = state.cash;
  }
  // New feed entries buzz the phone (only for news you didn't just cause by trading)
  if (state.eventsLog.length > lastFeedLen) {
    const fresh = state.eventsLog.slice(lastFeedLen);
    if (fresh.some(e => e.kind !== 'trade' && e.kind !== 'travel') && !feedOpen) buzz(document.getElementById('hud-feed'));
    lastFeedLen = state.eventsLog.length;
  }
  // The screen edges react to trouble: sirens when you're hot, a pulse when you're nearly dead
  document.body.classList.toggle('heat-hot', state.heat >= 80 && !state.gameOver);
  document.body.classList.toggle('hp-low', state.health > 0 && state.health / state.maxHealth < 0.25 && !state.gameOver);
  renderNav();
  renderTab();
  if (feedOpen || feedDocked()) refreshFeed();
  // Whatever is still waiting for a decision survives a reload
  state.pendingEvents = currentEvent ? [currentEvent, ...eventQueue] : [...eventQueue];
  saveGame(state);
}

// ---- Feed (burner phone) ----
const feedBackdrop = document.createElement('div');
feedBackdrop.className = 'feed-backdrop';
const feedPanel = document.createElement('aside');
feedPanel.className = 'feed-panel';
feedPanel.id = 'feed-panel';
feedPanel.setAttribute('aria-label', 'Feed');
document.body.append(feedBackdrop, feedPanel);
let feedOpen = false;
let feedFilter: FeedFilter = 'all';
let feedUnreadFrom = 0;
let releaseSheet: () => void = () => {};
const dockQuery = window.matchMedia('(min-width: 1400px)');
function feedDocked(): boolean { return dockQuery.matches && currentScreen === 'game'; }

function refreshFeed(): void {
  if (!state) return;
  renderFeed(feedPanel, state, feedFilter, feedUnreadFrom);
}

function openFeed(): void {
  if (!state || feedOpen) return;
  if (feedDocked()) { feedPanel.querySelector('.feed-list')?.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  feedUnreadFrom = state.feedSeen ?? 0;
  feedOpen = true;
  refreshFeed();
  state.feedSeen = state.eventsLog.length;
  renderHUD(hud, state);
  renderTab();
  releaseSheet = openSheet(feedPanel, feedBackdrop, closeFeed);
  (feedPanel.querySelector('#feed-close') as HTMLElement | null)?.focus({ preventScroll: true });
}

function closeFeed(): void {
  if (!feedOpen) return;
  feedOpen = false;
  releaseSheet();
  closeSheet(feedPanel, feedBackdrop);
  if (state) { feedUnreadFrom = state.eventsLog.length; renderGame(); }
}

feedPanel.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('#feed-close')) { closeFeed(); return; }
  const f = t.closest('[data-feed-filter]') as HTMLElement | null;
  if (f) { feedFilter = f.dataset.feedFilter as FeedFilter; refreshFeed(); }
});
feedBackdrop.addEventListener('click', closeFeed);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && feedOpen) closeFeed(); });
dockQuery.addEventListener('change', () => {
  document.body.classList.toggle('feed-docked', feedDocked());
  if (feedOpen && feedDocked()) { feedOpen = false; releaseSheet(); feedBackdrop.classList.remove('open'); }
  if (feedDocked()) { feedUnreadFrom = state?.eventsLog.length ?? 0; refreshFeed(); }
});

// Global shortcuts: the phone icon, the feed peek on the market, loan chip → bank
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('#hud-feed') || t.closest('[data-open-feed]')) { openFeed(); return; }
  const go = t.closest('[data-goto-tab]') as HTMLElement | null;
  if (go && state) { activeTab = go.dataset.gotoTab!; renderNav(); renderTab(); window.scrollTo({ top: 0 }); }
});

/** Nav dots for things that need you: fronts coming due, crew with a pile of cash */
function renderNav(): void {
  if (!state) return;
  const s = state;
  const badges = {
    plugs: s.consignments.some(c => c.dueDay - s.day <= 1),
    team: s.teammates.some(t => getFlightRisk(t) >= 0.05 || (t.status === 'fled' && t.huntAvailable)),
    finance: (() => { const d = getLoanDaysLeft(s); const l = getCurrentLender(s); return d != null && (d <= 2 || (!!l && isLenderHostile(s, l.id))); })(),
    story: storyLines(s) > (s.storySeen ?? 0),
  };
  renderGameNav(gameNav, activeTab, {
    onTabChange: (tab) => { activeTab = tab; renderNav(); renderTab(); window.scrollTo({ top: 0 }); },
  }, badges);
}

/** Journal lines written so far across every storyline */
function storyLines(s: GameState): number {
  return Object.values(s.director?.arcs || {}).reduce((n, a) => n + a.log.length, 0);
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
    onExtendLoan: handleExtendLoan, onBuySecurity: handleBuySecurity,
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
    case 'story':
      if (storyLines(state) !== (state.storySeen ?? 0)) { state.storySeen = storyLines(state); renderNav(); }
      renderStory(gameContent, state);
      if (animate) staggerIn(gameContent, '.arc-card');
      break;
    case 'stats':
      renderStats(gameContent, state);
      break;
  }
  hydrateScenes(gameContent);
}

// ---- Trade Handlers ----
function handleBuy(drugId: string, qty: number): void {
  if (!state) return;
  const cashBefore = state.cash;
  const result = buyDrug(state, drugId, qty);
  if (result.success) {
    playBuy();
    const displayMsg = result.flavorMessage || result.message;
    showToast(toastContainer, displayMsg, 'success');
    logFeed(state, result.message, 'trade', 'info', [`-${shortMoney(cashBefore - state.cash)}`]);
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
  const cashBefore = state.cash;
  const result = sellDrug(state, drugId, qty);
  if (result.success) {
    playSell();
    const displayMsg = result.flavorMessage || result.message;
    showToast(toastContainer, displayMsg, 'success');
    logFeed(state, result.message, 'trade', 'good', [`+${shortMoney(state.cash - cashBefore)}`]);
    const cashEl = document.getElementById('hud-cash');
    if (cashEl) pulse(cashEl);
    cashBurst(cashEl, state.cash - cashBefore);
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
  modal.className = `event-modal ev-card ${danger ? 'tone-bad' : 'tone-warn'}`;
  modal.innerHTML = `
    <h2 class="ev-title">${title}</h2>
    <p class="ev-message">${message}</p>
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

  enqueue(result.events);

  const stayMsg = result.flavorMessage || `Laid low in ${state.location.name}. Day ${state.day}.`;
  activeTab = 'market';
  renderGame();
  showToast(toastContainer, stayMsg, 'info');

  if (eventQueue.length > 0) processEventQueue();
  else if (state?.gameOver) goToGameOver();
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

  await animateTravelModal(eventOverlay, fromCity, toCity, fromCoords, toCoords, locationId, newLoc?.description || '');

  // Execute actual game logic
  const result = travel(state, locationId);

  if (!result.success) {
    showToast(toastContainer, result.message || 'Cannot travel there.', 'error');
    return;
  }

  enqueue(result.events);

  const travelMsg = result.flavorMessage || `Arrived in ${state.location.name}. Day ${state.day}.`;
  activeTab = 'market';
  renderGame();
  showToast(toastContainer, travelMsg, 'info');

  if (eventQueue.length > 0) processEventQueue();
  else if (state?.gameOver) goToGameOver();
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
  if (action === 'confront' && dealer) {
    const preview = previewPlugFight(state, dealerId);
    const odds = Math.round((preview?.odds ?? 0) * 100);
    const oddsLine = `Their crew: ${preview?.encounter.enemyHP} HP, hits for ${preview?.encounter.enemyDamage}. Your odds right now: <b class="${odds >= 60 ? 'odds-good' : odds >= 30 ? 'odds-even' : 'odds-bad'}">${odds}%</b>.${odds < 30 ? ' Get a bigger gun, armor or security first.' : ''}`;
    const betray = state.dealers[dealerId]?.status === 'allied';
    confirmAction(betray ? `Betray ${dealer.name}?` : `Hit ${dealer.name}'s HQ?`,
      `${betray ? 'Their crew is caught off guard, but every other plug you work with hears about it (-25 trust). +10 heat. ' : ''}Win and the city is yours.<br><br>${oddsLine}`,
      odds < 30 ? 'Do it anyway' : 'Do it', () => runDealerInteract(dealerId, action));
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

// ---- Loan & security ----
function handleBorrowLoan(amount: number, lenderId?: string): void {
  if (!state) return;
  const r = borrowLoan(state, amount, lenderId);
  showToast(toastContainer, r.message, r.success ? 'warning' : 'error', 3500);
  if (r.success) playSell();
  renderGame();
}
function handleExtendLoan(): void {
  if (!state) return;
  const r = extendLoan(state);
  showToast(toastContainer, r.message, r.success ? 'warning' : 'error');
  renderGame();
}
function handleBuySecurity(level: number): void {
  if (!state) return;
  const r = buySecurity(state, level);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}

// ---- Combat ----
function showCombat(): void {
  if (!state?.combat) return;
  playAlert();
  resetModal();
  renderCombat(eventOverlay, state);
  hydrateScenes(eventModal);
  animateEventIn(eventOverlay, eventModal);
  bindCombatButtons();
}

function barPct(sel: string): number {
  const el = eventModal.querySelector(sel) as HTMLElement | null;
  return el ? parseFloat(el.style.width) || 0 : 0;
}

/** Hit numbers, flashes and sliding bars after a round */
function playRound(result: CombatActionResult, youBefore: number, foeBefore: number): void {
  slideBar(eventModal.querySelector('.cb-you .cb-fill'), youBefore);
  slideBar(eventModal.querySelector('.cb-foe .cb-fill'), foeBefore);
  const foe = eventModal.querySelector('#cb-foe') as HTMLElement | null;
  const you = eventModal.querySelector('#cb-you') as HTMLElement | null;
  const gun = !!state?.weapon.ammoCapacity;
  const youAv = you?.querySelector('.cb-avatar') ?? you, foeAv = foe?.querySelector('.cb-avatar') ?? foe;
  if (result.dealt) { floatText(foe, `-${result.dealt}`, 'dmg-out'); hitFighter(foe, result.dealt >= 40); playHit(result.dealt >= 40); shotFx(youAv, foeAv, { hit: true, heavy: result.dealt >= 40, gun }); }
  else if (result.log.some(l => /missed with/i.test(l))) { floatText(foe, 'miss', 'miss'); shotFx(youAv, foeAv, { hit: false, gun }); }
  if (result.taken) { setTimeout(() => { floatText(you, `-${result.taken}`, 'dmg-in'); hitFighter(you, result.taken! >= 25); shake(eventModal, result.taken! >= 25 ? 1.4 : 0.8); playHit(result.taken! >= 25); shotFx(foeAv, youAv, { hit: true, heavy: result.taken! >= 25, gun: true }); }, 220); }
  else if (result.log.some(l => / missed\.$/.test(l) && !l.startsWith('You '))) setTimeout(() => shotFx(foeAv, youAv, { hit: false, gun: true }), 220);
}

function bindCombatButtons(): void {
  const handleAction = (action: string): void => {
    if (!state?.combat) return;
    const youBefore = barPct('.cb-you .cb-fill');
    const foeBefore = barPct('.cb-foe .cb-fill');
    const enc = state.combat.encounter;
    const result = combatAction(state, action);
    if (!result) return;

    if (result.result !== 'continue') {
      // Combat over — the engine already handled loot, stats and any territory takeover
      const resultTitle = { win: 'VICTORY', fled: 'ESCAPED', bribed: 'PAID OFF', surrendered: 'SURRENDERED' }[result.result];
      const resultClass = result.result === 'win' ? 'good' : result.result === 'surrendered' ? 'bad' : 'info';
      if (result.dealt) {
        floatText(eventModal.querySelector('#cb-foe'), `-${result.dealt}`, 'dmg-out');
        shotFx(eventModal.querySelector('#cb-you .cb-avatar'), eventModal.querySelector('#cb-foe .cb-avatar'), { hit: true, heavy: true, gun: !!state.weapon.ammoCapacity });
      }
      if (result.result === 'win') playWin(); else if (result.result === 'surrendered') playLose(); else playTap();
      renderGame();
      combatStinger(eventModal, resultTitle, resultClass).then(() => {
        swapCard(eventModal, () => {
          resetModal();
          eventModal.className = `event-modal ev-card ev-outcome tone-${resultClass}`;
          eventModal.innerHTML = `
            <div class="ev-top"><span class="ev-kicker">${enc.emoji} ${enc.name}</span></div>
            <h2 class="ev-title">${resultTitle}</h2>
            <div class="cb-log final">${result.log.map(l => `<div>${l}</div>`).join('')}</div>
            <button class="btn btn-primary ev-continue" id="btn-dismiss-event">Continue</button>`;
          eventModal.querySelector('#btn-dismiss-event')?.addEventListener('click', () => closeAndNext(), { once: true });
        });
      });
      return;
    }

    renderCombat(eventOverlay, state);
    hydrateScenes(eventModal);
    playRound(result, youBefore, foeBefore);
    if (state.gameOver) {
      playLose();
      eventModal.querySelectorAll<HTMLButtonElement>('.cb-act').forEach(b => { b.disabled = true; });
      combatStinger(eventModal, 'DEAD', 'bad').then(async () => {
        await animateEventOut(eventOverlay, eventModal);
        eventQueue = []; currentEvent = null;
        goToGameOver();
      });
      return;
    }
    bindCombatButtons();
  };

  const bind = (id: string, action: string) => eventModal.querySelector(id)?.addEventListener('click', () => handleAction(action), { once: true });
  bind('#combat-fight', 'fight');
  bind('#combat-cover', 'cover');
  bind('#combat-run', 'run');
  bind('#combat-bribe', 'bribe');
  bind('#combat-surrender', 'surrender');
}

// ---- Event Queue ----
// Overnight news that needs no answer is folded into one "Morning Report".
// Decisions, fights, milestones and raids get their own card. When a pile
// stacks up, "Skip" answers the rest with the cautious option.
const CARD_TYPES = new Set(['combat', 'milestone', 'government_strike', 'consignment_default', 'security']);
function needsCard(e: GameEvent): boolean {
  return !!e.choices?.length || CARD_TYPES.has(e.type);
}

function enqueue(events: GameEvent[]): void {
  if (!events.length) return;
  const passive = events.filter(e => !needsCard(e));
  const combat = events.filter(e => e.type === 'combat');
  const cards = events.filter(e => needsCard(e) && e.type !== 'combat');
  const batch: GameEvent[] = [];
  if (passive.length) batch.push({ type: 'digest', title: 'Morning Report', message: '', storyData: { items: passive } });
  batch.push(...combat, ...cards);
  if (eventQueue.length === 0 && !processingEvent) { batchSeen = 0; batchTotal = 0; }
  batchTotal += batch.length;
  eventQueue.push(...batch);
}

/** Decisions still waiting (fights can't be skipped) */
function skippableCount(includeCurrent: boolean): number {
  return eventQueue.filter(e => e.type !== 'combat').length + (includeCurrent ? 1 : 0);
}

function viewOpts(includeCurrent: boolean): EventViewOptions {
  const remaining = skippableCount(includeCurrent);
  return { index: batchSeen, total: batchTotal, skippable: remaining >= 2 ? remaining : 0, city: state?.location.id };
}

async function closeAndNext(): Promise<void> {
  releaseSwipe();
  await animateEventOut(eventOverlay, eventModal);
  processingEvent = false;
  currentEvent = null;
  renderGame();
  if (state?.gameOver) { eventQueue = []; goToGameOver(); return; }
  processEventQueue();
}

let releaseSwipe: () => void = () => {};

/** Answer everything left with the safe option; fights still have to be fought */
function skipRest(includeCurrent: boolean): void {
  if (!state) return;
  const todo = includeCurrent && currentEvent ? [currentEvent, ...eventQueue] : [...eventQueue];
  const keep: GameEvent[] = [];
  let skipped = 0;
  for (const ev of todo) {
    if (ev.type === 'combat') { keep.push(ev); continue; }
    if (ev.choices?.length) {
      const out = skipEvent(state, ev);
      if (out?.events) keep.push(...out.events);
      skipped++;
      if (state.gameOver) break;
    } else if (ev.type !== 'digest') {
      skipped++;
    }
  }
  eventQueue = keep;
  currentEvent = null;
  batchSeen = 0; batchTotal = keep.length;
  showToast(toastContainer, `Skipped ${skipped} — played it safe. Check the feed for what happened.`, 'info', 3200);
  closeAndNext();
}

function processEventQueue(): void {
  if (processingEvent || !state) return;
  if (eventQueue.length === 0) { renderGame(); if (state.gameOver) goToGameOver(); return; }
  processingEvent = true;
  const event = eventQueue.shift()!;
  batchSeen++;

  if (event.type === 'combat') {
    // Fights get the combat screen; its Continue button resumes the queue
    processingEvent = false;
    if (state.combat) { processingEvent = true; showCombat(); return; }
    processEventQueue();
    return;
  }

  resetModal();
  if (event.type === 'digest') {
    renderDigest(eventOverlay, state, (event.storyData?.items || []) as GameEvent[], getLastNight(), viewOpts(false));
    playNotify();
  } else {
    if (event.choices?.length) currentEvent = event;
    renderEvent(eventOverlay, event, viewOpts(!!event.choices?.length));
    if (event.type === 'milestone') { playWin(); confetti(); } else playAlert();
  }
  hydrateScenes(eventModal);
  animateEventIn(eventOverlay, eventModal);
  renderGame(); // saves the pending decision

  eventModal.querySelector('#btn-skip-rest')?.addEventListener('click', () => skipRest(!!event.choices?.length), { once: true });
  const dismissBtn = eventModal.querySelector('#btn-dismiss-event');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => closeAndNext(), { once: true });
    releaseSwipe = swipeToDismiss(eventModal, () => { eventOverlay.classList.remove('active'); processingEvent = false; currentEvent = null; renderGame(); processEventQueue(); });
  }

  eventModal.querySelectorAll<HTMLButtonElement>('.ev-choice').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!state || btn.disabled) return;
      playTap();
      const idx = parseInt(btn.dataset.choiceIdx || '0');
      const label = event.choices?.[idx]?.label || '';
      const outcome = resolveEventChoice(state, event, idx);
      currentEvent = null;
      if (outcome.events?.length) { eventQueue.unshift(...outcome.events); batchTotal += outcome.events.length; }
      renderGame();
      if (outcome.tone === 'good') playSell(); else if (outcome.tone === 'bad') playLose();
      // A storyline's last chapter gets its ending called out on the outcome card
      const arc = event.arc ? getArc(event.arc.id) : undefined;
      const progress = arc ? state.director?.arcs?.[arc.id] : undefined;
      const ending = arc && progress?.status === 'done' && progress.ending ? arc.endings[progress.ending] : undefined;
      if (arc && ending) { confetti([arc.color, '#ffffff', '#ffd60a'], 70); playWin(); }
      swapCard(eventModal, () => {
        renderOutcome(eventOverlay, event, label, outcome, { ...viewOpts(false), ending: arc && ending ? { arc: arc.title, title: ending.title, perk: ending.perk, tone: ending.tone } : undefined });
        hydrateScenes(eventModal);
        eventModal.querySelector('#btn-skip-rest')?.addEventListener('click', () => skipRest(false), { once: true });
        eventModal.querySelector('#btn-dismiss-event')?.addEventListener('click', () => {
          // Straight into the fight without closing the overlay
          if (eventQueue[0]?.type === 'combat' && state?.combat && !state.gameOver) {
            eventQueue.shift(); batchSeen++;
            swapCard(eventModal, () => { renderCombat(eventOverlay, state!); hydrateScenes(eventModal); bindCombatButtons(); playAlert(); });
            return;
          }
          closeAndNext();
        }, { once: true });
      });
    }, { once: true });
  });
}

// ---- Debug Hook (localhost only) ----
if (location.hostname === 'localhost') {
  window.__DRUGWARZ_DEBUG__ = {
    getState: () => state,
    setState: (s) => { state = s; renderGame(); },
    // Fire a story event by id, e.g. __DRUGWARZ_DEBUG__.story('night_robbery')
    story: (id) => {
      if (!state) return;
      // force: winds a storyline to the right chapter instead of refusing
      const ev = fireStorylet(state, id, undefined, true);
      if (!ev) { showToast(toastContainer, `Story "${id}" can't fire right now.`, 'error'); return; }
      enqueue([ev]);
      processEventQueue();
    },
  };
}

// ---- Start ----
initI18n();
goToTitle();
