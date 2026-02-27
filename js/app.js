// ============================================
// DRUG WARZ - Main Application
// ============================================

import {
  createGameState, buyDrug, sellDrug, travel, stayNight, payDebt, depositBank, withdrawBank,
  buyWeapon, buyProperty, applyCityItem, hirePlug, assignDrugsToPlug, collectFromPlug, autoAssignPlugs,
  combatAction, saveGame, loadGame, deleteSave, getHighScores, addHighScore, calculateScore,
  interactDealer, payTribute, bulkDeal, borrowLoan, huntPlug,
} from './game.js';

import { CITY_ITEMS, NPC_DEALERS, DRUGS, LOCATIONS, LOCATION_COORDS } from './data.js';

import {
  renderTitleScreen, renderModeScreen, renderHUD, renderGameNav, renderMarket,
  renderInventory, renderTravel, renderShop, renderPlugs, renderDealers, renderFinance,
  renderCombat, renderAssignPlugOverlay, renderEvent, renderGameOver,
  renderHighScores, renderHighScoresInline, renderHelp, renderTechStack, renderStats,
} from './ui.js';

import {
  animateScreenIn, animateScreenOut, staggerIn, flashElement, shake, pulse,
  animateEventIn, animateEventOut, showToast, playBuy, playSell, playTravel, playAlert,
  ParticleBackground, tickerFlash, animateTravelModal, animateCounter,
} from './animations.js';

