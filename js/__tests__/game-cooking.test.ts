import { describe, it, expect, vi } from 'bun:test';
import {
  buyPrecursor, startCook, processCookJobs, upgradeLab,
  hasLabAt, getLabLevel, getPrecursorCount, generatePrecursorPrices,
} from '../../js/game.ts';
import { PRECURSORS, RECIPES, LAB_UPGRADES, LOCATIONS } from '../../js/data.ts';
import { createTestState } from './helpers/state-factory.ts';

// Helper: create state with a lab in Atlanta and precursor prices
function labState(overrides: Record<string, any> = {}) {
  const atlanta = LOCATIONS.find(l => l.id === 'atlanta')!;
  // Generate precursor prices for detroit (has pseudoephedrine, red_phosphorus, acetone, methylamine)
  const detroit = LOCATIONS.find(l => l.id === 'detroit')!;
  const precursorPrices: Record<string, number> = {};
  for (const p of PRECURSORS) {
    precursorPrices[p.id] = Math.round((p.minPrice + p.maxPrice) / 2);
  }
  return createTestState({
    cash: 500000,
    properties: { atlanta: ['lab'] },
    labLevels: { atlanta: 1 },
    precursorPrices,
    ...overrides,
  });
}

describe('hasLabAt', () => {
  it('returns true when player owns a lab at the location', () => {
    const state = labState();
    expect(hasLabAt(state, 'atlanta')).toBe(true);
  });

  it('returns false when no lab at the location', () => {
    const state = labState();
    expect(hasLabAt(state, 'detroit')).toBe(false);
  });

  it('returns false when no properties at all', () => {
    const state = createTestState();
    expect(hasLabAt(state, 'atlanta')).toBe(false);
  });
});

describe('getLabLevel', () => {
  it('returns 1 for a basic lab', () => {
    const state = labState();
    expect(getLabLevel(state, 'atlanta')).toBe(1);
  });

  it('returns 0 when no lab exists', () => {
    const state = createTestState();
    expect(getLabLevel(state, 'atlanta')).toBe(0);
  });

  it('returns upgraded level', () => {
    const state = labState({ labLevels: { atlanta: 3 } });
    expect(getLabLevel(state, 'atlanta')).toBe(3);
  });
});

describe('buyPrecursor', () => {
  it('deducts cash and adds to precursorInventory', () => {
    const state = labState();
    // Acetone is available everywhere including atlanta
    // Midpoint: (100 + 400) / 2 = 250
    state.precursorPrices = { acetone: 250 };
    const result = buyPrecursor(state, 'acetone', 3);
    expect(result.success).toBe(true);
    expect(state.precursorInventory.acetone).toBe(3);
    expect(state.cash).toBe(500000 - 750);
  });

  it('fails when precursor not available at location', () => {
    const state = labState();
    // Coca paste is only available in medellin, bogota, caracas — not atlanta
    const result = buyPrecursor(state, 'coca_paste', 1);
    expect(result.success).toBe(false);
  });

  it('fails when insufficient cash', () => {
    const state = labState({ cash: 100 });
    state.precursorPrices = { acetone: 250 };
    const result = buyPrecursor(state, 'acetone', 1);
    expect(result.success).toBe(false);
  });

  it('fails when insufficient inventory space', () => {
    const state = labState({ inventorySize: 2, inventory: { weed: 2 } });
    state.precursorPrices = { acetone: 250 };
    const result = buyPrecursor(state, 'acetone', 1);
    expect(result.success).toBe(false);
  });

  it('generates heat at 50% rate', () => {
    const state = labState();
    state.precursorPrices = { acetone: 250 };
    buyPrecursor(state, 'acetone', 1);
    expect(state.heat).toBeGreaterThan(0);
  });
});

