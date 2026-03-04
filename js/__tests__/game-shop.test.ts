import { describe, it, expect } from 'bun:test';
import { buyWeapon, buyProperty, applyCityItem } from '../../js/game.ts';
import { WEAPONS, PROPERTIES } from '../../js/data.ts';
import { createTestState } from './helpers/state-factory.ts';

// ---- buyWeapon ----
describe('buyWeapon', () => {
  it('buys a weapon and deducts cash', () => {
    const state = createTestState({ cash: 10000 });
    const result = buyWeapon(state, 'pistol');
    expect(result.success).toBe(true);
    expect(state.weapon.id).toBe('pistol');
    expect(state.cash).toBe(10000 - 3000); // pistol costs 3000
  });

  it('fails when weapon not found', () => {
    const state = createTestState({ cash: 10000 });
    const result = buyWeapon(state, 'fake_weapon');
    expect(result.success).toBe(false);
  });

  it('fails when insufficient cash', () => {
    const state = createTestState({ cash: 100 });
    const result = buyWeapon(state, 'pistol');
    expect(result.success).toBe(false);
    expect(state.cash).toBe(100); // unchanged
  });

  it('fails when already owning the same weapon', () => {
    const pistol = WEAPONS.find(w => w.id === 'pistol')!;
    const state = createTestState({ cash: 10000, weapon: pistol });
    const result = buyWeapon(state, 'pistol');
    expect(result.success).toBe(false);
  });

  it('upgrades from switchblade to a better weapon', () => {
    const state = createTestState({ cash: 50000 });
    expect(state.weapon.id).toBe('knife');
    buyWeapon(state, 'ak47');
    expect(state.weapon.id).toBe('ak47');
    expect(state.weapon.damage).toBe(60);
    expect(state.cash).toBe(50000 - 25000);
  });

  it('sets ammo to weapon ammoCapacity on purchase', () => {
    const state = createTestState({ cash: 10000 });
    buyWeapon(state, 'pistol');
    expect(state.ammo).toBe(12); // pistol ammoCapacity
  });

  it('sets ammo to 0 for switchblade (no ammoCapacity)', () => {
    const state = createTestState({ cash: 10000 });
    // switchblade is WEAPONS[1] — has no ammoCapacity
    expect(state.weapon.id).toBe('knife');
    expect(state.ammo).toBe(0);
  });
});

// ---- buyProperty ----
describe('buyProperty', () => {
  it('buys a property at current location', () => {
    const state = createTestState({ cash: 10000 });
    const result = buyProperty(state, 'stash_small');
    expect(result.success).toBe(true);
    expect(state.properties.atlanta).toContain('stash_small');
    expect(state.cash).toBe(10000 - 5000); // stash_small costs 5000
  });

  it('increases inventory size by storage bonus', () => {
    const state = createTestState({ cash: 10000 });
    const sizeBefore = state.inventorySize;
    buyProperty(state, 'stash_small');
    // stash_small has storageBonus of 25
    expect(state.inventorySize).toBe(sizeBefore + 25);
  });

  it('fails when property not found', () => {
    const state = createTestState({ cash: 100000 });
    const result = buyProperty(state, 'fake_property');
    expect(result.success).toBe(false);
  });

  it('fails when insufficient cash', () => {
    const state = createTestState({ cash: 100 });
    const result = buyProperty(state, 'stash_small');
    expect(result.success).toBe(false);
    expect(state.cash).toBe(100);
  });

  it('fails when already owned at same location', () => {
    const state = createTestState({ cash: 100000, properties: { atlanta: ['stash_small'] } });
    const result = buyProperty(state, 'stash_small');
    expect(result.success).toBe(false);
  });

  it('allows same property at different locations', () => {
    const state = createTestState({ cash: 100000 });
    buyProperty(state, 'stash_small'); // atlanta
    // Change location to miami
    const miami = { id: 'miami', name: 'Miami', region: 'usa' };
    state.location = miami;
    const result = buyProperty(state, 'stash_small');
    expect(result.success).toBe(true);
    expect(state.properties.atlanta).toContain('stash_small');
    expect(state.properties.miami).toContain('stash_small');
  });
});

