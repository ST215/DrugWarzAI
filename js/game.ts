// ============================================
// DRUG WARZ - Game Engine
// ============================================

import {
  DRUGS,
  LOCATIONS,
  RANDOM_EVENTS,
  US_STRIKE_EVENTS,
  INTERNATIONAL_STRIKE_EVENTS,
  ENCOUNTER_TYPES,
  WEAPONS,
  PROPERTIES,
  TEAMMATE_TYPES,
  NPC_DEALERS,
  LOAN_SHARK,
  GAME_CONFIG,
  FLAVOR_MESSAGES,
  WEALTH_EVENTS,
  CITY_STAY_EVENTS,
  PRECURSORS,
  RECIPES,
  LAB_UPGRADES,
  TERRITORY_LEVELS,
  PLUG_BUYOUT_MULTIPLIER,
  PLUG_BUYOUT_TRUST,
  MILESTONES,
  LENDERS,
  SECURITY_TIERS,
  PACE_CONFIG,
} from './data.ts';

import { STORYLETS, getStorylet } from './storylets.ts';
import type { StoryKit, Storylet, Foe } from './story-kit.ts';
import { getArc, arcEnding } from './arcs.ts';

import type { GameState, Drug, Location, Weapon, EncounterType, RandomEvent, GovernmentStrikeEvent, WealthEvent, CityItem, ActionResult, TravelResult, CombatActionResult, InteractResult, GameEvent, OwnedProperty, HighScoreEntry, CookJob, MarketMemory, NpcDealer, TerritoryLevel, TeammateInstance, FeedKind, FeedTone, ChoiceOutcome, DirectorState, Lender, LoanState, Pace, SecurityTier, ArcProgress, StoryTone } from './types.ts';

// ---- Utility ----
function rand(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}
/** Standard normal sample (Box-Muller), clipped to ±2.5 so one bad roll can't break a market */
function gauss(): number {
  const u = Math.max(1e-9, Math.random());
  const v = Math.random();
  return clamp(Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v), -2.5, 2.5);
}

/** Scale heat with total drugs moved — bigger operations attract more federal attention */
function getDrugVolumeHeatMultiplier(totalDrugsMoved: number): number {
  if (totalDrugsMoved >= 700) return 1.50;
  if (totalDrugsMoved >= 300) return 1.30;
  if (totalDrugsMoved >= 100) return 1.15;
  return 1.0;
}

/** Scales every trade's heat. Tuned with tools/sim.ts so active traders flirt with 90+ heat without living there. */
const TRADE_HEAT_SCALE = 0.7;
/** Heat from a transaction uses sqrt(qty) so bulk deals aren't linearly punishing */
function transactionHeat(qty: number, drugHeat: number, volMult: number): number {
  if (qty <= 0) return 0;
  return Math.max(1, Math.round(Math.sqrt(qty) * drugHeat * volMult * TRADE_HEAT_SCALE));
}

/** Overnight heat decay: a flat amount plus a share of current heat. Laying low cools you faster. */
export function getHeatDecay(heat: number, layingLow: boolean): number {
  return layingLow ? Math.round(10 + heat * 0.12) : Math.round(5 + heat * 0.07);
}

/** Take damage outside combat; remembers what killed you for the game-over screen */
function hurt(state: GameState, amount: number, cause: string): void {
  state.health = clamp(state.health - amount, 0, state.maxHealth);
  if (state.health <= 0 && !state.gameOverReason) state.gameOverReason = cause;
}

// ---- Feed ----
const FEED_CAP = 600;

/** Compact money for feed chips: $950, $12.4K, $3.2M */
export function shortMoney(n: number): string {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (a >= 1e12) return `${sign}$${(a / 1e12).toFixed(a >= 1e13 ? 1 : 2)}T`;
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(a >= 1e10 ? 1 : 2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e4) return `${sign}$${(a / 1e3).toFixed(1)}K`;
  return `${sign}$${Math.round(a).toLocaleString()}`;
}

/** Add a line to the running feed (the phone) */
export function logFeed(state: GameState, text: string, kind: FeedKind = 'news', tone: FeedTone = 'info', chips?: string[]): void {
  if (!state.eventsLog) state.eventsLog = [];
  state.eventsLog.push({ day: state.day, event: text, kind, tone, city: state.location?.name, ...(chips && chips.length ? { chips } : {}) });
  if (state.eventsLog.length > FEED_CAP) {
    const drop = state.eventsLog.length - FEED_CAP;
    state.eventsLog.splice(0, drop);
    if (state.feedSeen) state.feedSeen = Math.max(0, state.feedSeen - drop);
  }
}

const EVENT_KIND: Record<string, FeedKind> = {
  price: 'market', windfall: 'money', loss: 'street', heat: 'heat', encounter: 'street',
  government_strike: 'heat', wealth_event: 'money', milestone: 'milestone', loan_shark: 'lender', lender: 'lender',
  teammate: 'crew', cook: 'cook', turf_war: 'territory', consignment_warning: 'plug', consignment_default: 'plug',
  consignment_intercept: 'heat', city_stay: 'street', combat: 'combat', security: 'money',
};

function toneOf(e: GameEvent): FeedTone {
  if (e.type === 'milestone') return 'good';
  if (['government_strike', 'consignment_default', 'consignment_intercept', 'wealth_event', 'loss'].includes(e.type)) return 'bad';
  if (e.type === 'loan_shark' || e.type === 'lender' || e.type === 'heat' || e.type === 'consignment_warning') return 'warn';
  if (e.type === 'windfall') return 'good';
  if (/BUSTED|FLED|DISASTER|SEIZED|LOST/i.test(e.title)) return 'bad';
  return 'info';
}

/** Log the events that need no decision; choices are logged when they're made */
export function logEvents(state: GameState, events: GameEvent[]): void {
  for (const e of events) {
    if (e.type === 'combat' || (e.choices && e.choices.length > 0)) continue;
    const kind = e.kind || EVENT_KIND[e.type] || 'news';
    const line = e.details?.length ? `${stripIcon(e.title)} — ${e.details[0]}` : `${stripIcon(e.title)} — ${e.message}`;
    logFeed(state, line, kind, toneOf(e));
  }
}

function stripIcon(title: string): string {
  return title.replace(/^[^\p{L}\p{N}]+/u, '').trim() || title;
}

function getFlavorMessage(category: string, key: string, ...args: unknown[]): string | null {
  const cat = (FLAVOR_MESSAGES as unknown as Record<string, Record<string, ((...a: any[]) => string)[]>>)[category];
  if (!cat) return null;
  const templates = cat[key] || cat._default;
  if (!templates || templates.length === 0) return null;
  return pick(templates)(...args);
}

// ---- State Factory ----
export function newDirector(): DirectorState {
  return { quietDays: 0, lastFired: {}, done: [], scheduled: [], beats: 0, flags: {}, arcs: {}, lastArcDay: 0 };
}

export function createGameState(mode: string = 'classic', pace: Pace = 'street'): GameState {
  const config = GAME_CONFIG[mode];
  const startLocation = LOCATIONS.find(l => l.id === 'atlanta') || pick(LOCATIONS.filter(l => l.region === 'usa'));
  const startMarket: MarketMemory = { day: 1, level: generatePrices(startLocation), history: {} };
  const prices = { ...startMarket.level };
  const purity = generatePurity(startLocation);

  return {
    mode: mode as 'classic' | 'endless',
    day: 1,
    maxDays: config.maxDays,
    cash: config.startingCash,
    debt: config.startingDebt,
    bank: 0,
    health: config.startingHealth,
    maxHealth: 100,
    armor: 0,
    inventorySize: config.inventorySize,
    inventory: {},
    location: startLocation,
    prices,
    purity,
    priceHistory: startMarket.history,
    markets: { [startLocation.id]: startMarket },
    stockPurity: {},
    milestones: [],
    // Weapon & ammo
    weapon: WEAPONS[1], // switchblade
    ammo: 0,
    // Properties owned: { locationId: [propertyId, ...] }
    properties: {},
    totalPropertyIncome: 0,
    // Teammates
    teammates: [], // { type, drugId, drugQty, daysLeft, earnings, status }
    // NPC Dealers
    dealers: Object.fromEntries(NPC_DEALERS.map(d => [d.id, { status: 'neutral', lastInteraction: 0 }])),
    loanTier: 0,
    loansRepaid: 0,
    // Heat & tracking
    totalDrugsMoved: 0,
    heat: 0,
    governmentStrikes: 0,
    // Legacy stats
    totalBuys: 0,
    totalSells: 0,
    totalProfit: 0,
    highestCash: config.startingCash,
    kills: 0,
    // Detailed stats
    stats: {
      netWorthHistory: [{ day: 1, value: config.startingCash - config.startingDebt }],
      totalRevenue: 0,
      totalSpent: 0,
      drugsSold: 0,
      drugsBought: 0,
      biggestTrade: 0,
      citiesVisited: [],
      combatsWon: 0,
      combatsLost: 0,
      combatsFled: 0,
      daysInCity: 0,
      wealthEventsTriggered: 0,
      strikeRecords: [],
      totalCooks: 0,
      cookedDrugsProduced: 0,
      cookDisasters: 0,
    },
    territories: {},
    consignments: [],
    cityDays: {},
    loanGraceDays: 0,
    priceTips: {},
    dealersKilled: 0,
    heatReduceUses: 0,
    // Combat state (transient)
    combat: null,
    // Cost basis tracking for P&L
    costBasis: {},
    // Session high/low prices
    sessionHighLow: {},
    // Events log
    eventsLog: [],
    // Game over
    gameOver: false,
    gameOverReason: '',
    score: 0,
    // Manufacturing / Cooking
    cookJobs: [],
    precursorInventory: {},
    labLevels: {},
    totalCooks: 0,
    precursorPrices: {},
    // v0.7
    pace,
    director: newDirector(),
    loan: config.startingDebt > 0 ? {
      lenderId: 'vinnie', principal: config.startingDebt, rate: LOAN_SHARK.interestRate,
      borrowedDay: 1, dueDay: 1 + LENDERS[0].termDays, strikes: 0, extensions: 0,
    } : null,
    currentInterestRate: config.startingDebt > 0 ? LOAN_SHARK.interestRate : null,
    loanPrincipal: config.startingDebt,
    lenderHostility: {},
    lenderRep: {},
    security: 0,
    pendingEvents: [],
    feedSeen: 0,
  };
}

// ---- Prices ----
// Each city remembers its prices. Day to day a price drifts back toward that
// city's long-run level (a mean-reverting random walk in log space), so trends
// persist and the sparklines mean something. Spikes and crashes are separate
// one-day events layered on top of the remembered level.

/** Share of yesterday's deviation from the long-run level that survives a day */
export const PRICE_REVERSION = 0.7;

function priceBounds(drug: Drug): [number, number] {
  return [Math.round(drug.minPrice * 0.1), Math.round(drug.maxPrice * 4)];
}

/** Long-run center (log price) and spread for a drug in a city */
function priceAnchor(drug: Drug, location: Location): { mu: number; sigma: number } {
  const mod = location.priceModifiers?.[drug.id] ?? 1;
  const sigma = Math.log(drug.maxPrice / drug.minPrice) / 4 + drug.volatility * 0.08;
  const mean = ((drug.minPrice + drug.maxPrice) / 2) * mod;
  // Lognormal correction keeps the average price where the old uniform roll put it
  return { mu: Math.log(mean) - (sigma * sigma) / 2, sigma };
}

/** A fresh draw from a city's long-run price distribution (no memory) */
export function generatePrices(location: Location): Record<string, number> {
  const prices: Record<string, number> = {};
  for (const drug of DRUGS) {
    const { mu, sigma } = priceAnchor(drug, location);
    const [lo, hi] = priceBounds(drug);
    prices[drug.id] = clamp(Math.round(Math.exp(mu + sigma * gauss())), lo, hi);
  }
  return prices;
}

/**
 * Bring a city's remembered market up to today and return it. Skipped days are
 * folded into one exact AR(1) step: the deviation shrinks by PRICE_REVERSION^n
 * and the noise grows toward the long-run spread.
 */
export function advanceMarket(state: GameState, location: Location): MarketMemory {
  if (!state.markets) state.markets = {};
  let market = state.markets[location.id];
  if (!market) {
    market = { day: state.day, level: generatePrices(location), history: {} };
    state.markets[location.id] = market;
    return market;
  }
  const days = state.day - market.day;
  if (days <= 0) return market;
  const keep = PRICE_REVERSION ** days;
  const noise = Math.sqrt(1 - keep * keep);
  for (const drug of DRUGS) {
    const { mu, sigma } = priceAnchor(drug, location);
    const [lo, hi] = priceBounds(drug);
    const prev = market.level[drug.id];
    const x = prev > 0 ? Math.log(prev) : mu;
    const next = mu + (x - mu) * keep + sigma * noise * gauss();
    if (prev > 0) {
      const hist = market.history[drug.id] || (market.history[drug.id] = []);
      hist.push(prev);
      if (hist.length > 20) hist.shift();
    }
    market.level[drug.id] = clamp(Math.round(Math.exp(next)), lo, hi);
  }
  market.day = state.day;
  return market;
}

/**
 * How a price compares with the drug's world average, in standard deviations:
 * negative is cheap, positive is pricey. Uses the global anchor (no city
 * modifier) so source cities read as cheap — which is the point of going there.
 */
export function getPriceSignal(drugId: string, price: number): number {
  const drug = getDrugById(drugId);
  if (!drug || price <= 0) return 0;
  const sigma = Math.log(drug.maxPrice / drug.minPrice) / 4 + drug.volatility * 0.08;
  const mu = Math.log((drug.minPrice + drug.maxPrice) / 2) - (sigma * sigma) / 2;
  return (Math.log(price) - mu) / sigma;
}

/** Today's prices for a city you aren't in (advances its memory) */
export function peekPrices(state: GameState, location: Location): Record<string, number> {
  return { ...advanceMarket(state, location).level };
}

// ---- Inventory Helpers ----
export function getInventoryCount(state: GameState) {
  return Object.values(state.inventory).reduce((sum, qty) => sum + qty, 0);
}

export function getInventorySpace(state: GameState) {
  return state.inventorySize - getInventoryCount(state);
}

/** Purity you'll be paid for when selling — what you're holding, not what's on the street here */
export function getStockPurity(state: GameState, drugId: string): number {
  return state.stockPurity?.[drugId] ?? 50;
}

/** Sell-price multiplier from purity: 0.7x at 0% → 1.3x at 100% */
export function purityMultiplier(purity: number): number {
  return 0.7 + (purity / 100) * 0.6;
}

/** Add product to inventory, blending its purity into what you already hold */
export function addStock(state: GameState, drugId: string, qty: number, purity: number = 50): void {
  if (qty <= 0) return;
  const held = state.inventory[drugId] || 0;
  if (!state.stockPurity) state.stockPurity = {};
  const heldPurity = state.stockPurity[drugId] ?? purity;
  state.stockPurity[drugId] = Math.round((held * heldPurity + qty * purity) / (held + qty));
  state.inventory[drugId] = held + qty;
}

/** Remove product from inventory; clears purity once the drug is gone */
function removeStock(state: GameState, drugId: string, qty: number): void {
  state.inventory[drugId] = (state.inventory[drugId] || 0) - qty;
  if (state.inventory[drugId] <= 0) {
    delete state.inventory[drugId];
    if (state.stockPurity) delete state.stockPurity[drugId];
  }
}

export function getInventoryValue(state: GameState) {
  let total = 0;
  for (const [drugId, qty] of Object.entries(state.inventory)) {
    total += (state.prices[drugId] || 0) * qty;
  }
  return total;
}

export function getNetWorth(state: GameState) {
  return state.cash + state.bank + getInventoryValue(state) + getPropertyValue(state) - state.debt;
}

// ---- Property Helpers ----
export function getOwnedProperties(state: GameState) {
  const all: OwnedProperty[] = [];
  for (const [locId, propIds] of Object.entries(state.properties)) {
    for (const propId of propIds) {
      const prop = PROPERTIES.find(p => p.id === propId);
      if (prop) all.push({ ...prop, locationId: locId });
    }
  }
  return all;
}

export function getPropertyValue(state: GameState): number {
  return getOwnedProperties(state).reduce((sum, p) => sum + p.price, 0);
}

export function getDailyPropertyIncome(state: GameState) {
  return getOwnedProperties(state).reduce((sum, p) => sum + p.incomePerDay, 0);
}

export function getTotalStorageBonus(state: GameState) {
  return getOwnedProperties(state).reduce((sum, p) => sum + p.storageBonus, 0);
}

// ---- Actions: Buy/Sell ----
export function buyDrug(state: GameState, drugId: string, quantity: number) {
  const price = state.prices[drugId];
  const totalCost = Math.round(price * quantity * getTerritoryDiscount(state, state.location.id));
  const space = getInventorySpace(state);

  if (quantity > space) return { success: false, message: 'Not enough inventory space!' };
  if (totalCost > state.cash) return { success: false, message: 'Not enough cash!' };

  state.cash -= totalCost;
  addStock(state, drugId, quantity, state.purity?.[drugId] ?? 50);
  state.totalBuys += totalCost;
  if (state.stats) {
    state.stats.totalSpent += totalCost;
    state.stats.drugsBought += quantity;
  }

  // Cost basis tracking
  if (!state.costBasis[drugId]) state.costBasis[drugId] = { totalCost: 0, totalQty: 0 };
  state.costBasis[drugId].totalCost += totalCost;
  state.costBasis[drugId].totalQty += quantity;

  // Universal heat: sqrt(qty) scaling so bulk deals aren't linearly punishing
  const drug = DRUGS.find(d => d.id === drugId);
  if (drug) {
    state.totalDrugsMoved += quantity;
    const volMult = getDrugVolumeHeatMultiplier(state.totalDrugsMoved);
    state.heat = clamp(state.heat + transactionHeat(quantity, drug.heat, volMult), 0, 100);
  }

  const drugName = getDrugName(drugId);
  const avgCostNow = state.costBasis[drugId] ? Math.round(state.costBasis[drugId].totalCost / state.costBasis[drugId].totalQty) : price;
  const flavorMessage = getFlavorMessage('buy', drugId, quantity, totalCost, state.location.name, drugName);
  return { success: true, message: `Bought ${quantity} ${drugName} @ ${money(price)} = ${money(totalCost)} | Avg cost: ${money(avgCostNow)}`, flavorMessage };
}

export function sellDrug(state: GameState, drugId: string, quantity: number) {
  const owned = state.inventory[drugId] || 0;
  if (quantity > owned) return { success: false, message: "You don't have that much!" };

  const price = state.prices[drugId];
  const totalRevenue = Math.round(price * quantity * purityMultiplier(getStockPurity(state, drugId)));

  state.cash += totalRevenue;
  removeStock(state, drugId, quantity);
  // Your sister works in an ER. This comes up.
  if (drugId === 'fentanyl' && state.director) state.director.flags.fent = true;

  // Capture avg cost before reducing cost basis (for P&L message)
  const cb = state.costBasis?.[drugId];
  const avgCostBefore = (cb && cb.totalQty > 0) ? cb.totalCost / cb.totalQty : 0;

  // Reduce cost basis proportionally
  if (cb && cb.totalQty > 0) {
    cb.totalCost -= avgCostBefore * quantity;
    cb.totalQty -= quantity;
    if (cb.totalQty <= 0) delete state.costBasis[drugId];
  }

  state.totalSells += totalRevenue;
  state.totalProfit += totalRevenue;
  if (state.stats) {
    state.stats.totalRevenue += totalRevenue;
    state.stats.drugsSold += quantity;
    state.stats.biggestTrade = Math.max(state.stats.biggestTrade, totalRevenue);
  }

  // Universal heat: same sqrt(qty) scaling as buying — no sell penalty
  const drug = DRUGS.find(d => d.id === drugId);
  if (drug) {
    state.totalDrugsMoved += quantity;
    const volMult = getDrugVolumeHeatMultiplier(state.totalDrugsMoved);
    state.heat = clamp(state.heat + transactionHeat(quantity, drug.heat, volMult), 0, 100);
  }

  state.highestCash = Math.max(state.highestCash, state.cash);
  const drugName = getDrugName(drugId);
  const costBasis = Math.round(avgCostBefore * quantity);
  const profit = totalRevenue - costBasis;
  const profitPct = costBasis > 0 ? (profit / costBasis) * 100 : 0;
  const profitStr = costBasis > 0 ? ` | P&L: ${profit >= 0 ? '+' : ''}${money(profit)} (${profit >= 0 ? '+' : ''}${profitPct.toFixed(0)}%)` : '';
  const flavorMessage = getFlavorMessage('sell', drugId, quantity, totalRevenue, state.location.name, drugName);
  return { success: true, message: `Sold ${quantity} ${drugName} @ ${money(Math.round(totalRevenue / quantity))} = ${money(totalRevenue)}${profitStr}`, flavorMessage };
}

// ---- Actions: Finance ----
export function getLender(id: string | undefined): Lender {
  return LENDERS.find(l => l.id === id) || LENDERS[0];
}

/** The lender holding your current debt */
export function getCurrentLender(state: GameState): Lender | null {
  if (state.debt <= 0) return null;
  return getLender(state.loan?.lenderId);
}

/** Lenders who'll take your call at your net worth, cheapest last */
export function getAvailableLenders(state: GameState): Lender[] {
  const nw = getNetWorth(state);
  // The neighborhood shark lends to anyone with a pulse
  return LENDERS.filter(l => l.minNetWorth <= 0 || nw >= l.minNetWorth);
}

export function isLenderHostile(state: GameState, lenderId: string): boolean {
  return (state.lenderHostility?.[lenderId] || 0) > 0;
}

/** On-time repayments earn better terms: +25% limit and -10% interest each, up to 3 */
function lenderRep(state: GameState, lenderId: string): number {
  return Math.min(3, state.lenderRep?.[lenderId] || 0);
}