describe('startCook', () => {
  it('consumes precursors and creates a cook job', () => {
    const state = labState({
      precursorInventory: {
        sassafras_oil: 2,
        acetone: 1,
      },
    });
    const result = startCook(state, 'cook_ecstasy');
    expect(result.success).toBe(true);
    expect(state.precursorInventory.sassafras_oil).toBeUndefined(); // 2 consumed
    expect(state.precursorInventory.acetone).toBeUndefined(); // 1 consumed
    expect(state.cookJobs.length).toBe(1);
    expect(state.cookJobs[0].recipeId).toBe('cook_ecstasy');
    expect(state.cookJobs[0].locationId).toBe('atlanta');
  });

  it('fails without a lab', () => {
    const state = createTestState({
      precursorInventory: { sassafras_oil: 2, acetone: 1 },
    });
    const result = startCook(state, 'cook_ecstasy');
    expect(result.success).toBe(false);
    expect(result.message).toContain('Cook Lab');
  });

  it('fails with insufficient precursors', () => {
    const state = labState({
      precursorInventory: { sassafras_oil: 1 }, // needs 2
    });
    const result = startCook(state, 'cook_ecstasy');
    expect(result.success).toBe(false);
    expect(result.message).toContain('Need');
  });

  it('fails when at max concurrent cooks (level 1 = 1)', () => {
    const state = labState({
      precursorInventory: {
        sassafras_oil: 4,
        acetone: 2,
      },
      cookJobs: [{
        id: 'existing',
        recipeId: 'cook_ecstasy',
        locationId: 'atlanta',
        daysRemaining: 1,
        totalDays: 1,
        startedDay: 1,
      }],
    });
    const result = startCook(state, 'cook_ecstasy');
    expect(result.success).toBe(false);
    expect(result.message).toContain('max capacity');
  });

  it('respects lab upgrade cook time reduction', () => {
    const state = labState({
      labLevels: { atlanta: 2 }, // Ventilation: cookTimeReduction = 1
      precursorInventory: { ergotamine: 1 },
    });
    const result = startCook(state, 'cook_acid');
    expect(result.success).toBe(true);
    // Acid cookDays = 3, reduction = 1, expected = 2
    expect(state.cookJobs[0].daysRemaining).toBe(2);
  });
});

describe('processCookJobs', () => {
  it('decrements daysRemaining', () => {
    const state = labState({
      cookJobs: [{
        id: 'test',
        recipeId: 'cook_ecstasy',
        locationId: 'atlanta',
        daysRemaining: 2,
        totalDays: 2,
        startedDay: 1,
      }],
    });
    const events = processCookJobs(state);
    expect(state.cookJobs[0].daysRemaining).toBe(1);
    expect(events.length).toBe(0); // not done yet
  });

  it('completes cook when daysRemaining reaches 0', () => {
    const state = labState({
      cookJobs: [{
        id: 'test',
        recipeId: 'cook_ecstasy',
        locationId: 'atlanta',
        daysRemaining: 1,
        totalDays: 1,
        startedDay: 1,
      }],
    });
    // Mock Math.random to ensure success (roll > disaster threshold)
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const events = processCookJobs(state);
    vi.restoreAllMocks();

    expect(state.cookJobs.length).toBe(0); // job removed
    expect(events.length).toBe(1);
    expect(events[0].type).toBe('cook_success');
    expect(state.inventory.ecstasy).toBeGreaterThan(0);
    expect(state.totalCooks).toBe(1);
    expect(state.stats.totalCooks).toBe(1);
  });

  it('adds heat per active cook job', () => {
    const state = labState({
      cookJobs: [{
        id: 'test',
        recipeId: 'cook_ecstasy',
        locationId: 'atlanta',
        daysRemaining: 3,
        totalDays: 3,
        startedDay: 1,
      }],
    });
    processCookJobs(state);
    expect(state.heat).toBeGreaterThanOrEqual(1);
  });

  it('cancels jobs when lab no longer exists', () => {
    const state = labState({
      properties: {}, // no lab
      cookJobs: [{
        id: 'test',
        recipeId: 'cook_ecstasy',
        locationId: 'atlanta',
        daysRemaining: 1,
        totalDays: 1,
        startedDay: 1,
      }],
    });
    const events = processCookJobs(state);
    expect(state.cookJobs.length).toBe(0);
    expect(events[0].type).toBe('cook_cancelled');
  });

  it('disaster causes health loss and heat spike', () => {
    const state = labState({
      cookJobs: [{
        id: 'test',
        recipeId: 'cook_ecstasy',
        locationId: 'atlanta',
        daysRemaining: 1,
        totalDays: 1,
        startedDay: 1,
      }],
    });
    // Force disaster (roll < disaster threshold ~0.085 at level 1)
    vi.spyOn(Math, 'random').mockReturnValue(0.01);
    const events = processCookJobs(state);
    vi.restoreAllMocks();

    expect(events[0].type).toBe('cook_disaster');
    expect(state.health).toBeLessThan(100);
    expect(state.stats.cookDisasters).toBe(1);
  });
});

