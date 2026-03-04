import { describe, it, expect } from 'bun:test';
import { buyDrug, sellDrug } from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';

// Midpoint prices from data.js: weed=700, cocaine=26500, fentanyl=47500
// Default purity: 70 for all drugs
// Starting cash: 2000, inventorySize: 100

describe('buyDrug', () => {
  it('deducts cash correctly', () => {
    const state = createTestState();
    // Buy 2 weed at 700 each = 1400
    buyDrug(state, 'weed', 2);
    expect(state.cash).toBe(2000 - 1400);
  });

  it('adds to inventory', () => {
    const state = createTestState();
    buyDrug(state, 'weed', 2);
    expect(state.inventory.weed).toBe(2);
  });

  it('tracks costBasis', () => {
    const state = createTestState();
    buyDrug(state, 'weed', 2);
    expect(state.costBasis.weed).toEqual({ totalCost: 1400, totalQty: 2 });
  });

  it('updates stats (totalBuys, totalSpent, drugsBought)', () => {
    const state = createTestState();
    buyDrug(state, 'weed', 2);
    expect(state.totalBuys).toBe(1400);
    expect(state.stats.totalSpent).toBe(1400);
    expect(state.stats.drugsBought).toBe(2);
  });

  it('fails when insufficient cash', () => {
    const state = createTestState();
    // Cocaine costs 26500 each, cash is 2000
    const result = buyDrug(state, 'cocaine', 1);
    expect(result.success).toBe(false);
    expect(state.cash).toBe(2000); // unchanged
  });

  it('fails when insufficient space', () => {
    const state = createTestState();
    // inventorySize is 100, try to buy 101
    const result = buyDrug(state, 'weed', 101);
    expect(result.success).toBe(false);
    expect(state.inventory.weed).toBeUndefined(); // nothing added
  });

  it('applies territory discount', () => {
    const state = createTestState({
      cash: 100000,
      territories: { atlanta: { dealerId: 'test', discount: 0.9 } },
    });
    // Weed at 700, 2 units, 0.9 discount = Math.round(700 * 2 * 0.9) = 1260
    buyDrug(state, 'weed', 2);
    expect(state.cash).toBe(100000 - 1260);
  });

  it('increases heat for fentanyl purchases (highest heat drug)', () => {
    const state = createTestState({ cash: 500000 });
    buyDrug(state, 'fentanyl', 3);
    // sqrt scaling: ceil(sqrt(3)) * 8 = 2 * 8 = 16
    expect(state.heat).toBe(16);
  });

  it('increases heat for all drugs based on category', () => {
    const state = createTestState({ cash: 500000 });
    buyDrug(state, 'weed', 5);
    // sqrt scaling: ceil(sqrt(5)) * 1 = 3 * 1 = 3
    expect(state.heat).toBe(3);
  });

  it('adds to existing inventory quantity', () => {
    const state = createTestState({ cash: 10000, inventory: { weed: 5 } });
    buyDrug(state, 'weed', 3);
    expect(state.inventory.weed).toBe(8);
  });
});

describe('sellDrug', () => {
  it('adds revenue with purity multiplier', () => {
    // purity 70 => multiplier = 0.7 + (70/100)*0.6 = 1.12
    // revenue = Math.round(700 * 5 * 1.12) = Math.round(3920) = 3920
    const state = createTestState({ inventory: { weed: 5 } });
    sellDrug(state, 'weed', 5);
    expect(state.cash).toBe(2000 + 3920);
  });

  it('removes inventory', () => {
    const state = createTestState({ inventory: { weed: 10 } });
    sellDrug(state, 'weed', 3);
    expect(state.inventory.weed).toBe(7);
  });

  it('deletes inventory key when all sold', () => {
    const state = createTestState({ inventory: { weed: 5 } });
    sellDrug(state, 'weed', 5);
    expect(state.inventory.weed).toBeUndefined();
    expect('weed' in state.inventory).toBe(false);
  });

  it('reduces costBasis proportionally', () => {
    const state = createTestState({
      inventory: { weed: 10 },
      costBasis: { weed: { totalCost: 7000, totalQty: 10 } },
    });
    // Sell 4: avgCost = 7000/10 = 700, reduce by 700*4 = 2800
    sellDrug(state, 'weed', 4);
    expect(state.costBasis.weed.totalCost).toBe(7000 - 2800);
    expect(state.costBasis.weed.totalQty).toBe(6);
  });

  it('updates stats (totalSells, totalRevenue, drugsSold, biggestTrade)', () => {
    const state = createTestState({ inventory: { weed: 5 } });
    // revenue = Math.round(700 * 5 * 1.12) = 3920
    sellDrug(state, 'weed', 5);
    expect(state.totalSells).toBe(3920);
    expect(state.stats.totalRevenue).toBe(3920);
    expect(state.stats.drugsSold).toBe(5);
    expect(state.stats.biggestTrade).toBe(3920);
  });

  it('fails when insufficient inventory', () => {
    const state = createTestState({ inventory: { weed: 2 } });
    const result = sellDrug(state, 'weed', 5);
    expect(result.success).toBe(false);
    expect(state.inventory.weed).toBe(2); // unchanged
  });

  it('purity at 0 falls back to default 50 (falsy guard) giving 1.0x multiplier', () => {
    const state = createTestState({
      inventory: { weed: 10 },
      purity: { weed: 0 },
    });
    // purity 0 is falsy, so `state.purity[drugId] || 50` => 50
    // multiplier = 0.7 + (50/100)*0.6 = 1.0
    // revenue = Math.round(700 * 10 * 1.0) = 7000
    sellDrug(state, 'weed', 10);
    expect(state.cash).toBe(2000 + 7000);
  });

  it('purity at 100 gives 1.3x multiplier', () => {
    const state = createTestState({
      inventory: { weed: 10 },
      purity: { weed: 100 },
    });
    // revenue = Math.round(700 * 10 * 1.3) = 9100
    sellDrug(state, 'weed', 10);
    expect(state.cash).toBe(2000 + 9100);
  });

  it('purity at 70 gives correct multiplier (0.7 + 0.7*0.6 = 1.12)', () => {
    const state = createTestState({ inventory: { weed: 1 } });
    // revenue = Math.round(700 * 1 * 1.12) = 784
    sellDrug(state, 'weed', 1);
    expect(state.cash).toBe(2000 + 784);
  });

  it('increases heat for fentanyl sales (same as buy — no sell penalty)', () => {
    const state = createTestState({ inventory: { fentanyl: 2 } });
    sellDrug(state, 'fentanyl', 2);
    // sqrt scaling: ceil(sqrt(2)) * 8 = 2 * 8 = 16
    expect(state.heat).toBe(16);
  });

  it('increases heat for all drug sales', () => {
    const state = createTestState({ inventory: { weed: 3 } });
    sellDrug(state, 'weed', 3);
    // sqrt scaling: ceil(sqrt(3)) * 1 = 2 * 1 = 2
    expect(state.heat).toBe(2);
  });

  it('updates highestCash when cash exceeds current highest', () => {
    const state = createTestState({
      inventory: { weed: 10 },
      highestCash: 2000,
    });
    // Selling 10 weed at purity 70 => revenue = Math.round(700 * 10 * 1.12) = 7840
    // cash becomes 2000 + 7840 = 9840
    sellDrug(state, 'weed', 10);
    expect(state.highestCash).toBe(9840);
  });
});