export function getLenderMaxLoan(state: GameState, lender: Lender): number {
  const nw = Math.max(0, getNetWorth(state));
  const base = Math.max(5000, Math.round(nw * lender.netWorthRatio));
  return Math.round(Math.min(base, lender.maxLoan) * (1 + lenderRep(state, lender.id) * 0.25));
}

export function getLenderRate(state: GameState, lender: Lender): number {
  // Keep Vinnie's nephew employed and Vinnie lends like family
  const family = lender.id === 'vinnie' && arcEnding(state.director, 'paulie') === 'family' ? 0.5 : 1;
  return lender.rate * (1 - lenderRep(state, lender.id) * 0.1) * family;
}

export function payDebt(state: GameState, amount: number) {
  const payment = Math.min(amount, state.cash, state.debt);
  if (payment <= 0) return { success: false, message: 'Nothing to pay!' };
  const lender = getCurrentLender(state) || LENDERS[0];
  state.cash -= payment;
  state.debt -= payment;
  // Grace period: 3 days after any payment before collectors get aggressive again
  state.loanGraceDays = 3;
  if (state.debt <= 0) {
    clearLoan(state, lender);
    return { success: true, message: lender.messages.paid };
  }
  return { success: true, message: `Paid $${payment.toLocaleString()} to ${lender.name}. Remaining: $${state.debt.toLocaleString()}.` };
}

/** Debt is gone: bank the reputation (if on time) and call off any hunt */
function clearLoan(state: GameState, lender: Lender): void {
  const onTime = !state.loan || state.day <= state.loan.dueDay;
  state.debt = 0;
  state.loansRepaid = (state.loansRepaid || 0) + 1;
  state.currentInterestRate = null;
  state.loanGraceDays = 0;
  if (!state.lenderRep) state.lenderRep = {};
  if (onTime) state.lenderRep[lender.id] = (state.lenderRep[lender.id] || 0) + 1;
  if (state.lenderHostility) delete state.lenderHostility[lender.id];
  state.loan = null;
  logFeed(state, `Paid off ${lender.name}${onTime ? ' on time — better terms next time' : ''}.`, 'lender', 'good');
}

/** Kept for older callers: the debt levels where collectors warn and where they get rough */
export function getLoanSharkThresholds(state: GameState): { warning: number; violence: number } {
  const principal = state.loanPrincipal ?? LOAN_SHARK.initialDebt;
  return {
    warning: Math.max(LOAN_SHARK.warningThreshold, principal * 1.5),
    violence: Math.max(LOAN_SHARK.violenceThreshold, principal * 2),
  };
}

/** Days until the current loan is due (negative = overdue) */
export function getLoanDaysLeft(state: GameState): number | null {
  if (state.debt <= 0 || !state.loan) return null;
  return state.loan.dueDay - state.day;
}

// ---- Actions: Borrow Loan ----
/** Hard ceiling across all lenders */
export const MAX_LOAN = 10_000_000_000;

/** The most anyone will lend you right now (the best lender you qualify for) */
export function getMaxLoan(state: GameState): number {
  const options = getAvailableLenders(state).filter(l => !isLenderHostile(state, l.id));
  return options.length ? Math.max(...options.map(l => getLenderMaxLoan(state, l))) : 0;
}

export function getLoanInterestRate(state: GameState, amount: number, lenderId?: string): number {
  const lender = lenderId ? getLender(lenderId) : pickLenderFor(state, amount);
  return getLenderRate(state, lender);
}

/** Cheapest available lender that will cover the amount */
function pickLenderFor(state: GameState, amount: number): Lender {
  const options = getAvailableLenders(state)
    .filter(l => !isLenderHostile(state, l.id) && getLenderMaxLoan(state, l) >= amount)
    .sort((a, b) => getLenderRate(state, a) - getLenderRate(state, b));
  return options[0] || LENDERS[0];
}

export function borrowLoan(state: GameState, amount: number, lenderId?: string) {
  if (state.debt > 0) return { success: false, message: 'Pay off your current debt first!' };
  if (amount < 5000) return { success: false, message: 'Minimum loan is $5,000.' };
  const lender = lenderId ? getLender(lenderId) : pickLenderFor(state, amount);
  if (lender.minNetWorth > 0 && getNetWorth(state) < lender.minNetWorth) return { success: false, message: `${lender.name} doesn't take meetings under ${shortMoney(lender.minNetWorth)} net worth.` };
  if (isLenderHostile(state, lender.id)) return { success: false, message: `${lender.name} wants you dead, not in debt.` };
  const maxLoan = getLenderMaxLoan(state, lender);
  if (amount > maxLoan) return { success: false, message: `Max loan from ${lender.name} is $${maxLoan.toLocaleString()} based on your net worth.` };

  const interestRate = getLenderRate(state, lender);
  state.cash += amount;
  state.debt = amount;
  state.loanPrincipal = amount;
  state.currentInterestRate = interestRate;
  state.loan = { lenderId: lender.id, principal: amount, rate: interestRate, borrowedDay: state.day, dueDay: state.day + lender.termDays, strikes: 0, extensions: 0 };
  logFeed(state, `Borrowed ${shortMoney(amount)} from ${lender.name} at ${(interestRate * 100).toFixed(1)}%/day. Due day ${state.loan.dueDay}.`, 'lender', 'warn');
  return { success: true, message: `Borrowed $${amount.toLocaleString()} from ${lender.name} at ${(interestRate * 100).toFixed(1)}% daily. Due in ${lender.termDays} days.` };
}

/** Buy more time: 10% of what you owe goes on the debt, due date moves out */
export function extendLoan(state: GameState): ActionResult {
  if (!state.loan || state.debt <= 0) return { success: false, message: 'No loan to extend.' };
  const lender = getLender(state.loan.lenderId);
  if (state.loan.extensions >= 2) return { success: false, message: `${lender.name} is done negotiating.` };
  const fee = Math.round(state.debt * 0.1);
  state.debt += fee;
  state.loan.extensions++;
  state.loan.dueDay = Math.max(state.loan.dueDay, state.day) + Math.ceil(lender.termDays / 2);
  logFeed(state, `${lender.name} gave you until day ${state.loan.dueDay}. Fee: ${shortMoney(fee)}.`, 'lender', 'warn');
  return { success: true, message: `Extended to day ${state.loan.dueDay}. ${shortMoney(fee)} added to the debt.` };
}

// ---- Security ----
export function getSecurity(state: GameState): SecurityTier | null {
  return SECURITY_TIERS.find(t => t.level === (state.security || 0)) || null;
}

export function buySecurity(state: GameState, level: number): ActionResult {
  const tier = SECURITY_TIERS.find(t => t.level === level);
  if (!tier) return { success: false, message: 'Unknown security tier.' };
  if ((state.security || 0) >= level) return { success: false, message: 'You already have that.' };
  if (state.cash < tier.price) return { success: false, message: `Need ${shortMoney(tier.price)} in cash.` };
  state.cash -= tier.price;
  state.security = level;
  logFeed(state, `Hired ${tier.name}. Upkeep ${shortMoney(tier.upkeep)}/day.`, 'money', 'good');
  return { success: true, message: `${tier.emoji} ${tier.name} hired. ${shortMoney(tier.upkeep)}/day upkeep.` };
}

/**
 * Daily bank interest. Tiered so the bank is a safe place to park money, not an
 * idle path to a billion: 1.5% on the first $100K, 0.5% up to $1M, 0.1% above.
 */
export function getBankInterest(balance: number): number {
  if (balance <= 0) return 0;
  const t1 = Math.min(balance, 100_000);
  const t2 = clamp(balance - 100_000, 0, 900_000);
  const t3 = Math.max(0, balance - 1_000_000);
  return Math.round(t1 * 0.015 + t2 * 0.005 + t3 * 0.001);
}

/** Share of every deposit lost to laundering (a front of your own halves it) */
export function getDepositFee(state: GameState): number {
  return arcEnding(state.director, 'nia') === 'front' ? 0.1 : 0.2;
}

export function depositBank(state: GameState, amount: number) {
  const deposit = Math.min(amount, state.cash);
  if (deposit <= 0) return { success: false, message: 'No cash to deposit!' };
  const rate = getDepositFee(state);
  const fee = Math.round(deposit * rate);
  const netDeposit = deposit - fee;
  state.cash -= deposit;
  state.bank += netDeposit;
  return { success: true, message: `Deposited $${netDeposit.toLocaleString()}. ${rate < 0.2 ? 'The clinic' : 'Your banker'} takes a $${fee.toLocaleString()} laundering fee (${Math.round(rate * 100)}%).` };
}

export function withdrawBank(state: GameState, amount: number) {
  const withdrawal = Math.min(amount, state.bank);
  if (withdrawal <= 0) return { success: false, message: 'Nothing in the bank!' };
  state.bank -= withdrawal;
  state.cash += withdrawal;
  return { success: true, message: `Withdrew $${withdrawal.toLocaleString()}.` };
}

// ---- Actions: Buy Weapon ----
export function buyWeapon(state: GameState, weaponId: string) {
  const weapon = WEAPONS.find(w => w.id === weaponId);
  if (!weapon) return { success: false, message: 'Weapon not found.' };
  if (weapon.price > state.cash) return { success: false, message: 'Not enough cash!' };
  if (state.weapon.id === weaponId) return { success: false, message: 'You already have this weapon.' };
  state.cash -= weapon.price;
  state.weapon = weapon;
  state.ammo = weapon.ammoCapacity || 0;
  return { success: true, message: `Bought ${weapon.name}. ${weapon.ammoCapacity ? `Loaded with ${weapon.ammoCapacity} rounds.` : 'Locked and loaded.'}` };
}

export function buyAmmo(state: GameState) {
  const weapon = state.weapon;
  if (!weapon.ammoCapacity) return { success: false, message: 'This weapon doesn\'t use ammo.' };
  if (state.ammo >= weapon.ammoCapacity) return { success: false, message: 'Already fully loaded.' };
  const cost = weapon.ammoCost || 0;
  if (cost > state.cash) return { success: false, message: `Not enough cash! Ammo costs $${cost.toLocaleString()}.` };
  state.cash -= cost;
  state.ammo = weapon.ammoCapacity;
  return { success: true, message: `Reloaded ${weapon.name}. ${weapon.ammoCapacity} rounds. Cost: $${cost.toLocaleString()}.` };
}

// ---- Actions: Buy Property ----
export function buyProperty(state: GameState, propertyId: string) {
  const prop = PROPERTIES.find(p => p.id === propertyId);
  if (!prop) return { success: false, message: 'Property not found.' };
  if (prop.price > state.cash) return { success: false, message: 'Not enough cash!' };

  const locId = state.location.id;
  if (!state.properties[locId]) state.properties[locId] = [];

  // Check if already owned at this location
  if (state.properties[locId].includes(propertyId)) {
    return { success: false, message: 'You already own this here!' };
  }

  state.cash -= prop.price;
  state.properties[locId].push(propertyId);
  state.inventorySize += prop.storageBonus;

  return { success: true, message: `Bought ${prop.name} in ${state.location.name}! +${prop.storageBonus} storage.` };
}

// ---- Actions: Buy City Item ----
export function buyCityItem(state: GameState, itemId: string) {
  // Deprecated: use applyCityItem instead
  return { success: false, message: 'Not implemented' };
}

// Standalone function for city items
export function applyCityItem(state: GameState, item: CityItem) {
  if (item.price > state.cash) return { success: false, message: 'Not enough cash!' };

  // Pre-purchase validation (before deducting cash)
  if (item.effect === 'heat_reduce') {
    const cooldownKey = `lastHeatReduce_${item.id}` as keyof GameState;
    if ((state[cooldownKey] as number | undefined) && (state.day - (state[cooldownKey] as number)) < 2) {
      const daysLeft = 2 - (state.day - (state[cooldownKey] as number));
      return { success: false, message: `${item.name} on cooldown. Available in ${daysLeft} day${daysLeft > 1 ? 's' : ''}.` };
    }
  }
  if (item.effect === 'heal') {
    // Max 3 medkits per day
    if (state.lastMedkitDay === state.day && (state.medkitsUsedToday || 0) >= 3) {
      return { success: false, message: `Max 3 medkits per day. Try again tomorrow.` };
    }
  }
  if (item.effect === 'bribe_discount' && state.hasBribeKit) {
    return { success: false, message: `Already owned.` };
  }
  if (item.effect === 'travel_discount' && state.hasSpeedBoat) {
    return { success: false, message: `Already owned.` };
  }

  state.cash -= item.price;

  switch (item.effect) {
    case 'armor':
      state.armor = Math.min(state.armor + item.value, 100);
      return { success: true, message: `${item.name} equipped! Armor: ${state.armor}` };
    case 'heat_reduce': {
      const cooldownKey = `lastHeatReduce_${item.id}` as keyof GameState;
      // Diminishing returns — each use is 10% less effective (min 50%)
      if (state.heatReduceUses == null) state.heatReduceUses = 0;
      const factor = Math.max(0.5, 1 - state.heatReduceUses * 0.10);
      const effectiveReduction = Math.round(item.value * factor);
      state.heat = clamp(state.heat - effectiveReduction, 0, 100);
      state.heatReduceUses++;
      (state as unknown as Record<string, unknown>)[cooldownKey] = state.day;
      const dimMsg = factor < 1 ? ' (Diminishing returns)' : '';
      return { success: true, message: `${item.name} used! Heat reduced by ${effectiveReduction}.${dimMsg}` };
    }
    case 'heal':
      if (state.lastMedkitDay !== state.day) {
        state.medkitsUsedToday = 0;
        state.lastMedkitDay = state.day;
      }
      state.medkitsUsedToday = (state.medkitsUsedToday || 0) + 1;
      state.health = clamp(state.health + item.value, 0, state.maxHealth);
      return { success: true, message: `${item.name} used! Health restored by ${item.value}. (${state.medkitsUsedToday}/3 today)` };
    case 'bribe_discount':
      state.hasBribeKit = true;
      return { success: true, message: `${item.name} acquired! Bribe costs halved.` };
    case 'travel_discount':
      state.hasSpeedBoat = true;
      return { success: true, message: `${item.name} acquired! International travel 50% cheaper.` };
    default:
      return { success: true, message: `${item.name} acquired!` };
  }
}

// ---- Actions: Hire Teammate ----
export function hireTeammate(state: GameState, teammateTypeId: string) {
  const tmType = TEAMMATE_TYPES.find(p => p.id === teammateTypeId);
  if (!tmType) return { success: false, message: 'Invalid teammate type.' };
  if (tmType.hireCost > state.cash) return { success: false, message: 'Not enough cash to hire!' };

  state.cash -= tmType.hireCost;
  state.teammates.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type: teammateTypeId,
    name: generateTeammateName(),
    location: state.location.id,
    drugId: null,
    drugQty: 0,
    earnings: 0,
    daysActive: 0,
    tenure: 0,
    unpaidDays: 0,
    status: 'idle',
  });

  return { success: true, message: `Hired ${tmType.name} in ${state.location.name}. Put them to work.` };
}

// Calculate transit days between two locations based on region distance
function getTransitDays(fromLocationId: string, toLocationId: string): number {
  const from = LOCATIONS.find(l => l.id === fromLocationId);
  const to = LOCATIONS.find(l => l.id === toLocationId);
  if (!from || !to || from.id === to.id) return 0;
  if (from.region === to.region) return 1;
  // Cross-region within same continent group
  const americas = ['usa', 'latam'];
  const eastern = ['asia', 'europe', 'africa'];
  if ((americas.includes(from.region) && americas.includes(to.region)) ||
      (eastern.includes(from.region) && eastern.includes(to.region))) return 2;
  // Intercontinental
  return 3;
}

/**
 * Daily chance a teammate skips town with the cash they're holding. Uncollected
 * earnings are the temptation; time on the payroll builds loyalty; missed
 * payroll erodes it. Collecting often keeps your crew honest.
 */
export function getFlightRisk(tm: TeammateInstance): number {
  const type = TEAMMATE_TYPES.find(t => t.id === tm.type);
  if (!type || tm.loyal || tm.status === 'fled' || tm.earnings < 500) return 0;
  const base = (1 - type.loyalty) * 0.12;
  const temptation = Math.min(3, 1 + tm.earnings / (type.hireCost * 10));
  const tenure = Math.max(0.4, 1 - (tm.tenure || 0) * 0.02);
  const unpaid = 1 + (tm.unpaidDays || 0);
  return Math.min(0.5, base * temptation * tenure * unpaid);
}

/** Hand product to a teammate: ships it if they're in another city */
function giveProduct(state: GameState, tm: TeammateInstance, drugId: string, qty: number): string {
  // Cost basis leaves with the product
  const cb = state.costBasis?.[drugId];
  if (cb && cb.totalQty > 0) {
    const avgCost = cb.totalCost / cb.totalQty;
    cb.totalCost -= avgCost * Math.min(qty, cb.totalQty);
    cb.totalQty -= qty;
    if (cb.totalQty <= 0) delete state.costBasis[drugId];
  }
  removeStock(state, drugId, qty);

  tm.drugId = drugId;
  tm.drugQty = qty;
  tm.daysActive = 0;
  const drugName = getDrugName(drugId);

  const transitDays = getTransitDays(state.location.id, tm.location);
  if (transitDays > 0) {
    tm.status = 'idle'; // stays idle until goods arrive
    tm.transitDays = transitDays;
    tm.transitFrom = state.location.id;
    return `Shipping ${qty} ${drugName} to ${tm.name}. Transit: ${transitDays} day${transitDays > 1 ? 's' : ''}.`;
  }
  tm.status = 'working';
  return `Gave ${qty} ${drugName} to ${tm.name}. They're on the streets.`;
}

export function assignDrugsToTeammate(state: GameState, teammateId: string, drugId: string, qty: number) {
  const tm = state.teammates.find(p => p.id === teammateId);
  if (!tm) return { success: false, message: 'Teammate not found.' };
  if (tm.status !== 'idle' || (tm.transitDays ?? 0) > 0) return { success: false, message: `This teammate is busy.` };
  const owned = state.inventory[drugId] || 0;
  if (qty < 1) return { success: false, message: 'Invalid quantity.' };
  if (qty > owned) return { success: false, message: "You don't have that much product." };
  return { success: true, message: giveProduct(state, tm, drugId, qty) };
}

// ---- Auto-Assign: distribute inventory evenly among idle teammates ----
export function autoAssignTeammates(state: GameState) {
  const idleTeammates = state.teammates.filter(p => p.status === 'idle' && !(p.transitDays && p.transitDays > 0));
  if (idleTeammates.length === 0) return { success: false, message: 'No idle teammates.' };

  const drugIds = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
  if (drugIds.length === 0) return { success: false, message: 'No drugs in inventory to assign.' };

  // Best product goes out first
  const sortedDrugs = drugIds.sort((a, b) => (getDrugById(b)?.maxPrice || 0) - (getDrugById(a)?.maxPrice || 0));

  let assigned = 0;
  for (const tm of idleTeammates) {
    const drugId = sortedDrugs.find(id => (state.inventory[id] || 0) > 0);
    if (!drugId) break;
    const remainingTeammates = idleTeammates.length - assigned;
    const give = Math.min(Math.max(1, Math.floor(state.inventory[drugId] / remainingTeammates)), state.inventory[drugId]);
    giveProduct(state, tm, drugId, give);
    assigned++;
  }

  if (assigned === 0) return { success: false, message: 'Could not assign any product.' };
  return { success: true, message: `Auto-assigned product to ${assigned} teammate${assigned > 1 ? 's' : ''}.` };
}

export function collectFromTeammate(state: GameState, teammateId: string) {
  const tm = state.teammates.find(p => p.id === teammateId);
  if (!tm) return { success: false, message: 'Teammate not found.' };
  if (tm.earnings <= 0) return { success: false, message: 'Nothing to collect.' };

  const amount = tm.earnings;
  state.cash += amount;
  tm.earnings = 0;

  if (tm.drugQty <= 0) {
    tm.status = 'idle';
    tm.drugId = null;
  }

  return { success: true, message: `Collected $${amount.toLocaleString()} from ${tm.name}.` };
}

export function collectAllTeammates(state: GameState) {
  const collectible = state.teammates.filter(p => p.earnings > 0);
  if (collectible.length === 0) return { success: false, message: 'No earnings to collect.' };

  let totalCollected = 0;
  for (const tm of collectible) {
    totalCollected += tm.earnings;
    state.cash += tm.earnings;
    tm.earnings = 0;
    if (tm.drugQty <= 0) {
      tm.status = 'idle';
      tm.drugId = null;
    }
  }

  return {
    success: true,
    message: `Collected $${totalCollected.toLocaleString()} from ${collectible.length} teammate${collectible.length > 1 ? 's' : ''}.`,
  };
}

// ---- Hunt Down Fled Teammate ----
export function huntTeammate(state: GameState, teammateId: string) {
  const tm = state.teammates.find(p => p.id === teammateId);
  if (!tm || tm.status !== 'fled' || !tm.huntAvailable) {
    return { success: false, message: 'Cannot hunt this person.' };
  }

  const huntCost = rand(2000, 5000);
  if (huntCost > state.cash) {
    return { success: false, message: `Not enough cash! Hunt costs ~$${huntCost.toLocaleString()}.` };
  }

  state.cash -= huntCost;
  state.heat = clamp(state.heat + 5, 0, 100);

  if (Math.random() < 0.55) {
    // Success: recover 40-80% of stolen earnings
    const recoveryPct = 0.4 + Math.random() * 0.4;
    const recovered = Math.round((tm.stolenEarnings || 0) * recoveryPct);
    state.cash += recovered;
    // Remove the teammate
    state.teammates = state.teammates.filter(p => p.id !== teammateId);
    return {
      success: true,
      message: `Found ${tm.name}! Recovered $${recovered.toLocaleString()} of the stolen cash. Hunt cost: $${huntCost.toLocaleString()}. +5 heat.`,
    };
  } else {
    // Failure: money gone, teammate gone
    state.teammates = state.teammates.filter(p => p.id !== teammateId);
    return {
      success: true, // action succeeded but outcome was bad
      message: `${tm.name} was tipped off and vanished. Lost $${huntCost.toLocaleString()} and the trail went cold. +5 heat.`,
    };
  }
}