// ---- DOM ----
const $ = (sel) => document.querySelector(sel);
const screens = {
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
let state = null;
let activeTab = 'market';
let previousCash = 0;
let eventQueue = [];
let processingEvent = false;
let currentScreen = null;

// ---- Particles ----
const particleBg = new ParticleBackground($('#particles-canvas'));
particleBg.init(35);

// ---- Tech Stack (footer) ----
renderTechStack(techContainer);

// ---- Screen Management ----
async function showScreen(name) {
  if (currentScreen && screens[currentScreen]) {
    await animateScreenOut(screens[currentScreen]);
  }
  hud.style.display = (name === 'game') ? '' : 'none';
  currentScreen = name;
  animateScreenIn(screens[name]);
}

// ---- Navigation ----
function goToTitle() {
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

function goToModeSelect() {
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

function goToHighScores() {
  renderHighScores(screens.scores, getHighScores(), { onBack: goToTitle });
  showScreen('scores');
}

function goToGameOver() {
  deleteSave();
  state.score = calculateScore(state);
  renderGameOver(screens.gameover, state, {
    onSaveScore: (name, score, mode, days) => {
      const scores = addHighScore(name, score, mode, days);
      const el = screens.gameover.querySelector('#highscore-list');
      if (el) renderHighScoresInline(el, scores);
      showToast(toastContainer, 'Score saved!', 'success');
    },
    onPlayAgain: goToModeSelect,
    onMainMenu: goToTitle,
  });
  showScreen('gameover');
}

// ---- Game Rendering ----
function renderGame() {
  if (!state) return;
  renderHUD(hud, state);
  // Animate cash counter if changed
  if (state.cash !== previousCash) {
    const cashEl = document.getElementById('hud-cash');
    if (cashEl) animateCounter(cashEl, previousCash, state.cash);
    previousCash = state.cash;
  }
  renderGameNav(gameNav, activeTab, {
    onTabChange: (tab) => { activeTab = tab; renderTab(); },
  });
  renderTab();
  saveGame(state);
}

function renderTab() {
  const handlers = {
    onBuy: handleBuy, onSell: handleSell, onTravel: handleTravel, onStayNight: handleStayNight,
    onDeposit: handleDeposit, onWithdraw: handleWithdraw, onPayDebt: handlePayDebt,
    onBuyWeapon: handleBuyWeapon, onBuyProperty: handleBuyProperty, onBuyItem: handleBuyItem,
    onHirePlug: handleHirePlug, onAssignPlug: handleAssignPlug, onCollectPlug: handleCollectPlug,
    onAutoAssign: handleAutoAssign,
    onDealerInteract: handleDealerInteract, onPayTribute: handlePayTribute, onBulkDeal: handleBulkDeal,
    onBorrowLoan: handleBorrowLoan, onHuntPlug: handleHuntPlug,
  };

  switch (activeTab) {
    case 'market':
      renderMarket(gameContent, state, handlers);
      staggerIn(gameContent, 'tbody tr');
      // Flash price tickers after travel/stay
      requestAnimationFrame(() => tickerFlash(gameContent));
      break;
    case 'inventory':
      renderInventory(gameContent, state, handlers);
      break;
    case 'travel':
      renderTravel(gameContent, state, handlers);
      staggerIn(gameContent, '.location-card');
      break;
    case 'shop':
      renderShop(gameContent, state, handlers);
      break;
    case 'team':
      renderPlugs(gameContent, state, handlers);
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
function handleBuy(drugId, qty) {
  const result = buyDrug(state, drugId, qty);
  if (result.success) {
    playBuy();
    const displayMsg = result.flavorMessage || result.message;
    showToast(toastContainer, displayMsg, 'success');
    state.eventsLog.push({ day: state.day, event: displayMsg });
    const row = gameContent.querySelector(`tr[data-drug="${drugId}"]`);
    if (row) flashElement(row, 'rgba(52,199,89,0.15)');
  } else {
    shake(gameContent);
    showToast(toastContainer, result.message, 'error');
  }
  renderGame();
}

function handleSell(drugId, qty) {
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

// ---- Stay the Night ----
function handleStayNight() {
  const result = stayNight(state);
  if (!result.success) return;

  if (result.events.length > 0) eventQueue.push(...result.events);

  const stayMsg = result.flavorMessage || `Stayed the night in ${state.location.name}. Day ${state.day}.`;
  state.eventsLog.push({ day: state.day, event: stayMsg });
  activeTab = 'market';
  renderGame();
  showToast(toastContainer, stayMsg, 'info');

  if (eventQueue.length > 0) processEventQueue();
  if (state.gameOver && eventQueue.length === 0) goToGameOver();
}

// ---- Travel ----
async function handleTravel(locationId) {
  // Pre-check: can we afford travel?
  const newLoc = LOCATIONS.find(l => l.id === locationId);
  let travelCost = newLoc?.travelCost || 0;
  if (state.hasSpeedBoat && newLoc?.region !== 'usa') travelCost = Math.round(travelCost * 0.5);
  if (travelCost > state.cash) {
    showToast(toastContainer, `Not enough cash! Travel costs $${travelCost.toLocaleString()}.`, 'error');
    return;
  }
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

  if (state.gameOver && combatEvents.length === 0 && eventQueue.length === 0) {
    goToGameOver();
  }
}

// ---- Finance ----
function handleDeposit(amount) {
  const r = depositBank(state, amount);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}
function handleWithdraw(amount) {
  const r = withdrawBank(state, amount);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}
function handlePayDebt(amount) {
  const r = payDebt(state, amount);
  if (r.success) { showToast(toastContainer, r.message, 'success'); if (state.debt <= 0) pulse(hud); }
  else showToast(toastContainer, r.message, 'error');
  renderGame();
}

// ---- Shop ----
function handleBuyWeapon(weaponId) {
  const r = buyWeapon(state, weaponId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}
function handleBuyProperty(propertyId) {
  const r = buyProperty(state, propertyId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}
function handleBuyItem(itemId) {
  const item = CITY_ITEMS.find(i => i.id === itemId);
  if (!item) return;
  const r = applyCityItem(state, item);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}

// ---- Plugs / Team ----
function handleAutoAssign() {
  const r = autoAssignPlugs(state);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}
function handleHirePlug(plugTypeId) {
  const r = hirePlug(state, plugTypeId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}
function handleCollectPlug(plugId) {
  const r = collectFromPlug(state, plugId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playSell();
  renderGame();
}
function handleHuntPlug(plugId) {
  const r = huntPlug(state, plugId);
  showToast(toastContainer, r.message, r.success ? 'warning' : 'error');
  renderGame();
}
function handleAssignPlug(plugId) {
  renderAssignPlugOverlay(eventOverlay, state, plugId, {
    onConfirmAssign: (pid, drugId, qty) => {
      const r = assignDrugsToPlug(state, pid, drugId, qty);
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
function handleDealerInteract(dealerId, action) {
  const r = interactDealer(state, dealerId, action);
  if (r.combat) {
    showToast(toastContainer, r.message, 'warning');
    renderGame();
    showCombat();
  } else {
    // Show dialogue in event overlay
    const dealer = NPC_DEALERS.find(d => d.id === dealerId);
    const modal = eventModal;
    modal.className = 'event-modal';
    modal.innerHTML = `
      <div class="event-title info">${dealer?.emoji || ''} ${dealer?.name || 'Dealer'}</div>
      <div class="event-message">${r.message}</div>
      <button class="btn btn-primary" id="btn-dismiss-event">Close</button>
    `;
    animateEventIn(eventOverlay, eventModal);
    modal.querySelector('#btn-dismiss-event').addEventListener('click', () => {
      animateEventOut(eventOverlay, eventModal);
    }, { once: true });
  }
}

function handlePayTribute(dealerId) {
  const r = payTribute(state, dealerId);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  if (r.success) playBuy();
  renderGame();
}

function handleBulkDeal(dealerId) {
  const dealer = NPC_DEALERS.find(d => d.id === dealerId);
  if (!dealer) return;
  // Show bulk deal overlay with the dealer's specialty drug
  const drug = DRUGS.find(d => d.id === dealer.specialDrug);
  const price = state.prices[dealer.specialDrug];
  const discountedPrice = Math.round(price * dealer.bulkDiscount);
  const owned = state.inventory[dealer.specialDrug] || 0;
  const modal = eventModal;
  modal.className = 'event-modal';
  const invCount = Object.values(state.inventory).reduce((s, q) => s + q, 0);
  const maxBuy = Math.min(state.inventorySize - invCount, Math.floor(state.cash / discountedPrice));

  modal.innerHTML = `
    <div class="event-title info">${dealer.emoji} Bulk Deal with ${dealer.name}</div>
    <div class="event-message">
      ${drug?.emoji || ''} <strong>${drug?.name}</strong> — Market: $${price.toLocaleString()} | Bulk: $${discountedPrice.toLocaleString()} (${Math.round((1 - dealer.bulkDiscount) * 100)}% off)
      <br>You own: ${owned} | Can buy: ${maxBuy}
    </div>
    <div style="display:flex;gap:8px;align-items:center;justify-content:center;margin-bottom:1rem;">
      <input type="number" inputmode="numeric" class="finance-input" id="bulk-qty" placeholder="Qty" min="1" value="1" style="max-width:100px;">
    </div>
    <div style="display:flex;gap:8px;justify-content:center;">
      <button class="btn btn-success" id="bulk-buy" ${maxBuy <= 0 ? 'disabled' : ''}>Buy</button>
      <button class="btn btn-danger" id="bulk-sell" ${owned <= 0 ? 'disabled' : ''}>Sell</button>
      <button class="btn" id="btn-dismiss-event">Cancel</button>
    </div>
  `;
  animateEventIn(eventOverlay, eventModal);

  modal.querySelector('#bulk-buy')?.addEventListener('click', () => {
    const qty = parseInt(modal.querySelector('#bulk-qty').value) || 1;
    const r = bulkDeal(state, dealerId, dealer.specialDrug, qty, 'buy');
    showToast(toastContainer, r.message, r.success ? 'success' : 'error');
    if (r.success) playBuy();
    animateEventOut(eventOverlay, eventModal);
    renderGame();
  }, { once: true });

  modal.querySelector('#bulk-sell')?.addEventListener('click', () => {
    const qty = parseInt(modal.querySelector('#bulk-qty').value) || 1;
    const r = bulkDeal(state, dealerId, dealer.specialDrug, qty, 'sell');
    showToast(toastContainer, r.message, r.success ? 'success' : 'error');
    if (r.success) playSell();
    animateEventOut(eventOverlay, eventModal);
    renderGame();
  }, { once: true });

  modal.querySelector('#btn-dismiss-event')?.addEventListener('click', () => {
    animateEventOut(eventOverlay, eventModal);
  }, { once: true });
}

// ---- Loan ----
function handleBorrowLoan(amount) {
  const r = borrowLoan(state, amount);
  showToast(toastContainer, r.message, r.success ? 'success' : 'error');
  renderGame();
}

// ---- Combat ----
function showCombat() {
  if (!state.combat) return;
  playAlert();
  renderCombat(eventOverlay, state);
  animateEventIn(eventOverlay, eventModal);
  bindCombatButtons();
}

function bindCombatButtons() {
  const fightBtn = eventModal.querySelector('#combat-fight');
  const runBtn = eventModal.querySelector('#combat-run');
  const bribeBtn = eventModal.querySelector('#combat-bribe');

  const handleAction = (action) => {
    const result = combatAction(state, action);
    if (!result) return;

    if (result.result === 'win' || result.result === 'fled' || result.result === 'bribed') {
      // Territory takeover on dealer combat win
      if (result.result === 'win' && result.encounter?.id?.startsWith('dealer_')) {
        const dealerId = result.encounter.id.replace('dealer_', '');
        const dealerData = NPC_DEALERS.find(d => d.id === dealerId);
        if (dealerData && state.dealers[dealerId]) {
          state.dealers[dealerId].status = 'defeated';
          state.territories[dealerData.location] = { dealerId, discount: 0.9 };
          state.dealersKilled = (state.dealersKilled || 0) + 1;
          showToast(toastContainer, `Territory claimed! 10% discount on all buys in ${LOCATIONS.find(l => l.id === dealerData.location)?.name || dealerData.location}.`, 'success');
        }
      }
      // Combat stats tracking
      if (state.stats) {
        if (result.result === 'win') state.stats.combatsWon = (state.stats.combatsWon || 0) + 1;
        else if (result.result === 'fled') state.stats.combatsFled = (state.stats.combatsFled || 0) + 1;
      }
      // Combat over - show result briefly then close
      renderCombat(eventOverlay, state); // won't render since combat is null
      const modal = eventModal;
      const resultTitle = result.result === 'win' ? 'VICTORY' : result.result === 'fled' ? 'ESCAPED' : 'BRIBED';
      const resultClass = result.result === 'win' ? 'success' : 'info';
      modal.innerHTML = `
        <div class="event-title ${resultClass}">${resultTitle}</div>
        <div class="combat-log" style="background:var(--bg-input);border-radius:6px;padding:0.75rem;margin-bottom:1rem;font-size:0.85rem;text-align:left;">
          ${result.log.map(l => `<div>${l}</div>`).join('')}
        </div>
        <button class="btn btn-primary" id="btn-dismiss-event">Continue</button>
      `;
      modal.querySelector('#btn-dismiss-event').addEventListener('click', async () => {
        await animateEventOut(eventOverlay, eventModal);
        renderGame();
        if (state.gameOver) { goToGameOver(); return; }
        if (eventQueue.length > 0) processEventQueue();
      }, { once: true });
    } else if (result.result === 'continue') {
      // Still fighting
      renderCombat(eventOverlay, state);
      bindCombatButtons();
      if (state.gameOver) {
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
}

// ---- Event Queue ----
function processEventQueue(onAllDone) {
  if (processingEvent || eventQueue.length === 0) { if (onAllDone) onAllDone(); return; }
  processingEvent = true;

  const event = eventQueue.shift();
  playAlert();
  renderEvent(eventOverlay, event);
  animateEventIn(eventOverlay, eventModal);

  const dismissBtn = eventModal.querySelector('#btn-dismiss-event');
  if (dismissBtn) {
    dismissBtn.addEventListener('click', async () => {
      await animateEventOut(eventOverlay, eventModal);
      processingEvent = false;
      renderGame();
      if (state.gameOver) { eventQueue = []; goToGameOver(); return; }
      if (eventQueue.length > 0) processEventQueue(onAllDone);
      else if (onAllDone) onAllDone();
    }, { once: true });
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
