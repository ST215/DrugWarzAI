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
  INTERACTIVE_EVENTS,
  CITY_STAY_EVENTS,
  PRECURSORS,
  RECIPES,
  LAB_UPGRADES,
} from './data.ts';

import type { GameState, Drug, Location, Weapon, EncounterType, RandomEvent, GovernmentStrikeEvent, WealthEvent, CityItem, ActionResult, TravelResult, CombatActionResult, InteractResult, GameEvent, OwnedProperty, HighScoreEntry, CookJob } from './types.ts';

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

/** Scale heat with total drugs moved — bigger operations attract more federal attention */
function getDrugVolumeHeatMultiplier(totalDrugsMoved: number): number {
  if (totalDrugsMoved >= 700) return 1.50;
  if (totalDrugsMoved >= 300) return 1.30;
  if (totalDrugsMoved >= 100) return 1.15;
  return 1.0;
}

/** Heat from a transaction uses sqrt(qty) so bulk deals aren't linearly punishing */
function transactionHeat(qty: number, drugHeat: number, volMult: number): number {
  return Math.round(Math.ceil(Math.sqrt(qty)) * drugHeat * volMult);
}

function getFlavorMessage(category: string, key: string, ...args: unknown[]): string | null {
  const cat = (FLAVOR_MESSAGES as unknown as Record<string, Record<string, ((...a: any[]) => string)[]>>)[category];
  if (!cat) return null;
  const templates = cat[key] || cat._default;
  if (!templates || templates.length === 0) return null;
  return pick(templates)(...args);
}

// ---- State Factory ----
export function createGameState(mode: string = 'classic'): GameState {
  const config = GAME_CONFIG[mode];
  const startLocation = LOCATIONS.find(l => l.id === 'atlanta') || pick(LOCATIONS.filter(l => l.region === 'usa'));
  const prices = generatePrices(startLocation);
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
    priceHistory: {},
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
    cookedPurity: {},
    totalCooks: 0,
    precursorPrices: {},
  };
}

// ---- Price Generation ----
export function generatePrices(location: Location): Record<string, number> {
  const prices: Record<string, number> = {};
  for (const drug of DRUGS) {
    let base = rand(drug.minPrice, drug.maxPrice);
    const mod = location.priceModifiers?.[drug.id];
    if (mod) base = Math.round(base * mod);
    const variance = 1 + (Math.random() - 0.5) * drug.volatility;
    base = Math.round(base * variance);
    prices[drug.id] = clamp(base, Math.round(drug.minPrice * 0.1), Math.round(drug.maxPrice * 6));
  }
  return prices;
}

// ---- Inventory Helpers ----
export function getInventoryCount(state: GameState) {
  return Object.values(state.inventory).reduce((sum, qty) => sum + qty, 0);
}

