/**
 * DrugWarzAI Simulation Tool
 *
 * Runs thousands of game simulations with different strategies,
 * collects analytics, and writes a structured report that Claude
 * can read in future sessions to improve game balance.
 *
 * Usage: bun run sim [--games N] [--seed N] [--endless-days N]
 *                    [--strategy a,b] [--mode classic|endless] [--out file.md]
 *
 * Fast loop while tuning: bun run sim --games 200 --strategy kingpin --mode endless
 */
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createGameState, buyDrug, sellDrug, travel as rawTravel, stayNight as rawStayNight, combatAction,
  resolveEventChoice, buySecurity, getSecurity,
  getInventoryCount, getInventorySpace, getNetWorth, buyWeapon, buyAmmo,
  payDebt, depositBank, withdrawBank, borrowLoan, buyProperty, applyCityItem,
  hireTeammate, assignDrugsToTeammate, collectAllTeammates, autoAssignTeammates,
  payTribute, bulkDeal, requestConsignment, repayConsignment,
  calculateScore, getAvgCost, getFleeChance, getBulkDiscount, getPlugTrust, buyOutPlug,
  upgradeTerritory, getBuyoutCost, interactDealer, getMaxFront,
} from '../js/game.ts';
import {
  DRUGS, LOCATIONS, WEAPONS, PROPERTIES, CITY_ITEMS, TEAMMATE_TYPES,
  NPC_DEALERS, GAME_CONFIG, TERRITORY_LEVELS, PLUG_BUYOUT_TRUST,
} from '../js/data.ts';
import { SECURITY_TIERS } from '../js/data.ts';
import type { GameState, CityItem, GameEvent, Pace } from '../js/types.ts';

/** Pace for every simulated run (--pace chill|street|warzone) */
let simPace: Pace = 'street';

/** Bots answer every scene the cautious way, like a careful human skimming */
function autoResolve(state: GameState, events: GameEvent[]): void {
  for (const e of events) {
    if (state.gameOver) return;
    if (e.choices?.length) resolveEventChoice(state, e, e.defaultChoice ?? 0);
  }
}
function travel(state: GameState, locationId: string) {
  const r = rawTravel(state, locationId);
  autoResolve(state, r.events || []);
  return r;
}
function stayNight(state: GameState) {
  const r = rawStayNight(state);
  autoResolve(state, r.events || []);
  return r;
}

const __dirname = dirname(fileURLToPath(import.meta.url));

// ============================================
// PRNG (Mulberry32 — no vitest dependency)
// ============================================
function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================
// Types
// ============================================
interface Strategy {
  name: string;
  turn(state: GameState, rng: () => number): void;
}

interface GameResult {
  strategy: string;
  mode: string;
  seed: number;
  daysPlayed: number;
  finalNetWorth: number;
  finalCash: number;
  finalBank: number;
  finalDebt: number;
  finalHealth: number;
  peakNetWorth: number;
  peakHeat: number;
  died: boolean;
  deathCause: string;
  score: number;
  totalDrugsMoved: number;
  totalProfit: number;
  kills: number;
  governmentStrikes: number;
  usedBank: boolean;
  usedProperties: boolean;
  usedPlugs: boolean;
  usedDealers: boolean;
  heatItemsBought: number;
  mostTradedDrug: string;
  mostProfitableDrug: string;
}

interface StrategyAggregate {
  strategy: string;
  mode: string;
  games: number;
  medianNW: number;
  meanNW: number;
  p95NW: number;
  maxNW: number;
  deathRate: number;
  avgScore: number;
  avgDays: number;
  avgPeakHeat: number;
  pctHeat90: number;
  avgGovStrikes: number;
  deathCauses: Record<string, number>;
  bankUsage: number;
  propertyUsage: number;
  plugUsage: number;
  dealerUsage: number;
  avgHeatItems: number;
  milestones: { k100: number; m1: number; m10: number; m100: number; b1: number };
  // Survival curve (endless only)
  survivalCurve?: Record<number, number>;
  // Peak NW over time (endless only, for marathon)
  peakNWByDay?: Record<number, number>;
}

// ============================================
// Helpers
// ============================================
function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

function median(arr: number[]): number {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function mean(arr: number[]): number {
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function percentile(arr: number[], p: number): number {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length * p)];
}

function money(n: number): string {
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `$${(n / 1e3).toFixed(0)}k`;
  return `$${n}`;
}

function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

// ============================================
// Strategies
// ============================================

const RandomStrategy: Strategy = {
  name: 'random',
  turn(state, rng) {
    if (rng() < 0.5) {
      const affordable = DRUGS.filter(d => state.prices[d.id] <= state.cash);
      if (affordable.length > 0) {
        const drug = pick(affordable, rng);
        const maxQty = Math.min(Math.floor(state.cash / state.prices[drug.id]), getInventorySpace(state));
        if (maxQty > 0) buyDrug(state, drug.id, Math.max(1, Math.floor(rng() * maxQty)));
      }
    }
    if (rng() < 0.3) {
      const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
      if (held.length > 0) {
        const drugId = pick(held, rng);
        sellDrug(state, drugId, Math.max(1, Math.floor(rng() * state.inventory[drugId])));
      }
    }
    const others = LOCATIONS.filter(l => l.id !== state.location.id);
    travel(state, pick(others, rng).id);
  },
};

const GreedyStrategy: Strategy = {
  name: 'greedy',
  turn(state, rng) {
    const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
    for (const drugId of held) {
      const drug = DRUGS.find(d => d.id === drugId);
      if (!drug) continue;
      const midpoint = Math.round((drug.minPrice + drug.maxPrice) / 2);
      if (state.prices[drugId] > midpoint) sellDrug(state, drugId, state.inventory[drugId]);
    }
    const space = getInventorySpace(state);
    if (space > 0 && state.cash > 100) {
      let bestDrug = null as typeof DRUGS[number] | null, bestRatio = 1;
      for (const drug of DRUGS) {
        const ratio = state.prices[drug.id] / drug.maxPrice;
        if (ratio < bestRatio && state.prices[drug.id] <= state.cash) { bestRatio = ratio; bestDrug = drug; }
      }
      if (bestDrug) {
        const maxQty = Math.min(Math.floor(state.cash * 0.8 / state.prices[bestDrug.id]), space);
        if (maxQty > 0) buyDrug(state, bestDrug.id, maxQty);
      }
    }
    const others = LOCATIONS.filter(l => l.id !== state.location.id);
    travel(state, pick(others, rng).id);
  },
};

