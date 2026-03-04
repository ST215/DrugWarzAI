import { describe, it, expect } from 'bun:test';
import { interactDealer, payTribute, bulkDeal } from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';

// NPC_DEALERS reference:
//   escobar: location=medellin, specialDrug=cocaine, tributeCost=5000, bulkDiscount=0.7
//   professor: location=portland, specialDrug=dmt, tributeCost=3000, bulkDiscount=0.75
//
// Midpoint prices: cocaine=26500, dmt=12000, weed=700
// Default purity: 70 => purityMultiplier = 0.7 + (70/100)*0.6 = 1.12
// Starting cash: 2000, inventorySize: 100

describe('interactDealer', () => {
  it('returns neutral dialogue for a neutral dealer', () => {
    const state = createTestState();
    const result = interactDealer(state, 'escobar', 'approach');
    expect(result.success).toBe(true);
    expect(result.status).toBe('neutral');
    expect(result.message).toBe('"You want to do business in my city? Show respect first."');
  });

  it('returns allied dialogue for an allied dealer', () => {
    const state = createTestState();
    state.dealers.escobar.status = 'allied';
    const result = interactDealer(state, 'escobar', 'approach');
    expect(result.success).toBe(true);
    expect(result.status).toBe('allied');
    expect(result.message).toBe('"Mi amigo! The best product, the best prices. For you."');
  });

  it('returns hostile dialogue for a hostile dealer', () => {
    const state = createTestState();
    state.dealers.escobar.status = 'hostile';
    const result = interactDealer(state, 'escobar', 'approach');
    expect(result.success).toBe(true);
    expect(result.status).toBe('hostile');
    expect(result.message).toBe('"You dare show your face here? My men are watching."');
  });

  it('sets status to hostile and creates combat state on confront', () => {
    const state = createTestState();
    const result = interactDealer(state, 'escobar', 'confront');
    expect(result.success).toBe(true);
    expect(result.combat).toBe(true);
    expect(state.dealers.escobar.status).toBe('hostile');
    expect(state.combat).not.toBeNull();
    expect(state.combat.encounter.id).toBe('dealer_escobar');
    // enemyHP = 80 + (tributeCost / 100) = 80 + 50 = 130
    expect(state.combat.enemyHP).toBe(130);
    expect(state.combat.playerTurn).toBe(true);
    expect(state.combat.resolved).toBe(false);
  });

  it('returns failure for unknown dealer', () => {
    const state = createTestState();
    const result = interactDealer(state, 'nobody', 'approach');
    expect(result.success).toBe(false);
  });

  it('returns failure for unknown action', () => {
    const state = createTestState();
    const result = interactDealer(state, 'escobar', 'dance');
    expect(result.success).toBe(false);
    expect(result.message).toBe('Unknown action.');
  });
});

describe('payTribute', () => {
  it('deducts cost and sets status to allied', () => {
    const state = createTestState({ cash: 10000 });
    const result = payTribute(state, 'escobar', 5000);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(5000);
    expect(state.dealers.escobar.status).toBe('allied');
    expect(state.dealers.escobar.lastInteraction).toBe(state.day);
  });

  it('fails when insufficient cash', () => {
    const state = createTestState({ cash: 1000 });
    const result = payTribute(state, 'escobar', 5000);
    expect(result.success).toBe(false);
    expect(state.cash).toBe(1000); // unchanged
    expect(state.dealers.escobar.status).toBe('neutral'); // unchanged
  });

  it('uses default tributeCost when no amount specified', () => {
    // professor tributeCost = 3000
    const state = createTestState({ cash: 5000 });
    const result = payTribute(state, 'professor');
    expect(result.success).toBe(true);
    expect(state.cash).toBe(2000); // 5000 - 3000
    expect(state.dealers.professor.status).toBe('allied');
  });
});

describe('bulkDeal', () => {
  // escobar: bulkDiscount=0.7, cocaine midpoint=26500
  // discountedPrice = Math.round(26500 * 0.7) = 18550

  it('buy: applies discount, deducts cash, and adds inventory', () => {
    const state = createTestState({ cash: 50000 });
    state.dealers.escobar.status = 'allied';
    const result = bulkDeal(state, 'escobar', 'cocaine', 2, 'buy');
    expect(result.success).toBe(true);
    const discountedPrice = Math.round(26500 * 0.7); // 18550
    expect(state.cash).toBe(50000 - discountedPrice * 2);
    expect(state.inventory.cocaine).toBe(2);
    expect(state.costBasis.cocaine).toEqual({
      totalCost: discountedPrice * 2,
      totalQty: 2,
    });
  });

  it('buy: fails when not allied', () => {
    const state = createTestState({ cash: 50000 });
    // status is 'neutral' by default
    const result = bulkDeal(state, 'escobar', 'cocaine', 1, 'buy');
    expect(result.success).toBe(false);
    expect(state.cash).toBe(50000); // unchanged
  });

  it('buy: fails when insufficient cash', () => {
    const state = createTestState({ cash: 1000 });
    state.dealers.escobar.status = 'allied';
    const result = bulkDeal(state, 'escobar', 'cocaine', 1, 'buy');
    expect(result.success).toBe(false);
    expect(state.cash).toBe(1000); // unchanged
    expect(state.inventory.cocaine).toBeUndefined();
  });

  it('buy: fails when insufficient inventory space', () => {
    const state = createTestState({ cash: 500000, inventorySize: 5 });
    state.dealers.escobar.status = 'allied';
    // Try to buy 10 units but only 5 spaces available
    const result = bulkDeal(state, 'escobar', 'cocaine', 10, 'buy');
    expect(result.success).toBe(false);
    expect(state.inventory.cocaine).toBeUndefined();
  });

  it('sell: applies discount and purity multiplier', () => {
    // professor: bulkDiscount=0.75, dmt midpoint=12000
    // discountedPrice = Math.round(12000 * 0.75) = 9000
    // purity=70 => purityMultiplier = 0.7 + (70/100)*0.6 = 1.12
    // totalRevenue = Math.round(9000 * 5 * 1.12) = Math.round(50400) = 50400
    const state = createTestState({ cash: 0 });
    state.dealers.professor.status = 'allied';
    state.inventory.dmt = 5;
    const result = bulkDeal(state, 'professor', 'dmt', 5, 'sell');
    expect(result.success).toBe(true);
    const discountedPrice = Math.round(12000 * 0.75); // 9000
    const purityMultiplier = 0.7 + (70 / 100) * 0.6; // 1.12
    const expectedRevenue = Math.round(discountedPrice * 5 * purityMultiplier);
    expect(state.cash).toBe(expectedRevenue);
    expect(state.inventory.dmt).toBeUndefined(); // sold all, entry deleted
  });

  it('sell: fails when insufficient inventory', () => {
    const state = createTestState({ cash: 0 });
    state.dealers.professor.status = 'allied';
    state.inventory.dmt = 2;
    const result = bulkDeal(state, 'professor', 'dmt', 5, 'sell');
    expect(result.success).toBe(false);
    expect(state.inventory.dmt).toBe(2); // unchanged
  });
});