// ---- Manufacturing / Cooking ----

export function hasLabAt(state: GameState, locationId: string): boolean {
  return (state.properties[locationId] || []).includes('lab');
}

export function getLabLevel(state: GameState, locationId: string): number {
  if (!hasLabAt(state, locationId)) return 0;
  return state.labLevels?.[locationId] || 1;
}

function getLabUpgrade(level: number) {
  return LAB_UPGRADES.find(u => u.level === level) || LAB_UPGRADES[0];
}

function getDifficultyHeat(difficulty: string): number {
  switch (difficulty) {
    case 'easy': return 2;
    case 'medium': return 4;
    case 'hard': return 6;
    case 'expert': return 8;
    default: return 4;
  }
}

export function generatePrecursorPrices(location: Location): Record<string, number> {
  const prices: Record<string, number> = {};
  for (const p of PRECURSORS) {
    if (p.availableAt.includes(location.id)) {
      prices[p.id] = rand(p.minPrice, p.maxPrice);
    }
  }
  return prices;
}

export function getPrecursorCount(state: GameState): number {
  return Object.values(state.precursorInventory || {}).reduce((s, q) => s + q, 0);
}

export function buyPrecursor(state: GameState, precursorId: string, qty: number): ActionResult {
  const precursor = PRECURSORS.find(p => p.id === precursorId);
  if (!precursor) return { success: false, message: 'Unknown precursor.' };
  if (!precursor.availableAt.includes(state.location.id)) return { success: false, message: `${precursor.name} is not available here.` };

  const price = state.precursorPrices?.[precursorId];
  if (!price) return { success: false, message: `${precursor.name} is not available here.` };

  const totalCost = price * qty;
  if (totalCost > state.cash) return { success: false, message: 'Not enough cash!' };

  // Precursors take inventory space
  const space = getInventorySpace(state) - getPrecursorCount(state);
  if (qty > space) return { success: false, message: 'Not enough inventory space!' };

  state.cash -= totalCost;
  if (!state.precursorInventory) state.precursorInventory = {};
  state.precursorInventory[precursorId] = (state.precursorInventory[precursorId] || 0) + qty;

  // Heat from buying precursors (50% of normal drug heat scaling)
  const volMult = getDrugVolumeHeatMultiplier(state.totalDrugsMoved);
  state.heat = clamp(state.heat + transactionHeat(qty, precursor.heat * 0.5, volMult), 0, 100);

  return { success: true, message: `Bought ${qty} ${precursor.name} for ${money(totalCost)}.` };
}

export function startCook(state: GameState, recipeId: string): ActionResult {
  const recipe = RECIPES.find(r => r.id === recipeId);
  if (!recipe) return { success: false, message: 'Unknown recipe.' };

  // Must own a lab at current location
  if (!hasLabAt(state, state.location.id)) return { success: false, message: 'You need a Cook Lab at this location.' };

  const labLevel = getLabLevel(state, state.location.id);
  const upgrade = getLabUpgrade(labLevel);

  // Check concurrent cook limit
  const activeJobs = (state.cookJobs || []).filter(j => j.locationId === state.location.id);
  if (activeJobs.length >= upgrade.maxConcurrent) {
    return { success: false, message: `Lab at max capacity (${upgrade.maxConcurrent} cook${upgrade.maxConcurrent > 1 ? 's' : ''}).` };
  }

  // Check precursors
  if (!state.precursorInventory) state.precursorInventory = {};
  for (const req of recipe.precursors) {
    const have = state.precursorInventory[req.id] || 0;
    if (have < req.qty) {
      const precursor = PRECURSORS.find(p => p.id === req.id);
      return { success: false, message: `Need ${req.qty} ${precursor?.name || req.id} (have ${have}).` };
    }
  }

  // Consume precursors
  for (const req of recipe.precursors) {
    state.precursorInventory[req.id] -= req.qty;
    if (state.precursorInventory[req.id] <= 0) delete state.precursorInventory[req.id];
  }

  // Calculate cook time with lab reduction
  const cookDays = Math.max(1, recipe.cookDays - upgrade.cookTimeReduction);

  // Create cook job
  if (!state.cookJobs) state.cookJobs = [];
  const job: CookJob = {
    id: `cook_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    recipeId: recipe.id,
    locationId: state.location.id,
    daysRemaining: cookDays,
    totalDays: cookDays,
    startedDay: state.day,
  };
  state.cookJobs.push(job);

  return { success: true, message: `Started cooking ${recipe.name}. Ready in ${cookDays} day${cookDays > 1 ? 's' : ''}.` };
}

function completeCook(state: GameState, job: CookJob): GameEvent {
  const recipe = RECIPES.find(r => r.id === job.recipeId)!;
  const labLevel = getLabLevel(state, job.locationId);
  const upgrade = getLabUpgrade(labLevel);

  // Success rate: 70% base + 5% per lab level
  const successChance = 0.70 + labLevel * 0.05 + upgrade.successBonus;
  const disasterBase = 0.10 - labLevel * 0.015;
  // Superlab (level 4) halves disaster chance
  const disasterChance = Math.max(0.02, labLevel >= 4 ? disasterBase * 0.5 : disasterBase);
  const roll = Math.random();

  if (roll < disasterChance) {
    // Disaster — product lost, damage, heat spike, possible lab destruction
    const heatGain = rand(10, 20) - upgrade.heatReduction;
    const damage = rand(10, 25);
    state.heat = clamp(state.heat + Math.max(1, heatGain), 0, 100);
    hurt(state, damage, 'Your lab blew up with you inside it.');
    if (state.stats) state.stats.cookDisasters = (state.stats.cookDisasters || 0) + 1;

    const details = [`Lost all product`, `-${damage} HP`, `+${Math.max(1, heatGain)} heat`];

    // 10% chance lab is destroyed
    if (Math.random() < 0.10) {
      const locProps = state.properties[job.locationId] || [];
      state.properties[job.locationId] = locProps.filter(p => p !== 'lab');
      if (state.properties[job.locationId].length === 0) delete state.properties[job.locationId];
      if (state.labLevels) delete state.labLevels[job.locationId];
      // Cancel all other cook jobs at this location
      state.cookJobs = (state.cookJobs || []).filter(j => j.locationId !== job.locationId);
      details.push('Lab destroyed in explosion!');
    }

    return {
      type: 'cook_disaster',
      title: `💥 COOK DISASTER — ${recipe.name.toUpperCase()}`,
      message: `The cook went catastrophically wrong. Explosion in your ${recipe.name} lab!`,
      details,
    };
  }

  const isPartial = roll < disasterChance + (1 - successChance - disasterChance);

  // Calculate yield
  const yieldMult = isPartial ? 0.5 : 1;
  const labYieldBonus = 0.7 + labLevel * 0.1 + upgrade.yieldBonus;
  const randomFactor = 0.8 + Math.random() * 0.4;
  const actualYield = Math.max(1, Math.floor(recipe.baseYield * labYieldBonus * randomFactor * yieldMult));

  // Calculate purity
  const basePurity = recipe.minPurity + Math.random() * (recipe.maxPurity - recipe.minPurity);
  const labBonus = labLevel * 3;
  const skillBonus = Math.min(15, Math.floor((state.totalCooks || 0) * 0.5));
  const purityPenalty = isPartial ? rand(15, 25) : 0;
  const finalPurity = clamp(Math.round(basePurity + labBonus + skillBonus + upgrade.purityBonus - purityPenalty), 0, 100);

  // Add drugs to inventory (check space)
  const space = getInventorySpace(state) - getPrecursorCount(state);
  const added = Math.min(actualYield, space);
  addStock(state, recipe.outputDrug, added, finalPurity);

  // Heat from cooking
  const cookHeat = Math.max(1, getDifficultyHeat(recipe.difficulty) + Math.ceil(actualYield / 2) - upgrade.heatReduction);
  state.heat = clamp(state.heat + cookHeat, 0, 100);

  // Stats
  state.totalCooks = (state.totalCooks || 0) + 1;
  if (state.stats) {
    state.stats.totalCooks = (state.stats.totalCooks || 0) + 1;
    state.stats.cookedDrugsProduced = (state.stats.cookedDrugsProduced || 0) + added;
  }

  const drugName = getDrugName(recipe.outputDrug);
  const statusLabel = isPartial ? 'PARTIAL SUCCESS' : 'SUCCESS';

  return {
    type: isPartial ? 'cook_partial' : 'cook_success',
    title: `🧫 COOK ${statusLabel} — ${recipe.name.toUpperCase()}`,
    message: isPartial
      ? `Cook went sideways. Salvaged what you could.`
      : `Cook complete! ${recipe.name} batch is ready.`,
    details: [
      `+${added} ${drugName}${added < actualYield ? ` (${actualYield - added} lost — no space)` : ''}`,
      `Purity: ${finalPurity}%`,
      `+${cookHeat} heat`,
    ],
  };
}

export function processCookJobs(state: GameState): GameEvent[] {
  if (!state.cookJobs || state.cookJobs.length === 0) return [];
  const events: GameEvent[] = [];

  // Active cook jobs add +1 heat per day each
  const activeCount = state.cookJobs.length;
  if (activeCount > 0) {
    state.heat = clamp(state.heat + activeCount, 0, 100);
  }

  // Process each job
  for (let i = state.cookJobs.length - 1; i >= 0; i--) {
    const job = state.cookJobs[i];
    // Only progress if lab still exists at that location
    if (!hasLabAt(state, job.locationId)) {
      state.cookJobs.splice(i, 1);
      events.push({
        type: 'cook_cancelled',
        title: '🧫 COOK CANCELLED',
        message: `Cook job lost — no lab at ${LOCATIONS.find(l => l.id === job.locationId)?.name || job.locationId}.`,
      });
      continue;
    }

    job.daysRemaining--;
    if (job.daysRemaining <= 0) {
      state.cookJobs.splice(i, 1);
      events.push(completeCook(state, job));
    }
  }

  return events;
}

export function upgradeLab(state: GameState): ActionResult {
  if (!hasLabAt(state, state.location.id)) return { success: false, message: 'No Cook Lab at this location.' };

  const currentLevel = getLabLevel(state, state.location.id);
  const nextLevel = currentLevel + 1;
  const nextUpgrade = LAB_UPGRADES.find(u => u.level === nextLevel);
  if (!nextUpgrade) return { success: false, message: 'Lab is already at max level.' };
  if (nextUpgrade.price > state.cash) return { success: false, message: `Not enough cash! Upgrade costs ${money(nextUpgrade.price)}.` };

  state.cash -= nextUpgrade.price;
  if (!state.labLevels) state.labLevels = {};
  state.labLevels[state.location.id] = nextLevel;

  return { success: true, message: `Lab upgraded to ${nextUpgrade.emoji} ${nextUpgrade.name}! ${nextUpgrade.description}` };
}

// ---- Teammate Processing (per day) ----
function processTeammates(state: GameState): GameEvent[] {
  const messages: GameEvent[] = [];

  // Process transit countdowns first
  for (const tm of state.teammates) {
    if (tm.transitDays && tm.transitDays > 0) {
      tm.transitDays--;
      if (tm.transitDays <= 0) {
        // Interception risk: 5-15% based on heat
        const interceptChance = 0.05 + (state.heat / 100) * 0.10;
        if (Math.random() < interceptChance) {
          tm.drugQty = 0;
          tm.drugId = null;
          tm.transitDays = undefined;
          tm.transitFrom = undefined;
          messages.push({ type: 'teammate', title: '🚨 SHIPMENT INTERCEPTED', message: `${tm.name}'s shipment was intercepted in transit! Product lost.` });
          continue;
        }
        // Arrived safely — start working
        tm.status = 'working';
        tm.transitDays = undefined;
        tm.transitFrom = undefined;
        const drugName = tm.drugId ? getDrugName(tm.drugId) : 'product';
        messages.push({ type: 'teammate', title: '📦 SHIPMENT ARRIVED', message: `${tm.name} received the ${drugName}. Now selling.` });
      }
      continue;
    }
  }

  for (const tm of state.teammates) {
    if (tm.status !== 'working' || !tm.drugId || tm.drugQty <= 0) continue;

    const tmType = TEAMMATE_TYPES.find(p => p.id === tm.type);
    if (!tmType) continue;

    tm.daysActive++;

    // Payroll
    if (state.cash >= tmType.dailyPay) {
      state.cash -= tmType.dailyPay;
      tm.unpaidDays = 0;
    } else {
      tm.unpaidDays = (tm.unpaidDays || 0) + 1;
    }

    // Check if busted
    if (Math.random() < tmType.bustChance) {
      tm.status = 'busted';
      tm.drugQty = 0;
      messages.push({ type: 'teammate', title: '🚔 TEAMMATE BUSTED', message: `${tm.name} got arrested! Product lost.` });
      continue;
    }

    // Check loyalty / flee
    if (Math.random() < getFlightRisk(tm)) {
      tm.status = 'fled';
      tm.stolenEarnings = tm.earnings;
      tm.huntAvailable = true;
      messages.push({ type: 'teammate', title: '🏃 TEAMMATE FLED', message: `${tm.name} ran off with $${tm.earnings.toLocaleString()}! You can hunt them down.` });
      tm.earnings = 0;
      tm.drugQty = 0;
      continue;
    }

    // Sell some product
    const sellQty = Math.max(1, Math.floor(tm.drugQty * tmType.sellSpeed));
    const actualSell = Math.min(sellQty, tm.drugQty);
    const drug = DRUGS.find(d => d.id === tm.drugId);
    if (!drug) continue;

    const avgPrice = (drug.minPrice + drug.maxPrice) / 2;
    const salePrice = avgPrice * (0.7 + Math.random() * 0.6); // some variance
    const revenue = Math.round(actualSell * salePrice);
    const skimmed = Math.round(revenue * tmType.skimRate);

    tm.drugQty -= actualSell;
    tm.earnings += revenue - skimmed;
  }

  for (const tm of state.teammates) {
    if (tm.status !== 'fled') tm.tenure = (tm.tenure || 0) + 1;
  }

  // Clean up busted teammates immediately; fled teammates only if hunt expired
  state.teammates = state.teammates.filter(p => {
    if (p.status === 'busted') return false;
    if (p.status === 'fled' && !p.huntAvailable) return false;
    return true;
  });

  return messages;
}

// ---- Plugs (NPC dealers) ----
// Lifecycle: neutral → (tribute) allied → trust builds with business → buy them
// out, cut ties, or take them out. Fighting a plug's crew at their HQ and
// winning makes their city your territory. Burned or attacked plugs turn
// hostile: their crew jumps you in their city until you make peace or win.

function getDealer(dealerId: string): NpcDealer | undefined {
  return NPC_DEALERS.find(d => d.id === dealerId);
}

export function getPlugTrust(state: GameState, dealerId: string): number {
  return state.dealers[dealerId]?.trust ?? 0;
}

function addTrust(state: GameState, dealerId: string, amount: number): void {
  const rel = state.dealers[dealerId];
  if (!rel) return;
  rel.trust = clamp((rel.trust ?? 0) + amount, 0, 100);
}

/** Bulk price multiplier: the plug's base discount, sharpened by up to 10 points of trust */
export function getBulkDiscount(state: GameState, dealer: NpcDealer): number {
  return Math.max(0.4, dealer.bulkDiscount - getPlugTrust(state, dealer.id) * 0.001);
}

/** Most units a plug will front you — grows with trust */
export function getMaxFront(state: GameState, dealer: NpcDealer): number {
  const drug = getDrugById(dealer.specialDrug);
  const unitPrice = state.prices[dealer.specialDrug] || drug?.minPrice || 1;
  const credit = dealer.tributeCost * 20 * (1 + getPlugTrust(state, dealer.id) / 25);
  return Math.max(5, Math.floor(credit / unitPrice));
}

export function getBuyoutCost(dealer: NpcDealer): number {
  return dealer.tributeCost * PLUG_BUYOUT_MULTIPLIER;
}

/** Cost to make peace with a hostile plug */
export function getPeaceCost(dealer: NpcDealer): number {
  return dealer.tributeCost * 2;
}

function dealerCrew(dealer: NpcDealer, idPrefix: string, hpScale: number, description: string): EncounterType {
  const hp = Math.round((80 + dealer.tributeCost / 100) * hpScale);
  return {
    id: `${idPrefix}${dealer.id}`,
    name: `${dealer.name}'s Crew`,
    emoji: dealer.emoji,
    enemyHP: hp,
    enemyDamage: 25,
    enemyAccuracy: 0.6,
    lootCash: { min: dealer.tributeCost, max: dealer.tributeCost * 3 },
    fleeChance: 0.3,
    bribeCost: 0,
    description,
  };
}

function startCombat(state: GameState, encounter: EncounterType, opener: string): void {
  state.combat = {
    encounter,
    enemyHP: encounter.enemyHP,
    enemyMaxHP: encounter.enemyHP,
    playerTurn: true,
    log: [opener],
    resolved: false,
    result: null,
    fleeAttempts: 0,
  };
}

/** What attacking a plug would look like: their crew and your odds right now */
export function previewPlugFight(state: GameState, dealerId: string): { encounter: EncounterType; odds: number } | null {
  const dealerData = getDealer(dealerId);
  const rel = state.dealers[dealerId];
  if (!dealerData || !rel) return null;
  const crew = dealerCrew(dealerData, 'dealer_', rel.status === 'allied' ? 0.7 : 1, '');
  return { encounter: crew, odds: estimateWinChance(state, crew, crew.enemyHP, 400) };
}

export function interactDealer(state: GameState, dealerId: string, action: string): InteractResult {
  const dealerData = getDealer(dealerId);
  if (!dealerData) return { success: false, message: 'Unknown dealer.' };
  const rel = state.dealers[dealerId];
  if (!rel) return { success: false, message: 'Unknown dealer.' };

  if (action === 'approach') {
    const dialogue = dealerData.dialogues[rel.status] || dealerData.dialogues.neutral;
    return { success: true, message: dialogue, status: rel.status };
  }
  if (action === 'confront') {
    if (rel.status === 'defeated') return { success: false, message: 'This city is already yours.' };
    if (state.location.id !== dealerData.location) return { success: false, message: `${dealerData.name} isn't here.` };
    const betrayal = rel.status === 'allied';
    if (betrayal) {
      // You know where they sleep — their crew is caught off guard, but word travels
      state.consignments = state.consignments.filter(c => c.dealerId !== dealerId);
      for (const [id, other] of Object.entries(state.dealers)) {
        if (id !== dealerId && other.status === 'allied') addTrust(state, id, -25);
      }
      state.heat = clamp(state.heat + 10, 0, 100);
    }
    rel.status = 'hostile';
    rel.trust = 0;
    rel.lastInteraction = state.day;
    const crew = dealerCrew(
      dealerData, 'dealer_', betrayal ? 0.7 : 1,
      betrayal ? `You turn on ${dealerData.name}. Their crew scrambles for their guns!` : `${dealerData.name} sends their crew after you!`,
    );
    startCombat(state, crew, crew.description);
    return {
      success: true,
      combat: true,
      message: betrayal
        ? `You betrayed ${dealerData.name}! Other plugs heard about it. +10 heat.`
        : `You confronted ${dealerData.name}! Their crew attacks!`,
    };
  }
  return { success: false, message: 'Unknown action.' };
}

export function payTribute(state: GameState, dealerId: string, amount?: number) {
  const dealerData = getDealer(dealerId);
  if (!dealerData) return { success: false, message: 'Unknown dealer.' };
  const rel = state.dealers[dealerId];
  if (rel.status !== 'neutral') return { success: false, message: `${dealerData.name} isn't taking tribute right now.` };
  const cost = amount || dealerData.tributeCost;
  if (cost > state.cash) return { success: false, message: 'Not enough cash for tribute.' };

  state.cash -= cost;
  rel.status = 'allied';
  rel.lastInteraction = state.day;
  rel.trust = Math.max(rel.trust ?? 0, 20);
  return { success: true, message: `Paid ${money(cost)} tribute to ${dealerData.name}. You're now allied.` };
}

/** Walk away from an allied plug on good terms */
export function cutTies(state: GameState, dealerId: string): ActionResult {
  const dealerData = getDealer(dealerId);
  const rel = state.dealers[dealerId];
  if (!dealerData || !rel) return { success: false, message: 'Unknown dealer.' };
  if (rel.status !== 'allied') return { success: false, message: `You don't work with ${dealerData.name}.` };
  if (state.consignments.some(c => c.dealerId === dealerId)) {
    return { success: false, message: `Settle what you owe ${dealerData.name} before walking away.` };
  }
  rel.status = 'neutral';
  rel.trust = 0;
  rel.lastInteraction = state.day;
  return { success: true, message: `You and ${dealerData.name} part ways. No hard feelings — for now.` };
}

/** Pay a hostile plug to stand down */
export function makePeace(state: GameState, dealerId: string): ActionResult {
  const dealerData = getDealer(dealerId);
  const rel = state.dealers[dealerId];
  if (!dealerData || !rel) return { success: false, message: 'Unknown dealer.' };
  if (rel.status !== 'hostile') return { success: false, message: `You're not at war with ${dealerData.name}.` };
  const cost = getPeaceCost(dealerData);
  if (cost > state.cash) return { success: false, message: `${dealerData.name} wants ${money(cost)} to call it off.` };
  state.cash -= cost;
  rel.status = 'neutral';
  rel.trust = 0;
  rel.lastInteraction = state.day;
  return { success: true, message: `Paid ${money(cost)}. ${dealerData.name} calls off the war.` };
}

