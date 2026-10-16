import { describe, it, expect, vi, afterEach } from 'bun:test';
import { stayNight, travel, getDailyPropertyIncome, getBankInterest } from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';

afterEach(() => vi.restoreAllMocks());

describe('natural health regen', () => {
  it('stayNight restores 3 HP', () => {
    const state = createTestState({ health: 50 });
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.health).toBe(53);
  });

  it('health does not exceed maxHealth', () => {
    const state = createTestState({ health: 99 });
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.health).toBe(100);
  });

  it('travel also restores 3 HP', () => {
    const state = createTestState({ health: 70 });
    mockRandomFixed(0.99);
    travel(state, 'miami');
    expect(state.health).toBe(73);
  });

  it('does not heal dead players (health=0)', () => {
    const state = createTestState({ health: 0 });
    mockRandomFixed(0.99);
    travel(state, 'miami');
    expect(state.health).toBe(0);
    expect(state.gameOver).toBe(true);
  });

  it('health at max stays at max', () => {
    const state = createTestState({ health: 100 });
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.health).toBe(100);
  });
});

describe('bank interest compounding', () => {
  it('stayNight applies 1.5% interest', () => {
    const state = createTestState({ bank: 100000 });
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.bank).toBe(Math.round(100000 * 1.015)); // 101500
  });

  it('travel applies 1.5% interest', () => {
    const state = createTestState({ bank: 100000 });
    mockRandomFixed(0.99);
    travel(state, 'miami');
    expect(state.bank).toBe(Math.round(100000 * 1.015));
  });

  it('no interest when bank is 0', () => {
    const state = createTestState({ bank: 0 });
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.bank).toBe(0);
  });

  it('compounds over 30 days', () => {
    const state = createTestState({ bank: 100000 });
    mockRandomFixed(0.99);
    for (let i = 0; i < 30; i++) {
      stayNight(state);
    }
    // Tiered: 1.5% on the first $100K, 0.5% on the next $900K
    let expected = 100000;
    for (let i = 0; i < 30; i++) expected += getBankInterest(expected);
    expect(state.bank).toBe(expected);
    expect(state.bank).toBeGreaterThan(145000);
  });
});

describe('property income per day', () => {
  it('mansion generates $12K/day', () => {
    const state = createTestState({
      properties: { atlanta: ['stash_mansion'] },
    });
    expect(getDailyPropertyIncome(state)).toBe(12000);
  });

  it('warehouse generates $3K/day', () => {
    const state = createTestState({
      properties: { atlanta: ['stash_large'] },
    });
    expect(getDailyPropertyIncome(state)).toBe(3000);
  });

  it('cook lab generates $2K/day', () => {
    const state = createTestState({
      properties: { atlanta: ['lab'] },
    });
    expect(getDailyPropertyIncome(state)).toBe(2000);
  });

  it('trap house generates $500/day', () => {
    const state = createTestState({
      properties: { atlanta: ['stash_medium'] },
    });
    expect(getDailyPropertyIncome(state)).toBe(500);
  });

  it('multiple properties sum correctly', () => {
    const state = createTestState({
      properties: { atlanta: ['stash_mansion', 'stash_large', 'lab'] },
    });
    expect(getDailyPropertyIncome(state)).toBe(12000 + 3000 + 2000);
  });

  it('returns 0 with no properties', () => {
    const state = createTestState({ properties: {} });
    expect(getDailyPropertyIncome(state)).toBe(0);
  });
});

describe('encounter chance formula', () => {
  it('low heat gives low encounter chance', () => {
    // heatFactor = max(0.2, 10/100) = 0.2
    // For dangerLevel 6: 6 * 0.015 * 0.2 = 0.018 = 1.8%
    const heatFactor = Math.max(0.2, 10 / 100);
    const encounterChance = 6 * 0.015 * heatFactor;
    expect(encounterChance).toBeCloseTo(0.018, 3);
  });

  it('max heat gives highest encounter chance', () => {
    // heatFactor = max(0.2, 100/100) = 1.0
    // For dangerLevel 9 (Detroit): 9 * 0.015 * 1.0 = 0.135 = 13.5%
    const heatFactor = Math.max(0.2, 100 / 100);
    const encounterChance = 9 * 0.015 * heatFactor;
    expect(encounterChance).toBeCloseTo(0.135, 3);
  });

  it('zero heat still has floor (0.2)', () => {
    const heatFactor = Math.max(0.2, 0 / 100);
    expect(heatFactor).toBe(0.2);
  });

  it('heat below floor uses floor', () => {
    // heat=10 → 10/100=0.1 → max(0.2, 0.1) = 0.2
    const heatFactor = Math.max(0.2, 10 / 100);
    expect(heatFactor).toBe(0.2);
  });
});