const FentanylRushStrategy: Strategy = {
  name: 'fentanyl-rush',
  turn(state, rng) {
    if (state.inventory['fentanyl'] > 0) {
      const fent = DRUGS.find(d => d.id === 'fentanyl')!;
      const midpoint = Math.round((fent.minPrice + fent.maxPrice) / 2);
      if (state.prices['fentanyl'] > midpoint) sellDrug(state, 'fentanyl', state.inventory['fentanyl']);
    }
    const fentPrice = state.prices['fentanyl'];
    if (fentPrice && fentPrice <= state.cash) {
      const space = getInventorySpace(state);
      const maxQty = Math.min(Math.floor(state.cash * 0.9 / fentPrice), space);
      if (maxQty > 0) buyDrug(state, 'fentanyl', maxQty);
    }
    const others = LOCATIONS.filter(l => l.id !== state.location.id);
    travel(state, pick(others, rng).id);
  },
};

const StayAndGrindStrategy: Strategy = {
  name: 'stay-and-grind',
  turn(state, rng) {
    const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
    for (const drugId of held) {
      const drug = DRUGS.find(d => d.id === drugId);
      if (!drug) continue;
      const midpoint = Math.round((drug.minPrice + drug.maxPrice) / 2);
      if (state.prices[drugId] > midpoint * 0.9) sellDrug(state, drugId, state.inventory[drugId]);
    }
    const space = getInventorySpace(state);
    if (space > 0 && state.cash > 50) {
      const affordable = DRUGS.filter(d => state.prices[d.id] <= state.cash && d.category !== 'extreme')
        .sort((a, b) => state.prices[a.id] - state.prices[b.id]);
      if (affordable.length > 0) {
        const drug = affordable[0];
        const qty = Math.min(Math.floor(state.cash * 0.7 / state.prices[drug.id]), space);
        if (qty > 0) buyDrug(state, drug.id, qty);
      }
    }
    if (state.weapon.id === 'fists' && state.cash >= 3000) buyWeapon(state, 'pistol');
    if (state.debt > 0 && state.cash > state.debt * 1.2) payDebt(state, state.debt);
    if (rng() < 0.3) {
      const others = LOCATIONS.filter(l => l.id !== state.location.id && l.region === 'usa');
      if (others.length > 0) travel(state, pick(others, rng).id);
      else stayNight(state);
    } else {
      stayNight(state);
    }
  },
};

const BankerStrategy: Strategy = {
  name: 'banker',
  turn(state, rng) {
    // Pay debt if we can comfortably afford it
    if (state.debt > 0 && state.cash > state.debt * 1.5) {
      payDebt(state, state.debt);
    }
    // Deposit excess cash to protect from wealth events / raids
    if (state.cash > 20000 && state.debt <= 0) {
      depositBank(state, Math.floor(state.cash * 0.5));
    }
    // Withdraw for trading if cash is low but bank has funds
    if (state.cash < 5000 && state.bank > 10000) {
      withdrawBank(state, Math.min(state.bank, 15000));
    }
    // Trade: sell high, buy low (greedy approach)
    const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
    for (const drugId of held) {
      const drug = DRUGS.find(d => d.id === drugId);
      if (!drug) continue;
      const midpoint = Math.round((drug.minPrice + drug.maxPrice) / 2);
      if (state.prices[drugId] > midpoint) sellDrug(state, drugId, state.inventory[drugId]);
    }
    const space = getInventorySpace(state);
    if (space > 0 && state.cash > 500) {
      const affordable = DRUGS.filter(d => state.prices[d.id] <= state.cash && d.category !== 'extreme')
        .sort((a, b) => (state.prices[a.id] / a.maxPrice) - (state.prices[b.id] / b.maxPrice));
      if (affordable.length > 0) {
        const drug = affordable[0];
        const qty = Math.min(Math.floor(state.cash * 0.6 / state.prices[drug.id]), space);
        if (qty > 0) buyDrug(state, drug.id, qty);
      }
    }
    const others = LOCATIONS.filter(l => l.id !== state.location.id);
    travel(state, pick(others, rng).id);
  },
};

const PropertyMogulStrategy: Strategy = {
  name: 'property-mogul',
  turn(state, rng) {
    // Buy cheapest affordable property
    const ownedIds = Object.values(state.properties).flat();
    for (const prop of PROPERTIES) {
      if (!ownedIds.includes(prop.id) && state.cash >= prop.price * 1.5) {
        buyProperty(state, prop.id);
        break;
      }
    }
    // Trade mid-tier drugs
    const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
    for (const drugId of held) {
      const drug = DRUGS.find(d => d.id === drugId);
      if (!drug) continue;
      const midpoint = Math.round((drug.minPrice + drug.maxPrice) / 2);
      if (state.prices[drugId] > midpoint * 0.85) sellDrug(state, drugId, state.inventory[drugId]);
    }
    const space = getInventorySpace(state);
    if (space > 0 && state.cash > 200) {
      const midDrugs = DRUGS.filter(d => d.category === 'mid' && state.prices[d.id] <= state.cash)
        .sort((a, b) => state.prices[a.id] - state.prices[b.id]);
      if (midDrugs.length > 0) {
        const drug = midDrugs[0];
        const qty = Math.min(Math.floor(state.cash * 0.5 / state.prices[drug.id]), space);
        if (qty > 0) buyDrug(state, drug.id, qty);
      }
    }
    if (state.debt > 0 && state.cash > state.debt * 2) payDebt(state, state.debt);
    const others = LOCATIONS.filter(l => l.id !== state.location.id);
    travel(state, pick(others, rng).id);
  },
};