/** Buy out a trusted ally — their city becomes yours without a shot fired */
export function buyOutPlug(state: GameState, dealerId: string): ActionResult {
  const dealerData = getDealer(dealerId);
  const rel = state.dealers[dealerId];
  if (!dealerData || !rel) return { success: false, message: 'Unknown dealer.' };
  if (rel.status !== 'allied') return { success: false, message: `${dealerData.name} only sells to allies.` };
  if (getPlugTrust(state, dealerId) < PLUG_BUYOUT_TRUST) {
    return { success: false, message: `${dealerData.name} doesn't trust you enough yet (${getPlugTrust(state, dealerId)}/${PLUG_BUYOUT_TRUST}).` };
  }
  if (state.consignments.some(c => c.dealerId === dealerId)) {
    return { success: false, message: `Settle your front with ${dealerData.name} first.` };
  }
  const cost = getBuyoutCost(dealerData);
  if (cost > state.cash) return { success: false, message: `Buyout costs ${money(cost)}.` };
  state.cash -= cost;
  const msg = claimTerritory(state, dealerId);
  return { success: true, message: `${dealerData.name} takes ${money(cost)} and retires to the coast. ${msg}` };
}

// ---- Territory ----
export function getTerritoryLevel(state: GameState, locationId: string): TerritoryLevel | null {
  const t = state.territories?.[locationId];
  if (!t) return null;
  return TERRITORY_LEVELS[clamp((t.level ?? 1) - 1, 0, TERRITORY_LEVELS.length - 1)];
}

/** Buy-price multiplier where you control the streets */
export function getTerritoryDiscount(state: GameState, locationId: string): number {
  return getTerritoryLevel(state, locationId)?.discount ?? 1;
}

/** Owning every plug city makes the whole network pay better */
export const KINGPIN_INCOME_MULT = 1.5;

export function getTerritoryIncome(state: GameState): number {
  let total = 0;
  for (const locId of Object.keys(state.territories || {})) {
    total += getTerritoryLevel(state, locId)?.incomePerDay ?? 0;
  }
  return state.kingpin ? Math.round(total * KINGPIN_INCOME_MULT) : total;
}

/** Take over a plug's city (after beating their crew or buying them out) */
export function claimTerritory(state: GameState, dealerId: string): string {
  const dealerData = getDealer(dealerId);
  if (!dealerData) return '';
  const rel = state.dealers[dealerId];
  rel.status = 'defeated';
  rel.trust = 0;
  rel.lastInteraction = state.day;
  state.consignments = state.consignments.filter(c => c.dealerId !== dealerId);
  const level = TERRITORY_LEVELS[0];
  state.territories[dealerData.location] = { dealerId, discount: level.discount, level: 1, since: state.day };
  const cityName = LOCATIONS.find(l => l.id === dealerData.location)?.name || dealerData.location;
  logFeed(state, `Took over ${cityName}.`, 'territory', 'good');
  return `${cityName} is your territory: ${Math.round((1 - level.discount) * 100)}% off buys there and ${money(level.incomePerDay)}/day.`;
}

/** Invest in a territory you're standing in */
export function upgradeTerritory(state: GameState, locationId: string = state.location.id): ActionResult {
  const t = state.territories?.[locationId];
  if (!t) return { success: false, message: "You don't control this city." };
  const next = TERRITORY_LEVELS.find(l => l.level === (t.level ?? 1) + 1);
  if (!next) return { success: false, message: 'This territory is fully built out.' };
  if (next.upgradeCost > state.cash) return { success: false, message: `Expanding to ${next.name} costs ${money(next.upgradeCost)}.` };
  state.cash -= next.upgradeCost;
  t.level = next.level;
  t.discount = next.discount;
  return { success: true, message: `Expanded to ${next.name}: ${money(next.incomePerDay)}/day, ${Math.round((1 - next.discount) * 100)}% off buys.` };
}

/** A rival chips away at your turf. Losing level 1 hands the city back to the plug's people. */
export function loseTerritoryLevel(state: GameState, locationId: string): string {
  const t = state.territories?.[locationId];
  if (!t) return '';
  const cityName = LOCATIONS.find(l => l.id === locationId)?.name || locationId;
  const level = t.level ?? 1;
  if (level > 1) {
    t.level = level - 1;
    t.discount = TERRITORY_LEVELS[t.level - 1].discount;
    return `Your ${cityName} operation shrinks to ${TERRITORY_LEVELS[t.level - 1].name}.`;
  }
  delete state.territories[locationId];
  const rel = state.dealers[t.dealerId];
  if (rel) { rel.status = 'hostile'; rel.trust = 0; }
  return `You lost ${cityName}. What's left of the old crew wants it back — they're hostile now.`;
}

/** You run every plug city */
export function isKingpin(state: GameState): boolean {
  return NPC_DEALERS.every(d => state.dealers[d.id]?.status === 'defeated' && state.territories?.[d.location]);
}

export function bulkDeal(state: GameState, dealerId: string, drugId: string, qty: number, action: string) {
  const dealerData = getDealer(dealerId);
  if (!dealerData) return { success: false, message: 'Unknown dealer.' };
  const rel = state.dealers[dealerId];
  if (rel.status !== 'allied') return { success: false, message: 'You need to be allied to make bulk deals.' };

  const drug = DRUGS.find(d => d.id === drugId);
  if (!drug) return { success: false, message: 'Unknown drug.' };
  if (qty < 1) return { success: false, message: 'Invalid quantity.' };

  const basePrice = state.prices[drugId];

  if (action === 'buy') {
    const discount = getBulkDiscount(state, dealerData);
    const discountedPrice = Math.round(basePrice * discount);
    const totalCost = discountedPrice * qty;
    const space = getInventorySpace(state);
    if (qty > space) return { success: false, message: 'Not enough inventory space!' };
    if (totalCost > state.cash) return { success: false, message: 'Not enough cash!' };
    state.cash -= totalCost;
    // Straight from the plug: source-grade product
    addStock(state, drugId, qty, 85);
    state.totalBuys += totalCost;
    if (!state.costBasis[drugId]) state.costBasis[drugId] = { totalCost: 0, totalQty: 0 };
    state.costBasis[drugId].totalCost += totalCost;
    state.costBasis[drugId].totalQty += qty;
    state.totalDrugsMoved += qty;
    const buyVolMult = getDrugVolumeHeatMultiplier(state.totalDrugsMoved);
    state.heat = clamp(state.heat + transactionHeat(qty, drug.heat, buyVolMult), 0, 100);
    if (totalCost >= dealerData.tributeCost) addTrust(state, dealerId, 5);
    return { success: true, message: `Bulk bought ${qty} ${drug.name} from ${dealerData.name} at ${money(discountedPrice)} each (${Math.round((1 - discount) * 100)}% off, 85% pure)` };
  }
  if (action === 'sell') {
    // The plug takes product off your hands quietly: street price, no heat
    const owned = state.inventory[drugId] || 0;
    if (qty > owned) return { success: false, message: "You don't have that much!" };
    const totalRevenue = Math.round(basePrice * qty * purityMultiplier(getStockPurity(state, drugId)));
    state.cash += totalRevenue;
    removeStock(state, drugId, qty);
    const cb = state.costBasis?.[drugId];
    if (cb && cb.totalQty > 0) {
      const avgCost = cb.totalCost / cb.totalQty;
      cb.totalCost -= avgCost * qty;
      cb.totalQty -= qty;
      if (cb.totalQty <= 0) delete state.costBasis[drugId];
    }
    state.totalSells += totalRevenue;
    state.totalProfit += totalRevenue;
    if (state.stats) {
      state.stats.totalRevenue += totalRevenue;
      state.stats.drugsSold += qty;
      state.stats.biggestTrade = Math.max(state.stats.biggestTrade, totalRevenue);
    }
    return { success: true, message: `Sold ${qty} ${drug.name} to ${dealerData.name} for ${money(totalRevenue)}. Quiet deal — no heat.` };
  }
  return { success: false, message: 'Unknown action.' };
}

// ---- Consignment / Fronting ----
export function requestConsignment(state: GameState, dealerId: string, qty: number) {
  const dealerData = getDealer(dealerId);
  if (!dealerData) return { success: false, message: 'Unknown dealer.' };
  const rel = state.dealers[dealerId];
  if (!rel || rel.status !== 'allied') return { success: false, message: 'Only allied dealers will front you product.' };

  // One active deal per dealer
  if (state.consignments.some(c => c.dealerId === dealerId)) {
    return { success: false, message: `You already have an active deal with ${dealerData.name}. Pay it off first.` };
  }

  const drug = DRUGS.find(d => d.id === dealerData.specialDrug);
  if (!drug) return { success: false, message: 'Unknown drug.' };

  const unitPrice = state.prices[dealerData.specialDrug] || drug.minPrice;
  const maxQty = getMaxFront(state, dealerData);
  if (qty > maxQty) return { success: false, message: `${dealerData.name} will only front up to ${maxQty} units.` };
  if (qty < 1) return { success: false, message: 'Invalid quantity.' };

  const space = getInventorySpace(state);
  if (qty > space) return { success: false, message: 'Not enough inventory space!' };

  const originalValue = unitPrice * qty;
  const dealerCut = Math.round(originalValue * 1.3); // 30% commission
  const dueDay = state.day + 5;

  state.consignments.push({ dealerId, drugId: dealerData.specialDrug, qty, originalValue, dealerCut, dueDay });
  addStock(state, dealerData.specialDrug, qty, 85);
  // Fronted product carries what you owe as its cost, so P&L reads true
  if (!state.costBasis[drug.id]) state.costBasis[drug.id] = { totalCost: 0, totalQty: 0 };
  state.costBasis[drug.id].totalCost += dealerCut;
  state.costBasis[drug.id].totalQty += qty;

  return { success: true, message: `${dealerData.name} fronted you ${qty} ${drug.name}. Pay ${money(dealerCut)} by day ${dueDay}.` };
}

export function repayConsignment(state: GameState, dealerId: string) {
  const idx = state.consignments.findIndex(c => c.dealerId === dealerId);
  if (idx === -1) return { success: false, message: 'No active consignment with this dealer.' };

  const deal = state.consignments[idx];
  if (state.cash < deal.dealerCut) return { success: false, message: `Need ${money(deal.dealerCut)} cash. You have ${money(state.cash)}.` };

  state.cash -= deal.dealerCut;
  state.consignments.splice(idx, 1);
  const onTime = state.day <= deal.dueDay;
  addTrust(state, dealerId, onTime ? 10 : 2);

  const dealerData = getDealer(dealerId);
  return { success: true, message: `Paid ${money(deal.dealerCut)} to ${dealerData?.name || 'dealer'}. ${onTime ? 'Trust +10.' : 'Late, but paid.'}` };
}

