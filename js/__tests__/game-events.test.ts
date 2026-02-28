import { vi, describe, it, expect, afterEach } from 'vitest';
import { applyRandomEvent, applyWealthEvent } from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';
import { DRUGS, PROPERTIES } from '../../js/data.ts';

afterEach(() => vi.restoreAllMocks());

// ---- applyRandomEvent ----
describe('applyRandomEvent', () => {
  it('price_multiply doubles a drug price', () => {
    // mockRandomFixed(0.0) makes pick() select index 0 → 'weed'
    mockRandomFixed(0.0);
    const state = createTestState();
    const weedPriceBefore = state.prices['weed'];

    const event = {
      type: 'random',
      title: 'Price Surge',
      effect: 'price_multiply',
      multiplier: 2.0,
      getMessage: (drug: any) => `${drug.name} prices doubled!`,
    };

    const result = applyRandomEvent(state, event as any);
    expect(result).not.toBeNull();
    expect(state.prices['weed']).toBe(Math.round(weedPriceBefore * 2.0));
  });

  it('free_drugs adds drugs to inventory when space available', () => {
    // mockRandomFixed(0.0) selects index 0 among non-extreme drugs → 'weed'
    mockRandomFixed(0.0);
    const state = createTestState(); // empty inventory, inventorySize=50

    const event = {
      type: 'random',
      title: 'Free Stash',
      effect: 'free_drugs',
      amount: { min: 5, max: 5 },
      getMessage: (drug: any) => `Found some ${drug.name}!`,
    };

    const result = applyRandomEvent(state, event as any);
    expect(result).not.toBeNull();
    expect(state.inventory['weed']).toBe(5);
    expect(result!.details[0]).toContain('+5');
  });

  it('free_drugs returns null when no inventory space', () => {
    mockRandomFixed(0.0);
    // Fill inventory to capacity
    const state = createTestState({ inventory: { weed: 50 }, inventorySize: 50 });

    const event = {
      type: 'random',
      title: 'Free Stash',
      effect: 'free_drugs',
      amount: { min: 5, max: 5 },
      getMessage: (drug: any) => `Found some ${drug.name}!`,
    };

    const result = applyRandomEvent(state, event as any);
    expect(result).toBeNull();
  });

  it('free_cash adds cash to state', () => {
    mockRandomFixed(0.0);
    const state = createTestState({ cash: 1000 });

    const event = {
      type: 'random',
      title: 'Cash Find',
      effect: 'free_cash',
      message: 'Found a wallet!',
      amount: { min: 500, max: 500 },
    };

    const result = applyRandomEvent(state, event as any);
    expect(result).not.toBeNull();
    // rand(500,500) with Math.random=0.0 → Math.floor(0.0 * (500-500+1)) + 500 = 500
    expect(state.cash).toBe(1500);
  });

  it('expand_inventory increases inventorySize', () => {
    mockRandomFixed(0.0);
    const state = createTestState({ inventorySize: 50 });

    const event = {
      type: 'random',
      title: 'Storage Upgrade',
      effect: 'expand_inventory',
      amount: 10,
      message: 'Found extra storage!',
    };

    const result = applyRandomEvent(state, event as any);
    expect(result).not.toBeNull();
    expect(state.inventorySize).toBe(60);
  });

  it('heat_bump increases fentanylHeat', () => {
    mockRandomFixed(0.0);
    const state = createTestState({ fentanylHeat: 20 });

    const event = {
      type: 'random',
      title: 'Heat Spike',
      effect: 'heat_bump',
      value: 15,
      message: 'DEA is watching!',
    };

    const result = applyRandomEvent(state, event as any);
    expect(result).not.toBeNull();
    expect(state.fentanylHeat).toBe(35);
  });

  it('heat_reduce decreases fentanylHeat', () => {
    mockRandomFixed(0.0);
    const state = createTestState({ fentanylHeat: 40 });

    const event = {
      type: 'random',
      title: 'Heat Drops',
      effect: 'heat_reduce',
      value: 10,
      message: 'Things cooled off.',
    };

    const result = applyRandomEvent(state, event as any);
    expect(result).not.toBeNull();
    expect(state.fentanylHeat).toBe(30);
  });

  it('lose_specific_drug removes drug from inventory', () => {
    mockRandomFixed(0.0);
    const state = createTestState({ inventory: { cocaine: 10 } });

    const event = {
      type: 'random',
      title: 'Drug Bust',
      effect: 'lose_specific_drug',
      targetDrug: 'cocaine',
      message: 'Cocaine confiscated!',
    };

    const result = applyRandomEvent(state, event as any);
    expect(result).not.toBeNull();
    expect(state.inventory['cocaine']).toBeUndefined();
  });

  it('lose_specific_drug returns null when drug not in inventory', () => {
    mockRandomFixed(0.0);
    const state = createTestState({ inventory: {} });

    const event = {
      type: 'random',
      title: 'Drug Bust',
      effect: 'lose_specific_drug',
      targetDrug: 'cocaine',
      message: 'Cocaine confiscated!',
    };

    const result = applyRandomEvent(state, event as any);
    expect(result).toBeNull();
  });
});