const HeatManagerStrategy: Strategy = {
  name: 'heat-manager',
  turn(state, rng) {
    // Buy heat reduction items when heat is high
    if (state.heat > 40) {
      const heatItems = (CITY_ITEMS as readonly CityItem[]).filter(i =>
        i.effect === 'heat_reduce' && i.price <= state.cash
      ).sort((a, b) => b.value - a.value); // best value first
      for (const item of heatItems) {
        if (state.cash >= item.price) {
          const result = applyCityItem(state, item);
          if (result.success) break; // only one per turn
        }
      }
    }
    // Buy medkit if health low
    if (state.health < 50 && state.cash > 2500) {
      const medkit = CITY_ITEMS.find(i => i.id === 'medkit');
      if (medkit) applyCityItem(state, medkit);
    }
    // Buy body armor if none
    if (state.armor <= 0 && state.cash > 5000) {
      const armor = CITY_ITEMS.find(i => i.id === 'armor');
      if (armor) applyCityItem(state, armor);
    }
    // Trade aggressively — even high-heat drugs
    const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
    for (const drugId of held) {
      const drug = DRUGS.find(d => d.id === drugId);
      if (!drug) continue;
      const midpoint = Math.round((drug.minPrice + drug.maxPrice) / 2);
      if (state.prices[drugId] > midpoint * 0.8) sellDrug(state, drugId, state.inventory[drugId]);
    }
    const space = getInventorySpace(state);
    if (space > 0 && state.cash > 200) {
      let bestDrug = null as typeof DRUGS[number] | null, bestRatio = 1;
      for (const drug of DRUGS) {
        const ratio = state.prices[drug.id] / drug.maxPrice;
        if (ratio < bestRatio && state.prices[drug.id] <= state.cash) { bestRatio = ratio; bestDrug = drug; }
      }
      if (bestDrug) {
        const qty = Math.min(Math.floor(state.cash * 0.7 / state.prices[bestDrug.id]), space);
        if (qty > 0) buyDrug(state, bestDrug.id, qty);
      }
    }
    // Upgrade weapon
    if (state.weapon.id === 'fists' && state.cash >= 3000) buyWeapon(state, 'pistol');
    else if (state.weapon.id === 'pistol' && state.cash >= 12000) buyWeapon(state, 'uzi');
    const others = LOCATIONS.filter(l => l.id !== state.location.id);
    travel(state, pick(others, rng).id);
  },
};

const DealerNetworkStrategy: Strategy = {
  name: 'dealer-network',
  turn(state, rng) {
    // Check if current location has a dealer
    const localDealer = NPC_DEALERS.find(d => d.location === state.location.id);
    if (localDealer) {
      const dealerState = state.dealers[localDealer.id];
      if (dealerState?.status === 'neutral' && state.cash >= localDealer.tributeCost * 1.5) {
        payTribute(state, localDealer.id);
      }
      if (dealerState?.status === 'allied') {
        // Sell to dealer if we have their special drug
        const drugId = localDealer.specialDrug;
        if (state.inventory[drugId] > 0) {
          bulkDeal(state, localDealer.id, drugId, state.inventory[drugId], 'sell');
        }
        // Buy their special drug at bulk discount
        const drug = DRUGS.find(d => d.id === drugId);
        if (drug) {
          const space = getInventorySpace(state);
          const discountedPrice = Math.round(state.prices[drugId] * localDealer.bulkDiscount);
          const maxQty = Math.min(Math.floor(state.cash * 0.7 / Math.max(1, discountedPrice)), space);
          if (maxQty > 0) bulkDeal(state, localDealer.id, drugId, maxQty, 'buy');
        }
      }
    }
    // Normal trading for non-dealer locations
    if (!localDealer || state.dealers[localDealer.id]?.status !== 'allied') {
      const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
      for (const drugId of held) {
        const drug = DRUGS.find(d => d.id === drugId);
        if (!drug) continue;
        const midpoint = Math.round((drug.minPrice + drug.maxPrice) / 2);
        if (state.prices[drugId] > midpoint) sellDrug(state, drugId, state.inventory[drugId]);
      }
      const space = getInventorySpace(state);
      if (space > 0 && state.cash > 200) {
        const affordable = DRUGS.filter(d => state.prices[d.id] <= state.cash)
          .sort((a, b) => (state.prices[a.id] / a.maxPrice) - (state.prices[b.id] / b.maxPrice));
        if (affordable.length > 0) {
          const drug = affordable[0];
          const qty = Math.min(Math.floor(state.cash * 0.7 / state.prices[drug.id]), space);
          if (qty > 0) buyDrug(state, drug.id, qty);
        }
      }
    }
    // Travel — prefer dealer cities we haven't allied yet
    const unallied = NPC_DEALERS.filter(d => state.dealers[d.id]?.status === 'neutral');
    if (unallied.length > 0 && state.cash > 10000) {
      const target = pick(unallied, rng);
      travel(state, target.location);
    } else {
      const others = LOCATIONS.filter(l => l.id !== state.location.id);
      travel(state, pick(others, rng).id);
    }
  },
};

const OptimalTraderStrategy: Strategy = {
  name: 'optimal-trader',
  turn(state, rng) {
    // Sell drugs priced above 70% of their range
    const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
    for (const drugId of held) {
      const drug = DRUGS.find(d => d.id === drugId);
      if (!drug) continue;
      const range = drug.maxPrice - drug.minPrice;
      const threshold = drug.minPrice + range * 0.7;
      if (state.prices[drugId] >= threshold) {
        // Only sell if profitable vs cost basis
        const avgCost = getAvgCost(state, drugId);
        if (avgCost === 0 || state.prices[drugId] > avgCost * 0.9) {
          sellDrug(state, drugId, state.inventory[drugId]);
        }
      }
    }
    // Buy drugs priced below 30% of their range
    const space = getInventorySpace(state);
    if (space > 0 && state.cash > 100) {
      const deals = DRUGS.filter(d => {
        const range = d.maxPrice - d.minPrice;
        const threshold = d.minPrice + range * 0.3;
        return state.prices[d.id] <= threshold && state.prices[d.id] <= state.cash;
      }).sort((a, b) => {
        // Sort by potential upside
        const aUpside = a.maxPrice / state.prices[a.id];
        const bUpside = b.maxPrice / state.prices[b.id];
        return bUpside - aUpside;
      });
      if (deals.length > 0) {
        const drug = deals[0];
        const qty = Math.min(Math.floor(state.cash * 0.8 / state.prices[drug.id]), space);
        if (qty > 0) buyDrug(state, drug.id, qty);
      }
    }
    if (state.debt > 0 && state.cash > state.debt * 1.5) payDebt(state, state.debt);
    // Travel to locations with good price modifiers for held drugs
    const others = LOCATIONS.filter(l => l.id !== state.location.id);
    travel(state, pick(others, rng).id);
  },
};

