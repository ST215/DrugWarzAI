import { vi, describe, it, expect, afterEach } from 'bun:test';
import { combatAction, buyAmmo } from '../../js/game.ts';
import { WEAPONS } from '../../js/data.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed, mockRandomSequence } from './helpers/mock-random.ts';

// WEAPONS[1] is switchblade: { damage: 12, accuracy: 0.7 }

/** Helper to build a combat-ready state with sensible defaults. */
function combatState(overrides: Record<string, any> = {}) {
  return createTestState({
    combat: {
      encounter: {
        id: 'test',
        name: 'Test Enemy',
        emoji: '\u{1F47B}',
        enemyHP: 50,
        enemyDamage: 20,
        enemyAccuracy: 0.5,
        lootCash: { min: 100, max: 500 },
        fleeChance: 0.5,
        bribeCost: 0.15,
        description: 'Test',
      },
      enemyHP: 50,
      enemyMaxHP: 50,
      playerTurn: true,
      log: ['Test encounter!'],
      resolved: false,
      result: null,
    },
    ...overrides,
  });
}

afterEach(() => vi.restoreAllMocks());

// ─── fight ─────────────────────────────────────────────────────────

describe('combatAction — fight', () => {
  it('returns null when there is no combat state', () => {
    const state = createTestState(); // combat: null
    const result = combatAction(state, 'fight');
    expect(result).toBeNull();
  });

  it('returns null when combat is already resolved', () => {
    const state = combatState();
    state.combat.resolved = true;
    const result = combatAction(state, 'fight');
    expect(result).toBeNull();
  });

  it('player hits when random < weapon accuracy', () => {
    const state = combatState();
    // Sequence: 0.1 (hit check < 0.6), 0.5 (rand(-5,5) → floor(0.5*11)-5 = 0),
    //           0.9 (enemy miss >= 0.5)
    mockRandomSequence([0.1, 0.5, 0.9]);
    const result = combatAction(state, 'fight');
    // damage = 5 + 0 = 5, so enemyHP should be 50 - 5 = 45
    expect(result).not.toBeNull();
    expect(result!.log.some((l: string) => l.includes('hit'))).toBe(true);
    // Enemy missed, so health unchanged
    expect(state.health).toBe(100);
  });

  it('player misses when random >= weapon accuracy', () => {
    const state = combatState();
    // 0.99 >= 0.6 → miss; then 0.9 >= 0.5 → enemy also misses
    mockRandomSequence([0.99, 0.9]);
    const result = combatAction(state, 'fight');
    expect(result!.log.some((l: string) => l.includes('missed'))).toBe(true);
    // Enemy HP unchanged because player missed
    expect(state.combat).not.toBeNull();
  });

  it('enemy dies → result win, loot added, kills incremented, combat cleared', () => {
    // Set enemyHP very low so one fist hit kills
    const state = combatState();
    state.combat.enemyHP = 1;
    const startCash = state.cash;
    // 0.1 (hit), 0.5 (rand(-5,5)→0 → dmg=5), 0.5 (rand(100,500) → floor(0.5*401)+100 = 300)
    mockRandomSequence([0.1, 0.5, 0.5]);
    const result = combatAction(state, 'fight');
    expect(result!.result).toBe('win');
    expect(state.kills).toBe(1);
    expect(state.combat).toBeNull();
    expect(state.cash).toBe(startCash + 300);
  });

  it('enemy hits player and reduces health', () => {
    const state = combatState();
    // 0.99 (player misses), 0.1 (enemy hits < 0.5), 0.5 (rand(-3,3)→0 → dmg=20)
    mockRandomSequence([0.99, 0.1, 0.5]);
    combatAction(state, 'fight');
    // dmg = 20 + 0 = 20, health = 100 - 20 = 80
    expect(state.health).toBe(80);
  });

  it('armor absorbs damage before health is reduced', () => {
    const state = combatState({ armor: 10 });
    // 0.99 (player misses), 0.1 (enemy hits), 0.5 (rand(-3,3)→0 → dmg=20)
    mockRandomSequence([0.99, 0.1, 0.5]);
    combatAction(state, 'fight');
    // dmg=20, armor absorbs 10, remaining 10 to health
    expect(state.armor).toBe(0);
    expect(state.health).toBe(90);
  });

  it('player dies → gameOver true, result continue', () => {
    const state = combatState({ health: 15, armor: 0 });
    // 0.99 (player misses), 0.1 (enemy hits), 0.5 (rand(-3,3)→0 → dmg=20)
    mockRandomSequence([0.99, 0.1, 0.5]);
    const result = combatAction(state, 'fight');
    expect(result!.result).toBe('continue');
    expect(state.gameOver).toBe(true);
    expect(state.health).toBe(0);
  });
});