function money(n: number): string { return (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString(); }

// ---- Day advance (shared by travel and stay) ----
function updateSessionHighLow(state: GameState): void {
  for (const drug of DRUGS) {
    const price = state.prices[drug.id];
    const hl = state.sessionHighLow[drug.id];
    if (!hl) state.sessionHighLow[drug.id] = { high: price, low: price };
    else { hl.high = Math.max(hl.high, price); hl.low = Math.min(hl.low, price); }
  }
}

/** Load today's prices for the current city, honoring a fresh informant tip */
function loadMarket(state: GameState): void {
  const loc = state.location;
  const market = advanceMarket(state, loc);
  const tip = state.priceTips?.[loc.id];
  if (tip && (state.day - tip.day) <= 3) {
    market.level = { ...tip.prices };
  }
  if (state.priceTips) delete state.priceTips[loc.id];
  state.prices = { ...market.level };
  state.priceHistory = market.history;
  state.purity = generatePurity(loc);
  updateSessionHighLow(state);
}

/** Money and meters that moved overnight — shown at the top of the morning report */
export interface NightReport {
  income: number;
  bankInterest: number;
  debtInterest: number;
  upkeep: number;
  heat: number;
  health: number;
}

/** Everything that happens overnight, wherever you are */
function runOvernight(state: GameState, layingLow: boolean): GameEvent[] {
  if (state.stats) {
    state.stats.netWorthHistory.push({ day: state.day, value: getNetWorth(state) });
    if (state.stats.netWorthHistory.length > 400) state.stats.netWorthHistory.shift();
  }
  const heatBefore = state.heat, healthBefore = state.health;
  const report: NightReport = { income: 0, bankInterest: 0, debtInterest: 0, upkeep: 0, heat: 0, health: 0 };

  loadMarket(state);

  // Interest compounds until you owe 10x what you borrowed — then it's just collectors
  if (state.debt > 0) {
    const cap = Math.max(state.debt, (state.loanPrincipal ?? LOAN_SHARK.initialDebt) * 10);
    const before = state.debt;
    state.debt = Math.min(cap, Math.round(state.debt * (1 + (state.currentInterestRate || LOAN_SHARK.interestRate))));
    report.debtInterest = state.debt - before;
  }
  report.bankInterest = getBankInterest(state.bank);
  state.bank += report.bankInterest;

  const dailyIncome = getDailyPropertyIncome(state) + getTerritoryIncome(state);
  if (dailyIncome > 0) {
    state.cash += dailyIncome;
    state.totalPropertyIncome += dailyIncome;
    report.income = dailyIncome;
  }

  const events: GameEvent[] = [];

  // Security gets paid first; if you can't, they walk (one tier at a time)
  const sec = getSecurity(state);
  if (sec) {
    if (state.cash >= sec.upkeep) {
      state.cash -= sec.upkeep;
      report.upkeep = sec.upkeep;
    } else if (state.bank >= sec.upkeep) {
      state.bank -= sec.upkeep;
      report.upkeep = sec.upkeep;
    } else {
      state.security = Math.max(0, (state.security || 0) - 1);
      events.push({ type: 'security', kind: 'money', title: `${sec.emoji} ${sec.name.toUpperCase()} QUIT`, message: `You couldn't make payroll, so your ${sec.name.toLowerCase()} walked off the job.` });
    }
  }

  // Heat decays, but big territories draw attention of their own
  let territoryHeat = 0;
  for (const locId of Object.keys(state.territories || {})) territoryHeat += getTerritoryLevel(state, locId)?.heat ?? 0;
  const islandCooling = state.director?.flags?.island ? 4 : 0;
  const perks = getStoryPerks(state);
  state.heat = clamp(state.heat - getHeatDecay(state.heat, layingLow) - islandCooling - perks.cooling + Math.round(territoryHeat), 0, 100);

  if (state.health > 0 && state.health < state.maxHealth) {
    state.health = clamp(state.health + perks.regen, 0, state.maxHealth);
  }

  // A chemist on the payroll reworks whatever you're holding, a little every night
  if (perks.purity > 0) {
    for (const id of Object.keys(state.inventory)) {
      if (state.inventory[id] > 0 && getStockPurity(state, id) < perks.purity) {
        (state.stockPurity ??= {})[id] = Math.min(perks.purity, getStockPurity(state, id) + 8);
      }
    }
  }
  if (perks.income > 0) {
    state.cash += perks.income;
    report.income += perks.income;
  }

  // Heat-item diminishing returns wear off (one use every 5 days), so fixers
  // stay useful in long games instead of being permanently halved
  if (state.heatReduceUses > 0) state.heatReduceUses = Math.max(0, state.heatReduceUses - 0.2);

  const teammateEvents = processTeammates(state);
  const cookEvents = processCookJobs(state);
  state.precursorPrices = generatePrecursorPrices(state.location);
  events.push(...teammateEvents, ...cookEvents, ...processEvents(state));

  report.heat = state.heat - heatBefore;
  report.health = state.health - healthBefore;
  lastNight = report;
  return events;
}

/**
 * What finished storylines leave behind for the rest of the run:
 * extra heat cooling, faster healing, a purity floor your stash drifts up to,
 * and nightly income.
 */
export function getStoryPerks(state: GameState): { cooling: number; regen: number; purity: number; income: number } {
  const d = state.director;
  const vale = arcEnding(d, 'vale');
  return {
    cooling: (arcEnding(d, 'okafor') === 'ally' ? 2 : 0) + (arcEnding(d, 'kid') === 'scholar' ? 1 : 0),
    regen: arcEnding(d, 'nia') === 'family' ? 8 : 3,
    purity: vale === 'partner' ? 96 : vale === 'staff' ? 80 : 0,
    // Silk's cut scales like story money does, so it stays a nice-to-have rather than the main income
    income: arcEnding(d, 'silk') === 'partner' ? storyStake(1200, getNetWorth(state)) : 0,
  };
}

let lastNight: NightReport | null = null;
/** What changed overnight on the most recent day advance */
export function getLastNight(): NightReport | null { return lastNight; }

/** A hostile plug's crew may jump you in their city */
function checkPlugAmbush(state: GameState): GameEvent | null {
  if (state.combat) return null;
  const dealer = NPC_DEALERS.find(d => d.location === state.location.id && state.dealers[d.id]?.status === 'hostile');
  if (!dealer || Math.random() >= 0.35) return null;
  const crew = dealerCrew(dealer, 'ambush_', 0.8, `${dealer.name}'s people spotted you. They want blood.`);
  startCombat(state, crew, crew.description);
  return { type: 'combat', title: `${crew.emoji} ${crew.name}`, message: crew.description, encounter: crew };
}

/** One-time announcements: net-worth milestones and running every plug city */
function checkMilestones(state: GameState): GameEvent[] {
  const events: GameEvent[] = [];
  if (!state.milestones) state.milestones = [];
  const netWorth = getNetWorth(state);
  for (const m of MILESTONES) {
    if (netWorth >= m.amount && !state.milestones.includes(m.amount)) {
      state.milestones.push(m.amount);
      events.push({ type: 'milestone', title: m.title, message: m.message, details: [`Net worth: ${money(netWorth)}`] });
    }
  }
  if (!state.kingpin && isKingpin(state)) {
    state.kingpin = true;
    events.push({
      type: 'milestone',
      title: '👑 KINGPIN',
      message: 'Every plug on the map answers to you now. The world is your territory.',
      details: ['+$1,000,000 score bonus'],
    });
  }
  return events;
}

function checkGameOver(state: GameState): void {
  if (state.mode === 'classic' && state.day > state.maxDays) {
    state.gameOver = true;
    state.gameOverReason = `Time's up! ${state.maxDays} days are over.`;
    state.score = calculateScore(state);
  }
  if (state.health <= 0) {
    state.gameOver = true;
    state.gameOverReason = state.gameOverReason || 'You died on the streets.';
    state.score = calculateScore(state);
  }
}

// ---- Travel ----
export function travel(state: GameState, locationId: string) {
  const newLocation = LOCATIONS.find(l => l.id === locationId);
  if (!newLocation || newLocation.id === state.location.id) {
    return { success: false, events: [] };
  }

  // Travel cost for international
  let travelCost = newLocation.travelCost || 0;
  if (state.hasSpeedBoat && newLocation.region !== 'usa') {
    travelCost = Math.round(travelCost * 0.5);
  }
  if (travelCost > state.cash) {
    return { success: false, events: [], message: `Not enough cash! Travel costs $${travelCost.toLocaleString()}.` };
  }
  state.cash -= travelCost;

  // Reset consecutive days counter for the old city
  if (!state.cityDays) state.cityDays = {};
  state.cityDays[state.location.id] = 0;

  state.location = newLocation;
  state.day += 1;

  if (state.stats && !state.stats.citiesVisited.includes(newLocation.id)) {
    state.stats.citiesVisited.push(newLocation.id);
  }

  const events = runOvernight(state, false);

  // Heat from traveling with large inventory (>50% capacity = +1 heat)
  if (getInventoryCount(state) > state.inventorySize * 0.5) {
    state.heat = clamp(state.heat + 1, 0, 100);
  }

  // Properties attract heat — only the largest holdings
  if (getPropertyValue(state) >= 500000) {
    state.heat = clamp(state.heat + 2, 0, 100);
  }

  // Consignment transport risk — carrying fronted product while traveling at high heat
  if (state.consignments && state.consignments.length > 0 && state.heat >= 40) {
    const interceptChance = (state.heat / 100) * 0.15; // up to 15% at max heat
    if (Math.random() < interceptChance) {
      const deal = state.consignments[0];
      const heldQty = state.inventory[deal.drugId] || 0;
      if (heldQty > 0) {
        const seized = Math.max(1, Math.ceil(heldQty * 0.3));
        removeStock(state, deal.drugId, seized);
        const drugName = getDrugName(deal.drugId);
        events.push({
          type: 'consignment_intercept',
          title: '🚨 SHIPMENT INTERCEPTED',
          message: `Authorities intercepted part of your consignment during transit! ${seized} ${drugName} seized. You still owe the dealer.`,
          details: [`Lost ${seized} ${drugName}`, `Consignment debt remains: ${money(deal.dealerCut)}`],
        });
        state.heat = clamp(state.heat + 5, 0, 100);
      }
    }
  }

  // A street fight and a story fight on the same night is too much
  const storyFight = events.some(e => e.type === 'combat') || !!state.combat;
  const combatEvent = storyFight ? null : (checkCombatEncounter(state) || checkPlugAmbush(state));
  if (combatEvent) events.push(combatEvent);
  events.push(...checkMilestones(state));

  checkGameOver(state);
  state.highestCash = Math.max(state.highestCash, state.cash);
  const flavorMessage = getFlavorMessage('travel', newLocation.id, newLocation.name);
  logFeed(state, flavorMessage || `Arrived in ${newLocation.name}.`, 'travel', 'info', travelCost > 0 ? [`-${shortMoney(travelCost)}`] : undefined);
  logEvents(state, events);
  return { success: true, events, flavorMessage };
}

// ---- Stay the Night (same city, advance day) ----
export function stayNight(state: GameState) {
  state.day += 1;

  if (!state.cityDays) state.cityDays = {};
  state.cityDays[state.location.id] = (state.cityDays[state.location.id] || 0) + 1;
  if (state.stats) state.stats.daysInCity = (state.stats.daysInCity || 0) + 1;

  // Random events, but no random street encounters — you're laying low
  const events = runOvernight(state, true);

  // City-specific stay events — probability increases with consecutive days
  const daysHere = state.cityDays?.[state.location.id] || 0;
  if (daysHere >= 2) {
    const eligible = CITY_STAY_EVENTS.filter(e =>
      e.locationId === state.location.id && daysHere >= e.minDays
    );
    if (eligible.length > 0) {
      const cityEventProb = Math.min(0.40, 0.10 + (daysHere - 2) * 0.05);
      if (Math.random() < cityEventProb) {
        const ce = pick(eligible);
        const cityEvent: GameEvent = {
          type: 'city_stay',
          title: ce.title,
          message: ce.message,
        };
        if (ce.choices && ce.choices.length > 0) {
          cityEvent.choices = ce.choices.map(c => ({ label: c.label, effect: c.effect }));
        } else if (ce.effect) {
          const result = applyEventChoice(state, ce.effect);
          cityEvent.details = [result.message];
        }
        events.push(cityEvent);
      }
    }
  }

  // A plug you're at war with still knows where you sleep
  const ambush = state.combat || events.some(e => e.type === 'combat') ? null : checkPlugAmbush(state);
  if (ambush) events.push(ambush);
  events.push(...checkMilestones(state));

  checkGameOver(state);
  state.highestCash = Math.max(state.highestCash, state.cash);
  const flavorMessage = pick(FLAVOR_MESSAGES.stayNight)(state.location.name);
  logFeed(state, flavorMessage, 'travel', 'info');
  logEvents(state, events);
  return { success: true, events, flavorMessage };
}

/** End the run on your own terms and bank the score */
export function retire(state: GameState): ActionResult {
  if (state.gameOver) return { success: false, message: 'The game is already over.' };
  if (state.combat) return { success: false, message: "You can't retire in the middle of a fight." };
  state.retired = true;
  state.gameOver = true;
  state.gameOverReason = `You walked away on day ${state.day} with ${money(getNetWorth(state))}.`;
  state.score = calculateScore(state);
  return { success: true, message: state.gameOverReason };
}

// ---- Combat ----
function checkCombatEncounter(state: GameState): GameEvent | null {
  const loc = state.location;
  // 6% + 1.2% per danger level, scaled by heat (0.6x cold to 1.4x at max) and the run's pace
  const heatFactor = 0.6 + (state.heat / 100) * 0.8;
  const encounterChance = (0.06 + loc.dangerLevel * 0.012) * heatFactor * paceOf(state).fights;

  if (Math.random() > encounterChance) return null;

  // Being in debt shouldn't count as being poorer than broke
  const netWorth = Math.max(0, getNetWorth(state));

  // Filter by region first
  let candidates = ENCOUNTER_TYPES.filter(e => {
    if (!e.region) return true; // universal encounters
    if (e.region === 'international' && loc.region !== 'usa') return true;
    return e.region === loc.region;
  });

  // Filter by tier eligibility (heat + net worth)
  candidates = candidates.filter(e => {
    if (e.minHeat !== undefined && state.heat < e.minHeat) return false;
    if (e.minNetWorth !== undefined && netWorth < e.minNetWorth) return false;
    return true;
  });

  if (candidates.length === 0) candidates = ENCOUNTER_TYPES.filter(e => !e.region && (e.tier ?? 1) <= 2 && (!e.minHeat || state.heat >= e.minHeat));

  // Weight toward highest eligible tier — top tier gets 3x weight, second tier gets 2x
  const maxTier = Math.max(...candidates.map(e => e.tier ?? 1));
  const weighted: EncounterType[] = [];
  for (const c of candidates) {
    const tier = c.tier ?? 1;
    // The big-money threats (tier 5+) are a real risk, not the default greeting
    const weight = tier >= 5 ? 1 : tier === maxTier ? 3 : tier === maxTier - 1 ? 2 : 1;
    for (let i = 0; i < weight; i++) weighted.push(c);
  }

  const encounter = pick(weighted);
  startCombat(state, encounter, encounter.description);

  return {
    type: 'combat',
    title: `${encounter.emoji} ${encounter.name}`,
    message: encounter.description,
    encounter,
  };
}

/** Law enforcement takes surrenders and bribes; crews and cartels just take your stuff */
function isLawEncounter(enc: EncounterType): boolean {
  return enc.bribeCost > 0;
}

/** Escape odds: the encounter's base chance, +15 points for every failed attempt */
export function getFleeChance(state: GameState): number {
  if (!state.combat) return 0;
  return Math.min(0.95, state.combat.encounter.fleeChance + (state.combat.fleeAttempts || 0) * 0.15);
}

const SECURITY_ACCURACY = 0.85;

/** Most a bribe can cost by encounter tier — a beat cop won't take $20M off a kingpin */
const BRIBE_CAPS = [10_000, 5_000, 25_000, 100_000, 500_000, 3_000_000, 10_000_000, 25_000_000];

/** What it costs to bribe your way out (0 if they can't be bought) */
export function getBribeCost(state: GameState, enc: EncounterType): number {
  if (enc.bribeCost <= 0) return 0;
  const cap = BRIBE_CAPS[Math.min(BRIBE_CAPS.length - 1, enc.tier ?? 0)];
  const cost = Math.min(Math.round(state.cash * enc.bribeCost), cap);
  return state.hasBribeKit ? Math.round(cost * 0.5) : cost;
}
const COVER_DAMAGE = 0.35;
const BRACED_BONUS = 0.2;

/** Damage after your security soaks some and armor takes the rest first */
function absorbHit(state: GameState, raw: number): { dmg: number; absorbed: number } {
  const sec = getSecurity(state);
  let dmg = Math.round(raw * (1 - (sec?.reduction || 0)));
  let absorbed = 0;
  if (state.armor > 0 && dmg > 0) {
    absorbed = Math.min(dmg, state.armor);
    state.armor -= absorbed;
    dmg -= absorbed;
  }
  return { dmg: Math.max(0, dmg), absorbed };
}

/**
 * Odds you win by fighting it out from here (Monte Carlo over your current
 * health, armor, ammo, weapon and security). Shown before you commit.
 */
export function estimateWinChance(state: GameState, enc: EncounterType, enemyHP: number = enc.enemyHP, runs: number = 300): number {
  const sec = getSecurity(state);
  let wins = 0;
  for (let r = 0; r < runs; r++) {
    let hp = state.health, armor = state.armor, ammo = state.ammo, foe = enemyHP;
    for (let round = 0; round < 60 && hp > 0 && foe > 0; round++) {
      const hasAmmo = !state.weapon.ammoCapacity || ammo > 0;
      const w = hasAmmo ? state.weapon : WEAPONS[0];
      if (state.weapon.ammoCapacity && ammo > 0) ammo--;
      if (Math.random() < w.accuracy) foe -= w.damage;
      if (sec && Math.random() < SECURITY_ACCURACY) foe -= sec.damage;
      if (foe <= 0) break;
      if (Math.random() < enc.enemyAccuracy) {
        let dmg = Math.round(enc.enemyDamage * (1 - (sec?.reduction || 0)));
        const a = Math.min(dmg, armor); armor -= a; dmg -= a;
        hp -= dmg;
      }
    }
    if (foe <= 0 && hp > 0) wins++;
  }
  return wins / runs;
}

function endCombatWin(state: GameState, log: string[]): CombatActionResult {
  const combat = state.combat!;
  const enc = combat.encounter;
  combat.resolved = true;
  combat.result = 'win';
  const loot = rand(enc.lootCash.min, enc.lootCash.max);
  state.cash += loot;
  state.kills++;
  if (state.stats) state.stats.combatsWon = (state.stats.combatsWon || 0) + 1;
  log.push(`${enc.name} down! Looted ${money(loot)}.`);
  // Beating a plug's crew at their HQ takes their city
  if (enc.id.startsWith('dealer_')) {
    const dealerId = enc.id.slice('dealer_'.length);
    if (state.dealers[dealerId]) {
      state.dealersKilled = (state.dealersKilled || 0) + 1;
      log.push(claimTerritory(state, dealerId));
    }
  }
  // Beating a lender's collectors buys time, not forgiveness
  if (combat.lenderId) {
    const lender = getLender(combat.lenderId);
    if (state.loan && state.loan.lenderId === lender.id) state.loan.dueDay = Math.max(state.loan.dueDay, state.day + 3);
    if (state.lenderHostility?.[lender.id]) state.lenderHostility[lender.id] = Math.max(1, state.lenderHostility[lender.id] - 1);
    log.push(`${lender.name} will need a few days to find more people.`);
  }
  combat.log.push(...log);
  logFeed(state, `Beat ${enc.name}.`, 'combat', 'good', [`+${shortMoney(loot)}`]);
  state.combat = null;
  return { result: 'win', log, encounter: enc };
}

function enemyTurn(state: GameState, log: string[], mult: number = 1, prefix = 'They hit you'): number {
  const enc = state.combat!.encounter;
  if (Math.random() >= enc.enemyAccuracy) { log.push(`${enc.name} missed.`); return 0; }
  const raw = Math.max(1, Math.round((enc.enemyDamage + rand(-3, 3)) * mult));
  const { dmg, absorbed } = absorbHit(state, raw);
  if (absorbed > 0) log.push(`Armor absorbed ${absorbed}.`);
  state.health = clamp(state.health - dmg, 0, state.maxHealth);
  log.push(`${prefix} for ${dmg}. (HP ${state.health})`);
  return dmg;
}

function checkCombatDeath(state: GameState, log: string[], reason: string): boolean {
  if (state.health > 0) return false;
  const combat = state.combat!;
  combat.resolved = true;
  combat.result = 'dead';
  log.push('You are dead.');
  state.gameOver = true;
  state.gameOverReason = reason;
  state.score = calculateScore(state);
  if (state.stats) state.stats.combatsLost = (state.stats.combatsLost || 0) + 1;
  logFeed(state, reason, 'combat', 'bad');
  return true;
}

export function combatAction(state: GameState, action: string): CombatActionResult | null {
  if (!state.combat || state.combat.resolved) return null;

  const combat = state.combat;
  const enc = combat.encounter;
  const weapon = state.weapon;
  const sec = getSecurity(state);
  const log: string[] = [];

  switch (action) {
    case 'fight': {
      // Ammo check: if weapon uses ammo and out of ammo, fall back to fists
      const hasAmmo = !weapon.ammoCapacity || state.ammo > 0;
      const effectiveWeapon = hasAmmo ? weapon : WEAPONS[0];
      if (weapon.ammoCapacity && state.ammo > 0) state.ammo--;

      let dealt = 0;
      const accuracy = Math.min(0.97, effectiveWeapon.accuracy + (combat.braced ? BRACED_BONUS : 0));
      combat.braced = false;
      if (Math.random() < accuracy) {
        const dmg = Math.max(1, effectiveWeapon.damage + rand(-5, 5));
        combat.enemyHP -= dmg;
        dealt += dmg;
        log.push(`You hit with ${effectiveWeapon.name} for ${dmg}.${!hasAmmo ? ' (out of ammo!)' : ''}`);
      } else {
        log.push(`You missed with ${effectiveWeapon.name}.${!hasAmmo ? ' (out of ammo!)' : ''}`);
      }
      if (sec && combat.enemyHP > 0 && Math.random() < SECURITY_ACCURACY) {
        const dmg = Math.round(sec.damage * (0.9 + Math.random() * 0.2));
        combat.enemyHP -= dmg;
        dealt += dmg;
        log.push(`Your ${sec.name.toLowerCase()} hits for ${dmg}.`);
      }

      if (combat.enemyHP <= 0) return { ...endCombatWin(state, log), dealt };

      const taken = enemyTurn(state, log);
      checkCombatDeath(state, log, `Killed by ${enc.name}.`);
      combat.log.push(...log);
      return { result: 'continue', log, dealt, taken };
    }

    case 'cover': {
      // Duck and let your people work: most of the next hit misses you, next shot is steadier
      combat.braced = true;
      let dealt = 0;
      log.push('You take cover.');
      if (sec && Math.random() < SECURITY_ACCURACY) {
        const dmg = Math.round(sec.damage * (0.9 + Math.random() * 0.2));
        combat.enemyHP -= dmg;
        dealt += dmg;
        log.push(`Your ${sec.name.toLowerCase()} hits for ${dmg}.`);
        if (combat.enemyHP <= 0) return { ...endCombatWin(state, log), dealt };
      }
      const taken = enemyTurn(state, log, COVER_DAMAGE, 'Rounds chew the wall; one grazes you');
      checkCombatDeath(state, log, `Killed by ${enc.name}.`);
      combat.log.push(...log);
      return { result: 'continue', log, dealt, taken };
    }

    case 'run': {
      if (Math.random() < getFleeChance(state)) {
        combat.resolved = true;
        combat.result = 'fled';
        log.push('You got away!');
        if (state.stats) state.stats.combatsFled = (state.stats.combatsFled || 0) + 1;
        combat.log.push(...log);
        logFeed(state, `Escaped ${enc.name}.`, 'combat', 'info');
        state.combat = null;
        return { result: 'fled', log };
      }
      combat.fleeAttempts = (combat.fleeAttempts || 0) + 1;
      log.push("Couldn't escape!");
      const taken = enemyTurn(state, log, 1, 'They hit you as you run');
      checkCombatDeath(state, log, `Killed trying to run from ${enc.name}.`);
      combat.log.push(...log);
      return { result: 'continue', log, taken };
    }

    case 'bribe': {
      if (enc.bribeCost <= 0) {
        log.push("They can't be bribed!");
        combat.log.push(...log);
        return { result: 'continue', log };
      }
      const cost = getBribeCost(state, enc);
      if (cost > state.cash) {
        log.push("You don't have enough cash to bribe!");
        combat.log.push(...log);
        return { result: 'continue', log };
      }
      state.cash -= cost;
      combat.resolved = true;
      combat.result = 'bribed';
      log.push(`Paid $${cost.toLocaleString()}. They let you go.`);
      combat.log.push(...log);
      logFeed(state, `Bribed ${enc.name}.`, 'combat', 'warn', [`-${shortMoney(cost)}`]);
      state.combat = null;
      return { result: 'bribed', log };
    }

    case 'surrender': {
      // Give up the stash (and some cash) instead of your life
      const lostUnits = getInventoryCount(state);
      const law = isLawEncounter(enc);
      const cashLost = Math.round(state.cash * (law ? 0.15 : 0.25));
      state.inventory = {};
      state.stockPurity = {};
      state.costBasis = {};
      state.cash -= cashLost;
      if (law) state.heat = clamp(state.heat - 15, 0, 100);
      if (state.stats) state.stats.combatsLost = (state.stats.combatsLost || 0) + 1;
      combat.resolved = true;
      combat.result = 'surrendered';
      log.push(law
        ? `You put your hands up. They seized ${lostUnits} units and fined you ${money(cashLost)}. Released with a warning. -15 heat.`
        : `You hand over ${lostUnits} units and ${money(cashLost)}. They let you walk.`);
      combat.log.push(...log);
      logFeed(state, `Gave up to ${enc.name}.`, 'combat', 'bad', [`-${shortMoney(cashLost)}`, `-${lostUnits} units`]);
      state.combat = null;
      return { result: 'surrendered', log };
    }

    default:
      return null;
  }
}

// ---- Event Processing ----
function processEvents(state: GameState): GameEvent[] {
  const triggered: GameEvent[] = [];

  // Expire stale price tips (older than 3 days)
  if (state.priceTips) {
    for (const locId of Object.keys(state.priceTips)) {
      if (state.day - state.priceTips[locId].day > 3) delete state.priceTips[locId];
    }
  }

  // Government strike — US: heat >= 92, low probability; International: heat >= 70, half probability
  const isUSA = state.location.region === 'usa';
  const strikeThreshold = isUSA ? 92 : 70;
  const strikeProbMult = isUSA ? 0.3 : 0.5;
  // The Agency looks after its assets
  const agencyCover = arcEnding(state.director, 'agency') === 'asset' ? 0.35 : 1;
  if (state.heat >= strikeThreshold && Math.random() < (state.heat / 100) * strikeProbMult * agencyCover) {
    const netWorth = getNetWorth(state);
    const strikePool = (isUSA ? US_STRIKE_EVENTS : INTERNATIONAL_STRIKE_EVENTS)
      .filter(s => !s.minNetWorth || netWorth >= s.minNetWorth) as GovernmentStrikeEvent[];
    if (strikePool.length === 0) return triggered; // no eligible strikes at this wealth level
    const strike = pick(strikePool);
    const strikeResult = applyGovernmentStrike(state, strike, isUSA);
    const strikeMsg = strikeResult.seizedProperty
      ? `${strike.message}\n\n🏠 ASSET FORFEITURE: Your ${strikeResult.seizedProperty} has been seized!`
      : strike.message;
    triggered.push({ type: 'government_strike', ...strike, message: strikeMsg });
    state.governmentStrikes++;
    return triggered;
  }

  // Consignment expiry
  if (!state.consignments) state.consignments = [];
  for (let i = state.consignments.length - 1; i >= 0; i--) {
    const deal = state.consignments[i];
    const daysOverdue = state.day - deal.dueDay;
    const dealerData = NPC_DEALERS.find(d => d.id === deal.dealerId);
    const dealerName = dealerData?.name || 'Dealer';

    if (daysOverdue === 1) {
      triggered.push({
        type: 'consignment_warning',
        title: `${dealerData?.emoji || '⚠️'} ${dealerName} — OVERDUE`,
        message: `You owe ${dealerName} ${money(deal.dealerCut)} for fronted product. Pay up before things get ugly.`,
      });
    } else if (daysOverdue >= 3) {
      // Alliance broken — dealer goes hostile and their crew will come looking
      if (state.dealers[deal.dealerId]) {
        state.dealers[deal.dealerId].status = 'hostile';
        state.dealers[deal.dealerId].trust = 0;
      }
      state.heat = clamp(state.heat + 15, 0, 100);
      state.consignments.splice(i, 1);
      triggered.push({
        type: 'consignment_default',
        title: `${dealerData?.emoji || '💀'} ${dealerName} — BETRAYED`,
        message: `You burned ${dealerName} on a consignment deal. Alliance broken — their crew will hunt you in ${LOCATIONS.find(l => l.id === dealerData?.location)?.name || 'their city'}. +15 heat.`,
      });
    }
  }

  // Lenders: reminders, collections, and hunts when you stiff them
  triggered.push(...processLoan(state));

  // Random events (one per day max)
  let hadRandomEvent = false;
  for (const event of RANDOM_EVENTS) {
    // Skip lab-requiring events if player doesn't own a lab
    if (event.requiresLab && !Object.values(state.properties).some(props => props.includes('lab'))) continue;
    if (Math.random() < event.probability) {
      const result = applyRandomEvent(state, event);
      if (result) {
        triggered.push(result);
        hadRandomEvent = true;
        break;
      }
    }
  }

  // Story beats from the director (scenes with choices, follow-ups, fights)
  const beats = runDirector(state);
  triggered.push(...beats);

  // Turf war — rivals test your territories (bigger operations, more targets)
  if (beats.length === 0) {
    const turf = checkTurfWar(state);
    if (turf) triggered.push(turf);
  }

  // Wealth events ("Mo Money Mo Problems") — one per day max, after random events.
  // Odds and severity follow getWealthPressure() smoothly; each event fades in
  // over the order of magnitude above its threshold instead of switching on.
  if (!hadRandomEvent) {
    const netWorth = getNetWorth(state);
    const pressure = getWealthPressure(netWorth);
    if (pressure > 0 && Math.random() < getWealthEventChance(netWorth)) {
      const weighted = WEALTH_EVENTS
        .map(e => ({ e, w: clamp(Math.log10(netWorth / e.minNetWorth), 0, 1) }))
        .filter(x => x.w > 0);
      const total = weighted.reduce((sum, x) => sum + x.w, 0);
      if (total > 0) {
        let roll = Math.random() * total;
        const wealthEvent = (weighted.find(x => (roll -= x.w) < 0) || weighted[weighted.length - 1]).e;
        const result = applyWealthEvent(state, wealthEvent, netWorth);
        if (result) {
          triggered.push(result);
          if (state.stats) state.stats.wealthEventsTriggered = (state.stats.wealthEventsTriggered || 0) + 1;
        }
      }
    }
  }

  return triggered;
}

/**
 * How much attention your money draws: 0 at $50K, 1 at $1B, on a log scale.
 * Drives both how often wealth events land and how hard they hit.
 */
export function getWealthPressure(netWorth: number): number {
  if (netWorth <= 50_000) return 0;
  return clamp(Math.log10(netWorth / 50_000) / Math.log10(1_000_000_000 / 50_000), 0, 1);
}

/** Daily wealth-event odds: ~6% at $100K, ~10% at $1M, ~13% at $10M, 20% at $1B */
export function getWealthEventChance(netWorth: number): number {
  const p = getWealthPressure(netWorth);
  return p > 0 ? 0.05 + 0.15 * p : 0;
}

function checkTurfWar(state: GameState): GameEvent | null {
  const owned = Object.keys(state.territories || {});
  if (owned.length === 0) return null;
  const weightOf = (id: string) => getTerritoryLevel(state, id)?.level ?? 1;
  const totalLevels = owned.reduce((sum, id) => sum + weightOf(id), 0);
  if (Math.random() >= Math.min(0.2, totalLevels * 0.006)) return null;

  let roll = Math.random() * totalLevels;
  const locationId = owned.find(id => (roll -= weightOf(id)) < 0) || owned[0];
  const level = getTerritoryLevel(state, locationId)!;
  const cityName = LOCATIONS.find(l => l.id === locationId)?.name || locationId;
  const muscle = level.incomePerDay;
  const payoff = level.incomePerDay * 3;
  return {
    type: 'turf_war',
    title: `⚔️ TURF WAR — ${cityName.toUpperCase()}`,
    message: `A rival crew is moving on your ${level.name} in ${cityName}. How do you answer?`,
    choices: [
      { label: `Send muscle (${money(muscle)}, 75% hold)`, effect: 'turf_fight', params: { locationId, cost: muscle } },
      { label: `Pay them off (${money(payoff)})`, effect: 'turf_pay', params: { locationId, cost: payoff } },
      { label: 'Let it go', effect: 'turf_yield', params: { locationId } },
    ],
  };
}

function applyGovernmentStrike(state: GameState, strike: GovernmentStrikeEvent, isUSA: boolean): { seizedProperty?: string } {
  // Confiscate the highest-heat drug in inventory
  let drugsConfiscated: string | undefined;
  const inventoryDrugs = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
  if (inventoryDrugs.length > 0) {
    const sorted = inventoryDrugs
      .map(id => ({ id, heat: DRUGS.find(d => d.id === id)?.heat || 0 }))
      .sort((a, b) => b.heat - a.heat);
    const drugInfo = DRUGS.find(d => d.id === sorted[0].id);
    drugsConfiscated = drugInfo?.name || sorted[0].id;
    delete state.inventory[sorted[0].id];
  }
  const cashLost = Math.round(state.cash * strike.cashLoss);
  state.cash -= cashLost;
  hurt(state, strike.healthLoss, 'Killed in a federal raid.');
  // US strikes reduce less heat (smaller operations), international reduce more
  const heatReduction = isUSA ? 20 : 40;
  state.heat = clamp(state.heat - heatReduction, 0, 100);

  // Asset seizure — higher-severity strikes can seize a random property
  let seizedProperty: string | undefined;
  if (strike.canSeizeProperty && strike.seizeChance && Math.random() < strike.seizeChance) {
    const owned = getOwnedProperties(state);
    if (owned.length > 0) {
      const target = pick(owned);
      const locProps = state.properties[target.locationId];
      if (locProps) {
        const idx = locProps.indexOf(target.id);
        if (idx !== -1) {
          locProps.splice(idx, 1);
          if (locProps.length === 0) delete state.properties[target.locationId];
          state.inventorySize -= target.storageBonus;
          seizedProperty = target.name;
        }
      }
    }
  }

  // Record strike in detailed stats
  if (state.stats) {
    state.stats.strikeRecords.push({
      day: state.day,
      type: strike.id,
      title: strike.title,
      location: state.location.name,
      cashLost,
      healthLost: strike.healthLoss,
      seizedProperty,
      drugsConfiscated,
    });
  }

  return seizedProperty ? { seizedProperty } : {};
}

export function applyRandomEvent(state: GameState, event: RandomEvent) {
  const result: { type: string; title: string; message: string; details: string[] } = { type: event.type, title: event.title, message: '', details: [] };

  switch (event.effect) {
    case 'price_multiply': {
      let targetDrug;
      if (event.targetDrugs) {
        targetDrug = DRUGS.find(d => d.id === pick(event.targetDrugs!));
      } else if (event.targetCategory) {
        const candidates = DRUGS.filter(d => d.category === event.targetCategory);
        targetDrug = candidates.length > 0 ? pick(candidates) : null;
      } else {
        targetDrug = pick(DRUGS);
      }
      if (!targetDrug) return null;
      state.prices[targetDrug.id] = Math.round(state.prices[targetDrug.id] * event.multiplier!);
      result.message = event.getMessage ? event.getMessage(targetDrug) : event.message!;
      break;
    }
    case 'reveal_prices': {
      result.message = event.message!;
      const otherLocs = LOCATIONS.filter(l => l.id !== state.location.id);
      const tipLoc = pick(otherLocs);
      const tipPrices = peekPrices(state, tipLoc);
      // Store tipped prices so they're honored when player actually travels there
      state.priceTips[tipLoc.id] = { prices: tipPrices, day: state.day };
      let bestDeal = null, bestProfit = 0;
      for (const drug of DRUGS) {
        const profit = tipPrices[drug.id] - state.prices[drug.id];
        if (profit > bestProfit) { bestProfit = profit; bestDeal = { drug: drug.name, location: tipLoc.name, price: tipPrices[drug.id] }; }
      }
      if (bestDeal) result.details.push(`"${bestDeal.drug} going for $${bestDeal.price.toLocaleString()} in ${bestDeal.location}!"`);
      break;
    }
    case 'free_drugs': {
      const space = getInventorySpace(state);
      if (space <= 0) return null;
      const freeDrug = pick(DRUGS.filter(d => d.category !== 'extreme'));
      const qty = clamp(rand((event.amount as { min: number; max: number }).min, (event.amount as { min: number; max: number }).max), 1, space);
      addStock(state, freeDrug.id, qty);
      result.message = event.getMessage ? event.getMessage(freeDrug) : event.message!;
      result.details.push(`+${qty} ${freeDrug.name}`);
      break;
    }
    case 'free_cash': {
      const amount = rand((event.amount as { min: number; max: number }).min, (event.amount as { min: number; max: number }).max);
      state.cash += amount;
      result.message = `${event.message!} +$${amount.toLocaleString()}!`;
      break;
    }
    case 'expand_inventory': {
      state.inventorySize += event.amount as number;
      result.message = event.message!;
      result.details.push(`Inventory expanded to ${state.inventorySize} slots!`);
      break;
    }
    case 'heat_bump': {
      state.heat = clamp(state.heat + event.value!, 0, 100);
      result.message = event.message!;
      result.details.push(`Federal heat +${event.value!}`);
      break;
    }
    case 'heat_reduce': {
      state.heat = clamp(state.heat - event.value!, 0, 100);
      result.message = event.message!;
      result.details.push(`Federal heat -${event.value!}`);
      break;
    }
    case 'lose_specific_drug': {
      const drugId = event.targetDrug!;
      const owned = state.inventory[drugId] || 0;
      if (owned <= 0) return null;
      delete state.inventory[drugId];
      result.message = event.message!;
      result.details.push(`Lost ${owned} ${getDrugName(drugId)}.`);
      break;
    }
    case 'heat_and_loss': {
      // Lose some random product + gain heat
      const invDrugs = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
      if (invDrugs.length === 0) return null;
      const lostDrug = pick(invDrugs);
      const lostQty = Math.max(1, Math.floor((state.inventory[lostDrug] || 0) * 0.3));
      state.inventory[lostDrug] -= lostQty;
      if (state.inventory[lostDrug] <= 0) delete state.inventory[lostDrug];
      state.heat = clamp(state.heat + 10, 0, 100);
      result.message = event.message!;
      result.details.push(`Lost ${lostQty} ${getDrugName(lostDrug)}. +10 heat.`);
      break;
    }
    case 'inventory_loss': {
      // Lose a percentage of all inventory
      const lossPct = event.value || 0.2;
      let totalLostItems = 0;
      for (const id of Object.keys(state.inventory)) {
        const lose = Math.max(1, Math.floor(state.inventory[id] * lossPct));
        state.inventory[id] -= lose;
        totalLostItems += lose;
        if (state.inventory[id] <= 0) delete state.inventory[id];
      }
      if (totalLostItems === 0) return null;
      result.message = event.message!;
      result.details.push(`Lost ${totalLostItems} units of product.`);
      break;
    }
    default:
      return null;
  }

  return result;
}

// ---- Wealth Event Application ----
export function applyWealthEvent(state: GameState, event: WealthEvent, netWorth?: number) {
  const result: { type: string; title: string; message: string; details: string[] } = { type: 'wealth_event', title: event.title, message: event.message, details: [] };

  // Severity grows smoothly with wealth (1x at $50K → 2x at $1B), with hard caps
  // so no single event can wipe out a run
  const nw = netWorth ?? getNetWorth(state);
  const drainScale = 1 + getWealthPressure(nw);

  switch (event.effect) {
    case 'cash_drain': {
      let drain = Math.round(state.cash * Math.min(0.35, event.drainPct! * drainScale));
      if (event.minDrain) drain = Math.max(drain, Math.min(event.minDrain, Math.round(state.cash * 0.35)));
      state.cash = Math.max(0, state.cash - drain);
      result.details.push(`Lost $${drain.toLocaleString()} cash.`);
      break;
    }
    case 'bank_drain': {
      const drain = Math.round(state.bank * Math.min(0.25, event.drainPct! * drainScale));
      state.bank = Math.max(0, state.bank - drain);
      result.details.push(`$${drain.toLocaleString()} frozen from bank account.`);
      break;
    }
    case 'inventory_loss': {
      const drugIds = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
      if (drugIds.length === 0) return null;
      let totalLost = 0;
      const scaledLossPct = Math.min(event.lossPct! * drainScale, 0.5);
      for (const drugId of drugIds) {
        const qty = state.inventory[drugId];
        const lose = Math.max(1, Math.round(qty * scaledLossPct));
        state.inventory[drugId] -= lose;
        if (state.inventory[drugId] <= 0) delete state.inventory[drugId];
        totalLost += lose;
      }
      result.details.push(`Lost ${totalLost} units of product.`);
      break;
    }
    case 'heat_spike': {
      state.heat = clamp(state.heat + event.heatAmount!, 0, 100);
      result.details.push(`Federal heat +${event.heatAmount!}.`);
      break;
    }
    case 'heat_spike_damage': {
      state.heat = clamp(state.heat + event.heatAmount!, 0, 100);
      hurt(state, event.healthLoss!, 'The stress of the empire finally killed you.');
      result.details.push(`Federal heat +${event.heatAmount!}. Lost ${event.healthLoss!} HP from stress.`);
      break;
    }
    case 'lose_property': {
      const locIds = Object.keys(state.properties).filter(id => state.properties[id]?.length > 0);
      if (locIds.length === 0) return null;
      const locId = pick(locIds);
      const propId = state.properties[locId].pop();
      const prop = PROPERTIES.find(p => p.id === propId);
      if (prop) {
        state.inventorySize = Math.max(50, state.inventorySize - prop.storageBonus);
        result.details.push(`Lost ${prop.name}. -${prop.storageBonus} storage.`);
      }
      if (state.properties[locId].length === 0) delete state.properties[locId];
      break;
    }
    case 'lose_alliances': {
      let lostCount = 0;
      for (const dealerId of Object.keys(state.dealers)) {
        if (state.dealers[dealerId].status === 'allied') {
          state.dealers[dealerId].status = 'hostile';
          state.dealers[dealerId].trust = 0;
          lostCount++;
        }
      }
      state.consignments = state.consignments.filter(c => state.dealers[c.dealerId]?.status === 'allied');
      // Your weakest territory gets hit
      const owned = Object.keys(state.territories);
      if (owned.length > 0) {
        const weakest = owned.sort((a, b) => (state.territories[a].level ?? 1) - (state.territories[b].level ?? 1))[0];
        result.details.push(loseTerritoryLevel(state, weakest));
      }
      if (lostCount === 0 && owned.length === 0) return null;
      if (lostCount > 0) result.details.push(`Lost ${lostCount} alliance${lostCount !== 1 ? 's' : ''}.`);
      break;
    }
    default:
      return null;
  }

  return result;
}

// ---- Interactive Event Choice Effects ----
export function applyEventChoice(state: GameState, effect: string, params?: Record<string, any>): { message: string; events?: GameEvent[] } {
  switch (effect) {
    case 'shady_deal_accept': {
      // 30% chance it's a setup
      if (Math.random() < 0.3) {
        state.heat = clamp(state.heat + 20, 0, 100);
        return { message: 'It was a setup! Undercover cop spotted you. +20 heat!' };
      }
      // Give free drugs
      const cheapDrugs = DRUGS.filter(d => d.category === 'low' || d.category === 'mid');
      const drug = pick(cheapDrugs);
      const qty = rand(3, 8);
      const space = getInventorySpace(state);
      const actual = Math.min(qty, space);
      if (actual > 0) {
        addStock(state, drug.id, actual);
      }
      return { message: actual > 0 ? `Score! Got ${actual} ${drug.name} for cheap.` : 'Deal fell through — no space.' };
    }
    case 'shady_deal_walk': {
      return { message: 'You walked away. Better safe than sorry.' };
    }
    case 'snitch_rat': {
      state.heat = clamp(state.heat - 25, 0, 100);
      // Lose a random allied dealer
      const alliedIds = Object.keys(state.dealers).filter(id => state.dealers[id].status === 'allied');
      if (alliedIds.length > 0) {
        const lostId = pick(alliedIds);
        state.dealers[lostId].status = 'hostile';
        state.dealers[lostId].trust = 0;
        state.consignments = state.consignments.filter(c => c.dealerId !== lostId);
        const dealer = NPC_DEALERS.find(d => d.id === lostId);
        return { message: `You ratted them out. -25 heat, but ${dealer?.name || 'a dealer'} found out — alliance broken.` };
      }
      return { message: 'You snitched to the feds. -25 heat.' };
    }
    case 'snitch_loyal': {
      return { message: 'You kept your mouth shut. Respect.' };
    }
    case 'bribe_judge_pay': {
      const cost = Math.round(state.cash * 0.15);
      if (cost > state.cash) return { message: "You can't afford the bribe right now." };
      state.cash -= cost;
      state.heat = clamp(state.heat - 35, 0, 100);
      return { message: `Paid ${money(cost)} to the judge. -35 heat. Cases dismissed.` };
    }
    case 'bribe_judge_risk': {
      if (Math.random() < 0.5) {
        state.heat = clamp(state.heat + 15, 0, 100);
        return { message: 'The judge threw the book at you. +15 heat!' };
      }
      return { message: 'Case dismissed on a technicality. Lucky break.' };
    }
    case 'poker_allin': {
      const bet = Math.round(state.cash * 0.2);
      if (Math.random() < 0.5) {
        state.cash += bet;
        return { message: `You won big! +${money(bet)}!` };
      }
      state.cash -= bet;
      return { message: `Bad hand. Lost ${money(bet)}.` };
    }
    case 'poker_safe': {
      const bet = Math.round(state.cash * 0.05);
      if (Math.random() < 0.5) {
        state.cash += bet;
        return { message: `Small win: +${money(bet)}.` };
      }
      state.cash -= bet;
      return { message: `Lost ${money(bet)}. Easy come, easy go.` };
    }
    case 'poker_walk': {
      return { message: 'You left the table. Gambling is for suckers.' };
    }
    case 'package_open': {
      if (Math.random() < 0.4) {
        // It's a bomb
        const dmg = 30;
        state.health = clamp(state.health - dmg, 0, state.maxHealth);
        return { message: `BOOM! It was booby-trapped! -${dmg} HP!` };
      }
      const drug = pick(DRUGS.filter(d => d.category === 'mid' || d.category === 'high'));
      const qty = rand(2, 6);
      const space = getInventorySpace(state);
      const actual = Math.min(qty, space);
      if (actual > 0) addStock(state, drug.id, actual);
      return { message: actual > 0 ? `Found ${actual} ${drug.name} inside! Free product!` : 'Package had drugs but you had no space.' };
    }
    case 'package_sell': {
      const cash = rand(3000, 8000);
      state.cash += cash;
      return { message: `Sold the sealed package for ${money(cash)}. No questions asked.` };
    }
    case 'cop_shakedown_pay': {
      const bribe = Math.round(state.cash * 0.1);
      state.cash -= bribe;
      return { message: `Paid ${money(bribe)} to the dirty cop. They'll look the other way.` };
    }
    case 'cop_shakedown_fight': {
      // Trigger a police combat encounter
      const policeEnc = ENCOUNTER_TYPES.find(e => e.id === 'police_chase');
      if (policeEnc) {
        state.combat = {
          encounter: policeEnc,
          enemyHP: policeEnc.enemyHP,
          enemyMaxHP: policeEnc.enemyHP,
          playerTurn: true,
          log: ['You decided to fight the dirty cop!'],
          resolved: false,
          result: null,
        };
        return {
          message: 'You pulled a weapon on the cop!',
          events: [{ type: 'combat', title: `${policeEnc.emoji} ${policeEnc.name}`, message: 'You attacked the corrupt officer!', encounter: policeEnc }],
        };
      }
      return { message: 'You stood your ground. The cop backed off.' };
    }
    case 'street_race_go': {
      if (Math.random() < 0.55) {
        const prize = rand(3000, 10000);
        state.cash += prize;
        return { message: `You won the race! +${money(prize)}!` };
      }
      const dmg = 15;
      const loss = rand(1000, 3000);
      state.health = clamp(state.health - dmg, 0, state.maxHealth);
      state.cash = Math.max(0, state.cash - loss);
      return { message: `Crashed out! -${dmg} HP, -${money(loss)} in damages.` };
    }
    case 'street_race_skip': {
      return { message: 'You passed on the race. Probably smart.' };
    }
    case 'informant_act': {
      // Generate real prices for other cities, find the best opportunity for held drugs
      const heldDrugs = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
      if (heldDrugs.length > 0) {
        const otherCities = LOCATIONS.filter(l => l.id !== state.location.id);
        let bestProfit = 0, bestDrug = '', bestCityName = '', bestPrice = 0, bestCityId = '';
        for (const loc of otherCities) {
          const locPrices = peekPrices(state, loc);
          for (const drugId of heldDrugs) {
            const profit = locPrices[drugId] - state.prices[drugId];
            if (profit > bestProfit) {
              bestProfit = profit;
              bestDrug = DRUGS.find(d => d.id === drugId)?.name || drugId;
              bestCityName = loc.name;
              bestCityId = loc.id;
              bestPrice = locPrices[drugId];
              // Store these prices so they're honored on travel
              state.priceTips[loc.id] = { prices: locPrices, day: state.day };
            }
          }
        }
        if (bestProfit > 0) {
          return { message: `Tip: ${bestDrug} going for $${bestPrice.toLocaleString()} in ${bestCityName}. That's +$${bestProfit.toLocaleString()} per unit. Move fast — intel's only good for 3 days.` };
        }
      }
      return { message: 'The informant had nothing useful. Dead end.' };
    }
    case 'informant_ignore': {
      return { message: "You ignored the tip. Can't trust anyone in this game." };
    }
    case 'witness_protection_accept': {
      state.cash = Math.round(state.cash * 0.5);
      state.heat = 0;
      // Break all alliances
      for (const id of Object.keys(state.dealers)) {
        if (state.dealers[id].status === 'allied') { state.dealers[id].status = 'neutral'; state.dealers[id].trust = 0; }
      }
      state.consignments = [];
      // Your old crews keep your cities warm — but a new identity can't run them
      for (const locId of Object.keys(state.territories)) {
        const rel = state.dealers[state.territories[locId].dealerId];
        if (rel) rel.status = 'hostile';
      }
      state.territories = {};
      return { message: 'You took the deal. New identity, zero heat. But you lost half your cash, all alliances, and every territory.' };
    }
    case 'witness_protection_refuse': {
      state.heat = clamp(state.heat + 5, 0, 100);
      return { message: 'You refused witness protection. The feds are watching closer now. +5 heat.' };
    }
    case 'rival_truce_accept': {
      const bonus = rand(5000, 15000);
      state.cash += bonus;
      state.heat = clamp(state.heat - 10, 0, 100);
      return { message: `Truce accepted. You split territory and got ${money(bonus)} as a peace offering. -10 heat.` };
    }
    case 'rival_truce_reject': {
      state.heat = clamp(state.heat + 10, 0, 100);
      const cashBonus = rand(2000, 8000);
      state.cash += cashBonus;
      return { message: `You showed dominance. Rival backed down. +10 heat but looted ${money(cashBonus)} from their stash.` };
    }
    case 'launder_half': {
      const amount = Math.round(state.cash * 0.5);
      const fee = Math.round(amount * 0.4);
      state.cash -= fee;
      state.bank += amount - fee;
      return { message: `Laundered ${money(amount)} through the car wash. ${money(fee)} fee. ${money(amount - fee)} deposited clean.` };
    }
    case 'launder_all': {
      const amount = state.cash;
      const fee = Math.round(amount * 0.4);
      state.cash = 0;
      state.bank += amount - fee;
      return { message: `Laundered everything. ${money(fee)} fee. ${money(amount - fee)} in the bank, clean as a whistle.` };
    }
    case 'launder_pass': {
      return { message: 'You passed on the laundering. Cash stays dirty.' };
    }
    case 'fake_resell': {
      if (Math.random() < 0.4) {
        state.heat = clamp(state.heat + 15, 0, 100);
        state.health = clamp(state.health - 10, 0, state.maxHealth);
        return { message: 'Buyer caught on! They came back with friends. -10 HP, +15 heat.' };
      }
      const fakeCash = rand(3000, 12000);
      state.cash += fakeCash;
      return { message: `Sold the fake batch before anyone noticed. +${money(fakeCash)}.` };
    }
    case 'fake_dump': {
      return { message: 'You dumped the bad product. Better safe than dead.' };
    }
    case 'abandoned_car_check': {
      if (Math.random() < 0.35) {
        state.heat = clamp(state.heat + 10, 0, 100);
        return { message: 'It was a police sting! Cameras everywhere. +10 heat.' };
      }
      const loot = rand(5000, 20000);
      state.cash += loot;
      return { message: `Jackpot! Found ${money(loot)} in the trunk. No questions asked.` };
    }
    case 'abandoned_car_walk': {
      return { message: 'You kept walking. Street smarts saved you... or cost you a fortune.' };
    }
    // ---- Turf war ----
    case 'turf_fight': {
      const cost = Math.min(params?.cost ?? 0, state.cash);
      state.cash -= cost;
      if (Math.random() < 0.75) {
        state.heat = clamp(state.heat + 3, 0, 100);
        return { message: `Your crew held the line. Spent ${money(cost)}. +3 heat.` };
      }
      return { message: `Your crew got pushed back. ${loseTerritoryLevel(state, params?.locationId)}` };
    }
    case 'turf_pay': {
      const cost = params?.cost ?? 0;
      if (cost > state.cash) return { message: `You couldn't cover it. ${loseTerritoryLevel(state, params?.locationId)}` };
      state.cash -= cost;
      return { message: `Paid ${money(cost)}. The rivals take the money and move along.` };
    }
    case 'turf_yield': {
      return { message: loseTerritoryLevel(state, params?.locationId) };
    }
    // ---- City stay event effects ----
    case 'city_miami_network': {
      // Temporarily reduce next buy price — we simulate by giving cash bonus
      const bonus = rand(2000, 5000);
      state.cash += bonus;
      return { message: `Made some connects at the party. Got ${money(bonus)} worth of discounts lined up.` };
    }
    case 'city_miami_party': {
      state.heat = clamp(state.heat + 5, 0, 100);
      const drug = pick(DRUGS.filter(d => d.category === 'low' || d.category === 'mid'));
      const qty = rand(2, 5);
      const space = getInventorySpace(state);
      const actual = Math.min(qty, space);
      if (actual > 0) addStock(state, drug.id, actual);
      return { message: actual > 0 ? `Wild night! +5 heat but found ${actual} ${drug.name}.` : 'Great party but no room to carry anything back. +5 heat.' };
    }
    case 'city_nyc_tip': {
      // Double a random drug price
      const drugId = pick(Object.keys(state.prices));
      state.prices[drugId] = Math.round(state.prices[drugId] * 2);
      const drugData = DRUGS.find(d => d.id === drugId);
      return { message: `Tip was good — ${drugData?.name || drugId} prices just doubled locally!` };
    }
    case 'city_detroit_find': {
      const lowDrugs = DRUGS.filter(d => d.category === 'low');
      const drug = pick(lowDrugs);
      const qty = rand(5, 10);
      const space = getInventorySpace(state);
      const actual = Math.min(qty, space);
      if (actual > 0) addStock(state, drug.id, actual);
      return { message: actual > 0 ? `Found ${actual} ${drug.name} stashed behind a wall!` : 'Found a stash but you have no room to carry it.' };
    }
    case 'city_portland_purity': {
      const psychedelics = ['shrooms', 'acid', 'dmt', 'ketamine'];
      let boosted = 0;
      for (const id of psychedelics) {
        if (state.purity?.[id]) {
          state.purity[id] = Math.min(100, state.purity[id] + 15);
          boosted++;
        }
      }
      return { message: boosted > 0 ? `Portland underground boosted purity of ${boosted} psychedelics by 15%.` : 'The underground scene was cool but didn\'t help your stock.' };
    }
    case 'city_atlanta_raid': {
      state.heat = clamp(state.heat + 10, 0, 100);
      // Spike prices of drugs the player holds
      const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
      for (const id of held) {
        state.prices[id] = Math.round(state.prices[id] * 1.3);
      }
      return { message: `Rival trap house got raided. +10 heat, but your product prices are up 30%!` };
    }
    case 'city_medellin_discount': {
      // Give a cash rebate representing cocaine discount
      const rebate = rand(5000, 15000);
      state.cash += rebate;
      return { message: `Cartel respects your presence. ${money(rebate)} cocaine discount applied.` };
    }
    case 'city_bangkok_temple': {
      state.health = clamp(state.health + 10, 0, state.maxHealth);
      state.heat = clamp(state.heat - 5, 0, 100);
      return { message: 'Temple meditation restored your spirit. +10 HP, -5 heat.' };
    }
    case 'city_amsterdam_network': {
      return { message: 'European dealer network unlocked. You now know where the best prices are.' };
    }
    case 'city_lagos_bribe': {
      if (state.cash < 5000) return { message: "You can't afford the $5,000 bribe." };
      state.cash -= 5000;
      state.heat = clamp(state.heat - 15, 0, 100);
      return { message: 'Paid $5,000 to the port official. -15 heat. Paperwork "lost."' };
    }
    case 'city_lagos_decline': {
      return { message: 'You declined. The official shrugs and walks away.' };
    }
    case 'city_kabul_poppies': {
      const qty = rand(3, 5);
      const space = getInventorySpace(state);
      const actual = Math.min(qty, space);
      if (actual > 0) addStock(state, 'heroin', actual, 85);
      return { message: actual > 0 ? `The locals led you to a poppy field. Got ${actual} heroin for free!` : 'Found poppies but had no room.' };
    }
    default:
      return { message: 'Nothing happened.' };
  }
}

// ============================================
// Director: decides when the world pushes back
// ============================================
export function paceOf(state: GameState) {
  return PACE_CONFIG[state.pace || 'street'] || PACE_CONFIG.street;
}

function ensureDirector(state: GameState): DirectorState {
  if (!state.director) state.director = newDirector();
  return state.director;
}

/** Wealth tier for scaling story fights: 0 under $100K … 4 above $100M */
function threatTier(nw: number): number {
  return nw < 100_000 ? 0 : nw < 1_000_000 ? 1 : nw < 10_000_000 ? 2 : nw < 100_000_000 ? 3 : 4;
}

/** Round to two significant figures so amounts read like real offers */
function roundNice(n: number): number {
  if (n < 100) return Math.round(n);
  const mag = Math.pow(10, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / mag) * mag;
}

/** Take units out of stock and the cost basis together */
function dropUnits(state: GameState, drugId: string, qty: number): void {
  const held = state.inventory[drugId] || 0;
  const q = Math.min(held, qty);
  if (q <= 0) return;
  const basis = state.costBasis[drugId];
  if (basis && basis.totalQty > 0) {
    basis.totalCost -= (basis.totalCost / basis.totalQty) * q;
    basis.totalQty -= q;
    if (basis.totalQty <= 0) delete state.costBasis[drugId];
  }
  removeStock(state, drugId, q);
}

/** Informant tip: best price for something you hold in another city (stored for 3 days) */
function informantTip(state: GameState): string | null {
  const heldDrugs = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
  const candidates = heldDrugs.length ? heldDrugs : DRUGS.map(d => d.id);
  let best: { profit: number; drug: string; city: string; price: number } | null = null;
  for (const loc of LOCATIONS.filter(l => l.id !== state.location.id)) {
    const locPrices = peekPrices(state, loc);
    for (const drugId of candidates) {
      const profit = locPrices[drugId] - (state.prices[drugId] || 0);
      if (profit > 0 && (!best || profit > best.profit)) {
        best = { profit, drug: getDrugName(drugId), city: loc.name, price: locPrices[drugId] };
        state.priceTips[loc.id] = { prices: locPrices, day: state.day };
      }
    }
  }
  return best ? `${best.drug} is going for ${money(best.price)} in ${best.city} — ${money(best.profit)} over here. Good for 3 days.` : null;
}

/** Story money: `base` dollars at $25K net worth, growing with net worth^0.65 (and shrinking for the broke) */
function storyStake(base: number, nw: number): number {
  return roundNice(base * Math.pow(Math.max(5_000, nw) / 25_000, 0.65));
}

/** A storyline's progress record, created blank the first time it's touched */
function arcProgress(director: DirectorState, id: string): ArcProgress {
  if (!director.arcs) director.arcs = {};
  return director.arcs[id] ??= { chapter: 0, status: 'active', day: 0, log: [] };
}

function makeKit(state: GameState, st?: Storylet): StoryKit {
  const nw = getNetWorth(state);
  const director = ensureDirector(state);
  const spawned: GameEvent[] = [];
  const startFight = (enc: EncounterType, opener: string, lenderId?: string) => {
    startCombat(state, enc, opener);
    if (lenderId && state.combat) state.combat.lenderId = lenderId;
    spawned.push({ type: 'combat', kind: 'combat', title: `${enc.emoji} ${enc.name}`, message: opener, encounter: enc });
  };
  const kit: StoryKit = {
    nw,
    day: state.day,
    city: state.location,
    security: state.security || 0,
    money: shortMoney,
    rand,
    chance: (p) => Math.random() < p,
    pick,
    // Early on (under $25K) amounts shrink too, down to ~35% for someone broke
    stake: (base) => storyStake(base, nw),
    cashPct: (p, min = 0) => Math.round(Math.max(min, state.cash * p)),
    gain: (n) => { state.cash += Math.round(n); state.highestCash = Math.max(state.highestCash, state.cash); },
    pay: (n) => { if (state.cash < n) return false; state.cash -= Math.round(n); return true; },
    lose: (n) => { const t = Math.min(state.cash, Math.round(n)); state.cash -= t; return t; },
    bank: (n) => { state.bank += Math.round(n); },
    heat: (n) => { state.heat = clamp(state.heat + n, 0, 100); },
    hurt: (n, cause) => hurt(state, n, cause),
    heal: (n) => { state.health = clamp(state.health + n, 0, state.maxHealth); },
    give: (drugId, qty, purity = 60) => {
      const q = Math.max(0, Math.min(qty, getInventorySpace(state)));
      if (q > 0) addStock(state, drugId, q, purity);
      return q;
    },
    take: (p) => {
      let lost = 0;
      for (const id of Object.keys(state.inventory)) {
        const q = p >= 1 ? state.inventory[id] : Math.max(1, Math.ceil(state.inventory[id] * p));
        lost += Math.min(q, state.inventory[id]);
        dropUnits(state, id, q);
      }
      return lost;
    },
    sell: (drugId, qty, mult) => {
      const q = Math.min(qty, state.inventory[drugId] || 0);
      if (q <= 0) return 0;
      const unit = state.prices[drugId] || getDrugById(drugId)?.minPrice || 0;
      const revenue = Math.round(unit * q * mult * purityMultiplier(getStockPurity(state, drugId)));
      dropUnits(state, drugId, q);
      state.cash += revenue;
      if (state.stats) { state.stats.totalRevenue += revenue; state.stats.drugsSold += q; }
      state.highestCash = Math.max(state.highestCash, state.cash);
      return revenue;
    },
    held: () => Object.keys(state.inventory).filter(id => state.inventory[id] > 0),
    drugName: getDrugName,
    price: (id) => state.prices[id] || getDrugById(id)?.minPrice || 0,
    allies: () => NPC_DEALERS.filter(d => state.dealers[d.id]?.status === 'allied'),
    enemies: () => NPC_DEALERS.filter(d => state.dealers[d.id]?.status === 'hostile'),
    trust: (id, n) => addTrust(state, id, n),
    setDealer: (id, status) => {
      const rel = state.dealers[id];
      if (!rel || rel.status === 'defeated') return;
      rel.status = status;
      if (status !== 'allied') { rel.trust = 0; state.consignments = state.consignments.filter(c => c.dealerId !== id); }
    },
    crew: () => state.teammates.filter(t => t.status === 'idle' || t.status === 'working'),
    dropCrew: (id) => { state.teammates = state.teammates.filter(t => t.id !== id); },
    addCrew: (name, typeId) => {
      if (state.teammates.some(t => t.loyal && t.name === name)) return;
      state.teammates.push({
        id: `story_${name.toLowerCase()}`, type: typeId, name, location: state.location.id,
        drugId: null, drugQty: 0, earnings: 0, daysActive: 0, tenure: 30, unpaidDays: 0, status: 'idle', loyal: true,
      });
    },
    fight: (foe: Foe, opener: string) => {
      const t = foe.scale === false ? 0 : threatTier(nw);
      const [l0, l1] = foe.loot || [200, 2000];
      const lootScale = foe.scale === false ? 1 : Math.pow(Math.max(25_000, nw) / 25_000, 0.6);
      const enc: EncounterType = {
        id: `story_${foe.name.toLowerCase().replace(/[^a-z]+/g, '_')}`,
        name: foe.name,
        emoji: foe.emoji,
        enemyHP: Math.round(foe.hp * (1 + 0.6 * t)),
        enemyDamage: Math.round(foe.damage * (1 + 0.3 * t)),
        enemyAccuracy: foe.accuracy,
        lootCash: { min: Math.round(l0 * lootScale), max: Math.round(l1 * lootScale) },
        fleeChance: foe.flee ?? 0.5,
        bribeCost: foe.bribe ?? 0,
        description: foe.description || opener,
      };
      startFight(enc, opener);
    },
    encounter: (id) => ENCOUNTER_TYPES.find(e => e.id === id),
    fightEncounter: (enc, opener) => startFight(enc, opener),
    later: (id, inDays, data) => { director.scheduled.push({ id, day: state.day + Math.max(1, inDays), data }); },
    flag: (key, value) => { if (value !== undefined) director.flags[key] = value; return director.flags[key]; },
    bump: (key, n = 1) => (director.flags[key] = (Number(director.flags[key]) || 0) + n),
    territories: () => Object.keys(state.territories || {}),
    loseTurf: (locId) => loseTerritoryLevel(state, locId),
    cityName: (locId) => LOCATIONS.find(l => l.id === locId)?.name || locId,
    tip: () => informantTip(state),
    setSecurity: (level) => { state.security = Math.max(state.security || 0, Math.min(SECURITY_TIERS.length, level)); },
    nextWeapon: () => WEAPONS.find(w => w.price > state.weapon.price && w.id !== 'fists') || null,
    giveWeapon: (w) => { state.weapon = w; if (w.ammoCapacity) state.ammo = w.ammoCapacity; },
    purify: (min) => {
      for (const id of Object.keys(state.inventory)) {
        if (state.inventory[id] > 0 && getStockPurity(state, id) < min) (state.stockPurity ??= {})[id] = min;
      }
    },
    arc: (id) => arcProgress(director, id),
    chapter: (text, next) => {
      if (!st?.arc) return;
      const p = arcProgress(director, st.arc);
      if (p.status === 'done') return;
      p.chapter = Math.max(p.chapter, st.chapter ?? p.chapter + 1);
      p.day = state.day;
      p.next = next;
      p.log.push({ day: state.day, chapter: p.chapter, text });
    },
    ending: (key, text) => {
      if (!st?.arc) return;
      const p = arcProgress(director, st.arc);
      p.chapter = Math.max(p.chapter, st.chapter ?? p.chapter + 1);
      p.status = 'done';
      p.ending = key;
      p.day = state.day;
      p.next = undefined;
      p.log.push({ day: state.day, chapter: p.chapter, text });
    },
    spawned,
  };
  // Lender fights need their id attached; expose through a hidden helper
  (kit as any)._lenderFight = (enc: EncounterType, opener: string, lenderId: string) => startFight(enc, opener, lenderId);
  return kit;
}

const KIND_LABEL: Record<FeedKind, string> = {
  trade: 'Trade', travel: 'Travel', street: 'Street', combat: 'Danger', plug: 'Plugs', crew: 'Crew', money: 'Money',
  lender: 'Lender', heat: 'Heat', territory: 'Turf', cook: 'Lab', milestone: 'Milestone', market: 'Market', news: 'News',
};

/** Illustration used when a scene doesn't name its own */
const KIND_SCENE: Partial<Record<FeedKind, string>> = {
  street: 'alley', combat: 'alley', plug: 'bar', crew: 'corner', money: 'office', lender: 'bar',
  heat: 'cops', territory: 'corner', cook: 'lab', market: 'docks', news: 'office',
};

function storyEvent(state: GameState, st: Storylet, data: Record<string, any>, kit: StoryKit): GameEvent {
  const title = typeof st.title === 'function' ? st.title(state, kit, data) : st.title;
  const choices = st.choices(state, kit, data);
  const arc = st.arc ? getArc(st.arc) : undefined;
  return {
    type: 'story',
    kind: st.kind,
    icon: st.icon,
    scene: st.scene || KIND_SCENE[st.kind] || 'alley',
    arc: arc ? { id: arc.id, title: arc.title, who: arc.who, chapter: st.chapter ?? 1, of: arc.chapters, color: arc.color } : undefined,
    kicker: arc ? `${arc.title} · Chapter ${st.chapter ?? 1} of ${arc.chapters}` : `${KIND_LABEL[st.kind]} · ${state.location.name}`,
    title,
    message: st.text(state, kit, data),
    choices: choices.map((c, i) => ({ label: c.label, effect: 'story', params: { i }, hint: c.hint, tone: c.tone, disabled: c.disabled })),
    storyId: st.id,
    storyData: data,
    defaultChoice: st.safe ?? choices.length - 1,
  };
}

function storyWeight(st: Storylet, state: GameState, kit: StoryKit): number {
  if (typeof st.weight === 'function') return st.weight(state, kit);
  // Later chapters outweigh first ones, so a story you're deep into gets finished before another starts
  return st.weight ?? (st.arc ? st.chapter ?? 1 : 1);
}

/** Storylines running at once; a fourth won't start until one wraps up */
const MAX_ACTIVE_ARCS = 3;

/** Is this chapter the next one due in its storyline? (Always true for scenes outside a storyline.) */
function arcReady(state: GameState, st: Storylet, ignoreGap = false): boolean {
  if (!st.arc) return true;
  const director = ensureDirector(state);
  const p = director.arcs?.[st.arc];
  const chapter = st.chapter ?? 1;
  if (p?.status === 'done') return false;
  if ((p?.chapter ?? 0) !== chapter - 1) return false;
  if (chapter === 1) {
    const active = Object.values(director.arcs || {}).filter(a => a.status === 'active' && a.chapter > 0).length;
    return active < MAX_ACTIVE_ARCS;
  }
  return ignoreGap || state.day - (p?.day ?? 0) >= Math.ceil((st.gap ?? 3) * arcTempo(state));
}

/** Classic only lasts 30 days, so storylines move at twice the speed there */
function arcTempo(state: GameState): number {
  return state.mode === 'classic' ? 0.5 : 1;
}

/**
 * Build an event for a storylet if its requirements hold (and setup doesn't bail).
 * `force` is for debugging and screenshots: it winds the storyline to the right
 * chapter instead of refusing.
 */
export function fireStorylet(state: GameState, id: string, data?: Record<string, any>, force = false): GameEvent | null {
  const st = getStorylet(id);
  if (!st) return null;
  const director = ensureDirector(state);
  if (st.arc) {
    if (force) {
      const p = arcProgress(director, st.arc);
      p.chapter = (st.chapter ?? 1) - 1; p.status = 'active'; p.ending = undefined;
    } else if (!arcReady(state, st, !!st.followUp)) return null;
  }
  const kit = makeKit(state, st);
  if (st.when && !st.followUp && !force && !st.when(state, kit)) return null;
  const dealt = st.setup ? st.setup(state, kit) : {};
  if (dealt === null) return null;
  director.lastFired[st.id] = state.day;
  if (st.arc) director.lastArcDay = state.day;
  if (st.once && !director.done.includes(st.id)) director.done.push(st.id);
  return storyEvent(state, st, { ...(data || {}), ...dealt }, kit);
}

/** Everything that could fire tonight */
function eligibleStorylets(state: GameState): Storylet[] {
  const director = ensureDirector(state);
  const kit = makeKit(state);
  return STORYLETS.filter(st => {
    if (st.followUp) return false;
    if (st.once && director.done.includes(st.id)) return false;
    const last = director.lastFired[st.id];
    if (last != null && state.day - last < (st.cooldown ?? 8)) return false;
    if (!arcReady(state, st)) return false;
    try { return !st.when || st.when(state, kit); } catch { return false; }
  });
}

/** Weighted draw; tries a few times in case a setup bails (e.g. nothing to sell) */
function drawStorylet(state: GameState, pool: Storylet[]): GameEvent | null {
  const kit = makeKit(state);
  const eligible = [...pool];
  for (let attempt = 0; attempt < 4 && eligible.length > 0; attempt++) {
    const total = eligible.reduce((sum, st) => sum + storyWeight(st, state, kit), 0);
    let roll = Math.random() * total;
    const idx = Math.max(0, eligible.findIndex(st => (roll -= storyWeight(st, state, kit)) < 0));
    const ev = fireStorylet(state, eligible[idx].id);
    if (ev) return ev;
    eligible.splice(idx, 1);
  }
  return null;
}

/** Days a storyline rests between chapters of any story, and how often a free beat goes to one */
const ARC_REST_DAYS = 2;
const ARC_SHARE = 0.65;

function pickStorylet(state: GameState): GameEvent | null {
  const director = ensureDirector(state);
  const eligible = eligibleStorylets(state);
  const chapters = eligible.filter(st => st.arc);
  const scenes = eligible.filter(st => !st.arc);
  // Storylines get first call on a beat once they've rested, so they keep moving
  const rested = state.day - (director.lastArcDay ?? 0) >= Math.ceil(ARC_REST_DAYS * arcTempo(state));
  if (chapters.length && rested && (scenes.length === 0 || Math.random() < ARC_SHARE)) {
    const ev = drawStorylet(state, chapters);
    if (ev) return ev;
  }
  return drawStorylet(state, scenes);
}

/** Overnight beats: anything scheduled for today, arrivals you were told to make, then maybe a new scene */
function runDirector(state: GameState): GameEvent[] {
  const director = ensureDirector(state);
  const out: GameEvent[] = [];
  const due = director.scheduled.filter(b => b.day <= state.day);
  director.scheduled = director.scheduled.filter(b => b.day > state.day);
  for (const beat of due.slice(0, 2)) {
    const ev = fireStorylet(state, beat.id, beat.data);
    if (ev) out.push(ev);
  }
  for (const beat of due.slice(2)) director.scheduled.push({ ...beat, day: state.day + 1 });

  // Urgent chapters don't wait for the dice: you showed up where the story told you to be
  if (out.length === 0) {
    const urgent = eligibleStorylets(state).find(st => st.urgent);
    const ev = urgent ? fireStorylet(state, urgent.id) : null;
    if (ev) out.push(ev);
  }

  const pace = paceOf(state);
  // Quiet days build pressure: 45% after a beat, then 65%, 85%…
  const chance = Math.min(0.95, (0.45 + 0.2 * director.quietDays) * pace.beats);
  if (out.length === 0 && Math.random() < chance) {
    const ev = pickStorylet(state);
    if (ev) out.push(ev);
  }
  // Warzone sometimes stacks two scenes in a night
  if (pace.beats > 1 && out.length === 1 && Math.random() < (pace.beats - 1) * 0.4) {
    const ev = pickStorylet(state);
    if (ev) out.push(ev);
  }
  if (out.length > 0) { director.quietDays = 0; director.beats += out.length; }
  else director.quietDays++;
  return out;
}

// ============================================
// Lenders: reminders, collections, hunts
// ============================================
function lenderEnforcer(state: GameState, lender: Lender, toughness: number): EncounterType {
  const e = lender.enforcer;
  const debtScale = Math.min(3, 1 + Math.log10(Math.max(1, state.debt / Math.max(1, lender.maxLoan / 100))) * 0.25);
  return {
    id: `lender_${lender.id}`,
    name: e.name,
    emoji: e.emoji,
    enemyHP: Math.round(e.hp * toughness * Math.max(1, debtScale)),
    enemyDamage: Math.round(e.damage * toughness),
    enemyAccuracy: e.accuracy,
    lootCash: { min: Math.round(lender.maxLoan * 0.0005), max: Math.round(lender.maxLoan * 0.002) },
    fleeChance: 0.35,
    bribeCost: 0,
    description: lender.collectors,
  };
}

/** Side damage when a big lender comes after you — each one hurts in their own way */
function lenderPunishment(state: GameState, lender: Lender): string | null {
  switch (lender.id) {
    case 'kessler': { const lost = makeKit(state).take(0.3); return lost > 0 ? `They burned ${lost} units of your stash.` : null; }
    case 'meridian': { const frozen = Math.round(state.bank * 0.15); state.bank -= frozen; state.heat = clamp(state.heat + 10, 0, 100); return `${shortMoney(frozen)} of your bank balance frozen. Your files leaked: +10 heat.`; }
    case 'general': { state.heat = clamp(state.heat + 20, 0, 100); return 'An Interpol red notice: +20 heat.'; }
    case 'widow': {
      const owned = Object.keys(state.territories || {});
      if (owned.length > 0) return loseTerritoryLevel(state, pick(owned));
      const crew = state.teammates.find(t => t.status === 'working' || t.status === 'idle');
      if (crew) { state.teammates = state.teammates.filter(t => t !== crew); return `${crew.name} was found in the trunk of a car.`; }
      return null;
    }
    default: return null;
  }
}

function processLoan(state: GameState): GameEvent[] {
  const events: GameEvent[] = [];
  const pace = paceOf(state);

  // Lenders you stiffed keep coming while the debt stands
  if (state.debt > 0 && state.loan && isLenderHostile(state, state.loan.lenderId)) {
    const lender = getLender(state.loan.lenderId);
    if (!state.combat && Math.random() < 0.3 * pace.fights) {
      const enc = lenderEnforcer(state, lender, 1.3);
      startCombat(state, enc, lender.messages.hunt);
      (state.combat as GameState['combat'])!.lenderId = lender.id;
      const hurtMsg = lenderPunishment(state, lender);
      events.push({ type: 'combat', kind: 'lender', title: `${lender.emoji} HUNTED — ${lender.name.toUpperCase()}`, message: lender.messages.hunt + (hurtMsg ? ` ${hurtMsg}` : ''), encounter: enc });
      if (hurtMsg) logFeed(state, `${lender.name}: ${hurtMsg}`, 'lender', 'bad');
    }
    return events;
  }
  if (state.debt <= 0 || !state.loan) return events;
  if (state.loanGraceDays > 0) { state.loanGraceDays--; return events; }

  const lender = getLender(state.loan.lenderId);
  const daysLeft = state.loan.dueDay - state.day;
  if (daysLeft === 2) {
    events.push({ type: 'lender', kind: 'lender', title: `${lender.emoji} ${lender.name.toUpperCase()}`, message: lender.messages.due, details: [`You owe ${shortMoney(state.debt)}. Due day ${state.loan.dueDay}.`] });
    return events;
  }
  if (daysLeft >= 0) return events;

  // Overdue: collectors every other day; three strikes and they stop asking
  const overdue = -daysLeft;
  if (overdue % 2 !== 1) return events;
  state.loan.strikes++;
  if (state.loan.strikes >= 3) {
    if (!state.lenderHostility) state.lenderHostility = {};
    state.lenderHostility[lender.id] = 1;
    const hurtMsg = lenderPunishment(state, lender);
    events.push({ type: 'lender', kind: 'lender', title: `${lender.emoji} YOU'RE A WRITE-OFF`, message: lender.messages.hunt, details: [`Owe ${shortMoney(state.debt)}. They'll hunt you until it's paid.`, ...(hurtMsg ? [hurtMsg] : [])] });
    return events;
  }
  const canPay = state.cash >= state.debt;
  const fee = Math.round(state.debt * 0.1);
  events.push({
    type: 'lender_collect',
    kind: 'lender',
    icon: lender.emoji,
    kicker: `${lender.title} · strike ${state.loan.strikes} of 3`,
    title: `${lender.emoji} ${lender.name} — Collection`,
    message: `${lender.messages.late} You owe ${shortMoney(state.debt)}, ${overdue} day${overdue > 1 ? 's' : ''} late.`,
    choices: [
      { label: `Pay in full (${shortMoney(state.debt)})`, effect: 'lender_pay', tone: 'safe', disabled: !canPay },
      { label: 'Let them take what you have', effect: 'lender_shakedown', hint: 'They grab cash; short and you get hurt', tone: 'risky' },
      { label: `Beg for time (+${shortMoney(fee)})`, effect: 'lender_extend', hint: `Due day ${state.loan.dueDay + Math.ceil(lender.termDays / 2)}`, tone: 'neutral', disabled: state.loan.extensions >= 2 },
      { label: 'Fight the collectors', effect: 'lender_fight', hint: 'Win and they back off for now', tone: 'bold' },
    ],
    defaultChoice: 1,
  });
  return events;
}

function resolveLenderChoice(state: GameState, effect: string): { message: string; tone?: FeedTone; events?: GameEvent[] } {
  const lender = getLender(state.loan?.lenderId);
  switch (effect) {
    case 'lender_pay': {
      if (state.cash < state.debt) return { message: "You don't have it all. They notice.", tone: 'bad' };
      state.cash -= state.debt;
      clearLoan(state, lender);
      return { message: lender.messages.paid, tone: 'good' };
    }
    case 'lender_extend': {
      const r = extendLoan(state);
      return { message: r.message, tone: r.success ? 'warn' : 'bad' };
    }
    case 'lender_fight': {
      const kit = makeKit(state);
      const enc = lenderEnforcer(state, lender, 1 + (state.loan?.strikes || 0) * 0.15);
      (kit as any)._lenderFight(enc, `${lender.name}'s people came to collect. You came to fight.`, lender.id);
      return { message: 'You tell them to come and get it.', tone: 'warn', events: kit.spawned };
    }
    case 'lender_shakedown':
    default: {
      const owed = state.debt;
      const seized = Math.min(owed, Math.floor(state.cash * 0.6));
      state.cash -= seized;
      state.debt -= seized;
      const parts: string[] = [];
      if (seized > 0) parts.push(`They took ${shortMoney(seized)}.`);
      if (state.debt <= 0) { clearLoan(state, lender); parts.push('Debt cleared.'); return { message: parts.join(' '), tone: 'warn' }; }
      if (seized < owed * 0.25) {
        const damage = rand(10, 25) + (state.loan?.strikes || 0) * 5;
        // Dead men don't pay: the neighborhood shark stops at broken bones
        if (lender.id === 'vinnie') state.health = Math.max(5, state.health - damage);
        else hurt(state, damage, `${lender.name}'s collectors beat you to death.`);
        parts.push(`It wasn't enough. -${damage} HP.`);
        const extra = lenderPunishment(state, lender);
        if (extra) parts.push(extra);
      }
      parts.push(`Still owe ${shortMoney(state.debt)}.`);
      state.loanGraceDays = 1;
      return { message: parts.join(' '), tone: 'bad' };
    }
  }
}

// ============================================
// Resolving a decision (any event with choices)
// ============================================
function snapshot(state: GameState) {
  return { cash: state.cash, bank: state.bank, debt: state.debt, heat: state.heat, health: state.health, units: getInventoryCount(state) };
}

function diffChips(a: ReturnType<typeof snapshot>, b: ReturnType<typeof snapshot>): string[] {
  const chips: string[] = [];
  const dc = b.cash - a.cash; if (dc) chips.push(`${dc > 0 ? '+' : ''}${shortMoney(dc)}`);
  const db = b.bank - a.bank; if (db) chips.push(`bank ${db > 0 ? '+' : ''}${shortMoney(db)}`);
  const dd = b.debt - a.debt; if (dd) chips.push(`debt ${dd > 0 ? '+' : ''}${shortMoney(dd)}`);
  const dh = b.heat - a.heat; if (dh) chips.push(`${dh > 0 ? '+' : ''}${dh} heat`);
  const dhp = b.health - a.health; if (dhp) chips.push(`${dhp > 0 ? '+' : ''}${dhp} HP`);
  const du = b.units - a.units; if (du) chips.push(`${du > 0 ? '+' : ''}${du} units`);
  return chips;
}

function inferTone(chips: string[], fallback: FeedTone): FeedTone {
  const bad = chips.some(c => /^-\$|HP$/.test(c) && c.startsWith('-')) || chips.some(c => /^\+\d+ heat/.test(c));
  const goodish = chips.some(c => c.startsWith('+$') || c.startsWith('bank +'));
  if (fallback !== 'info') return fallback;
  return bad && !goodish ? 'bad' : goodish && !bad ? 'good' : 'info';
}

/**
 * Apply the player's pick on any decision event (story scenes, lender
 * collections, turf wars, legacy city events). Returns what to show on the
 * outcome card, and logs it to the feed.
 */
export function resolveEventChoice(state: GameState, event: GameEvent, index: number): ChoiceOutcome {
  const choice = event.choices?.[index];
  if (!choice) return { message: 'Nothing happened.', tone: 'info' };
  const before = snapshot(state);
  let message = '';
  let tone: FeedTone = 'info';
  let events: GameEvent[] | undefined;

  if (event.storyId) {
    const st = getStorylet(event.storyId);
    const kit = makeKit(state, st);
    const data = event.storyData || {};
    const live = st?.choices(state, kit, data)[index];
    if (!st || !live) {
      message = 'The moment passed.';
    } else {
      const r = live.run(state, kit);
      if (typeof r === 'string') message = r; else { message = r.text; tone = r.tone || 'info'; }
      if (kit.spawned.length) events = kit.spawned;
      // Every choice in a storyline closes its chapter; if one forgot, don't strand the story
      if (st.arc && kit.arc(st.arc).status !== 'done' && kit.arc(st.arc).chapter < (st.chapter ?? 1)) kit.chapter(choice.label);
    }
  } else if (choice.effect.startsWith('lender_')) {
    const r = resolveLenderChoice(state, choice.effect);
    message = r.message; tone = r.tone || 'info'; events = r.events;
  } else {
    const r = applyEventChoice(state, choice.effect, choice.params);
    message = r.message; events = r.events;
  }

  checkGameOver(state);
  state.highestCash = Math.max(state.highestCash, state.cash);
  const chips = diffChips(before, snapshot(state));
  tone = inferTone(chips, tone);
  const kind: FeedKind = event.kind || EVENT_KIND[event.type] || 'street';
  logFeed(state, `${stripIcon(event.title)}: ${choice.label} — ${message}`, kind, tone, chips);
  return { message, events, tone, chips };
}

/** The cautious option, used when the player skips a pile of events */
export function skipEvent(state: GameState, event: GameEvent): ChoiceOutcome | null {
  if (!event.choices || event.choices.length === 0) return null;
  let idx = event.defaultChoice ?? event.choices.length - 1;
  if (event.choices[idx]?.disabled) {
    // Can't afford the cautious option: take the mildest one that's left
    const order: (StoryTone | undefined)[] = ['safe', 'neutral', undefined, 'risky', 'bold'];
    const open = event.choices.map((c, i) => ({ c, i })).filter(x => !x.c.disabled);
    open.sort((a, b) => order.indexOf(a.c.tone) - order.indexOf(b.c.tone));
    idx = open[0]?.i ?? -1;
  }
  if (idx < 0) return null;
  // If the pick starts a fight anyway, it comes back in out.events for the UI to queue
  return resolveEventChoice(state, event, idx);
}

// ---- Scoring ----
export function calculateScore(state: GameState): number {
  const netWorth = getNetWorth(state);
  let score = Math.max(0, netWorth);
  if (state.debt <= 0) score += 5000;
  score += state.governmentStrikes > 0 ? 0 : 2000;
  score += state.health * 50;
  score += state.kills * 200;
  score += getOwnedProperties(state).length * 1000;
  // Manufacturing bonuses
  score += (state.stats?.totalCooks || 0) * 500;
  const maxLabLevel = Math.max(0, ...Object.values(state.labLevels || {}));
  score += maxLabLevel * 1000;
  // Empire bonuses
  for (const locId of Object.keys(state.territories || {})) score += (state.territories[locId].level ?? 1) * 10_000;
  if (state.kingpin) score += 1_000_000;
  if (state.mode === 'classic') score = Math.round(score * 1.5);
  return Math.round(score);
}

// ---- Save/Load ----
export function saveGame(state: GameState): boolean {
  try {
    const s = { ...state };
    // Store location as id for serialization
    s.locationId = s.location.id;
    localStorage.setItem('drugwarz_save', JSON.stringify(s));
    return true;
  } catch { return false; }
}

export function loadGame(): GameState | null {
  try {
    const data = localStorage.getItem('drugwarz_save');
    if (!data) return null;
    const state = JSON.parse(data) as GameState;
    state.location = LOCATIONS.find(l => l.id === (state.locationId || state.location?.id)) || LOCATIONS[0];
    if (!state.inventory) state.inventory = {};
    if (!state.properties) state.properties = {};
    if (!state.prices) state.prices = {};
    if (!state.eventsLog) state.eventsLog = [];
    for (const k of ['cash', 'bank', 'debt'] as const) if (state[k] == null) state[k] = 0;
    // Restore weapon object
    if (state.weapon?.id) state.weapon = WEAPONS.find(w => w.id === state.weapon.id) || WEAPONS[0];
    // Migration guards
    if (!state.costBasis) state.costBasis = {};
    if (!state.sessionHighLow) state.sessionHighLow = {};
    if (!state.purity) state.purity = {};
    if (!state.territories) state.territories = {};
    if (state.dealersKilled == null) state.dealersKilled = 0;
    if (state.heatReduceUses == null) state.heatReduceUses = 0;
    // Migrate fentanylHeat → heat, fentanylMoved → totalDrugsMoved
    const legacy = state as any;
    if (legacy.fentanylHeat != null && state.heat == null) {
      state.heat = legacy.fentanylHeat;
      delete legacy.fentanylHeat;
    }
    if (state.heat == null) state.heat = 0;
    if (legacy.fentanylMoved != null && state.totalDrugsMoved == null) {
      state.totalDrugsMoved = legacy.fentanylMoved;
      delete legacy.fentanylMoved;
    }
    if (state.totalDrugsMoved == null) state.totalDrugsMoved = 0;
    // Stats migration
    if (!state.stats) {
      state.stats = {
        netWorthHistory: [],
        totalRevenue: state.totalSells || 0,
        totalSpent: state.totalBuys || 0,
        drugsSold: 0,
        drugsBought: 0,
        biggestTrade: 0,
        citiesVisited: [],
        combatsWon: state.kills || 0,
        combatsLost: 0,
        combatsFled: 0,
        daysInCity: 0,
        wealthEventsTriggered: 0,
        strikeRecords: [],
      };
    }
    if (!state.stats.strikeRecords) state.stats.strikeRecords = [];
    if (!state.consignments) state.consignments = [];
    if (!state.cityDays) state.cityDays = {};
    if (state.loanGraceDays == null) state.loanGraceDays = 0;
    if (!state.priceTips) state.priceTips = {};
    // Ensure all NPC dealers have entries
    for (const d of NPC_DEALERS) {
      if (!state.dealers[d.id]) state.dealers[d.id] = { status: 'neutral', lastInteraction: 0 };
    }
    // Migrate ammo
    if (state.ammo == null) state.ammo = 0;
    // Migrate plugs -> teammates for old saves
    const legacy2 = state as any;
    if (legacy2.plugs && !state.teammates) {
      state.teammates = legacy2.plugs;
      delete legacy2.plugs;
    }
    if (!state.teammates) state.teammates = [];
    // Add location if missing on teammates
    for (const tm of state.teammates) {
      if (!tm.location) tm.location = state.location.id;
    }
    // Manufacturing migration guards
    if (!state.cookJobs) state.cookJobs = [];
    if (!state.precursorInventory) state.precursorInventory = {};
    if (!state.labLevels) state.labLevels = {};
    // v0.6: held-stock purity (was cookedPurity, cooked drugs only)
    if (!state.stockPurity) state.stockPurity = { ...(legacy2.cookedPurity || {}) };
    delete legacy2.cookedPurity;
    // v0.6: per-city price memory, milestones, territory levels
    if (!state.markets) state.markets = {};
    if (!state.markets[state.location.id]) {
      state.markets[state.location.id] = { day: state.day, level: { ...state.prices }, history: state.priceHistory || {} };
    }
    state.priceHistory = state.markets[state.location.id].history;
    if (!state.milestones) {
      const nw = getNetWorth(state);
      state.milestones = MILESTONES.filter(m => nw >= m.amount).map(m => m.amount);
    }
    for (const t of Object.values(state.territories)) {
      if (!t.level) t.level = 1;
      if (!t.since) t.since = state.day;
    }
    // JSON drops Infinity
    if (state.mode === 'endless') state.maxDays = Infinity;
    if (state.totalCooks == null) state.totalCooks = 0;
    if (!state.precursorPrices) state.precursorPrices = {};
    // v0.7: director, lenders, security, pace
    if (!state.pace) state.pace = 'street';
    if (!state.director) state.director = newDirector();
    if (!state.director.arcs) state.director.arcs = {};
    // v0.7 saves that shook hands with the Agency pick the story up from chapter 1
    if (state.director.flags?.agency && !state.director.arcs.agency) {
      state.director.arcs.agency = { chapter: 1, status: 'active', day: state.day, log: [{ day: state.day, chapter: 1, text: 'Shook hands with the Agency.' }], next: "A phone you don't own is going to ring." };
    }
    if (state.debt > 0 && !state.loan) {
      state.loan = { lenderId: 'vinnie', principal: state.loanPrincipal || state.debt, rate: state.currentInterestRate || LOAN_SHARK.interestRate, borrowedDay: state.day, dueDay: state.day + 5, strikes: 0, extensions: 0 };
    }
    if (state.debt <= 0) state.loan = null;
    if (!state.lenderHostility) state.lenderHostility = {};
    if (!state.lenderRep) state.lenderRep = {};
    if (state.security == null) state.security = 0;
    if (!state.pendingEvents) state.pendingEvents = [];
    if (state.feedSeen == null) state.feedSeen = state.eventsLog.length;
    if (state.stats) {
      if (state.stats.totalCooks == null) state.stats.totalCooks = 0;
      if (state.stats.cookedDrugsProduced == null) state.stats.cookedDrugsProduced = 0;
      if (state.stats.cookDisasters == null) state.stats.cookDisasters = 0;
    }
    return state;
  } catch { return null; }
}

export function deleteSave(): void {
  localStorage.removeItem('drugwarz_save');
}

export function getHighScores(): HighScoreEntry[] {
  try { return JSON.parse(localStorage.getItem('drugwarz_highscores') || '[]'); }
  catch { return []; }
}

export function addHighScore(name: string, score: number, mode: string, days: number): HighScoreEntry[] {
  const scores = getHighScores();
  scores.push({ name, score, mode, days, date: new Date().toISOString() });
  scores.sort((a, b) => b.score - a.score);
  const top = scores.slice(0, 10);
  localStorage.setItem('drugwarz_highscores', JSON.stringify(top));
  return top;
}

// ---- Purity System ----
export function generatePurity(location: Location): Record<string, number> {
  const purity: Record<string, number> = {};
  for (const drug of DRUGS) {
    const mod = location.priceModifiers?.[drug.id];
    let basePurity;
    if (mod && mod < 0.5) {
      // Source location — high purity
      basePurity = 70 + Math.floor(Math.random() * 31); // 70-100%
    } else if (mod && mod < 0.8) {
      basePurity = 55 + Math.floor(Math.random() * 31); // 55-85%
    } else {
      // Consumer market — lower purity
      basePurity = 40 + Math.floor(Math.random() * 31); // 40-70%
    }
    purity[drug.id] = basePurity;
  }
  return purity;
}

// ---- Cost Basis & Price Helpers ----
export function getAvgCost(state: GameState, drugId: string) {
  const cb = state.costBasis?.[drugId];
  if (!cb || cb.totalQty <= 0) return 0;
  return cb.totalCost / cb.totalQty;
}

export function getPriceChange(state: GameState, drugId: string) {
  const history = state.priceHistory?.[drugId];
  if (!history || history.length === 0) return { change: 0, pct: 0 };
  const prev = history[history.length - 1];
  const current = state.prices[drugId];
  const change = current - prev;
  const pct = prev > 0 ? (change / prev) * 100 : 0;
  return { change, pct };
}

export function getSessionHighLow(state: GameState, drugId: string) {
  const hl = state.sessionHighLow?.[drugId];
  if (!hl) return { high: state.prices[drugId], low: state.prices[drugId] };
  return hl;
}

// ---- Helpers ----
function getDrugName(drugId: string): string {
  return DRUGS.find(d => d.id === drugId)?.name || drugId;
}

export function getDrugById(id: string): Drug | undefined {
  return DRUGS.find(d => d.id === id);
}

const TEAMMATE_NAMES = ['Rico', 'Slim', 'Dex', 'Mookie', 'T-Bone', 'Ghost', 'Viper', 'Ace', 'Blaze', 'Shadow', 'Smoke', 'Dice', 'Razor', 'Jinx', 'Cypher', 'Duke', 'Rook', 'Flint', 'Cruz', 'Nova'];
function generateTeammateName(): string {
  return pick(TEAMMATE_NAMES);
}
