// ============================================
// DRUG WARZ - Game Engine
// ============================================

import {
  DRUGS,
  LOCATIONS,
  RANDOM_EVENTS,
  GOVERNMENT_STRIKE_EVENTS,
  ENCOUNTER_TYPES,
  WEAPONS,
  PROPERTIES,
  PLUG_TYPES,
  NPC_DEALERS,
  LOAN_SHARK,
  GAME_CONFIG,
  FLAVOR_MESSAGES,
  WEALTH_EVENTS,
} from './data.ts';

import type { GameState, Drug, Location, Weapon, EncounterType, RandomEvent, GovernmentStrikeEvent, WealthEvent, CityItem, ActionResult, TravelResult, CombatActionResult, InteractResult, GameEvent, OwnedProperty, HighScoreEntry } from './types.ts';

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
    weapon: WEAPONS[0], // fists
    ammo: 0, // fists don't need ammo
    // Properties owned: { locationId: [propertyId, ...] }
    properties: {},
    totalPropertyIncome: 0,
    // Plugs
    plugs: [], // { type, drugId, drugQty, daysLeft, earnings, status }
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
      netWorthHistory: [],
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
    },
    territories: {},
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
    prices[drug.id] = clamp(base, Math.round(drug.minPrice * 0.1), Math.round(drug.maxPrice * 4));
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
  return state.cash + state.bank + getInventoryValue(state) - state.debt;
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

  // Universal heat: all drugs generate heat based on their category
  const drug = DRUGS.find(d => d.id === drugId);
  if (drug) {
    state.totalDrugsMoved += quantity;
    state.heat = clamp(state.heat + quantity * drug.heat, 0, 100);
  }

  const drugName = getDrugName(drugId);
  const flavorMessage = getFlavorMessage('buy', drugId, quantity, totalCost, state.location.name, drugName);
  return { success: true, message: `Bought ${quantity} ${drugName} for $${totalCost.toLocaleString()}`, flavorMessage };
}