describe('territory discount edge cases', () => {
  it('buys max affordable with territory discount', () => {
    // weed=700, discount=0.9 => effective price = 700*0.9 = 630
    // cash=3150 => max affordable = floor(3150/630) = 5
    const state = createTestState({
      cash: 3150,
      territories: { atlanta: { dealerId: 'test', discount: 0.9 } },
    });
    const result = buyDrug(state, 'weed', 5);
    expect(result.success).toBe(true);
    expect(state.inventory.weed).toBe(5);
    // cost = Math.round(700 * 5 * 0.9) = 3150
    expect(state.cash).toBe(0);
  });

  it('exact cash match with territory discount', () => {
    // weed=700, discount=0.9 => effective for 1 unit = Math.round(700 * 1 * 0.9) = 630
    const state = createTestState({
      cash: 630,
      territories: { atlanta: { dealerId: 'test', discount: 0.9 } },
    });
    const result = buyDrug(state, 'weed', 1);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(0);
  });

  it('1 below discounted cost fails', () => {
    // effective for 1 weed = Math.round(700 * 1 * 0.9) = 630
    const state = createTestState({
      cash: 629,
      territories: { atlanta: { dealerId: 'test', discount: 0.9 } },
    });
    const result = buyDrug(state, 'weed', 1);
    expect(result.success).toBe(false);
    expect(state.cash).toBe(629);
  });

  it('no territory means no discount (full price)', () => {
    const state = createTestState({ cash: 700 });
    buyDrug(state, 'weed', 1);
    expect(state.cash).toBe(0);
  });
});

describe('purity multiplier edge cases', () => {
  it('purity 30 gives 0.88x multiplier', () => {
    // multiplier = 0.7 + (30/100) * 0.6 = 0.7 + 0.18 = 0.88
    // revenue = Math.round(700 * 5 * 0.88) = Math.round(3080) = 3080
    const state = createTestState({
      inventory: { weed: 5 },
      purity: { weed: 30 },
    });
    sellDrug(state, 'weed', 5);
    expect(state.cash).toBe(2000 + 3080);
  });

  it('sell all clears inventory entry and costBasis', () => {
    const state = createTestState({
      inventory: { cocaine: 3 },
      costBasis: { cocaine: { totalCost: 60000, totalQty: 3 } },
    });
    sellDrug(state, 'cocaine', 3);
    expect(state.inventory.cocaine).toBeUndefined();
    expect('cocaine' in state.inventory).toBe(false);
    expect(state.costBasis.cocaine).toBeUndefined();
  });
});

describe('inventory space edge cases', () => {
  it('buy fills exact remaining space', () => {
    // inventorySize=100, already have 95 items, buy 5 more
    const state = createTestState({
      cash: 100000,
      inventory: { weed: 95 },
    });
    const result = buyDrug(state, 'weed', 5);
    expect(result.success).toBe(true);
    expect(state.inventory.weed).toBe(100);
  });

  it('buy 1 over capacity fails', () => {
    const state = createTestState({
      cash: 100000,
      inventory: { weed: 95 },
    });
    const result = buyDrug(state, 'weed', 6);
    expect(result.success).toBe(false);
    expect(state.inventory.weed).toBe(95); // unchanged
  });
});