const MarathonStrategy: Strategy = {
  name: 'marathon',
  turn(state, rng) {
    const day = state.day;
    // Phase 1 (days 1-15): Aggressive trading, pay off debt
    if (day <= 15) {
      if (state.debt > 0 && state.cash > state.debt * 1.3) payDebt(state, state.debt);
      const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
      for (const drugId of held) {
        const drug = DRUGS.find(d => d.id === drugId);
        if (!drug) continue;
        const midpoint = Math.round((drug.minPrice + drug.maxPrice) / 2);
        if (state.prices[drugId] > midpoint) sellDrug(state, drugId, state.inventory[drugId]);
      }
      const space = getInventorySpace(state);
      if (space > 0 && state.cash > 200) {
        const affordable = DRUGS.filter(d => state.prices[d.id] <= state.cash && d.category !== 'extreme')
          .sort((a, b) => (state.prices[a.id] / a.maxPrice) - (state.prices[b.id] / b.maxPrice));
        if (affordable.length > 0) {
          const drug = affordable[0];
          const qty = Math.min(Math.floor(state.cash * 0.7 / state.prices[drug.id]), space);
          if (qty > 0) buyDrug(state, drug.id, qty);
        }
      }
      if (state.weapon.id === 'fists' && state.cash >= 3000) buyWeapon(state, 'pistol');
      const others = LOCATIONS.filter(l => l.id !== state.location.id);
      travel(state, pick(others, rng).id);
      return;
    }
    // Phase 2 (days 16-50): Build infrastructure
    if (day <= 50) {
      // Buy properties
      const ownedIds = Object.values(state.properties).flat();
      for (const prop of PROPERTIES) {
        if (!ownedIds.includes(prop.id) && state.cash >= prop.price * 2) {
          buyProperty(state, prop.id);
          break;
        }
      }
      // Hire plugs
      if (state.teammates.length < 3 && state.cash > 10000) {
        const plugType = state.cash > 20000 ? 'dealer' : 'runner';
        hireTeammate(state, plugType);
      }
      // Assign drugs to idle plugs at current location
      for (const plug of state.teammates) {
        if (plug.status === 'idle' && plug.location === state.location.id && !plug.drugId) {
          const heldDrugs = Object.keys(state.inventory).filter(id => state.inventory[id] > 5);
          if (heldDrugs.length > 0) {
            const drugId = heldDrugs[0];
            const qty = Math.min(state.inventory[drugId], 10);
            assignDrugsToTeammate(state, plug.id, drugId, qty);
          }
        }
      }
      // Ally with local dealers
      const localDealer = NPC_DEALERS.find(d => d.location === state.location.id);
      if (localDealer && state.dealers[localDealer.id]?.status === 'neutral' && state.cash >= localDealer.tributeCost * 2) {
        payTribute(state, localDealer.id);
      }
      // Bank profits
      if (state.cash > 30000 && state.debt <= 0) depositBank(state, Math.floor(state.cash * 0.4));
    }
    // Phase 3 (days 51+): Passive income, heat management, banking
    if (day > 50) {
      // Heat management
      if (state.heat > 50) {
        const heatItems = (CITY_ITEMS as readonly CityItem[]).filter(i =>
          i.effect === 'heat_reduce' && i.price <= state.cash
        ).sort((a, b) => b.value - a.value);
        for (const item of heatItems) {
          const result = applyCityItem(state, item);
          if (result.success) break;
        }
      }
      // Collect from plugs
      collectAllTeammates(state);
      // Heavy banking
      if (state.cash > 50000 && state.debt <= 0) depositBank(state, Math.floor(state.cash * 0.6));
      // Upgrade weapons
      if (state.weapon.id === 'pistol' && state.cash >= 25000) buyWeapon(state, 'ak47');
    }
    // Always trade
    const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
    for (const drugId of held) {
      const drug = DRUGS.find(d => d.id === drugId);
      if (!drug) continue;
      const midpoint = Math.round((drug.minPrice + drug.maxPrice) / 2);
      if (state.prices[drugId] > midpoint * 0.9) sellDrug(state, drugId, state.inventory[drugId]);
    }
    const space = getInventorySpace(state);
    if (space > 0 && state.cash > 500) {
      const affordable = DRUGS.filter(d => state.prices[d.id] <= state.cash && d.category !== 'extreme')
        .sort((a, b) => (state.prices[a.id] / a.maxPrice) - (state.prices[b.id] / b.maxPrice));
      if (affordable.length > 0) {
        const drug = affordable[0];
        const qty = Math.min(Math.floor(state.cash * 0.5 / state.prices[drug.id]), space);
        if (qty > 0) buyDrug(state, drug.id, qty);
      }
    }
    // 60% travel, 40% stay (collect passive income)
    if (rng() < 0.6) {
      const others = LOCATIONS.filter(l => l.id !== state.location.id);
      travel(state, pick(others, rng).id);
    } else {
      stayNight(state);
    }
  },
};

/**
 * Plays the long game the way the plug system intends: ally with plugs, build
 * trust with bulk buys and on-time fronts, buy them out, then pour profits into
 * territory levels. Manages heat and health like a careful human.
 */