// ---- applyWealthEvent ----
describe('applyWealthEvent', () => {
  it('cash_drain reduces cash by drainPct', () => {
    mockRandomFixed(0.0);
    const state = createTestState({ cash: 10000 });

    const event = {
      title: 'Mugged',
      effect: 'cash_drain',
      drainPct: 0.3,
      message: 'You got mugged!',
    };

    const result = applyWealthEvent(state, event as any);
    expect(result).not.toBeNull();
    // drain = Math.round(10000 * 0.3) = 3000, cash = 10000 - 3000 = 7000
    expect(state.cash).toBe(7000);
  });

  it('bank_drain reduces bank by drainPct', () => {
    mockRandomFixed(0.0);
    const state = createTestState({ bank: 50000 });

    const event = {
      title: 'Bank Freeze',
      effect: 'bank_drain',
      drainPct: 0.5,
      message: 'Feds froze your account!',
    };

    const result = applyWealthEvent(state, event as any);
    expect(result).not.toBeNull();
    // drain = Math.round(50000 * 0.5) = 25000
    expect(state.bank).toBe(25000);
  });

  it('inventory_loss loses a portion of each drug in inventory', () => {
    mockRandomFixed(0.0);
    const state = createTestState({
      inventory: { weed: 20, cocaine: 10 },
    });

    const event = {
      title: 'Raid',
      effect: 'inventory_loss',
      lossPct: 0.5,
      message: 'Cops raided your stash!',
    };

    const result = applyWealthEvent(state, event as any);
    expect(result).not.toBeNull();
    // weed: lose max(1, round(20*0.5)) = 10 → remaining 10
    // cocaine: lose max(1, round(10*0.5)) = 5 → remaining 5
    expect(state.inventory['weed']).toBe(10);
    expect(state.inventory['cocaine']).toBe(5);
  });

  it('heat_spike increases fentanylHeat', () => {
    mockRandomFixed(0.0);
    const state = createTestState({ fentanylHeat: 10 });

    const event = {
      title: 'Federal Investigation',
      effect: 'heat_spike',
      heatAmount: 25,
      message: 'Feds are closing in!',
    };

    const result = applyWealthEvent(state, event as any);
    expect(result).not.toBeNull();
    expect(state.fentanylHeat).toBe(35);
  });

  it('lose_property removes a property and reduces inventorySize', () => {
    // mockRandomFixed(0.0) makes pick() select index 0
    mockRandomFixed(0.0);
    const storageLocker = PROPERTIES.find(p => p.id === 'stash_small')!;
    const state = createTestState({
      properties: { atlanta: ['stash_small'] },
      inventorySize: 50 + storageLocker.storageBonus,
    });

    const event = {
      title: 'Property Seized',
      effect: 'lose_property',
      message: 'Government seized your property!',
    };

    const result = applyWealthEvent(state, event as any);
    expect(result).not.toBeNull();
    // Property removed, inventorySize reduced by storageBonus (25)
    expect(state.inventorySize).toBe(50);
    // Property entry cleaned up since the array is now empty
    expect(state.properties['atlanta']).toBeUndefined();
  });
});