export function sellDrug(state: GameState, drugId: string, quantity: number) {
  const owned = state.inventory[drugId] || 0;
  if (quantity > owned) return { success: false, message: "You don't have that much!" };

  const price = state.prices[drugId];
  // Purity affects sell price: 0.7x at 0% purity → 1.3x at 100% purity
  const purity = state.purity?.[drugId] || 50;
  const purityMultiplier = 0.7 + (purity / 100) * 0.6;
  const totalRevenue = Math.round(price * quantity * purityMultiplier);

  state.cash += totalRevenue;
  state.inventory[drugId] -= quantity;
  if (state.inventory[drugId] <= 0) delete state.inventory[drugId];

  // Reduce cost basis proportionally
  const cb = state.costBasis?.[drugId];
  if (cb && cb.totalQty > 0) {
    const avgCost = cb.totalCost / cb.totalQty;
    cb.totalCost -= avgCost * quantity;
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

  // Universal heat: selling generates 1.25x the drug's base heat
  const drug = DRUGS.find(d => d.id === drugId);
  if (drug) {
    state.totalDrugsMoved += quantity;
    state.heat = clamp(state.heat + Math.round(quantity * drug.heat * 1.25), 0, 100);
  }

  state.highestCash = Math.max(state.highestCash, state.cash);
  const drugName = getDrugName(drugId);
  const flavorMessage = getFlavorMessage('sell', drugId, quantity, totalRevenue, state.location.name, drugName);
  return { success: true, message: `Sold ${quantity} ${drugName} for $${totalRevenue.toLocaleString()}`, flavorMessage };
}

// ---- Actions: Finance ----
export function payDebt(state: GameState, amount: number) {
  const payment = Math.min(amount, state.cash, state.debt);
  if (payment <= 0) return { success: false, message: 'Nothing to pay!' };
  state.cash -= payment;
  state.debt -= payment;
  if (state.debt <= 0) {
    state.loansRepaid = (state.loansRepaid || 0) + 1;
    state.currentInterestRate = null;
  }
  return {
    success: true,
    message: state.debt <= 0
      ? LOAN_SHARK.messages.paid
      : `Paid $${payment.toLocaleString()}. Remaining: $${state.debt.toLocaleString()}`,
  };
}

// ---- Actions: Borrow Loan ----
export function borrowLoan(state: GameState, amount: number) {
  if (state.debt > 0) return { success: false, message: 'Pay off your current debt first!' };
  const tier = LOAN_SHARK.loanTiers.find(t => t.amount === amount);
  if (!tier) return { success: false, message: 'Invalid loan amount.' };
  const netWorth = getNetWorth(state);

  // Check tier requirements
  const tierIndex = LOAN_SHARK.loanTiers.indexOf(tier);
  if (tierIndex === 0 && state.loansRepaid < 1) return { success: false, message: 'You need to repay your first debt to unlock larger loans.' };
  if (tierIndex === 1 && netWorth < 20000) return { success: false, message: 'Net worth must be above $20K.' };
  if (tierIndex === 2 && netWorth < 50000) return { success: false, message: 'Net worth must be above $50K.' };
  if (tierIndex === 3 && netWorth < 100000) return { success: false, message: 'Net worth must be above $100K.' };

  state.cash += tier.amount;
  state.debt = tier.amount;
  state.loanTier = tierIndex + 1;
  state.currentInterestRate = tier.interestRate;
  return { success: true, message: `Borrowed $${tier.amount.toLocaleString()} at ${Math.round(tier.interestRate * 100)}% daily interest. Don't be late.` };
}

export function depositBank(state: GameState, amount: number) {
  const deposit = Math.min(amount, state.cash);
  if (deposit <= 0) return { success: false, message: 'No cash to deposit!' };
  const fee = Math.round(deposit * 0.3);
  const netDeposit = deposit - fee;
  state.cash -= deposit;
  state.bank += netDeposit;
  return { success: true, message: `Deposited $${netDeposit.toLocaleString()}. Your banker takes a $${fee.toLocaleString()} laundering fee (30%).` };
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
    if ((state[cooldownKey] as number | undefined) && (state.day - (state[cooldownKey] as number)) < 3) {
      const daysLeft = 3 - (state.day - (state[cooldownKey] as number));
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
      // Diminishing returns — each use is 15% less effective (min 30%)
      if (state.heatReduceUses == null) state.heatReduceUses = 0;
      const factor = Math.max(0.3, 1 - state.heatReduceUses * 0.15);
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

// ---- Actions: Hire Plug ----
export function hirePlug(state: GameState, plugTypeId: string) {
  const plugType = PLUG_TYPES.find(p => p.id === plugTypeId);
  if (!plugType) return { success: false, message: 'Invalid plug type.' };
  if (plugType.hireCost > state.cash) return { success: false, message: 'Not enough cash to hire!' };

  state.cash -= plugType.hireCost;
  state.plugs.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type: plugTypeId,
    name: generatePlugName(),
    location: state.location.id,
    drugId: null,
    drugQty: 0,
    earnings: 0,
    daysActive: 0,
    status: 'idle',
  });

  return { success: true, message: `Hired ${plugType.name} in ${state.location.name}. Put them to work.` };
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

export function assignDrugsToPlug(state: GameState, plugId: string, drugId: string, qty: number) {
  const plug = state.plugs.find(p => p.id === plugId);
  if (!plug) return { success: false, message: 'Plug not found.' };
  if (plug.status !== 'idle') return { success: false, message: `This plug is ${plug.status}.` };
  const owned = state.inventory[drugId] || 0;
  if (qty > owned) return { success: false, message: "You don't have that much product." };

  state.inventory[drugId] -= qty;
  if (state.inventory[drugId] <= 0) delete state.inventory[drugId];

  // Reduce cost basis when giving drugs to plugs
  const cb = state.costBasis?.[drugId];
  if (cb && cb.totalQty > 0) {
    const avgCost = cb.totalCost / cb.totalQty;
    cb.totalCost -= avgCost * qty;
    cb.totalQty -= qty;
    if (cb.totalQty <= 0) delete state.costBasis[drugId];
  }

  plug.drugId = drugId;
  plug.drugQty = qty;
  plug.earnings = 0;
  plug.daysActive = 0;

  // If player is in different city than plug, goods need transit
  const transitDays = getTransitDays(state.location.id, plug.location);
  if (transitDays > 0) {
    plug.status = 'idle'; // stays idle until goods arrive
    plug.transitDays = transitDays;
    plug.transitFrom = state.location.id;
    const drugName = getDrugName(drugId);
    return { success: true, message: `Shipping ${qty} ${drugName} to ${plug.name}. Transit: ${transitDays} day${transitDays > 1 ? 's' : ''}.` };
  }

  plug.status = 'working';
  const drugName = getDrugName(drugId);
  return { success: true, message: `Gave ${qty} ${drugName} to ${plug.name}. They're on the streets.` };
}

// ---- Auto-Assign: distribute inventory evenly among idle plugs ----
export function autoAssignPlugs(state: GameState) {
  const idlePlugs = state.plugs.filter(p => p.status === 'idle');
  if (idlePlugs.length === 0) return { success: false, message: 'No idle crew members.' };

  const drugIds = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
  if (drugIds.length === 0) return { success: false, message: 'No drugs in inventory to assign.' };

  let assigned = 0;
  // Sort drugs by value (highest first) so best product goes out
  const sortedDrugs = drugIds.sort((a, b) => {
    const da = DRUGS.find(d => d.id === a);
    const db = DRUGS.find(d => d.id === b);
    return ((db?.maxPrice || 0) - (da?.maxPrice || 0));
  });

  for (const plug of idlePlugs) {
    // Find next drug with remaining inventory
    const drugId = sortedDrugs.find(id => (state.inventory[id] || 0) > 0);
    if (!drugId) break;

    const qty = state.inventory[drugId];
    // Give equal share (or all if last plug)
    const remainingPlugs = idlePlugs.length - assigned;
    const share = Math.max(1, Math.floor(qty / remainingPlugs));
    const give = Math.min(share, state.inventory[drugId]);

    state.inventory[drugId] -= give;
    if (state.inventory[drugId] <= 0) delete state.inventory[drugId];

    plug.drugId = drugId;
    plug.drugQty = give;
    plug.earnings = 0;
    plug.daysActive = 0;
    plug.status = 'working';
    assigned++;
  }

  if (assigned === 0) return { success: false, message: 'Could not assign any product.' };
  return { success: true, message: `Auto-assigned product to ${assigned} crew member${assigned > 1 ? 's' : ''}.` };
}

export function collectFromPlug(state: GameState, plugId: string) {
  const plug = state.plugs.find(p => p.id === plugId);
  if (!plug) return { success: false, message: 'Plug not found.' };
  if (plug.earnings <= 0) return { success: false, message: 'Nothing to collect.' };

  const amount = plug.earnings;
  state.cash += amount;
  plug.earnings = 0;

  if (plug.drugQty <= 0) {
    plug.status = 'idle';
    plug.drugId = null;
  }

  return { success: true, message: `Collected $${amount.toLocaleString()} from ${plug.name}.` };
}

// ---- Hunt Down Fled Plug ----
export function huntPlug(state: GameState, plugId: string) {
  const plug = state.plugs.find(p => p.id === plugId);
  if (!plug || plug.status !== 'fled' || !plug.huntAvailable) {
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
    const recovered = Math.round((plug.stolenEarnings || 0) * recoveryPct);
    state.cash += recovered;
    // Remove the plug
    state.plugs = state.plugs.filter(p => p.id !== plugId);
    return {
      success: true,
      message: `Found ${plug.name}! Recovered $${recovered.toLocaleString()} of the stolen cash. Hunt cost: $${huntCost.toLocaleString()}. +5 heat.`,
    };
  } else {
    // Failure: money gone, plug gone
    state.plugs = state.plugs.filter(p => p.id !== plugId);
    return {
      success: true, // action succeeded but outcome was bad
      message: `${plug.name} was tipped off and vanished. Lost $${huntCost.toLocaleString()} and the trail went cold. +5 heat.`,
    };
  }
}

// ---- Plug Processing (per day) ----
function processPlugs(state: GameState): GameEvent[] {
  const messages: GameEvent[] = [];

  // Process transit countdowns first
  for (const plug of state.plugs) {
    if (plug.transitDays && plug.transitDays > 0) {
      plug.transitDays--;
      if (plug.transitDays <= 0) {
        // Interception risk: 5-15% based on heat
        const interceptChance = 0.05 + (state.heat / 100) * 0.10;
        if (Math.random() < interceptChance) {
          plug.drugQty = 0;
          plug.drugId = null;
          plug.transitDays = undefined;
          plug.transitFrom = undefined;
          messages.push({ type: 'plug', title: '🚨 SHIPMENT INTERCEPTED', message: `${plug.name}'s shipment was intercepted in transit! Product lost.` });
          continue;
        }
        // Arrived safely — start working
        plug.status = 'working';
        plug.transitDays = undefined;
        plug.transitFrom = undefined;
        const drugName = plug.drugId ? getDrugName(plug.drugId) : 'product';
        messages.push({ type: 'plug', title: '📦 SHIPMENT ARRIVED', message: `${plug.name} received the ${drugName}. Now selling.` });
      }
      continue;
    }
  }

  for (const plug of state.plugs) {
    if (plug.status !== 'working' || !plug.drugId || plug.drugQty <= 0) continue;

    const plugType = PLUG_TYPES.find(p => p.id === plug.type);
    if (!plugType) continue;

    plug.daysActive++;

    // Check if busted
    if (Math.random() < plugType.bustChance) {
      plug.status = 'busted';
      plug.drugQty = 0;
      messages.push({ type: 'plug', title: '🚔 PLUG BUSTED', message: `${plug.name} got arrested! Product lost.` });
      continue;
    }

    // Check loyalty / flee
    const loyaltyCheck = plugType.loyalty - (plug.daysActive * 0.01);
    if (Math.random() > loyaltyCheck && plug.earnings > 500) {
      plug.status = 'fled';
      plug.stolenEarnings = plug.earnings;
      plug.huntAvailable = true;
      messages.push({ type: 'plug', title: '🏃 PLUG FLED', message: `${plug.name} ran off with $${plug.earnings.toLocaleString()}! You can hunt them down.` });
      plug.earnings = 0;
      plug.drugQty = 0;
      continue;
    }

    // Sell some product
    const sellQty = Math.max(1, Math.floor(plug.drugQty * plugType.sellSpeed));
    const actualSell = Math.min(sellQty, plug.drugQty);
    const drug = DRUGS.find(d => d.id === plug.drugId);
    if (!drug) continue;

    const avgPrice = (drug.minPrice + drug.maxPrice) / 2;
    const salePrice = avgPrice * (0.7 + Math.random() * 0.6); // some variance
    const revenue = Math.round(actualSell * salePrice);
    const skimmed = Math.round(revenue * plugType.skimRate);

    plug.drugQty -= actualSell;
    plug.earnings += revenue - skimmed;

    // Pay daily
    if (state.cash >= plugType.dailyPay) {
      state.cash -= plugType.dailyPay;
    }
  }

  // Clean up busted plugs immediately; fled plugs only if hunt expired
  state.plugs = state.plugs.filter(p => {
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
    // Bulk trades generate 1.5x heat
    state.totalDrugsMoved += qty;
    state.heat = clamp(state.heat + Math.round(qty * drug.heat * 1.5), 0, 100);
    return { success: true, message: `Bulk bought ${qty} ${drug.name} from ${dealerData.name} at ${money(discountedPrice)} each (${Math.round((1 - dealerData.bulkDiscount) * 100)}% off!)` };
  }
  if (action === 'sell') {
    const owned = state.inventory[drugId] || 0;
    if (qty > owned) return { success: false, message: "You don't have that much!" };
    const purity = state.purity?.[drugId] || 50;
    const purityMultiplier = 0.7 + (purity / 100) * 0.6;
    const totalRevenue = Math.round(discountedPrice * qty * purityMultiplier);
    state.cash += totalRevenue;
    state.inventory[drugId] -= qty;
    if (state.inventory[drugId] <= 0) delete state.inventory[drugId];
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

  // New prices and purity
  state.prices = generatePrices(newLocation);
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

  // Property income
  const dailyIncome = getDailyPropertyIncome(state);
  if (dailyIncome > 0) {
    state.cash += dailyIncome;
    state.totalPropertyIncome += dailyIncome;
  }

  // Heat decay (-3 per day)
  state.heat = clamp(state.heat - 3, 0, 100);

  // Heat from traveling with large inventory (>50% capacity = +2 heat)
  const totalInventory = Object.values(state.inventory).reduce((s, q) => s + q, 0);
  if (totalInventory > state.inventorySize * 0.5) {
    state.heat = clamp(state.heat + 2, 0, 100);
  }

  // Process plugs
  const plugEvents = processPlugs(state);

  // Process random events
  const events = [...plugEvents, ...processEvents(state)];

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

  // Property income
  const dailyIncome = getDailyPropertyIncome(state);
  if (dailyIncome > 0) {
    state.cash += dailyIncome;
    state.totalPropertyIncome += dailyIncome;
  }

  // Heat decay (-3 per day)
  state.heat = clamp(state.heat - 3, 0, 100);

  // Process plugs
  const plugEvents = processPlugs(state);

  // Random events (but no combat when staying put — you're laying low)
  const events = [...plugEvents, ...processEvents(state)];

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
  const encounterChance = loc.dangerLevel * 0.04; // 4% per danger level

  if (Math.random() > encounterChance) return null;

  // Pick appropriate encounter for this region
  let candidates = ENCOUNTER_TYPES.filter(e => {
    if (!e.region) return true; // universal encounters
    if (e.region === 'international' && loc.region !== 'usa') return true;
    return e.region === loc.region;
  });

  if (candidates.length === 0) candidates = ENCOUNTER_TYPES.filter(e => !e.region);
  const encounter = pick(candidates);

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

  // Government strike — triggers at high heat, more likely outside the US
  if (state.heat >= 70 && Math.random() < (state.heat / 100) * (state.location.region !== 'usa' ? 1 : 0.5)) {
    const strike = pick(GOVERNMENT_STRIKE_EVENTS);
    applyGovernmentStrike(state, strike);
    triggered.push({ type: 'government_strike', ...strike });
    state.governmentStrikes++;
    return triggered;
  }

  // Loan shark
  if (state.debt > LOAN_SHARK.violenceThreshold) {
    const damage = rand(10, 25);
    state.health -= damage;
    triggered.push({ type: 'loan_shark', title: '🦈 LOAN SHARK', message: `${LOAN_SHARK.messages.violent} (-${damage} HP)` });
  } else if (state.debt > LOAN_SHARK.warningThreshold) {
    triggered.push({ type: 'loan_shark', title: '🦈 LOAN SHARK', message: LOAN_SHARK.messages.warning });
  }

  // Random events (one per day max)
  let hadRandomEvent = false;
  for (const event of RANDOM_EVENTS) {
    if (Math.random() < event.probability) {
      const result = applyRandomEvent(state, event);
      if (result) {
        triggered.push(result);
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

function applyGovernmentStrike(state: GameState, strike: GovernmentStrikeEvent): void {
  // Confiscate the highest-heat drug in inventory
  const inventoryDrugs = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
  if (inventoryDrugs.length > 0) {
    const sorted = inventoryDrugs
      .map(id => ({ id, heat: DRUGS.find(d => d.id === id)?.heat || 0 }))
      .sort((a, b) => b.heat - a.heat);
    delete state.inventory[sorted[0].id];
  }
  const cashLost = Math.round(state.cash * strike.cashLoss);
  state.cash -= cashLost;
  state.health = clamp(state.health - strike.healthLoss, 0, 100);
  state.heat = clamp(state.heat - 40, 0, 100);
  state.eventsLog.push({ day: state.day, event: strike.title, cashLost, healthLost: strike.healthLoss });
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
      result.message = event.getMessage!(targetDrug);
      break;
    }
    case 'reveal_prices': {
      result.message = event.message!;
      const otherLocs = LOCATIONS.filter(l => l.id !== state.location.id);
      const tipLoc = pick(otherLocs);
      const tipPrices = generatePrices(tipLoc);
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
      result.message = event.getMessage!(freeDrug);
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

// ---- Scoring ----
export function calculateScore(state: GameState): number {
  const netWorth = getNetWorth(state);
  let score = Math.max(0, netWorth);
  if (state.debt <= 0) score += 5000;
  score += state.governmentStrikes > 0 ? 0 : 2000;
  score += state.health * 50;
  score += state.kills * 200;
  score += getOwnedProperties(state).length * 1000;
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
      };
    }
    // Ensure all NPC dealers have entries
    for (const d of NPC_DEALERS) {
      if (!state.dealers[d.id]) state.dealers[d.id] = { status: 'neutral', lastInteraction: 0 };
    }
    // Migrate ammo
    if (state.ammo == null) state.ammo = 0;
    // Migrate plugs: add location if missing
    for (const plug of state.plugs || []) {
      if (!plug.location) plug.location = state.location.id;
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

const PLUG_NAMES = ['Rico', 'Slim', 'Dex', 'Mookie', 'T-Bone', 'Ghost', 'Viper', 'Ace', 'Blaze', 'Shadow', 'Smoke', 'Dice', 'Razor', 'Jinx', 'Cypher', 'Duke', 'Rook', 'Flint', 'Cruz', 'Nova'];
function generatePlugName(): string {
  return pick(PLUG_NAMES);
}
