import { vi, describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { travel, stayNight } from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';
import { DRUGS, LOCATIONS } from '../../js/data.ts';

beforeEach(() => mockRandomFixed(0.99));
afterEach(() => vi.restoreAllMocks());

const medellin = LOCATIONS.find(l => l.id === 'medellin')!;
const kabul = LOCATIONS.find(l => l.id === 'kabul')!;
const miami = LOCATIONS.find(l => l.id === 'miami')!;

describe('travel', () => {
  it('changes location', () => {
    const state = createTestState();
    travel(state, 'miami');
    expect(state.location.id).toBe('miami');
  });

  it('advances day by 1', () => {
    const state = createTestState();
    expect(state.day).toBe(1);
    travel(state, 'miami');
    expect(state.day).toBe(2);
  });

  it('regenerates prices', () => {
    const state = createTestState();
    travel(state, 'miami');
    for (const drug of DRUGS) {
      expect(state.prices[drug.id]).toBeDefined();
      expect(typeof state.prices[drug.id]).toBe('number');
    }
  });

  it('regenerates purity', () => {
    const state = createTestState();
    travel(state, 'miami');
    for (const drug of DRUGS) {
      expect(state.purity[drug.id]).toBeDefined();
      expect(typeof state.purity[drug.id]).toBe('number');
      expect(state.purity[drug.id]).toBeGreaterThanOrEqual(0);
      expect(state.purity[drug.id]).toBeLessThanOrEqual(100);
    }
  });

  it('tracks city in stats.citiesVisited', () => {
    const state = createTestState();
    travel(state, 'miami');
    expect(state.stats.citiesVisited).toContain('miami');
  });

  it('does not duplicate city in citiesVisited', () => {
    const state = createTestState();
    travel(state, 'miami');
    // Travel away then back to miami
    travel(state, 'detroit');
    travel(state, 'miami');
    const miamiCount = state.stats.citiesVisited.filter((c: string) => c === 'miami').length;
    expect(miamiCount).toBe(1);
  });

  it('shows price history from your last visit when you return to a city', () => {
    const state = createTestState();
    travel(state, 'miami');
    travel(state, 'detroit');
    travel(state, 'miami');
    for (const drug of DRUGS) {
      expect(state.priceHistory[drug.id]).toBeDefined();
      expect(state.priceHistory[drug.id].length).toBeGreaterThanOrEqual(1);
    }
  });

  it('applies debt interest at 10% default rate', () => {
    const state = createTestState({ debt: 5500 });
    travel(state, 'miami');
    // debt * 1.10, rounded: Math.round(5500 * 1.10) = 6050
    expect(state.debt).toBe(Math.round(5500 * 1.10));
  });

  it('adds property income', () => {
    // stash_medium has incomePerDay: 200
    const state = createTestState({
      properties: { atlanta: ['stash_medium'] },
      debt: 0,
    });
    const cashBefore = state.cash;
    travel(state, 'miami');
    // Cash should include the 500 property income (travel to usa has 0 travelCost)
    expect(state.cash).toBe(cashBefore + 500);
  });

  it('cools heat overnight (5 + 7%)', () => {
    const state = createTestState({ heat: 20 });
    travel(state, 'miami');
    expect(state.heat).toBe(14);
  });

  it('deducts travel cost for international locations', () => {
    // medellin travelCost = 2000
    const state = createTestState({ cash: 5000, debt: 0 });
    travel(state, 'medellin');
    expect(state.cash).toBe(5000 - 2000);
  });

  it('applies speed boat discount (half travel cost)', () => {
    // medellin travelCost = 2000, with speedboat = 1000
    const state = createTestState({ cash: 5000, debt: 0, hasSpeedBoat: true });
    travel(state, 'medellin');
    expect(state.cash).toBe(5000 - Math.round(2000 * 0.5));
  });

  it('fails when traveling to same location', () => {
    const state = createTestState(); // location = atlanta
    const result = travel(state, 'atlanta');
    expect(result.success).toBe(false);
    expect(state.day).toBe(1); // day unchanged
  });

  it('fails when insufficient cash for international travel', () => {
    // kabul travelCost = 5000, state.cash = 2000
    const state = createTestState({ cash: 2000 });
    const result = travel(state, 'kabul');
    expect(result.success).toBe(false);
    expect(state.location.id).toBe('atlanta'); // location unchanged
  });

  it('triggers game over at day > maxDays', () => {
    const state = createTestState({ day: 30, maxDays: 30 });
    travel(state, 'miami');
    // day becomes 31, which is > 30
    expect(state.gameOver).toBe(true);
    expect(state.gameOverReason).toContain("Time's up");
  });

  it('triggers game over when health <= 0', () => {
    const state = createTestState({ health: 0 });
    travel(state, 'miami');
    expect(state.gameOver).toBe(true);
    expect(state.gameOverReason).toContain('died');
  });

  it('updates highestCash', () => {
    // Property income will push cash above starting highestCash
    const state = createTestState({
      cash: 10000,
      debt: 0,
      highestCash: 5000,
      properties: { atlanta: ['stash_medium'] },
    });
    travel(state, 'miami');
    // cash = 10000 + 500 property income = 10500
    expect(state.highestCash).toBe(10500);
  });
});

describe('stayNight', () => {
  it('advances day', () => {
    const state = createTestState();
    expect(state.day).toBe(1);
    stayNight(state);
    expect(state.day).toBe(2);
  });

  it('stays in same location', () => {
    const state = createTestState();
    stayNight(state);
    expect(state.location.id).toBe('atlanta');
  });

  it('applies debt interest', () => {
    const state = createTestState({ debt: 5500 });
    stayNight(state);
    expect(state.debt).toBe(Math.round(5500 * 1.10));
  });

  it('increments stats.daysInCity', () => {
    const state = createTestState();
    expect(state.stats.daysInCity).toBe(0);
    stayNight(state);
    expect(state.stats.daysInCity).toBe(1);
    stayNight(state);
    expect(state.stats.daysInCity).toBe(2);
  });
});