const KingpinStrategy: Strategy = {
  name: 'kingpin',
  turn(state, rng) {
    const reserve = 25_000;
    if (state.debt > 0 && state.cash > state.debt * 1.3) payDebt(state, state.debt);

    // Heat discipline
    if (state.heat > 45) {
      const heatItems = (CITY_ITEMS as readonly CityItem[]).filter(i => i.effect === 'heat_reduce' && i.price <= state.cash * 0.2)
        .sort((a, b) => b.value - a.value);
      for (const item of heatItems) if (applyCityItem(state, item).success) break;
    }
    if (state.armor <= 0 && state.cash > 20_000) {
      const armor = CITY_ITEMS.find(i => i.id === 'armor');
      if (armor) applyCityItem(state, armor);
    }
    if (state.weapon.id === 'knife' && state.cash >= 10_000) buyWeapon(state, 'pistol');
    else if (state.weapon.id === 'pistol' && state.cash >= 100_000) buyWeapon(state, 'ak47');
    if (state.weapon.ammoCapacity && state.ammo < state.weapon.ammoCapacity / 2) buyAmmo(state);

    // Plug business in this city
    const local = NPC_DEALERS.find(d => d.location === state.location.id);
    if (local) {
      const rel = state.dealers[local.id];
      if (rel.status === 'neutral' && state.cash >= local.tributeCost * 3) payTribute(state, local.id);
      if (rel.status === 'allied') {
        const deal = state.consignments.find(c => c.dealerId === local.id);
        if (deal && state.cash >= deal.dealerCut) repayConsignment(state, local.id);
        if (getPlugTrust(state, local.id) >= PLUG_BUYOUT_TRUST && state.cash >= getBuyoutCost(local) + reserve) {
          buyOutPlug(state, local.id);
        } else {
          const drugId = local.specialDrug;
          const unit = Math.round(state.prices[drugId] * getBulkDiscount(state, local));
          const qty = Math.min(getInventorySpace(state), Math.floor((state.cash - reserve / 5) * 0.7 / Math.max(1, unit)));
          if (qty > 0) bulkDeal(state, local.id, drugId, qty, 'buy');
          if (!state.consignments.some(c => c.dealerId === local.id)) {
            const front = Math.min(getMaxFront(state, local), getInventorySpace(state));
            if (front > 0 && state.cash > state.prices[drugId] * front * 1.3) requestConsignment(state, local.id, front);
          }
        }
      }
      if (rel.status === 'defeated' || state.territories[state.location.id]) {
        const t = state.territories[state.location.id];
        const next = t && TERRITORY_LEVELS.find(l => l.level === (t.level ?? 1) + 1);
        if (next && state.cash > next.upgradeCost * 1.5 + reserve) upgradeTerritory(state);
      }
    }

    // Repay any due fronts while we're here
    for (const deal of [...state.consignments]) {
      if (deal.dueDay - state.day <= 1) {
        const dealer = NPC_DEALERS.find(d => d.id === deal.dealerId)!;
        if (state.location.id !== dealer.location && state.cash >= deal.dealerCut) repayConsignment(state, deal.dealerId);
      }
    }

    // Trade like optimal-trader with what's left
    for (const drugId of Object.keys(state.inventory)) {
      const avg = getAvgCost(state, drugId);
      const drug = DRUGS.find(d => d.id === drugId)!;
      const mid = (drug.minPrice + drug.maxPrice) / 2;
      if (state.prices[drugId] > Math.max(mid * 0.9, avg * 1.25)) sellDrug(state, drugId, state.inventory[drugId]);
    }
    const space = getInventorySpace(state);
    if (space > 0 && state.cash > reserve / 5) {
      const best = DRUGS.filter(d => state.prices[d.id] <= state.cash && d.category !== 'extreme')
        .sort((a, b) => (state.prices[a.id] / a.maxPrice) - (state.prices[b.id] / b.maxPrice))[0];
      if (best && state.prices[best.id] / best.maxPrice < 0.4) {
        const qty = Math.min(Math.floor(state.cash * 0.6 / state.prices[best.id]), space);
        if (qty > 0) buyDrug(state, best.id, qty);
      }
    }

    // Storage scales the trade
    if (state.cash > 400_000 && !state.properties[state.location.id]?.includes('stash_large')) buyProperty(state, 'stash_large');

    // Head to a plug city we can still work with, otherwise wander
    const targets = NPC_DEALERS.filter(d => {
      const st = state.dealers[d.id]?.status;
      if (st === 'allied') return true;
      if (st === 'neutral') return state.cash >= d.tributeCost * 3;
      if (st === 'defeated') {
        const t = state.territories[d.location];
        const next = t && TERRITORY_LEVELS.find(l => l.level === (t.level ?? 1) + 1);
        return !!next && state.cash > next.upgradeCost * 1.5 + reserve;
      }
      return false;
    }).filter(d => d.location !== state.location.id);
    if (targets.length > 0 && rng() < 0.6) {
      const t = pick(targets, rng);
      const loc = LOCATIONS.find(l => l.id === t.location)!;
      if ((loc.travelCost || 0) < state.cash * 0.2) { travel(state, t.location); return; }
    }
    const others = LOCATIONS.filter(l => l.id !== state.location.id && (l.travelCost || 0) < state.cash * 0.1);
    if (others.length > 0) travel(state, pick(others, rng).id);
    else stayNight(state);
  },
};

// ============================================
// Strategy Registry
// ============================================
const ALL_STRATEGIES: Strategy[] = [
  RandomStrategy,
  GreedyStrategy,
  FentanylRushStrategy,
  StayAndGrindStrategy,
  BankerStrategy,
  PropertyMogulStrategy,
  HeatManagerStrategy,
  DealerNetworkStrategy,
  OptimalTraderStrategy,
  MarathonStrategy,
  KingpinStrategy,
];

/** What a sensible human does between turns: patch up when hurt */
function survivalHabits(state: GameState): void {
  if (state.health < 45 && state.cash > 4000) {
    const medkit = CITY_ITEMS.find(i => i.id === 'medkit');
    if (medkit) applyCityItem(state, medkit);
  }
  // Rich bots hire protection once it's a small slice of their cash
  const next = SECURITY_TIERS.find(t => t.level === (state.security || 0) + 1);
  if (next && state.cash > next.price * 3 && !process.env.NOSEC) buySecurity(state, next.level);
}

/** Fight when it's winnable, bribe or run when it isn't, surrender before dying */
function combatChoice(state: GameState, rng: () => number, naive: boolean): string {
  if (naive) return rng() < 0.3 ? 'run' : 'fight';
  const c = state.combat!;
  const enc = c.encounter;
  const nearDeath = state.health <= enc.enemyDamage * 1.5;
  if (nearDeath) {
    if (enc.bribeCost > 0 && state.cash > 0) return 'bribe';
    return getFleeChance(state) >= 0.6 ? 'run' : 'surrender';
  }
  const sec = getSecurity(state);
  const hitsToKill = c.enemyHP / Math.max(1, state.weapon.damage * state.weapon.accuracy + (sec ? sec.damage * 0.85 : 0));
  const hitsToDie = state.health / Math.max(1, enc.enemyDamage * enc.enemyAccuracy * (1 - (sec?.reduction || 0)));
  if (hitsToKill < hitsToDie * 0.7) return 'fight';
  if (enc.bribeCost > 0 && enc.bribeCost <= 0.2) return 'bribe';
  return 'run';
}

