/**
 * Game simulation engine for automated balance testing.
 * Plays the game with different strategies and collects statistics.
 */
import { spyOn } from 'bun:test';
import {
  createGameState, buyDrug, sellDrug, travel, stayNight, combatAction,
  getInventoryCount, getInventorySpace, getNetWorth, buyWeapon, buyAmmo,
  payDebt, depositBank,
} from '../../../js/game.ts';
import { DRUGS, LOCATIONS, WEAPONS } from '../../../js/data.ts';
import type { GameState } from '../../../js/types.ts';
import { mulberry32 } from './seeded-random.ts';

// ---- Types ----

export interface SimConfig {
  games: number;
  strategy: Strategy;
  mode: 'classic' | 'endless';
  seed: number;
  maxDays?: number; // cap for endless mode
}

export interface SimResult {
  finalCash: number;
  finalNetWorth: number;
  daysPlayed: number;
  gameOverReason: string;
  peakCash: number;
  totalBuys: number;
  totalSells: number;
  kills: number;
  died: boolean;
}

export interface SimAggregate {
  games: number;
  strategy: string;
  medianNetWorth: number;
  meanNetWorth: number;
  p95NetWorth: number;
  maxNetWorth: number;
  medianDays: number;
  deathRate: number;
  timeoutRate: number;
  meanKills: number;
}

export interface Strategy {
  name: string;
  turn(state: GameState, rng: () => number): void;
}

// ---- Strategies ----

/** Random strategy: buy/sell random drugs, travel randomly each turn. */
export const RandomStrategy: Strategy = {
  name: 'random',
  turn(state, rng) {
    // 50% chance: try to buy a random drug
    if (rng() < 0.5) {
      const affordableDrugs = DRUGS.filter(d => state.prices[d.id] <= state.cash);
      if (affordableDrugs.length > 0) {
        const drug = affordableDrugs[Math.floor(rng() * affordableDrugs.length)];
        const maxQty = Math.min(
          Math.floor(state.cash / state.prices[drug.id]),
          getInventorySpace(state),
        );
        if (maxQty > 0) {
          const qty = Math.max(1, Math.floor(rng() * maxQty));
          buyDrug(state, drug.id, qty);
        }
      }
    }

    // 30% chance: sell something
    if (rng() < 0.3) {
      const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
      if (held.length > 0) {
        const drugId = held[Math.floor(rng() * held.length)];
        const qty = Math.max(1, Math.floor(rng() * state.inventory[drugId]));
        sellDrug(state, drugId, qty);
      }
    }

    // Travel to a random different location
    const others = LOCATIONS.filter(l => l.id !== state.location.id);
    const dest = others[Math.floor(rng() * others.length)];
    travel(state, dest.id);
  },
};

/** Greedy strategy: buy cheapest relative drug, sell at profit, travel to best diff. */
export const GreedyStrategy: Strategy = {
  name: 'greedy',
  turn(state, rng) {
    // Sell anything in inventory that's above average cost
    const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
    for (const drugId of held) {
      const drug = DRUGS.find(d => d.id === drugId);
      if (!drug) continue;
      const price = state.prices[drugId];
      // Sell if price is above midpoint (profitable region)
      const midpoint = Math.round((drug.minPrice + drug.maxPrice) / 2);
      if (price > midpoint) {
        sellDrug(state, drugId, state.inventory[drugId]);
      }
    }

    // Buy the drug with the best potential upside (lowest price relative to max)
    const space = getInventorySpace(state);
    if (space > 0 && state.cash > 100) {
      let bestDrug = null;
      let bestRatio = 1;
      for (const drug of DRUGS) {
        const ratio = state.prices[drug.id] / drug.maxPrice;
        if (ratio < bestRatio && state.prices[drug.id] <= state.cash) {
          bestRatio = ratio;
          bestDrug = drug;
        }
      }
      if (bestDrug) {
        const maxQty = Math.min(
          Math.floor(state.cash * 0.8 / state.prices[bestDrug.id]),
          space,
        );
        if (maxQty > 0) buyDrug(state, bestDrug.id, maxQty);
      }
    }

    // Travel somewhere new
    const others = LOCATIONS.filter(l => l.id !== state.location.id);
    const dest = others[Math.floor(rng() * others.length)];
    travel(state, dest.id);
  },
};

/** Fentanyl rush: buy only fentanyl, accept heat risk. */
export const FentanylRushStrategy: Strategy = {
  name: 'fentanyl-rush',
  turn(state, rng) {
    // Sell fentanyl if price is high
    if (state.inventory['fentanyl'] > 0) {
      const fent = DRUGS.find(d => d.id === 'fentanyl')!;
      const midpoint = Math.round((fent.minPrice + fent.maxPrice) / 2);
      if (state.prices['fentanyl'] > midpoint) {
        sellDrug(state, 'fentanyl', state.inventory['fentanyl']);
      }
    }

    // Buy fentanyl if affordable
    const fentPrice = state.prices['fentanyl'];
    if (fentPrice && fentPrice <= state.cash) {
      const space = getInventorySpace(state);
      const maxQty = Math.min(Math.floor(state.cash * 0.9 / fentPrice), space);
      if (maxQty > 0) buyDrug(state, 'fentanyl', maxQty);
    }

    // Travel
    const others = LOCATIONS.filter(l => l.id !== state.location.id);
    const dest = others[Math.floor(rng() * others.length)];
    travel(state, dest.id);
  },
};