// ─── run ───────────────────────────────────────────────────────────

describe('combatAction — run', () => {
  it('successfully flees when random < fleeChance', () => {
    const state = combatState();
    // 0.1 < 0.5 fleeChance → success
    mockRandomFixed(0.1);
    const result = combatAction(state, 'run');
    expect(result!.result).toBe('fled');
    expect(state.combat).toBeNull();
  });

  it('successful flee clears combat state', () => {
    const state = combatState();
    mockRandomFixed(0.1);
    combatAction(state, 'run');
    expect(state.combat).toBeNull();
  });

  it('failed flee gives enemy a free hit', () => {
    const state = combatState();
    // 0.9 (fail flee >= 0.5), 0.1 (enemy hits < 0.5), 0.5 (rand(-3,3)→0 → dmg=20)
    mockRandomSequence([0.9, 0.1, 0.5]);
    const result = combatAction(state, 'run');
    expect(result!.result).toBe('continue');
    // dmg = 20, health = 100 - 20 = 80
    expect(state.health).toBe(80);
    // combat should still be active
    expect(state.combat).not.toBeNull();
  });
});

// ─── bribe ─────────────────────────────────────────────────────────

describe('combatAction — bribe', () => {
  it('succeeds: deducts cash and clears combat', () => {
    const state = combatState({ cash: 10000 });
    const result = combatAction(state, 'bribe');
    // cost = round(10000 * 0.15) = 1500
    expect(result!.result).toBe('bribed');
    expect(state.cash).toBe(8500);
    expect(state.combat).toBeNull();
  });

  it('fails when bribeCost is 0 (enemy cannot be bribed)', () => {
    const state = combatState();
    state.combat.encounter.bribeCost = 0;
    const result = combatAction(state, 'bribe');
    expect(result!.result).toBe('continue');
    expect(result!.log.some((l: string) => l.includes("can't be bribed"))).toBe(true);
    expect(state.combat).not.toBeNull();
  });

  it('fails when player has insufficient cash', () => {
    // bribeCost = 0.15 → cost = round(1 * 0.15) = 0, which is NOT > cash
    // We need cost > cash. Use cash=0 so cost=0 is NOT > 0 — that won't fail.
    // Instead, set a very high bribeCost so cost exceeds cash.
    const state = combatState({ cash: 5 });
    state.combat.encounter.bribeCost = 0.99;
    // cost = round(5 * 0.99) = 5, which is NOT > 5
    // Use bribeCost > 1 to force cost > cash
    state.combat.encounter.bribeCost = 1.5;
    // cost = round(5 * 1.5) = 8 > 5 → fail
    const result = combatAction(state, 'bribe');
    expect(result!.result).toBe('continue');
    expect(result!.log.some((l: string) => l.includes("enough cash"))).toBe(true);
  });

  it('bribe kit halves the cost', () => {
    const state = combatState({ cash: 10000, hasBribeKit: true });
    const result = combatAction(state, 'bribe');
    // cost = round(round(10000 * 0.15) * 0.5) = round(1500 * 0.5) = 750
    // Actually: cost = round(10000 * 0.15) = 1500, then cost = round(1500 * 0.5) = 750
    expect(result!.result).toBe('bribed');
    expect(state.cash).toBe(10000 - 750);
    expect(state.combat).toBeNull();
  });

  it('returns continue (not bribed) when cash is insufficient', () => {
    const state = combatState({ cash: 2 });
    state.combat.encounter.bribeCost = 5;
    // cost = round(2 * 5) = 10 > 2
    const result = combatAction(state, 'bribe');
    expect(result!.result).toBe('continue');
    expect(state.combat).not.toBeNull();
    expect(state.cash).toBe(2); // cash untouched
  });
});