// ============================================
// Game Runner
// ============================================
function runOneGame(
  gameSeed: number,
  strategy: Strategy,
  mode: 'classic' | 'endless',
  maxDays: number,
): GameResult {
  const rng = mulberry32(gameSeed);
  const originalRandom = Math.random;
  Math.random = rng;

  try {
    const state = createGameState(mode, simPace);
    const effectiveMaxDays = mode === 'endless' ? maxDays : state.maxDays;
    let peakNetWorth = getNetWorth(state);
    let peakHeat = 0;
    let everUsedBank = false;
    let heatItemsBought = 0;
    const drugTrades: Record<string, { bought: number; sold: number; profit: number }> = {};

    // Track heat item purchases by watching cash drops after applyCityItem
    const origApply = applyCityItem;

    while (!state.gameOver && state.day <= effectiveMaxDays) {
      // Resolve pending combat
      if (state.combat) {
        let rounds = 0;
        while (state.combat && !state.combat.resolved && rounds < 20) {
          combatAction(state, combatChoice(state, rng, strategy.name === 'random'));
          rounds++;
        }
        if (state.combat && !state.combat.resolved) state.combat = null;
        if (state.gameOver) break;
        continue;
      }

      const dayBefore = state.day;
      const heatItemsBefore = state.heatReduceUses || 0;

      if (strategy.name !== 'random') survivalHabits(state);
      strategy.turn(state, rng);

      // Track metrics
      heatItemsBought += (state.heatReduceUses || 0) - heatItemsBefore;
      if (state.bank > 0) everUsedBank = true;
      peakHeat = Math.max(peakHeat, state.heat);
      const nw = getNetWorth(state);
      peakNetWorth = Math.max(peakNetWorth, nw);

      // Safety: force stayNight if day didn't advance
      if (state.day === dayBefore && !state.gameOver) {
        stayNight(state);
      }
    }

    // Force game over for endless mode cap
    if (!state.gameOver && state.day > effectiveMaxDays) {
      state.gameOver = true;
      state.gameOverReason = "Time's up!";
    }

    // Determine death cause
    let deathCause = 'timeout';
    if (state.health <= 0) {
      const reason = state.gameOverReason.toLowerCase();
      if (reason.includes('loan') || reason.includes('shark')) deathCause = 'loan_shark';
      else if (reason.includes('strike') || reason.includes('federal') || reason.includes('raid')) deathCause = 'gov_strike';
      else if (reason.includes('killed')) deathCause = 'combat';
      else deathCause = 'other';
    } else if (!state.gameOverReason.includes('Time')) {
      deathCause = 'survived';
    }

    // Find most traded/profitable drug
    let mostTradedDrug = 'none';
    let mostProfitableDrug = 'none';

    return {
      strategy: strategy.name,
      mode,
      seed: gameSeed,
      daysPlayed: state.day,
      finalNetWorth: getNetWorth(state),
      finalCash: state.cash,
      finalBank: state.bank,
      finalDebt: state.debt,
      finalHealth: state.health,
      peakNetWorth,
      peakHeat,
      died: state.health <= 0,
      deathCause,
      score: calculateScore(state),
      totalDrugsMoved: state.totalDrugsMoved,
      totalProfit: state.totalProfit,
      kills: state.kills,
      governmentStrikes: state.governmentStrikes,
      usedBank: everUsedBank,
      usedProperties: Object.keys(state.properties).length > 0,
      usedPlugs: state.teammates.length > 0,
      usedDealers: Object.values(state.dealers).some(d => d.status === 'allied' || d.status === 'defeated'),
      heatItemsBought,
      mostTradedDrug,
      mostProfitableDrug,
    };
  } finally {
    Math.random = originalRandom;
  }
}

// ============================================
// Aggregation
// ============================================
function aggregateResults(results: GameResult[], strategyName: string, mode: string): StrategyAggregate {
  const n = results.length;
  const nws = results.map(r => r.finalNetWorth);
  const peakNWs = results.map(r => r.peakNetWorth);
  const heats = results.map(r => r.peakHeat);
  const scores = results.map(r => r.score);
  const days = results.map(r => r.daysPlayed);

  const deathCauses: Record<string, number> = {};
  for (const r of results) {
    deathCauses[r.deathCause] = (deathCauses[r.deathCause] || 0) + 1;
  }
  for (const k of Object.keys(deathCauses)) {
    deathCauses[k] = Math.round(deathCauses[k] / n * 1000) / 1000;
  }

  const agg: StrategyAggregate = {
    strategy: strategyName,
    mode,
    games: n,
    medianNW: Math.round(median(nws)),
    meanNW: Math.round(mean(nws)),
    p95NW: Math.round(percentile(nws, 0.95)),
    maxNW: Math.max(...nws),
    deathRate: results.filter(r => r.died).length / n,
    avgScore: Math.round(mean(scores)),
    avgDays: Math.round(mean(days) * 10) / 10,
    avgPeakHeat: Math.round(mean(heats)),
    pctHeat90: results.filter(r => r.peakHeat >= 90).length / n,
    avgGovStrikes: Math.round(mean(results.map(r => r.governmentStrikes)) * 100) / 100,
    deathCauses,
    bankUsage: results.filter(r => r.usedBank).length / n,
    propertyUsage: results.filter(r => r.usedProperties).length / n,
    plugUsage: results.filter(r => r.usedPlugs).length / n,
    dealerUsage: results.filter(r => r.usedDealers).length / n,
    avgHeatItems: Math.round(mean(results.map(r => r.heatItemsBought)) * 100) / 100,
    milestones: {
      k100: results.filter(r => r.peakNetWorth >= 100_000).length / n,
      m1: results.filter(r => r.peakNetWorth >= 1_000_000).length / n,
      m10: results.filter(r => r.peakNetWorth >= 10_000_000).length / n,
      m100: results.filter(r => r.peakNetWorth >= 100_000_000).length / n,
      b1: results.filter(r => r.peakNetWorth >= 1_000_000_000).length / n,
    },
  };

  // Survival curve for endless mode
  if (mode === 'endless') {
    const checkpoints = [30, 60, 100, 200, 365];
    agg.survivalCurve = {};
    for (const cp of checkpoints) {
      agg.survivalCurve[cp] = results.filter(r => r.daysPlayed >= cp).length / n;
    }
    // Peak NW by day checkpoint (using median of peak NW for games that reached that day)
    agg.peakNWByDay = {};
    for (const cp of checkpoints) {
      const alive = results.filter(r => r.daysPlayed >= cp);
      if (alive.length > 0) {
        agg.peakNWByDay[cp] = Math.round(median(alive.map(r => r.peakNetWorth)));
      }
    }
  }

  return agg;
}

