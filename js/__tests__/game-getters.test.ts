import { describe, it, expect, vi, afterEach } from 'bun:test';
import {
  createGameState,
  getInventoryCount,
  getInventorySpace,
  getInventoryValue,
  getNetWorth,
  getOwnedProperties,
  getDailyPropertyIncome,
  getTotalStorageBonus,
  getAvgCost,
  getPriceChange,
  getSessionHighLow,
  getDrugById,
  calculateScore,
} from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';

describe('getInventoryCount', () => {
  it('returns 0 for empty inventory', () => {
    const state = createTestState();
    expect(getInventoryCount(state)).toBe(0);
  });

  it('sums all inventory quantities', () => {
    const state = createTestState({ inventory: { weed: 5, cocaine: 3, acid: 2 } });
    expect(getInventoryCount(state)).toBe(10);
  });
});

describe('getInventorySpace', () => {
  it('returns full size for empty inventory', () => {
    const state = createTestState();
    expect(getInventorySpace(state)).toBe(100);
  });

  it('returns remaining space', () => {
    const state = createTestState({ inventory: { weed: 30, cocaine: 20 } });
    expect(getInventorySpace(state)).toBe(50);
  });

  it('returns 0 when inventory is full', () => {
    const state = createTestState({ inventory: { weed: 100 } });
    expect(getInventorySpace(state)).toBe(0);
  });
});

describe('getInventoryValue', () => {
  it('returns 0 for empty inventory', () => {
    const state = createTestState();
    expect(getInventoryValue(state)).toBe(0);
  });

  it('calculates value based on current prices', () => {
    const state = createTestState({ inventory: { weed: 10 } });
    // weed midpoint price = (200 + 1200) / 2 = 700
    expect(getInventoryValue(state)).toBe(700 * 10);
  });

  it('sums value across multiple drugs', () => {
    const state = createTestState({ inventory: { weed: 5, cocaine: 2 } });
    // weed: 700 * 5 = 3500, cocaine: (8000+45000)/2 = 26500 * 2 = 53000
    expect(getInventoryValue(state)).toBe(3500 + 53000);
  });
});

describe('getNetWorth', () => {
  it('equals cash + bank + inventory - debt for starting state', () => {
    const state = createTestState();
    // cash=2000, bank=0, inventory=0, debt=5500
    expect(getNetWorth(state)).toBe(2000 + 0 + 0 - 5500);
  });

  it('includes bank balance', () => {
    const state = createTestState({ bank: 10000 });
    expect(getNetWorth(state)).toBe(2000 + 10000 + 0 - 5500);
  });

  it('includes inventory value', () => {
    const state = createTestState({ inventory: { weed: 10 } });
    expect(getNetWorth(state)).toBe(2000 + 0 + 7000 - 5500);
  });

  it('can be negative with high debt', () => {
    const state = createTestState({ debt: 50000 });
    expect(getNetWorth(state)).toBeLessThan(0);
  });
});

describe('getOwnedProperties', () => {
  it('returns empty array when no properties', () => {
    const state = createTestState();
    expect(getOwnedProperties(state)).toEqual([]);
  });

  it('returns owned properties with location info', () => {
    const state = createTestState({ properties: { atlanta: ['stash_small'] } });
    const owned = getOwnedProperties(state);
    expect(owned).toHaveLength(1);
    expect(owned[0].id).toBe('stash_small');
    expect(owned[0].locationId).toBe('atlanta');
  });

  it('returns properties from multiple locations', () => {
    const state = createTestState({ properties: { atlanta: ['stash_small'], miami: ['stash_medium'] } });
    const owned = getOwnedProperties(state);
    expect(owned).toHaveLength(2);
  });
});

describe('getDailyPropertyIncome', () => {
  it('returns 0 with no properties', () => {
    const state = createTestState();
    expect(getDailyPropertyIncome(state)).toBe(0);
  });

  it('sums income from owned properties', () => {
    // stash_small has 0 income, stash_medium has 500
    const state = createTestState({ properties: { atlanta: ['stash_small', 'stash_medium'] } });
    expect(getDailyPropertyIncome(state)).toBe(0 + 500);
  });
});

describe('getTotalStorageBonus', () => {
  it('returns 0 with no properties', () => {
    const state = createTestState();
    expect(getTotalStorageBonus(state)).toBe(0);
  });

  it('sums storage bonuses', () => {
    // stash_small: 25, stash_medium: 75
    const state = createTestState({ properties: { atlanta: ['stash_small', 'stash_medium'] } });
    expect(getTotalStorageBonus(state)).toBe(25 + 75);
  });
});

describe('getAvgCost', () => {
  it('returns 0 when no cost basis', () => {
    const state = createTestState();
    expect(getAvgCost(state, 'weed')).toBe(0);
  });

  it('calculates average cost from cost basis', () => {
    const state = createTestState({
      costBasis: { weed: { totalCost: 5000, totalQty: 10 } },
    });
    expect(getAvgCost(state, 'weed')).toBe(500);
  });

  it('returns 0 when totalQty is 0', () => {
    const state = createTestState({
      costBasis: { weed: { totalCost: 0, totalQty: 0 } },
    });
    expect(getAvgCost(state, 'weed')).toBe(0);
  });
});

