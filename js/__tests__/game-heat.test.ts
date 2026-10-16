import { describe, it, expect, vi, afterEach } from 'bun:test';
import { buyDrug, sellDrug, stayNight, travel, getHeatDecay } from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';

afterEach(() => vi.restoreAllMocks());

/** Mirrors transactionHeat(): sqrt(qty) * drug heat * volume multiplier * 0.7, at least 1 */
const expectedHeat = (qty: number, drugHeat: number, volMult = 1) =>
  Math.max(1, Math.round(Math.sqrt(qty) * drugHeat * volMult * 0.7));

describe('transaction heat (via buyDrug)', () => {
  const cases: [string, number, number][] = [
    ['fentanyl', 8, 1], ['fentanyl', 8, 3], ['cocaine', 4, 10], ['weed', 1, 1],
    ['weed', 1, 5], ['heroin', 5, 4], ['meth', 5, 9],
  ];
  for (const [drug, drugHeat, qty] of cases) {
    it(`${drug} (heat ${drugHeat}) x${qty}`, () => {
      const state = createTestState({ cash: 5_000_000 });
      buyDrug(state, drug, qty);
      expect(state.heat).toBe(expectedHeat(qty, drugHeat));
    });
  }

  it('every trade adds at least 1 heat', () => {
    const state = createTestState({ cash: 500000 });
    buyDrug(state, 'weed', 1);
    expect(state.heat).toBe(1);
  });

  it('100 cocaine is a big move but not a full heat bar', () => {
    const state = createTestState({ cash: 50_000_000, inventorySize: 1000 });
    buyDrug(state, 'cocaine', 100);
    // sqrt(100) * 4 * 1.15 (now 100 moved) * 0.7
    expect(state.heat).toBe(32);
  });
});

describe('volume heat multiplier', () => {
  for (const [moved, mult] of [[50, 1], [100, 1.15], [300, 1.3], [700, 1.5]] as const) {
    it(`${mult}x once ${moved}+ units have moved`, () => {
      const state = createTestState({ cash: 5_000_000, totalDrugsMoved: moved });
      buyDrug(state, 'cocaine', 9);
      expect(state.heat).toBe(expectedHeat(9, 4, mult));
    });
  }
});

describe('heat decay per day', () => {
  it('laying low (stayNight) cools 10 + 12% of heat', () => {
    const state = createTestState({ heat: 50 });
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.heat).toBe(50 - 16);
  });

  it('travel cools 5 + 7% of heat', () => {
    const state = createTestState({ heat: 50 });
    mockRandomFixed(0.99);
    travel(state, 'miami');
    expect(state.heat).toBe(50 - 9);
  });

  it('getHeatDecay: laying low always beats traveling', () => {
    for (const h of [0, 20, 50, 90, 100]) {
      expect(getHeatDecay(h, true)).toBeGreaterThan(getHeatDecay(h, false));
    }
  });

  it('heat does not go below 0 on stayNight', () => {
    const state = createTestState({ heat: 3 });
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.heat).toBe(0);
  });

  it('heat does not go below 0 on travel', () => {
    const state = createTestState({ heat: 5 });
    mockRandomFixed(0.99);
    travel(state, 'miami');
    expect(state.heat).toBe(0);
  });
});

describe('heat capping', () => {
  it('heat caps at 100', () => {
    const state = createTestState({ cash: 5000000, heat: 95 });
    buyDrug(state, 'fentanyl', 10);
    expect(state.heat).toBeLessThanOrEqual(100);
  });

  it('heat at 0 stays at 0 after decay', () => {
    const state = createTestState({ heat: 0 });
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.heat).toBe(0);
  });
});