describe('upgradeLab', () => {
  it('upgrades from level 1 to level 2', () => {
    const state = labState();
    const result = upgradeLab(state);
    expect(result.success).toBe(true);
    expect(state.labLevels.atlanta).toBe(2);
    expect(state.cash).toBe(500000 - 25000);
  });

  it('fails without enough cash', () => {
    const state = labState({ cash: 100 });
    const result = upgradeLab(state);
    expect(result.success).toBe(false);
  });

  it('fails without a lab at current location', () => {
    const state = createTestState({ cash: 500000 });
    const result = upgradeLab(state);
    expect(result.success).toBe(false);
  });

  it('fails at max level', () => {
    const state = labState({ labLevels: { atlanta: 4 } });
    const result = upgradeLab(state);
    expect(result.success).toBe(false);
    expect(result.message).toContain('max level');
  });
});

describe('getPrecursorCount', () => {
  it('returns total precursor units', () => {
    const state = labState({
      precursorInventory: { acetone: 3, red_phosphorus: 2 },
    });
    expect(getPrecursorCount(state)).toBe(5);
  });

  it('returns 0 when empty', () => {
    const state = labState();
    expect(getPrecursorCount(state)).toBe(0);
  });
});

describe('generatePrecursorPrices', () => {
  it('generates prices only for precursors available at location', () => {
    const detroit = LOCATIONS.find(l => l.id === 'detroit')!;
    const prices = generatePrecursorPrices(detroit);
    // Detroit has: pseudoephedrine, acetone, red_phosphorus, methylamine
    expect(prices.pseudoephedrine).toBeDefined();
    expect(prices.acetone).toBeDefined();
    expect(prices.red_phosphorus).toBeDefined();
    expect(prices.methylamine).toBeDefined();
    // Should NOT have coca_paste (medellin/bogota/caracas only)
    expect(prices.coca_paste).toBeUndefined();
  });

  it('prices are within min/max range', () => {
    const detroit = LOCATIONS.find(l => l.id === 'detroit')!;
    for (let i = 0; i < 20; i++) {
      const prices = generatePrecursorPrices(detroit);
      for (const p of PRECURSORS) {
        if (prices[p.id] !== undefined) {
          expect(prices[p.id]).toBeGreaterThanOrEqual(p.minPrice);
          expect(prices[p.id]).toBeLessThanOrEqual(p.maxPrice);
        }
      }
    }
  });
});

describe('cooked purity integration', () => {
  it('cooked drugs sell at their cooked purity, not the street purity', async () => {
    const { sellDrug } = await import('../../js/game.ts');
    const state = labState({
      inventory: { meth: 5 },
      stockPurity: { meth: 95 },
      purity: { meth: 50 },
      prices: { meth: 10000 },
    });
    const result = sellDrug(state, 'meth', 1);
    expect(result.success).toBe(true);
    // Purity 95 → multiplier = 0.7 + (95/100) * 0.6 = 1.27
    // Revenue = 10000 * 1 * 1.27 = 12700
    expect(state.cash).toBe(500000 + 12700);
  });

  it('clears stock purity when all stock sold', async () => {
    const { sellDrug } = await import('../../js/game.ts');
    const state = labState({
      inventory: { meth: 1 },
      stockPurity: { meth: 90 },
      prices: { meth: 10000 },
    });
    sellDrug(state, 'meth', 1);
    expect(state.stockPurity.meth).toBeUndefined();
  });
});