describe('getPriceChange', () => {
  it('returns 0 change with no price history', () => {
    const state = createTestState();
    const result = getPriceChange(state, 'weed');
    expect(result.change).toBe(0);
    expect(result.pct).toBe(0);
  });

  it('calculates delta from last history entry', () => {
    const state = createTestState({
      priceHistory: { weed: [500, 600] },
    });
    // current price for weed is 700 (midpoint), last history = 600
    const result = getPriceChange(state, 'weed');
    expect(result.change).toBe(700 - 600);
    expect(result.pct).toBeCloseTo(((700 - 600) / 600) * 100, 1);
  });
});

describe('getSessionHighLow', () => {
  it('returns current price as both high and low when no session data', () => {
    const state = createTestState();
    const result = getSessionHighLow(state, 'weed');
    expect(result.high).toBe(700); // midpoint
    expect(result.low).toBe(700);
  });

  it('returns stored session high/low', () => {
    const state = createTestState({
      sessionHighLow: { weed: { high: 1000, low: 300 } },
    });
    const result = getSessionHighLow(state, 'weed');
    expect(result.high).toBe(1000);
    expect(result.low).toBe(300);
  });
});

describe('getDrugById', () => {
  it('returns drug object by ID', () => {
    const drug = getDrugById('weed');
    expect(drug).toBeDefined();
    expect(drug!.name).toBe('Weed');
  });

  it('returns undefined for unknown ID', () => {
    expect(getDrugById('fake')).toBeUndefined();
  });
});

describe('calculateScore', () => {
  it('calculates base score from net worth', () => {
    const state = createTestState({ cash: 50000, debt: 0, bank: 0 });
    // Net worth = 50000, debt=0 bonus = +5000, no gov strikes = +2000
    // health=100 * 50 = 5000, kills=0, properties=0, classic 1.5x
    const score = calculateScore(state);
    expect(score).toBe(Math.round((50000 + 5000 + 2000 + 5000) * 1.5));
  });

  it('adds debt-free bonus when debt is 0', () => {
    const stateWithDebt = createTestState({ cash: 50000, debt: 1000, bank: 0 });
    const stateNoDebt = createTestState({ cash: 50000, debt: 0, bank: 0 });
    expect(calculateScore(stateNoDebt)).toBeGreaterThan(calculateScore(stateWithDebt));
  });

  it('adds kill bonus', () => {
    const noKills = createTestState({ cash: 50000, debt: 0, kills: 0 });
    const withKills = createTestState({ cash: 50000, debt: 0, kills: 5 });
    expect(calculateScore(withKills) - calculateScore(noKills)).toBe(Math.round(5 * 200 * 1.5));
  });

  it('adds health bonus', () => {
    const fullHealth = createTestState({ cash: 50000, debt: 0, health: 100 });
    const halfHealth = createTestState({ cash: 50000, debt: 0, health: 50 });
    expect(calculateScore(fullHealth) - calculateScore(halfHealth)).toBe(Math.round(50 * 50 * 1.5));
  });

  it('applies 1.5x multiplier for classic mode', () => {
    const classic = createTestState({ mode: 'classic', cash: 50000, debt: 0 });
    const endless = createTestState({ mode: 'endless', cash: 50000, debt: 0 });
    // Same base score but classic gets 1.5x
    const classicScore = calculateScore(classic);
    const endlessScore = calculateScore(endless);
    expect(classicScore).toBeGreaterThan(endlessScore);
  });

  it('score is never negative', () => {
    const state = createTestState({ cash: 0, debt: 100000, health: 1 });
    expect(calculateScore(state)).toBeGreaterThanOrEqual(0);
  });

  it('adds property bonus', () => {
    const noProps = createTestState({ cash: 50000, debt: 0 });
    const withProps = createTestState({ cash: 50000, debt: 0, properties: { atlanta: ['stash_small', 'stash_medium'] } });
    // Properties add to score in two ways: net worth (price: 5000+25000=30000) + count bonus (2*1000), all * 1.5 classic
    expect(calculateScore(withProps) - calculateScore(noProps)).toBe(Math.round((30000 + 2 * 1000) * 1.5));
  });

  it('no government strike bonus when strikes > 0', () => {
    const noStrikes = createTestState({ cash: 50000, debt: 0, governmentStrikes: 0 });
    const withStrikes = createTestState({ cash: 50000, debt: 0, governmentStrikes: 1 });
    expect(calculateScore(noStrikes) - calculateScore(withStrikes)).toBe(Math.round(2000 * 1.5));
  });
});

describe('createGameState', () => {
  afterEach(() => vi.restoreAllMocks());

  it('classic mode returns valid starting state', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const state = createGameState('classic');
    expect(state.day).toBe(1);
    expect(state.cash).toBe(2000);
    expect(state.debt).toBe(5500);
    expect(state.maxDays).toBe(30);
    expect(state.health).toBe(100);
    expect(state.inventorySize).toBe(100);
    expect(state.mode).toBe('classic');
    expect(state.weapon.id).toBe('knife');
    expect(state.gameOver).toBe(false);
  });

  it('endless mode returns Infinity maxDays', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const state = createGameState('endless');
    expect(state.maxDays).toBe(Infinity);
    expect(state.mode).toBe('endless');
  });

  it('starts in Atlanta', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const state = createGameState('classic');
    expect(state.location.id).toBe('atlanta');
  });
});