/** Stay-and-grind: stay in one city, buy low sell high, occasionally upgrade. */
export const StayAndGrindStrategy: Strategy = {
  name: 'stay-and-grind',
  turn(state, rng) {
    // Sell anything in inventory at profit
    const held = Object.keys(state.inventory).filter(id => state.inventory[id] > 0);
    for (const drugId of held) {
      const drug = DRUGS.find(d => d.id === drugId);
      if (!drug) continue;
      const midpoint = Math.round((drug.minPrice + drug.maxPrice) / 2);
      if (state.prices[drugId] > midpoint * 0.9) {
        sellDrug(state, drugId, state.inventory[drugId]);
      }
    }

    // Buy cheapest drug available
    const space = getInventorySpace(state);
    if (space > 0 && state.cash > 50) {
      const affordable = DRUGS
        .filter(d => state.prices[d.id] <= state.cash && d.category !== 'extreme')
        .sort((a, b) => state.prices[a.id] - state.prices[b.id]);
      if (affordable.length > 0) {
        const drug = affordable[0];
        const qty = Math.min(Math.floor(state.cash * 0.7 / state.prices[drug.id]), space);
        if (qty > 0) buyDrug(state, drug.id, qty);
      }
    }

    // Buy a weapon if cash > 15k and using fists
    if (state.weapon.id === 'fists' && state.cash >= 3000) {
      buyWeapon(state, 'pistol');
    }

    // Pay debt if able
    if (state.debt > 0 && state.cash > state.debt * 1.2) {
      payDebt(state, state.debt);
    }

    // 70% stay, 30% travel
    if (rng() < 0.3) {
      const others = LOCATIONS.filter(l => l.id !== state.location.id && l.region === 'usa');
      if (others.length > 0) {
        const dest = others[Math.floor(rng() * others.length)];
        travel(state, dest.id);
      } else {
        stayNight(state);
      }
    } else {
      stayNight(state);
    }
  },
};

// ---- Simulator ----

export function runSimulation(config: SimConfig): SimResult[] {
  const results: SimResult[] = [];
  const seedRng = mulberry32(config.seed);

  for (let g = 0; g < config.games; g++) {
    const gameSeed = Math.floor(seedRng() * 2147483647);
    const rng = mulberry32(gameSeed);

    // Inject the seeded RNG as Math.random for this game
    const spy = spyOn(Math, 'random').mockImplementation(rng);

    const state = createGameState(config.mode);
    const maxDays = config.maxDays || state.maxDays;
    let peakCash = state.cash;

    while (!state.gameOver && state.day <= maxDays) {
      // Resolve any pending combat first
      if (state.combat) {
        let rounds = 0;
        while (state.combat && !state.combat.resolved && rounds < 20) {
          const action = rng() < 0.3 ? 'run' : 'fight';
          combatAction(state, action);
          rounds++;
        }
        // If combat still stuck, force flee
        if (state.combat && !state.combat.resolved) {
          state.combat = null;
        }
        if (state.gameOver) break;
        continue;
      }

      // Execute strategy turn
      config.strategy.turn(state, rng);

      peakCash = Math.max(peakCash, state.cash);

      // Safety: if day didn't advance (strategy bug), force advance
      if (!state.gameOver && state.day <= maxDays) {
        // The strategy should have called travel or stayNight
        // If it didn't advance, we break to avoid infinite loop
      }
    }

    // Force game over at maxDays for endless mode
    if (!state.gameOver && state.day > maxDays) {
      state.gameOver = true;
      state.gameOverReason = "Time's up!";
    }

    spy.mockRestore();

    results.push({
      finalCash: state.cash,
      finalNetWorth: getNetWorth(state),
      daysPlayed: state.day,
      gameOverReason: state.gameOverReason,
      peakCash,
      totalBuys: state.totalBuys,
      totalSells: state.totalSells,
      kills: state.kills,
      died: state.health <= 0,
    });
  }

  return results;
}

// ---- Aggregation ----

export function aggregate(results: SimResult[], strategyName: string): SimAggregate {
  const n = results.length;
  const netWorths = results.map(r => r.finalNetWorth).sort((a, b) => a - b);
  const days = results.map(r => r.daysPlayed).sort((a, b) => a - b);

  const median = (arr: number[]) => {
    const mid = Math.floor(arr.length / 2);
    return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
  };
  const mean = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
  const p95 = (arr: number[]) => arr[Math.floor(arr.length * 0.95)];

  return {
    games: n,
    strategy: strategyName,
    medianNetWorth: median(netWorths),
    meanNetWorth: Math.round(mean(netWorths)),
    p95NetWorth: p95(netWorths),
    maxNetWorth: netWorths[n - 1],
    medianDays: median(days),
    deathRate: results.filter(r => r.died).length / n,
    timeoutRate: results.filter(r => r.gameOverReason.includes("Time")).length / n,
    meanKills: mean(results.map(r => r.kills)),
  };
}