// ─── ammo system ──────────────────────────────────────────────────

describe('combatAction — ammo system', () => {
  it('consumes 1 ammo per fight action', () => {
    const pistol = WEAPONS.find(w => w.id === 'pistol')!;
    const state = combatState({ weapon: pistol, ammo: 5 });
    // 0.1 (hit), 0.5 (rand dmg), 0.9 (enemy misses)
    mockRandomSequence([0.1, 0.5, 0.9]);
    combatAction(state, 'fight');
    expect(state.ammo).toBe(4);
  });

  it('falls back to fists when out of ammo', () => {
    const pistol = WEAPONS.find(w => w.id === 'pistol')!;
    const state = combatState({ weapon: pistol, ammo: 0 });
    // 0.1 (hit check < fists accuracy 0.6), 0.5 (rand(-5,5)→0 → dmg=5),
    // 0.9 (enemy misses)
    mockRandomSequence([0.1, 0.5, 0.9]);
    const result = combatAction(state, 'fight');
    // Should mention "out of ammo" in log
    expect(result!.log.some((l: string) => l.includes('out of ammo'))).toBe(true);
    // Fists damage = 5 + 0 = 5, not pistol's 30
    expect(state.combat!.enemyHP).toBe(45); // 50 - 5
    // Ammo stays at 0
    expect(state.ammo).toBe(0);
  });

  it('fists weapon does not consume ammo (no ammoCapacity)', () => {
    const state = combatState({ ammo: 0 }); // fists by default
    // 0.1 (hit), 0.5 (dmg rand), 0.9 (enemy misses)
    mockRandomSequence([0.1, 0.5, 0.9]);
    const result = combatAction(state, 'fight');
    expect(result!.log.some((l: string) => l.includes('out of ammo'))).toBe(false);
    expect(state.ammo).toBe(0);
  });

  it('last round of ammo still fires with weapon damage', () => {
    const pistol = WEAPONS.find(w => w.id === 'pistol')!;
    const state = combatState({ weapon: pistol, ammo: 1 });
    state.combat!.enemyHP = 100;
    // 0.1 (hit), 0.5 (rand(-5,5)→0 → dmg=30), 0.9 (enemy misses)
    mockRandomSequence([0.1, 0.5, 0.9]);
    combatAction(state, 'fight');
    expect(state.combat!.enemyHP).toBe(70); // 100 - 30
    expect(state.ammo).toBe(0);
  });
});

// ─── buyAmmo ──────────────────────────────────────────────────────

describe('buyAmmo', () => {
  it('reloads weapon to full capacity and deducts cost', () => {
    const pistol = WEAPONS.find(w => w.id === 'pistol')!;
    const state = createTestState({ weapon: pistol, ammo: 3, cash: 5000 });
    const result = buyAmmo(state);
    expect(result.success).toBe(true);
    expect(state.ammo).toBe(12); // pistol ammoCapacity
    expect(state.cash).toBe(4800); // 5000 - 200 ammoCost
  });

  it('fails when weapon has no ammoCapacity (switchblade)', () => {
    const state = createTestState({ cash: 5000 }); // switchblade
    const result = buyAmmo(state);
    expect(result.success).toBe(false);
  });

  it('fails when already fully loaded', () => {
    const pistol = WEAPONS.find(w => w.id === 'pistol')!;
    const state = createTestState({ weapon: pistol, ammo: 12, cash: 5000 });
    const result = buyAmmo(state);
    expect(result.success).toBe(false);
  });

  it('fails when insufficient cash', () => {
    const pistol = WEAPONS.find(w => w.id === 'pistol')!;
    const state = createTestState({ weapon: pistol, ammo: 0, cash: 50 });
    const result = buyAmmo(state);
    expect(result.success).toBe(false);
    expect(state.cash).toBe(50); // unchanged
  });
});