// ============================================
// Balance Flag Detection
// ============================================
function detectBalanceFlags(aggs: StrategyAggregate[]): string[] {
  const flags: string[] = [];

  for (const a of aggs) {
    // Near-guaranteed death
    if (a.deathRate > 0.95) {
      flags.push(`${a.strategy} (${a.mode}): ${pct(a.deathRate)} death rate — near-guaranteed death`);
    }
    // Heat unmanageable
    if (a.pctHeat90 > 0.5) {
      flags.push(`${a.strategy} (${a.mode}): ${pct(a.pctHeat90)} of games hit heat ≥90 — heat may be too aggressive`);
    }
    // Gov strikes too frequent
    if (a.avgGovStrikes > 3) {
      flags.push(`${a.strategy} (${a.mode}): avg ${a.avgGovStrikes} gov strikes — strikes may be too frequent`);
    }
  }

  // Feature comparison: advanced strategies should outperform greedy
  const classicAggs = aggs.filter(a => a.mode === 'classic');
  const greedy = classicAggs.find(a => a.strategy === 'greedy');
  if (greedy) {
    const advanced = ['banker', 'property-mogul', 'heat-manager', 'dealer-network', 'optimal-trader'];
    for (const name of advanced) {
      const a = classicAggs.find(ag => ag.strategy === name);
      if (a && a.medianNW < greedy.medianNW) {
        flags.push(`${name} (classic): underperforms greedy on median NW (${money(a.medianNW)} vs ${money(greedy.medianNW)}) — ${name.replace('-', ' ')} feature may need better incentives`);
      }
    }
  }

  // Feature adoption — strategies that should use features but don't
  const banker = classicAggs.find(a => a.strategy === 'banker');
  if (banker && banker.bankUsage < 0.5) flags.push(`banker (classic): only ${pct(banker.bankUsage)} used bank — banking may be inaccessible`);

  const propMogul = classicAggs.find(a => a.strategy === 'property-mogul');
  if (propMogul && propMogul.propertyUsage < 0.3) flags.push(`property-mogul (classic): only ${pct(propMogul.propertyUsage)} bought properties — properties too expensive?`);

  const dealer = classicAggs.find(a => a.strategy === 'dealer-network');
  if (dealer && dealer.dealerUsage < 0.3) flags.push(`dealer-network (classic): only ${pct(dealer.dealerUsage)} allied with dealers — tribute cost too high?`);

  const heatMgr = classicAggs.find(a => a.strategy === 'heat-manager');
  if (heatMgr && heatMgr.avgHeatItems < 1) flags.push(`heat-manager (classic): avg ${heatMgr.avgHeatItems} heat items bought — items too expensive or cooldowns too long?`);

  // Endless mode survival
  const endlessAggs = aggs.filter(a => a.mode === 'endless');
  const marathon = endlessAggs.find(a => a.strategy === 'marathon');
  if (marathon) {
    if (marathon.survivalCurve && marathon.survivalCurve[60] < 0.5) {
      flags.push(`marathon (endless): only ${pct(marathon.survivalCurve[60])} survive to day 60 — endless mode too lethal`);
    }
    if (marathon.milestones.b1 === 0) {
      flags.push(`marathon (endless, 365 days): 0% reached $1B — economy ceiling may be too low for billionaire achievement`);
    }
    if (marathon.milestones.m100 === 0) {
      flags.push(`marathon (endless, 365 days): 0% reached $100M — late-game wealth scaling insufficient`);
    }
  }

  // No $1B in any mode
  const anyBillionaire = aggs.some(a => a.milestones.b1 > 0);
  if (!anyBillionaire) {
    flags.push(`No strategy in any mode reached $1B — economy has a hard ceiling`);
  }

  // Drug economy: check if any strategy ever reaches $10M+ (market depth sufficient?)
  const anyTenMil = aggs.some(a => a.milestones.m10 > 0);
  if (!anyTenMil) {
    flags.push(`No strategy reached $10M — mid-game wealth scaling may be too slow`);
  }

  return flags;
}

// ============================================
// Report Generator
// ============================================
function generateReport(classicAggs: StrategyAggregate[], endlessAggs: StrategyAggregate[], flags: string[], elapsed: number, seed: number): string {
  const lines: string[] = [];
  const now = new Date().toISOString().split('T')[0];
  const gamesPerStrat = classicAggs[0]?.games || endlessAggs[0]?.games || 0;

  lines.push(`# DrugWarzAI Simulation Report`);
  lines.push(`Generated: ${now} | Games: ${gamesPerStrat.toLocaleString()}/strategy | Seed: ${seed} | Elapsed: ${(elapsed / 1000).toFixed(1)}s`);
  lines.push('');

  // Classic mode
  lines.push('## Classic Mode (30 days)');
  lines.push('');

  // Strategy rankings
  const sorted = [...classicAggs].sort((a, b) => b.medianNW - a.medianNW);
  lines.push('### Strategy Rankings (by median net worth)');
  lines.push('| Strategy | Median NW | Mean NW | P95 NW | Max NW | Death% | Avg Score |');
  lines.push('|----------|-----------|---------|--------|--------|--------|-----------|');
  for (const a of sorted) {
    lines.push(`| ${a.strategy} | ${money(a.medianNW)} | ${money(a.meanNW)} | ${money(a.p95NW)} | ${money(a.maxNW)} | ${pct(a.deathRate)} | ${a.avgScore.toLocaleString()} |`);
  }
  lines.push('');

  // Death causes
  lines.push('### Death Causes (% of games)');
  lines.push('| Strategy | Combat | Loan Shark | Gov Strike | Other | Survived | Timeout |');
  lines.push('|----------|--------|------------|------------|-------|----------|---------|');
  for (const a of sorted) {
    const dc = a.deathCauses;
    lines.push(`| ${a.strategy} | ${pct(dc['combat'] || 0)} | ${pct(dc['loan_shark'] || 0)} | ${pct(dc['gov_strike'] || 0)} | ${pct(dc['other'] || 0)} | ${pct(dc['survived'] || 0)} | ${pct(dc['timeout'] || 0)} |`);
  }
  lines.push('');

  // Feature adoption
  lines.push('### Feature Adoption (% of games)');
  lines.push('| Strategy | Bank | Properties | Plugs | Dealers | Avg Heat Items |');
  lines.push('|----------|------|------------|-------|---------|----------------|');
  for (const a of sorted) {
    lines.push(`| ${a.strategy} | ${pct(a.bankUsage)} | ${pct(a.propertyUsage)} | ${pct(a.plugUsage)} | ${pct(a.dealerUsage)} | ${a.avgHeatItems} |`);
  }
  lines.push('');

  // Heat analysis
  lines.push('### Heat Analysis');
  lines.push('| Strategy | Avg Peak Heat | % Heat≥90 | Avg Gov Strikes |');
  lines.push('|----------|---------------|-----------|-----------------|');
  for (const a of sorted) {
    lines.push(`| ${a.strategy} | ${a.avgPeakHeat} | ${pct(a.pctHeat90)} | ${a.avgGovStrikes} |`);
  }
  lines.push('');

  // Milestones
  lines.push('### Wealth Milestones (% of games reaching peak NW threshold)');
  lines.push('| Strategy | $100k | $1M | $10M | $100M | $1B |');
  lines.push('|----------|-------|-----|------|-------|-----|');
  for (const a of sorted) {
    const m = a.milestones;
    lines.push(`| ${a.strategy} | ${pct(m.k100)} | ${pct(m.m1)} | ${pct(m.m10)} | ${pct(m.m100)} | ${pct(m.b1)} |`);
  }
  lines.push('');

  // Endless mode
  lines.push('## Endless Mode (365 day cap)');
  lines.push('');

  const endlessSorted = [...endlessAggs].sort((a, b) => b.medianNW - a.medianNW);
  lines.push('### Strategy Rankings');
  lines.push('| Strategy | Median NW | Mean NW | P95 NW | Max NW | Death% | Avg Days | Avg Score |');
  lines.push('|----------|-----------|---------|--------|--------|--------|----------|-----------|');
  for (const a of endlessSorted) {
    lines.push(`| ${a.strategy} | ${money(a.medianNW)} | ${money(a.meanNW)} | ${money(a.p95NW)} | ${money(a.maxNW)} | ${pct(a.deathRate)} | ${a.avgDays} | ${a.avgScore.toLocaleString()} |`);
  }
  lines.push('');

  // Survival curves
  lines.push('### Survival Rate (% alive at day)');
  lines.push('| Strategy | Day 30 | Day 60 | Day 100 | Day 200 | Day 365 |');
  lines.push('|----------|--------|--------|---------|---------|---------|');
  for (const a of endlessSorted) {
    const sc = a.survivalCurve || {};
    lines.push(`| ${a.strategy} | ${pct(sc[30] || 0)} | ${pct(sc[60] || 0)} | ${pct(sc[100] || 0)} | ${pct(sc[200] || 0)} | ${pct(sc[365] || 0)} |`);
  }
  lines.push('');

  // Endless milestones
  lines.push('### Wealth Milestones (endless)');
  lines.push('| Strategy | $100k | $1M | $10M | $100M | $1B |');
  lines.push('|----------|-------|-----|------|-------|-----|');
  for (const a of endlessSorted) {
    const m = a.milestones;
    lines.push(`| ${a.strategy} | ${pct(m.k100)} | ${pct(m.m1)} | ${pct(m.m10)} | ${pct(m.m100)} | ${pct(m.b1)} |`);
  }
  lines.push('');

  // Balance flags
  lines.push('## Balance Flags');
  lines.push('');
  if (flags.length === 0) {
    lines.push('No balance issues detected.');
  } else {
    for (const flag of flags) {
      lines.push(`- ${flag}`);
    }
  }
  lines.push('');

  return lines.join('\n');
}

