import { describe, it, expect, vi, afterEach } from 'bun:test';
import { buyDrug, sellDrug, stayNight, travel } from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';

afterEach(() => vi.restoreAllMocks());

describe('transaction heat (via buyDrug)', () => {
  it('fentanyl heat=8 with qty=1', () => {
    const state = createTestState({ cash: 500000 });
    buyDrug(state, 'fentanyl', 1);
    // ceil(sqrt(1)) * 8 * 1.0 = 1 * 8 = 8
    expect(state.heat).toBe(8);
  });

  it('fentanyl heat=8 with qty=3', () => {
    const state = createTestState({ cash: 500000 });
    buyDrug(state, 'fentanyl', 3);
    // ceil(sqrt(3)) * 8 * 1.0 = 2 * 8 = 16
    expect(state.heat).toBe(16);
  });

  it('cocaine heat=4 with qty=10', () => {
    const state = createTestState({ cash: 5000000 });
    buyDrug(state, 'cocaine', 10);
    // ceil(sqrt(10)) * 4 * 1.0 = 4 * 4 = 16
    expect(state.heat).toBe(16);
  });

  it('weed heat=1 is minimal', () => {
    const state = createTestState({ cash: 500000 });
    buyDrug(state, 'weed', 1);
    // ceil(sqrt(1)) * 1 * 1.0 = 1
    expect(state.heat).toBe(1);
  });

  it('weed heat=1 with qty=5 uses sqrt scaling', () => {
    const state = createTestState({ cash: 500000 });
    buyDrug(state, 'weed', 5);
    // ceil(sqrt(5)) * 1 * 1.0 = 3 * 1 = 3
    expect(state.heat).toBe(3);
  });

  it('heroin heat=5 with qty=4', () => {
    const state = createTestState({ cash: 500000 });
    buyDrug(state, 'heroin', 4);
    // ceil(sqrt(4)) * 5 * 1.0 = 2 * 5 = 10
    expect(state.heat).toBe(10);
  });

  it('meth heat=5 with qty=9', () => {
    const state = createTestState({ cash: 500000 });
    buyDrug(state, 'meth', 9);
    // ceil(sqrt(9)) * 5 * 1.0 = 3 * 5 = 15
    expect(state.heat).toBe(15);
  });
});

describe('volume heat multiplier', () => {
  it('no multiplier below 100 total moved', () => {
    const state = createTestState({ cash: 500000, totalDrugsMoved: 50 });
    buyDrug(state, 'weed', 1);
    // volMult = 1.0, ceil(sqrt(1)) * 1 * 1.0 = 1
    expect(state.heat).toBe(1);
  });

  it('1.15x multiplier at 100+ total moved', () => {
    const state = createTestState({ cash: 500000, totalDrugsMoved: 100 });
    buyDrug(state, 'weed', 4);
    // volMult = 1.15 (already at 100), ceil(sqrt(4)) * 1 * 1.15 = 2 * 1.15 = 2.3 => round = 2
    expect(state.heat).toBe(2);
  });

  it('1.30x multiplier at 300+ total moved', () => {
    const state = createTestState({ cash: 500000, totalDrugsMoved: 300 });
    buyDrug(state, 'weed', 4);
    // volMult = 1.30, ceil(sqrt(4)) * 1 * 1.30 = 2 * 1.30 = 2.6 => round = 3
    expect(state.heat).toBe(3);
  });

  it('1.50x multiplier at 700+ total moved', () => {
    const state = createTestState({ cash: 500000, totalDrugsMoved: 700 });
    buyDrug(state, 'weed', 4);
    // volMult = 1.50, ceil(sqrt(4)) * 1 * 1.50 = 2 * 1.50 = 3.0 => round = 3
    expect(state.heat).toBe(3);
  });
});

describe('heat decay per day', () => {
  it('stayNight reduces heat by 7', () => {
    const state = createTestState({ heat: 50 });
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.heat).toBe(43);
  });

  it('travel reduces heat by 7', () => {
    const state = createTestState({ heat: 50 });
    mockRandomFixed(0.99);
    travel(state, 'miami');
    expect(state.heat).toBe(43);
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
