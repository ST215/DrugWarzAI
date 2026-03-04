import { describe, it, expect } from 'bun:test';
import {
  DRUGS,
  LOCATIONS,
  WEAPONS,
  NPC_DEALERS,
  GAME_CONFIG,
  LOAN_SHARK,
  ENCOUNTER_TYPES,
  PROPERTIES,
  TEAMMATE_TYPES,
  RANDOM_EVENTS,
  WEALTH_EVENTS,
} from '../../js/data.ts';

// ---- DRUGS ----
describe('DRUGS', () => {
  it('has exactly 12 drugs', () => {
    expect(DRUGS).toHaveLength(12);
  });

  it('all drugs have unique IDs', () => {
    const ids = DRUGS.map(d => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('all drugs have minPrice < maxPrice', () => {
    for (const drug of DRUGS) {
      expect(drug.minPrice).toBeLessThan(drug.maxPrice);
    }
  });

  it('all drugs have valid categories', () => {
    const validCategories = ['low', 'mid', 'high', 'extreme'];
    for (const drug of DRUGS) {
      expect(validCategories).toContain(drug.category);
    }
  });

  it('all drugs have volatility between 0 and 1', () => {
    for (const drug of DRUGS) {
      expect(drug.volatility).toBeGreaterThanOrEqual(0);
      expect(drug.volatility).toBeLessThanOrEqual(1);
    }
  });

  it('all drugs have required fields', () => {
    for (const drug of DRUGS) {
      expect(drug.id).toBeTruthy();
      expect(drug.name).toBeTruthy();
      expect(drug.emoji).toBeTruthy();
      expect(typeof drug.minPrice).toBe('number');
      expect(typeof drug.maxPrice).toBe('number');
      expect(typeof drug.heat).toBe('number');
      expect(drug.description).toBeTruthy();
    }
  });

  it('fentanyl is the extreme drug with highest heat', () => {
    const fentanyl = DRUGS.find(d => d.id === 'fentanyl');
    expect(fentanyl).toBeDefined();
    expect(fentanyl!.category).toBe('extreme');
    expect(fentanyl!.heat).toBe(Math.max(...DRUGS.map(d => d.heat)));
  });
});

// ---- LOCATIONS ----
describe('LOCATIONS', () => {
  it('has 19 cities', () => {
    expect(LOCATIONS).toHaveLength(19);
  });

  it('all locations have unique IDs', () => {
    const ids = LOCATIONS.map(l => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('all locations have valid regions', () => {
    const validRegions = ['usa', 'latam', 'asia', 'europe', 'africa'];
    for (const loc of LOCATIONS) {
      expect(validRegions).toContain(loc.region);
    }
  });

  it('Atlanta exists as a location', () => {
    const atlanta = LOCATIONS.find(l => l.id === 'atlanta');
    expect(atlanta).toBeDefined();
    expect(atlanta!.region).toBe('usa');
  });

  it('USA locations have travelCost of 0', () => {
    const usaLocations = LOCATIONS.filter(l => l.region === 'usa');
    for (const loc of usaLocations) {
      expect(loc.travelCost).toBe(0);
    }
  });

  it('international locations have travelCost > 0', () => {
    const intlLocations = LOCATIONS.filter(l => l.region !== 'usa');
    for (const loc of intlLocations) {
      expect(loc.travelCost).toBeGreaterThan(0);
    }
  });

  it('priceModifiers reference valid drug IDs', () => {
    const drugIds = new Set(DRUGS.map(d => d.id));
    for (const loc of LOCATIONS) {
      if (loc.priceModifiers) {
        for (const key of Object.keys(loc.priceModifiers)) {
          expect(drugIds.has(key)).toBe(true);
        }
      }
    }
  });

  it('all locations have a dangerLevel', () => {
    for (const loc of LOCATIONS) {
      expect(typeof loc.dangerLevel).toBe('number');
      expect(loc.dangerLevel).toBeGreaterThan(0);
    }
  });
});

// ---- WEAPONS ----
describe('WEAPONS', () => {
  it('fists are first and have price 0', () => {
    expect(WEAPONS[0].id).toBe('fists');
    expect(WEAPONS[0].price).toBe(0);
  });

  it('weapons are sorted by price', () => {
    for (let i = 1; i < WEAPONS.length; i++) {
      expect(WEAPONS[i].price).toBeGreaterThanOrEqual(WEAPONS[i - 1].price);
    }
  });

  it('all weapons have accuracy between 0 and 1', () => {
    for (const w of WEAPONS) {
      expect(w.accuracy).toBeGreaterThan(0);
      expect(w.accuracy).toBeLessThanOrEqual(1);
    }
  });

  it('all weapons have required fields', () => {
    for (const w of WEAPONS) {
      expect(w.id).toBeTruthy();
      expect(w.name).toBeTruthy();
      expect(typeof w.damage).toBe('number');
      expect(typeof w.price).toBe('number');
    }
  });
});

// ---- NPC_DEALERS ----
describe('NPC_DEALERS', () => {
  it('all dealers reference valid location IDs', () => {
    const locationIds = new Set(LOCATIONS.map(l => l.id));
    for (const dealer of NPC_DEALERS) {
      expect(locationIds.has(dealer.location)).toBe(true);
    }
  });

  it('all dealers reference valid drug IDs for specialDrug', () => {
    const drugIds = new Set(DRUGS.map(d => d.id));
    for (const dealer of NPC_DEALERS) {
      expect(drugIds.has(dealer.specialDrug)).toBe(true);
    }
  });

  it('all dealers have bulkDiscount between 0 and 1', () => {
    for (const dealer of NPC_DEALERS) {
      expect(dealer.bulkDiscount).toBeGreaterThan(0);
      expect(dealer.bulkDiscount).toBeLessThan(1);
    }
  });

  it('all dealers have dialogues for all statuses', () => {
    for (const dealer of NPC_DEALERS) {
      expect(dealer.dialogues.neutral).toBeTruthy();
      expect(dealer.dialogues.allied).toBeTruthy();
      expect(dealer.dialogues.hostile).toBeTruthy();
      expect(dealer.dialogues.defeated).toBeTruthy();
    }
  });

  it('all dealers have a tributeCost > 0', () => {
    for (const dealer of NPC_DEALERS) {
      expect(dealer.tributeCost).toBeGreaterThan(0);
    }
  });
});

// ---- GAME_CONFIG ----
describe('GAME_CONFIG', () => {
  it('classic mode has 30-day limit', () => {
    expect(GAME_CONFIG.classic.maxDays).toBe(30);
  });

  it('endless mode has Infinity maxDays', () => {
    expect(GAME_CONFIG.endless.maxDays).toBe(Infinity);
  });

  it('both modes have the same starting conditions', () => {
    expect(GAME_CONFIG.classic.startingCash).toBe(GAME_CONFIG.endless.startingCash);
    expect(GAME_CONFIG.classic.startingDebt).toBe(GAME_CONFIG.endless.startingDebt);
    expect(GAME_CONFIG.classic.inventorySize).toBe(GAME_CONFIG.endless.inventorySize);
    expect(GAME_CONFIG.classic.startingHealth).toBe(GAME_CONFIG.endless.startingHealth);
  });
});

// ---- LOAN_SHARK ----
describe('LOAN_SHARK', () => {
  it('loan tiers have increasing amounts', () => {
    const tiers = LOAN_SHARK.loanTiers;
    for (let i = 1; i < tiers.length; i++) {
      expect(tiers[i].amount).toBeGreaterThan(tiers[i - 1].amount);
    }
  });

  it('loan tiers have increasing interest rates', () => {
    const tiers = LOAN_SHARK.loanTiers;
    for (let i = 1; i < tiers.length; i++) {
      expect(tiers[i].interestRate).toBeGreaterThan(tiers[i - 1].interestRate);
    }
  });

  it('violence threshold is greater than warning threshold', () => {
    expect(LOAN_SHARK.violenceThreshold).toBeGreaterThan(LOAN_SHARK.warningThreshold);
  });
});

// ---- ENCOUNTER_TYPES ----
describe('ENCOUNTER_TYPES', () => {
  it('all encounters have required combat fields', () => {
    for (const enc of ENCOUNTER_TYPES) {
      expect(typeof enc.enemyHP).toBe('number');
      expect(enc.enemyHP).toBeGreaterThan(0);
      expect(typeof enc.enemyDamage).toBe('number');
      expect(enc.enemyDamage).toBeGreaterThan(0);
      expect(typeof enc.enemyAccuracy).toBe('number');
      expect(enc.enemyAccuracy).toBeGreaterThan(0);
      expect(enc.enemyAccuracy).toBeLessThanOrEqual(1);
      expect(typeof enc.fleeChance).toBe('number');
      expect(enc.fleeChance).toBeGreaterThanOrEqual(0);
      expect(enc.fleeChance).toBeLessThanOrEqual(1);
      expect(enc.lootCash.min).toBeLessThanOrEqual(enc.lootCash.max);
    }
  });

  it('bribeCost is 0 or a valid percentage', () => {
    for (const enc of ENCOUNTER_TYPES) {
      expect(enc.bribeCost).toBeGreaterThanOrEqual(0);
      expect(enc.bribeCost).toBeLessThanOrEqual(1);
    }
  });
});

// ---- PROPERTIES ----
describe('PROPERTIES', () => {
  it('all properties have positive storageBonus', () => {
    for (const prop of PROPERTIES) {
      expect(prop.storageBonus).toBeGreaterThan(0);
    }
  });

  it('all properties have non-negative incomePerDay', () => {
    for (const prop of PROPERTIES) {
      expect(prop.incomePerDay).toBeGreaterThanOrEqual(0);
    }
  });

  it('all properties have a price > 0', () => {
    for (const prop of PROPERTIES) {
      expect(prop.price).toBeGreaterThan(0);
    }
  });
});

// ---- TEAMMATE_TYPES ----
describe('TEAMMATE_TYPES', () => {
  it('all teammate types have valid stat ranges', () => {
    for (const pt of TEAMMATE_TYPES) {
      expect(pt.loyalty).toBeGreaterThan(0);
      expect(pt.loyalty).toBeLessThanOrEqual(1);
      expect(pt.bustChance).toBeGreaterThan(0);
      expect(pt.bustChance).toBeLessThan(1);
      expect(pt.sellSpeed).toBeGreaterThan(0);
      expect(pt.sellSpeed).toBeLessThanOrEqual(1);
      expect(pt.skimRate).toBeGreaterThanOrEqual(0);
      expect(pt.skimRate).toBeLessThan(1);
    }
  });
});

// ---- WEALTH_EVENTS ----
describe('WEALTH_EVENTS', () => {
  it('all wealth events have a minNetWorth threshold', () => {
    for (const event of WEALTH_EVENTS) {
      expect(event.minNetWorth).toBeGreaterThan(0);
    }
  });

  it('all wealth events have a valid effect type', () => {
    const validEffects = ['cash_drain', 'bank_drain', 'inventory_loss', 'heat_spike', 'heat_spike_damage', 'lose_property', 'lose_alliances'];
    for (const event of WEALTH_EVENTS) {
      expect(validEffects).toContain(event.effect);
    }
  });
});