// ============================================
// Main
// ============================================
interface SimArgs {
  games: number;
  seed: number;
  endlessDays: number;
  strategies: string[] | null;
  modes: Array<'classic' | 'endless'>;
  out: string;
  pace: Pace;
}

function parseArgs(): SimArgs {
  const args = process.argv.slice(2);
  const parsed: SimArgs = {
    games: 1000, seed: 42, endlessDays: 365, strategies: null,
    modes: ['classic', 'endless'], out: join(__dirname, 'sim-results.md'), pace: 'street',
  };
  for (let i = 0; i < args.length; i++) {
    const next = args[i + 1];
    if (args[i] === '--games' && next) { parsed.games = parseInt(next, 10); i++; }
    else if (args[i] === '--seed' && next) { parsed.seed = parseInt(next, 10); i++; }
    else if (args[i] === '--endless-days' && next) { parsed.endlessDays = parseInt(next, 10); i++; }
    else if (args[i] === '--strategy' && next) { parsed.strategies = next.split(','); i++; }
    else if (args[i] === '--mode' && next) { parsed.modes = [next as 'classic' | 'endless']; i++; }
    else if (args[i] === '--out' && next) { parsed.out = next; i++; }
    else if (args[i] === '--pace' && next) { parsed.pace = next as Pace; i++; }
  }
  return parsed;
}

async function main() {
  const opts = parseArgs();
  simPace = opts.pace;
  const { games: GAMES_PER_STRATEGY, seed: SEED, endlessDays: ENDLESS_MAX_DAYS } = opts;
  const strategies = opts.strategies
    ? ALL_STRATEGIES.filter(s => opts.strategies!.includes(s.name))
    : ALL_STRATEGIES;
  const startTime = Date.now();
  const allAggs: StrategyAggregate[] = [];
  const classicAggs: StrategyAggregate[] = [];
  const endlessAggs: StrategyAggregate[] = [];

  const modes = opts.modes;

  for (const mode of modes) {
    const maxDays = mode === 'endless' ? ENDLESS_MAX_DAYS : 30;
    for (const strategy of strategies) {
      const results: GameResult[] = [];
      const seedRng = mulberry32(SEED);

      process.stdout.write(`  ${strategy.name} (${mode})...`);
      const t0 = Date.now();

      for (let i = 0; i < GAMES_PER_STRATEGY; i++) {
        const gameSeed = Math.floor(seedRng() * 2147483647);
        results.push(runOneGame(gameSeed, strategy, mode, maxDays));
      }

      const agg = aggregateResults(results, strategy.name, mode);
      allAggs.push(agg);
      if (mode === 'classic') classicAggs.push(agg);
      else endlessAggs.push(agg);

      const elapsed = Date.now() - t0;
      process.stdout.write(` ${elapsed}ms (${money(agg.medianNW)} median)\n`);
    }
  }

  const totalElapsed = Date.now() - startTime;
  const flags = detectBalanceFlags(allAggs);

  // Generate and write report
  const report = generateReport(classicAggs, endlessAggs, flags, totalElapsed, SEED);
  const outPath = opts.out;
  writeFileSync(outPath, report);

  console.log(`\nReport written to: ${outPath}`);
  console.log(`Total: ${(totalElapsed / 1000).toFixed(1)}s | ${GAMES_PER_STRATEGY * strategies.length * modes.length} games`);

  if (flags.length > 0) {
    console.log(`\n⚠ ${flags.length} balance flag(s) detected:`);
    for (const f of flags) console.log(`  - ${f}`);
  }
}

main().catch(err => { console.error(err); process.exit(1); });