export function getInventorySpace(state: GameState) {
  return state.inventorySize - getInventoryCount(state);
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
  // Territory discount
  const territory = state.territories?.[state.location.id];
  const territoryDiscount = territory ? territory.discount : 1;
  const totalCost = Math.round(price * quantity * territoryDiscount);
  const space = getInventorySpace(state);

  if (quantity > space) return { success: false, message: 'Not enough inventory space!' };
  if (totalCost > state.cash) return { success: false, message: 'Not enough cash!' };

  state.cash -= totalCost;
  state.inventory[drugId] = (state.inventory[drugId] || 0) + quantity;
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
  // Purity affects sell price: 0.7x at 0% purity → 1.3x at 100% purity
  // Cooked drugs use their cooked purity (overrides market purity)
  const purity = state.cookedPurity?.[drugId] || state.purity?.[drugId] || 50;
  const purityMultiplier = 0.7 + (purity / 100) * 0.6;
  const totalRevenue = Math.round(price * quantity * purityMultiplier);

  state.cash += totalRevenue;
  state.inventory[drugId] -= quantity;
  if (state.inventory[drugId] <= 0) {
    delete state.inventory[drugId];
    // Clear cooked purity when all stock is sold
    if (state.cookedPurity?.[drugId]) delete state.cookedPurity[drugId];
  }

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
export function payDebt(state: GameState, amount: number) {
  const payment = Math.min(amount, state.cash, state.debt);
  if (payment <= 0) return { success: false, message: 'Nothing to pay!' };
  state.cash -= payment;
  state.debt -= payment;
  // Grace period: 3 days after any payment before loan shark gets aggressive again
  state.loanGraceDays = 3;
  if (state.debt <= 0) {
    state.loansRepaid = (state.loansRepaid || 0) + 1;
    state.currentInterestRate = null;
    state.loanGraceDays = 0;
  }
  return {
    success: true,
    message: state.debt <= 0
      ? LOAN_SHARK.messages.paid
      : `Paid $${payment.toLocaleString()}. Remaining: $${state.debt.toLocaleString()}. 3-day grace period.`,
  };
}

// ---- Actions: Borrow Loan ----
export function getMaxLoan(state: GameState): number {
  const netWorth = getNetWorth(state);
  return Math.min(Math.max(5000, Math.round(netWorth * 0.5)), 1_000_000);
}

export function getLoanInterestRate(state: GameState, amount: number): number {
  const netWorth = Math.max(1, getNetWorth(state));
  // Interest scales with risk: 8% base + up to 15% more for high-risk ratios
  return Math.min(0.30, 0.08 + (amount / netWorth) * 0.15);
}

export function borrowLoan(state: GameState, amount: number) {
  if (state.debt > 0) return { success: false, message: 'Pay off your current debt first!' };
  if (amount < 5000) return { success: false, message: 'Minimum loan is $5,000.' };
  const maxLoan = getMaxLoan(state);
  if (amount > maxLoan) return { success: false, message: `Max loan is $${maxLoan.toLocaleString()} based on your net worth.` };

  const interestRate = getLoanInterestRate(state, amount);
  state.cash += amount;
  state.debt = amount;
  state.currentInterestRate = interestRate;
  return { success: true, message: `Borrowed $${amount.toLocaleString()} at ${Math.round(interestRate * 100)}% daily interest. Don't be late.` };
}

export function depositBank(state: GameState, amount: number) {
  const deposit = Math.min(amount, state.cash);
  if (deposit <= 0) return { success: false, message: 'No cash to deposit!' };
  const fee = Math.round(deposit * 0.2);
  const netDeposit = deposit - fee;
  state.cash -= deposit;
  state.bank += netDeposit;
  return { success: true, message: `Deposited $${netDeposit.toLocaleString()}. Your banker takes a $${fee.toLocaleString()} laundering fee (20%).` };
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

export function assignDrugsToTeammate(state: GameState, teammateId: string, drugId: string, qty: number) {
  const tm = state.teammates.find(p => p.id === teammateId);
  if (!tm) return { success: false, message: 'Teammate not found.' };
  if (tm.status !== 'idle') return { success: false, message: `This teammate is ${tm.status}.` };
  const owned = state.inventory[drugId] || 0;
  if (qty > owned) return { success: false, message: "You don't have that much product." };

  state.inventory[drugId] -= qty;
  if (state.inventory[drugId] <= 0) delete state.inventory[drugId];

  // Reduce cost basis when giving drugs to teammates
  const cb = state.costBasis?.[drugId];
  if (cb && cb.totalQty > 0) {
    const avgCost = cb.totalCost / cb.totalQty;
    cb.totalCost -= avgCost * qty;
    cb.totalQty -= qty;
    if (cb.totalQty <= 0) delete state.costBasis[drugId];
  }

  tm.drugId = drugId;
  tm.drugQty = qty;
  tm.earnings = 0;
  tm.daysActive = 0;

  // If player is in different city than teammate, goods need transit
  const transitDays = getTransitDays(state.location.id, tm.location);
  if (transitDays > 0) {
    tm.status = 'idle'; // stays idle until goods arrive
    tm.transitDays = transitDays;
    tm.transitFrom = state.location.id;
    const drugName = getDrugName(drugId);
    return { success: true, message: `Shipping ${qty} ${drugName} to ${tm.name}. Transit: ${transitDays} day${transitDays > 1 ? 's' : ''}.` };
  }

  tm.status = 'working';
  const drugName = getDrugName(drugId);
  return { success: true, message: `Gave ${qty} ${drugName} to ${tm.name}. They're on the streets.` };
}

// ---- Auto-Assign: distribute inventory evenly among idle teammates ----
export function autoAssignTeammates(state: GameState) {
  const idleTeammates = state.teammates.filter(p => p.status === 'idle');
  if (idleTeammates.length === 0) return { success: false, message: 'No idle teammates.' };

  const drugIds = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
  if (drugIds.length === 0) return { success: false, message: 'No drugs in inventory to assign.' };

  let assigned = 0;
  // Sort drugs by value (highest first) so best product goes out
  const sortedDrugs = drugIds.sort((a, b) => {
    const da = DRUGS.find(d => d.id === a);
    const db = DRUGS.find(d => d.id === b);
    return ((db?.maxPrice || 0) - (da?.maxPrice || 0));
  });

  for (const tm of idleTeammates) {
    // Find next drug with remaining inventory
    const drugId = sortedDrugs.find(id => (state.inventory[id] || 0) > 0);
    if (!drugId) break;

    const qty = state.inventory[drugId];
    // Give equal share (or all if last teammate)
    const remainingTeammates = idleTeammates.length - assigned;
    const share = Math.max(1, Math.floor(qty / remainingTeammates));
    const give = Math.min(share, state.inventory[drugId]);

    state.inventory[drugId] -= give;
    if (state.inventory[drugId] <= 0) delete state.inventory[drugId];

    tm.drugId = drugId;
    tm.drugQty = give;
    tm.earnings = 0;
    tm.daysActive = 0;
    tm.status = 'working';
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
    state.health -= damage;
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

    state.eventsLog.push({ day: state.day, event: `Cook disaster: ${recipe.name}` });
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
  if (added > 0) {
    state.inventory[recipe.outputDrug] = (state.inventory[recipe.outputDrug] || 0) + added;
    // Set cooked purity (overrides market purity for sells)
    if (!state.cookedPurity) state.cookedPurity = {};
    state.cookedPurity[recipe.outputDrug] = finalPurity;
  }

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
  state.eventsLog.push({ day: state.day, event: `Cooked ${recipe.name}: ${added} ${drugName}` });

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

    // Check if busted
    if (Math.random() < tmType.bustChance) {
      tm.status = 'busted';
      tm.drugQty = 0;
      messages.push({ type: 'teammate', title: '🚔 TEAMMATE BUSTED', message: `${tm.name} got arrested! Product lost.` });
      continue;
    }

    // Check loyalty / flee
    const loyaltyCheck = tmType.loyalty - (tm.daysActive * 0.01);
    if (Math.random() > loyaltyCheck && tm.earnings > 500) {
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

    // Pay daily
    if (state.cash >= tmType.dailyPay) {
      state.cash -= tmType.dailyPay;
    }
  }

  // Clean up busted teammates immediately; fled teammates only if hunt expired
  state.teammates = state.teammates.filter(p => {
    if (p.status === 'busted') return false;
    if (p.status === 'fled' && !p.huntAvailable) return false;
    return true;
  });

  return messages;
}

// ---- NPC Dealer Interactions ----
export function interactDealer(state: GameState, dealerId: string, action: string) {
  const dealerData = NPC_DEALERS.find(d => d.id === dealerId);
  if (!dealerData) return { success: false, message: 'Unknown dealer.' };
  const rel = state.dealers[dealerId];
  if (!rel) return { success: false, message: 'Unknown dealer.' };

  if (action === 'approach') {
    const dialogue = dealerData.dialogues[rel.status] || dealerData.dialogues.neutral;
    return { success: true, message: dialogue, status: rel.status };
  }
  if (action === 'confront') {
    // Start confrontation — triggers combat with dealer
    rel.status = 'hostile';
    state.combat = {
      encounter: {
        id: `dealer_${dealerId}`,
        name: `${dealerData.name}'s Crew`,
        emoji: dealerData.emoji,
        enemyHP: 80 + (dealerData.tributeCost / 100),
        enemyDamage: 25,
        enemyAccuracy: 0.6,
        lootCash: { min: dealerData.tributeCost, max: dealerData.tributeCost * 3 },
        fleeChance: 0.3,
        bribeCost: 0,
        description: `${dealerData.name} sends their crew after you!`,
      },
      enemyHP: 80 + (dealerData.tributeCost / 100),
      enemyMaxHP: 80 + (dealerData.tributeCost / 100),
      playerTurn: true,
      log: [`${dealerData.name} sends their crew after you!`],
      resolved: false,
      result: null,
    };
    return { success: true, message: `You confronted ${dealerData.name}! Their crew attacks!`, combat: true };
  }
  return { success: false, message: 'Unknown action.' };
}

export function payTribute(state: GameState, dealerId: string, amount?: number) {
  const dealerData = NPC_DEALERS.find(d => d.id === dealerId);
  if (!dealerData) return { success: false, message: 'Unknown dealer.' };
  const rel = state.dealers[dealerId];
  const cost = amount || dealerData.tributeCost;
  if (cost > state.cash) return { success: false, message: 'Not enough cash for tribute.' };

  state.cash -= cost;
  rel.status = 'allied';
  rel.lastInteraction = state.day;
  return { success: true, message: `Paid ${money(cost)} tribute to ${dealerData.name}. You're now allied.` };
}

export function bulkDeal(state: GameState, dealerId: string, drugId: string, qty: number, action: string) {
  const dealerData = NPC_DEALERS.find(d => d.id === dealerId);
  if (!dealerData) return { success: false, message: 'Unknown dealer.' };
  const rel = state.dealers[dealerId];
  if (rel.status !== 'allied') return { success: false, message: 'You need to be allied to make bulk deals.' };

  const drug = DRUGS.find(d => d.id === drugId);
  if (!drug) return { success: false, message: 'Unknown drug.' };

  const basePrice = state.prices[drugId];
  const discountedPrice = Math.round(basePrice * dealerData.bulkDiscount);

  if (action === 'buy') {
    const totalCost = discountedPrice * qty;
    const space = getInventorySpace(state);
    if (qty > space) return { success: false, message: 'Not enough inventory space!' };
    if (totalCost > state.cash) return { success: false, message: 'Not enough cash!' };
    state.cash -= totalCost;
    state.inventory[drugId] = (state.inventory[drugId] || 0) + qty;
    state.totalBuys += totalCost;
    // Cost basis tracking for bulk buys
    if (!state.costBasis[drugId]) state.costBasis[drugId] = { totalCost: 0, totalQty: 0 };
    state.costBasis[drugId].totalCost += totalCost;
    state.costBasis[drugId].totalQty += qty;
    // Bulk trades use same sqrt(qty) heat scaling
    state.totalDrugsMoved += qty;
    const buyVolMult = getDrugVolumeHeatMultiplier(state.totalDrugsMoved);
    state.heat = clamp(state.heat + transactionHeat(qty, drug.heat, buyVolMult), 0, 100);
    return { success: true, message: `Bulk bought ${qty} ${drug.name} from ${dealerData.name} at ${money(discountedPrice)} each (${Math.round((1 - dealerData.bulkDiscount) * 100)}% off!)` };
  }
  if (action === 'sell') {
    const owned = state.inventory[drugId] || 0;
    if (qty > owned) return { success: false, message: "You don't have that much!" };
    const purity = state.cookedPurity?.[drugId] || state.purity?.[drugId] || 50;
    const purityMultiplier = 0.7 + (purity / 100) * 0.6;
    const totalRevenue = Math.round(discountedPrice * qty * purityMultiplier);
    state.cash += totalRevenue;
    state.inventory[drugId] -= qty;
    if (state.inventory[drugId] <= 0) {
      delete state.inventory[drugId];
      if (state.cookedPurity?.[drugId]) delete state.cookedPurity[drugId];
    }
    // Reduce cost basis for bulk sells
    const cb = state.costBasis?.[drugId];
    if (cb && cb.totalQty > 0) {
      const avgCost = cb.totalCost / cb.totalQty;
      cb.totalCost -= avgCost * qty;
      cb.totalQty -= qty;
      if (cb.totalQty <= 0) delete state.costBasis[drugId];
    }
    state.totalSells += totalRevenue;
    return { success: true, message: `Bulk sold ${qty} ${drug.name} to ${dealerData.name} for ${money(totalRevenue)}` };
  }
  return { success: false, message: 'Unknown action.' };
}

// ---- Consignment / Fronting ----
export function requestConsignment(state: GameState, dealerId: string, qty: number) {
  const dealerData = NPC_DEALERS.find(d => d.id === dealerId);
  if (!dealerData) return { success: false, message: 'Unknown dealer.' };
  const rel = state.dealers[dealerId];
  if (!rel || rel.status !== 'allied') return { success: false, message: 'Only allied dealers will front you product.' };

  // One active deal per dealer
  if (state.consignments.some(c => c.dealerId === dealerId)) {
    return { success: false, message: `You already have an active deal with ${dealerData.name}. Pay it off first.` };
  }

  const drug = DRUGS.find(d => d.id === dealerData.specialDrug);
  if (!drug) return { success: false, message: 'Unknown drug.' };

  // Max qty based on tribute cost (dealer fronts up to 2x their tribute value in product)
  const unitPrice = state.prices[dealerData.specialDrug] || drug.minPrice;
  const maxQty = Math.max(5, Math.floor((dealerData.tributeCost * 2) / unitPrice));
  if (qty > maxQty) return { success: false, message: `${dealerData.name} will only front up to ${maxQty} units.` };
  if (qty < 1) return { success: false, message: 'Invalid quantity.' };

  const space = getInventorySpace(state);
  if (qty > space) return { success: false, message: 'Not enough inventory space!' };

  const originalValue = unitPrice * qty;
  const dealerCut = Math.round(originalValue * 1.3); // 30% commission
  const dueDay = state.day + 5;

  state.consignments.push({ dealerId, drugId: dealerData.specialDrug, qty, originalValue, dealerCut, dueDay });
  state.inventory[dealerData.specialDrug] = (state.inventory[dealerData.specialDrug] || 0) + qty;

  return { success: true, message: `${dealerData.name} fronted you ${qty} ${drug.name}. Pay ${money(dealerCut)} by day ${dueDay}.` };
}

export function repayConsignment(state: GameState, dealerId: string) {
  const idx = state.consignments.findIndex(c => c.dealerId === dealerId);
  if (idx === -1) return { success: false, message: 'No active consignment with this dealer.' };

  const deal = state.consignments[idx];
  if (state.cash < deal.dealerCut) return { success: false, message: `Need ${money(deal.dealerCut)} cash. You have ${money(state.cash)}.` };

  state.cash -= deal.dealerCut;
  state.consignments.splice(idx, 1);

  const dealerData = NPC_DEALERS.find(d => d.id === dealerId);
  return { success: true, message: `Paid ${money(deal.dealerCut)} to ${dealerData?.name || 'dealer'}. Consignment cleared.` };
}

function money(n: number): string { return '$' + Math.round(n).toLocaleString(); }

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

  // Stats tracking
  if (state.stats) {
    state.stats.netWorthHistory.push({ day: state.day, value: getNetWorth(state) });
    if (state.stats.netWorthHistory.length > 200) state.stats.netWorthHistory.shift();
    if (!state.stats.citiesVisited.includes(newLocation.id)) {
      state.stats.citiesVisited.push(newLocation.id);
    }
  }

  // Price history
  for (const drug of DRUGS) {
    if (!state.priceHistory[drug.id]) state.priceHistory[drug.id] = [];
    state.priceHistory[drug.id].push(state.prices[drug.id]);
    if (state.priceHistory[drug.id].length > 30) state.priceHistory[drug.id].shift();
  }

  // New prices and purity — honor stored tips if available (intel from informants)
  const tip = state.priceTips?.[newLocation.id];
  if (tip && (state.day - tip.day) <= 3) {
    state.prices = tip.prices;
    delete state.priceTips[newLocation.id];
  } else {
    state.prices = generatePrices(newLocation);
    delete state.priceTips?.[newLocation.id]; // expired tip
  }
  state.purity = generatePurity(newLocation);

  // Update session high/low
  for (const drug of DRUGS) {
    const price = state.prices[drug.id];
    if (!state.sessionHighLow[drug.id]) {
      state.sessionHighLow[drug.id] = { high: price, low: price };
    } else {
      state.sessionHighLow[drug.id].high = Math.max(state.sessionHighLow[drug.id].high, price);
      state.sessionHighLow[drug.id].low = Math.min(state.sessionHighLow[drug.id].low, price);
    }
  }

  // Debt interest
  if (state.debt > 0) {
    state.debt = Math.round(state.debt * (1 + (state.currentInterestRate || LOAN_SHARK.interestRate)));
  }

  // Bank interest (1.5% daily, compounding)
  if (state.bank > 0) {
    state.bank = Math.round(state.bank * 1.015);
  }

  // Property income
  const dailyIncome = getDailyPropertyIncome(state);
  if (dailyIncome > 0) {
    state.cash += dailyIncome;
    state.totalPropertyIncome += dailyIncome;
  }

  // Heat decay (-7 per day)
  state.heat = clamp(state.heat - 7, 0, 100);

  // Natural health regen (+3 HP per day, only if alive)
  if (state.health > 0 && state.health < state.maxHealth) {
    state.health = clamp(state.health + 3, 0, state.maxHealth);
  }

  // Heat from traveling with large inventory (>50% capacity = +1 heat)
  const totalInventory = Object.values(state.inventory).reduce((s, q) => s + q, 0);
  if (totalInventory > state.inventorySize * 0.5) {
    state.heat = clamp(state.heat + 1, 0, 100);
  }

  // Properties attract heat — only the largest holdings
  const propValue = getPropertyValue(state);
  if (propValue >= 500000) {
    state.heat = clamp(state.heat + 2, 0, 100);
  }

  // Process teammates
  const teammateEvents = processTeammates(state);

  // Process cook jobs
  const cookEvents = processCookJobs(state);

  // Generate precursor prices for new location
  state.precursorPrices = generatePrecursorPrices(newLocation);

  // Process random events
  const events = [...teammateEvents, ...cookEvents, ...processEvents(state)];

  // Consignment transport risk — carrying fronted product while traveling at high heat
  if (state.consignments && state.consignments.length > 0 && state.heat >= 40) {
    const interceptChance = (state.heat / 100) * 0.15; // up to 15% at max heat
    if (Math.random() < interceptChance) {
      // Lose some consignment drugs from inventory (intercepted in transit)
      const deal = state.consignments[0]; // first active consignment
      const heldQty = state.inventory[deal.drugId] || 0;
      if (heldQty > 0) {
        const seized = Math.max(1, Math.ceil(heldQty * 0.3));
        state.inventory[deal.drugId] -= seized;
        if (state.inventory[deal.drugId] <= 0) delete state.inventory[deal.drugId];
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

  // Check combat encounter
  const combatEvent = checkCombatEncounter(state);
  if (combatEvent) {
    events.push(combatEvent);
  }

  // Game over checks
  if (state.mode === 'classic' && state.day > state.maxDays) {
    state.gameOver = true;
    state.gameOverReason = "Time's up! 30 days are over.";
    state.score = calculateScore(state);
  }
  if (state.health <= 0) {
    state.gameOver = true;
    state.gameOverReason = 'You died on the streets.';
    state.score = calculateScore(state);
  }

  state.highestCash = Math.max(state.highestCash, state.cash);
  const flavorMessage = getFlavorMessage('travel', newLocation.id, newLocation.name);
  return { success: true, events, flavorMessage };
}

// ---- Stay the Night (same city, advance day) ----
export function stayNight(state: GameState) {
  state.day += 1;

  // Track consecutive days in this city
  if (!state.cityDays) state.cityDays = {};
  state.cityDays[state.location.id] = (state.cityDays[state.location.id] || 0) + 1;

  // Stats tracking
  if (state.stats) {
    state.stats.daysInCity = (state.stats.daysInCity || 0) + 1;
    state.stats.netWorthHistory.push({ day: state.day, value: getNetWorth(state) });
    if (state.stats.netWorthHistory.length > 200) state.stats.netWorthHistory.shift();
  }

  // Price history
  for (const drug of DRUGS) {
    if (!state.priceHistory[drug.id]) state.priceHistory[drug.id] = [];
    state.priceHistory[drug.id].push(state.prices[drug.id]);
    if (state.priceHistory[drug.id].length > 30) state.priceHistory[drug.id].shift();
  }

  // Regenerate prices and purity (same location, new day)
  state.prices = generatePrices(state.location);
  state.purity = generatePurity(state.location);

  // Update session high/low
  for (const drug of DRUGS) {
    const price = state.prices[drug.id];
    if (!state.sessionHighLow[drug.id]) {
      state.sessionHighLow[drug.id] = { high: price, low: price };
    } else {
      state.sessionHighLow[drug.id].high = Math.max(state.sessionHighLow[drug.id].high, price);
      state.sessionHighLow[drug.id].low = Math.min(state.sessionHighLow[drug.id].low, price);
    }
  }

  // Debt interest
  if (state.debt > 0) {
    state.debt = Math.round(state.debt * (1 + (state.currentInterestRate || LOAN_SHARK.interestRate)));
  }

  // Bank interest (1.5% daily, compounding)
  if (state.bank > 0) {
    state.bank = Math.round(state.bank * 1.015);
  }

  // Property income
  const dailyIncome = getDailyPropertyIncome(state);
  if (dailyIncome > 0) {
    state.cash += dailyIncome;
    state.totalPropertyIncome += dailyIncome;
  }

  // Heat decay (-7 per day)
  state.heat = clamp(state.heat - 7, 0, 100);

  // Natural health regen (+3 HP per day, only if alive)
  if (state.health > 0 && state.health < state.maxHealth) {
    state.health = clamp(state.health + 3, 0, state.maxHealth);
  }

  // Process teammates
  const teammateEvents = processTeammates(state);

  // Process cook jobs
  const cookEvents = processCookJobs(state);

  // Regenerate precursor prices
  state.precursorPrices = generatePrecursorPrices(state.location);

  // Random events (but no combat when staying put — you're laying low)
  const events = [...teammateEvents, ...cookEvents, ...processEvents(state)];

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
          // Auto-apply non-choice city events
          const result = applyEventChoice(state, ce.effect);
          cityEvent.details = [result.message];
        }
        events.push(cityEvent);
      }
    }
  }

  // Game over checks
  if (state.mode === 'classic' && state.day > state.maxDays) {
    state.gameOver = true;
    state.gameOverReason = "Time's up! 30 days are over.";
    state.score = calculateScore(state);
  }
  if (state.health <= 0) {
    state.gameOver = true;
    state.gameOverReason = 'You died on the streets.';
    state.score = calculateScore(state);
  }

  state.highestCash = Math.max(state.highestCash, state.cash);
  const flavorMessage = pick(FLAVOR_MESSAGES.stayNight)(state.location.name);
  return { success: true, events, flavorMessage };
}

// ---- Combat ----
function checkCombatEncounter(state: GameState): GameEvent | null {
  const loc = state.location;
  // Base 1.5% per danger level, scaled by heat (low heat = fewer encounters)
  const heatFactor = Math.max(0.2, state.heat / 100);
  const encounterChance = loc.dangerLevel * 0.015 * heatFactor;

  if (Math.random() > encounterChance) return null;

  const netWorth = getNetWorth(state);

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

  if (candidates.length === 0) candidates = ENCOUNTER_TYPES.filter(e => !e.region && (!e.minHeat || state.heat >= e.minHeat));

  // Weight toward highest eligible tier — top tier gets 3x weight, second tier gets 2x
  const maxTier = Math.max(...candidates.map(e => e.tier ?? 1));
  const weighted: EncounterType[] = [];
  for (const c of candidates) {
    const tier = c.tier ?? 1;
    const weight = tier === maxTier ? 3 : tier === maxTier - 1 ? 2 : 1;
    for (let i = 0; i < weight; i++) weighted.push(c);
  }

  const encounter = pick(weighted);

  // Create combat state
  state.combat = {
    encounter: encounter,
    enemyHP: encounter.enemyHP,
    enemyMaxHP: encounter.enemyHP,
    playerTurn: true,
    log: [encounter.description],
    resolved: false,
    result: null,
  };

  return {
    type: 'combat',
    title: `${encounter.emoji} ${encounter.name}`,
    message: encounter.description,
    encounter,
  };
}

export function combatAction(state: GameState, action: string) {
  if (!state.combat || state.combat.resolved) return null;

  const combat = state.combat;
  const enc = combat.encounter;
  const weapon = state.weapon;
  const log = [];

  switch (action) {
    case 'fight': {
      // Ammo check: if weapon uses ammo and out of ammo, fall back to fists
      const hasAmmo = !weapon.ammoCapacity || state.ammo > 0;
      const effectiveWeapon = hasAmmo ? weapon : WEAPONS[0]; // fists fallback
      if (weapon.ammoCapacity && state.ammo > 0) {
        state.ammo--;
      }

      // Player attacks
      if (Math.random() < effectiveWeapon.accuracy) {
        const dmg = effectiveWeapon.damage + rand(-5, 5);
        combat.enemyHP -= dmg;
        log.push(`You hit with ${effectiveWeapon.name} for ${dmg} damage!${!hasAmmo ? ' (out of ammo!)' : ''}`);
      } else {
        log.push(`You missed with ${effectiveWeapon.name}!${!hasAmmo ? ' (out of ammo!)' : ''}`);
      }

      // Check enemy dead
      if (combat.enemyHP <= 0) {
        combat.resolved = true;
        combat.result = 'win';
        const loot = rand(enc.lootCash.min, enc.lootCash.max);
        state.cash += loot;
        state.kills++;
        log.push(`Enemy down! Looted $${loot.toLocaleString()}.`);
        combat.log.push(...log);
        const encounter = combat.encounter;
        state.combat = null;
        return { result: 'win', log, encounter };
      }

      // Enemy attacks
      if (Math.random() < enc.enemyAccuracy) {
        let dmg = enc.enemyDamage + rand(-3, 3);
        // Armor absorbs first
        if (state.armor > 0) {
          const absorbed = Math.min(dmg, state.armor);
          state.armor -= absorbed;
          dmg -= absorbed;
          if (absorbed > 0) log.push(`Armor absorbed ${absorbed} damage.`);
        }
        state.health = clamp(state.health - dmg, 0, state.maxHealth);
        log.push(`Enemy hits you for ${dmg} damage! (HP: ${state.health})`);
      } else {
        log.push('Enemy missed!');
      }

      if (state.health <= 0) {
        combat.resolved = true;
        combat.result = 'dead';
        log.push('You are dead.');
        state.gameOver = true;
        state.gameOverReason = `Killed by ${enc.name}.`;
        state.score = calculateScore(state);
      }

      combat.log.push(...log);
      return { result: 'continue', log };
    }

    case 'run': {
      if (Math.random() < enc.fleeChance) {
        combat.resolved = true;
        combat.result = 'fled';
        log.push("You got away!");
        combat.log.push(...log);
        state.combat = null;
        return { result: 'fled', log };
      } else {
        log.push("Couldn't escape!");
        // Enemy gets a free hit
        if (Math.random() < enc.enemyAccuracy) {
          let dmg = enc.enemyDamage + rand(-3, 3);
          if (state.armor > 0) {
            const absorbed = Math.min(dmg, state.armor);
            state.armor -= absorbed;
            dmg -= absorbed;
          }
          state.health = clamp(state.health - dmg, 0, state.maxHealth);
          log.push(`Enemy hits you for ${dmg} while fleeing! (HP: ${state.health})`);
        }
        if (state.health <= 0) {
          combat.resolved = true;
          combat.result = 'dead';
          state.gameOver = true;
          state.gameOverReason = `Killed trying to run from ${enc.name}.`;
          state.score = calculateScore(state);
        }
        combat.log.push(...log);
        return { result: 'continue', log };
      }
    }

    case 'bribe': {
      if (enc.bribeCost <= 0) {
        log.push("They can't be bribed!");
        combat.log.push(...log);
        return { result: 'continue', log };
      }
      let cost = Math.round(state.cash * enc.bribeCost);
      if (state.hasBribeKit) cost = Math.round(cost * 0.5);
      if (cost > state.cash) {
        log.push("You don't have enough cash to bribe!");
        combat.log.push(...log);
        return { result: 'continue', log };
      }
      state.cash -= cost;
      combat.resolved = true;
      combat.result = 'bribed';
      log.push(`Paid $${cost.toLocaleString()} bribe. They let you go.`);
      combat.log.push(...log);
      state.combat = null;
      return { result: 'bribed', log };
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
  if (state.heat >= strikeThreshold && Math.random() < (state.heat / 100) * strikeProbMult) {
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
      // Alliance broken — dealer goes hostile
      if (state.dealers[deal.dealerId]) {
        state.dealers[deal.dealerId].status = 'hostile';
      }
      // Remove territory
      if (dealerData) {
        delete state.territories[dealerData.location];
      }
      state.heat = clamp(state.heat + 15, 0, 100);
      state.consignments.splice(i, 1);
      triggered.push({
        type: 'consignment_default',
        title: `${dealerData?.emoji || '💀'} ${dealerName} — BETRAYED`,
        message: `You burned ${dealerName} on a consignment deal. Alliance broken. Territory lost. +15 heat.`,
      });
    }
  }

  // Loan shark — respects grace period after payments
  if (state.loanGraceDays > 0) {
    state.loanGraceDays--;
  } else if (state.debt > LOAN_SHARK.violenceThreshold) {
    const damage = rand(10, 25);
    state.health -= damage;
    triggered.push({ type: 'loan_shark', title: '🦈 LOAN SHARK', message: `${LOAN_SHARK.messages.violent} (-${damage} HP)` });
  } else if (state.debt > LOAN_SHARK.warningThreshold) {
    triggered.push({ type: 'loan_shark', title: '🦈 LOAN SHARK', message: LOAN_SHARK.messages.warning });
  }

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

  // Interactive events (one per day max, only if no random event fired)
  if (!hadRandomEvent) {
    for (const ie of INTERACTIVE_EVENTS) {
      if (ie.minHeat && state.heat < ie.minHeat) continue;
      if (Math.random() < ie.probability) {
        triggered.push({
          type: 'interactive',
          title: ie.title,
          message: ie.message,
          choices: ie.choices.map(c => ({ label: c.label, effect: c.effect })),
        });
        hadRandomEvent = true;
        break;
      }
    }
  }

  // Wealth events ("Mo Money Mo Problems") — one per day max, after random events
  // Probability scales with net worth: base 12% + linear increase, capped at 40%
  if (!hadRandomEvent) {
    const netWorth = getNetWorth(state);
    if (netWorth >= 50000) {
      const eligible = WEALTH_EVENTS.filter(e => netWorth >= e.minNetWorth);
      const prob = Math.min(0.40, 0.12 + (netWorth / 10_000_000) * 0.28);
      if (eligible.length > 0 && Math.random() < prob) {
        const wealthEvent = pick(eligible);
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
  state.health = clamp(state.health - strike.healthLoss, 0, 100);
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

  state.eventsLog.push({ day: state.day, event: strike.title, cashLost, healthLost: strike.healthLoss } as any);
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
      const tipPrices = generatePrices(tipLoc);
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
      state.inventory[freeDrug.id] = (state.inventory[freeDrug.id] || 0) + qty;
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

  state.eventsLog.push({ day: state.day, event: result.title });
  return result;
}

// ---- Wealth Event Application ----
export function applyWealthEvent(state: GameState, event: WealthEvent, netWorth?: number) {
  const result: { type: string; title: string; message: string; details: string[] } = { type: 'wealth_event', title: event.title, message: event.message, details: [] };

  // Scale drain amounts with net worth tiers
  const nw = netWorth ?? getNetWorth(state);
  const drainScale = nw >= 10_000_000 ? 3 : nw >= 1_000_000 ? 2 : nw >= 100_000 ? 1.5 : 1;

  switch (event.effect) {
    case 'cash_drain': {
      let drain = Math.round(state.cash * event.drainPct! * drainScale);
      if (event.minDrain) drain = Math.max(drain, Math.min(event.minDrain, state.cash));
      state.cash = Math.max(0, state.cash - drain);
      result.details.push(`Lost $${drain.toLocaleString()} cash.`);
      break;
    }
    case 'bank_drain': {
      const drain = Math.round(state.bank * event.drainPct! * drainScale);
      state.bank = Math.max(0, state.bank - drain);
      result.details.push(`$${drain.toLocaleString()} frozen from bank account.`);
      break;
    }
    case 'inventory_loss': {
      const drugIds = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
      if (drugIds.length === 0) return null;
      let totalLost = 0;
      const scaledLossPct = Math.min(event.lossPct! * drainScale, 0.8);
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
      state.health = clamp(state.health - event.healthLoss!, 0, state.maxHealth);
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
          lostCount++;
        }
      }
      // Lose all territories
      const lostTerritories = Object.keys(state.territories).length;
      state.territories = {};
      if (lostCount === 0 && lostTerritories === 0) return null;
      result.details.push(`Lost ${lostCount} alliance${lostCount !== 1 ? 's' : ''} and ${lostTerritories} territor${lostTerritories !== 1 ? 'ies' : 'y'}.`);
      break;
    }
    default:
      return null;
  }

  state.eventsLog.push({ day: state.day, event: result.title });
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
        state.inventory[drug.id] = (state.inventory[drug.id] || 0) + actual;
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
        const dealer = NPC_DEALERS.find(d => d.id === lostId);
        delete state.territories[dealer?.location || ''];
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
      if (actual > 0) state.inventory[drug.id] = (state.inventory[drug.id] || 0) + actual;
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
          const locPrices = generatePrices(loc);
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
        if (state.dealers[id].status === 'allied') state.dealers[id].status = 'neutral';
      }
      state.territories = {};
      return { message: 'You took the deal. New identity, zero heat. But you lost half your cash and all alliances.' };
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
      if (actual > 0) state.inventory[drug.id] = (state.inventory[drug.id] || 0) + actual;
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
      if (actual > 0) state.inventory[drug.id] = (state.inventory[drug.id] || 0) + actual;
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
      if (actual > 0) state.inventory['heroin'] = (state.inventory['heroin'] || 0) + actual;
      return { message: actual > 0 ? `The locals led you to a poppy field. Got ${actual} heroin for free!` : 'Found poppies but had no room.' };
    }
    default:
      return { message: 'Nothing happened.' };
  }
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
    if (!state.cookedPurity) state.cookedPurity = {};
    if (state.totalCooks == null) state.totalCooks = 0;
    if (!state.precursorPrices) state.precursorPrices = {};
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