// ---- applyCityItem ----
describe('applyCityItem', () => {
  it('fails when insufficient cash', () => {
    const state = createTestState({ cash: 0 });
    const item = { id: 'armor', name: 'Body Armor', price: 3000, effect: 'armor', value: 30 };
    const result = applyCityItem(state, item as any);
    expect(result.success).toBe(false);
  });

  it('armor effect: increases armor', () => {
    const state = createTestState({ cash: 5000, armor: 0 });
    const item = { id: 'armor', name: 'Body Armor', price: 3000, effect: 'armor', value: 30 };
    const result = applyCityItem(state, item as any);
    expect(result.success).toBe(true);
    expect(state.armor).toBe(30);
    expect(state.cash).toBe(2000);
  });

  it('armor caps at 100', () => {
    const state = createTestState({ cash: 10000, armor: 80 });
    const item = { id: 'armor', name: 'Body Armor', price: 3000, effect: 'armor', value: 30 };
    applyCityItem(state, item as any);
    expect(state.armor).toBe(100);
  });

  it('heat_reduce effect: reduces heat', () => {
    const state = createTestState({ cash: 5000, heat: 50 });
    const item = { id: 'burner', name: 'Burner Phone', price: 1000, effect: 'heat_reduce', value: 10 };
    const result = applyCityItem(state, item as any);
    expect(result.success).toBe(true);
    expect(state.heat).toBe(40);
    expect(state.cash).toBe(4000);
  });

  it('heat_reduce: 2-day cooldown per item', () => {
    const state = createTestState({ cash: 10000, heat: 50, day: 1 });
    const item = { id: 'burner', name: 'Burner Phone', price: 1000, effect: 'heat_reduce', value: 10 };
    applyCityItem(state, item as any);
    expect(state.heat).toBe(40);

    // Same day — should fail (cooldown)
    const result2 = applyCityItem(state, item as any);
    expect(result2.success).toBe(false);

    // Day 2 — still on cooldown (< 2 days elapsed)
    state.day = 2;
    const result3 = applyCityItem(state, item as any);
    expect(result3.success).toBe(false);

    // Day 3 — cooldown expired (2 days elapsed)
    state.day = 3;
    const result4 = applyCityItem(state, item as any);
    expect(result4.success).toBe(true);
  });

  it('heat_reduce: diminishing returns (15% less per use)', () => {
    const state = createTestState({ cash: 100000, heat: 80 });
    const item = { id: 'burner', name: 'Burner Phone', price: 1000, effect: 'heat_reduce', value: 10 };

    // First use: 100% effectiveness → reduce by 10
    applyCityItem(state, item as any);
    expect(state.heat).toBe(70);
    expect(state.heatReduceUses).toBe(1);

    // Advance day past cooldown for second use
    state.day = 5;
    // Second use: 85% effectiveness → reduce by round(10 * 0.85) = 9
    applyCityItem(state, item as any);
    expect(state.heat).toBe(61); // 70 - 9
    expect(state.heatReduceUses).toBe(2);
  });

  it('heal effect: restores health clamped to maxHealth', () => {
    const state = createTestState({ cash: 5000, health: 60 });
    const item = { id: 'medkit', name: 'Med Kit', price: 2000, effect: 'heal', value: 40 };
    const result = applyCityItem(state, item as any);
    expect(result.success).toBe(true);
    expect(state.health).toBe(100); // clamped at maxHealth
    expect(state.cash).toBe(3000);
  });

  it('bribe_discount effect: sets hasBribeKit flag', () => {
    const state = createTestState({ cash: 10000 });
    const item = { id: 'bribe_kit', name: 'Bribe Kit', price: 5000, effect: 'bribe_discount', value: 0.5 };
    const result = applyCityItem(state, item as any);
    expect(result.success).toBe(true);
    expect(state.hasBribeKit).toBe(true);
    expect(state.cash).toBe(5000);
  });

  it('travel_discount effect: sets hasSpeedBoat flag', () => {
    const state = createTestState({ cash: 20000 });
    const item = { id: 'speed_boat', name: 'Speed Boat', price: 15000, effect: 'travel_discount', value: 0.5 };
    const result = applyCityItem(state, item as any);
    expect(result.success).toBe(true);
    expect(state.hasSpeedBoat).toBe(true);
    expect(state.cash).toBe(5000);
  });

  it('medkit: max 3 per day limit', () => {
    const state = createTestState({ cash: 50000, health: 30 });
    const item = { id: 'medkit', name: 'Med Kit', price: 2000, effect: 'heal', value: 20 };
    expect(applyCityItem(state, item as any).success).toBe(true); // 1st
    expect(applyCityItem(state, item as any).success).toBe(true); // 2nd
    expect(applyCityItem(state, item as any).success).toBe(true); // 3rd
    const result4 = applyCityItem(state, item as any);
    expect(result4.success).toBe(false);
    expect(result4.message).toMatch(/max 3/i);
  });

  it('bribe_discount: cannot re-purchase when already owned', () => {
    const state = createTestState({ cash: 20000, hasBribeKit: true });
    const item = { id: 'bribe_kit', name: 'Bribe Kit', price: 5000, effect: 'bribe_discount', value: 0.5 };
    const result = applyCityItem(state, item as any);
    expect(result.success).toBe(false);
    expect(state.cash).toBe(20000); // no charge
  });

  it('travel_discount: cannot re-purchase when already owned', () => {
    const state = createTestState({ cash: 30000, hasSpeedBoat: true });
    const item = { id: 'speed_boat', name: 'Speed Boat', price: 15000, effect: 'travel_discount', value: 0.5 };
    const result = applyCityItem(state, item as any);
    expect(result.success).toBe(false);
    expect(state.cash).toBe(30000); // no charge
  });
});
