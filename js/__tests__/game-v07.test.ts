import { describe, it, expect, afterEach, vi } from 'bun:test';
import {
  createGameState, stayNight, travel, fireStorylet, resolveEventChoice, skipEvent, logFeed, logEvents,
  getAvailableLenders, getMaxLoan, borrowLoan, payDebt, extendLoan, buySecurity, estimateWinChance,
  getBribeCost, combatAction, getNetWorth, getTerritoryIncome, claimTerritory, shortMoney, newDirector,
} from '../../js/game.ts';
import { STORYLETS } from '../../js/storylets.ts';
import { ENCOUNTER_TYPES, NPC_DEALERS, LENDERS, SECURITY_TIERS, WEAPONS, TEAMMATE_TYPES } from '../../js/data.ts';
import type { GameState, GameEvent } from '../../js/types.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const enc = (id: string) => ENCOUNTER_TYPES.find(e => e.id === id)!;

/** A busy mid-game state that satisfies most storylet requirements */
function busyState(overrides: Record<string, any> = {}): GameState {
  const s = createTestState({
    mode: 'endless', maxDays: Infinity, day: 40,
    cash: 2_000_000, bank: 500_000, debt: 0, heat: 60, health: 55,
    inventory: { cocaine: 30, weed: 40, ecstasy: 20 },
    teammates: [
      { id: 'tm1', type: TEAMMATE_TYPES[0].id, name: 'Rico', location: 'atlanta', drugId: null, drugQty: 0, earnings: 0, daysActive: 3, status: 'idle', tenure: 3 },
      { id: 'tm2', type: TEAMMATE_TYPES[0].id, name: 'Slim', location: 'atlanta', drugId: null, drugQty: 0, earnings: 0, daysActive: 3, status: 'idle', tenure: 3 },
    ],
    ...overrides,
  }) as GameState;
  s.dealers[NPC_DEALERS[0].id] = { status: 'allied', lastInteraction: 0, trust: 30 };
  s.dealers[NPC_DEALERS[1].id] = { status: 'hostile', lastInteraction: 0, trust: 0 };
  claimTerritory(s, NPC_DEALERS[2].id);
  s.director = newDirector();
  return s;
}

const finite = (s: GameState) => [s.cash, s.bank, s.debt, s.heat, s.health].every(n => Number.isFinite(n));

describe('storylets', () => {
  it('every storylet id is unique and has at least one choice with a safe index in range', () => {
    const ids = STORYLETS.map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const s = busyState();
    for (const st of STORYLETS) {
      const ev = fireStorylet(structuredClone(s), st.id, { name: 'Rico', city: 'Atlanta', dealerId: NPC_DEALERS[0].id, amount: 1000 }, !!st.arc);
      if (!ev) continue;
      expect(ev.choices!.length).toBeGreaterThan(0);
      expect(ev.defaultChoice!).toBeLessThan(ev.choices!.length);
    }
  });

  it('most storylets can fire in a busy mid-game, and every choice resolves cleanly', () => {
    const base = busyState();
    let fired = 0;
    for (const st of STORYLETS) {
      const s = structuredClone(base);
      const ev = fireStorylet(s, st.id, { name: 'Rico', city: 'Atlanta', dealerId: NPC_DEALERS[0].id, amount: 1000 }, !!st.arc);
      if (!ev) continue;
      fired++;
      expect(ev.title.length).toBeGreaterThan(0);
      expect(ev.message.length).toBeGreaterThan(10);
      ev.choices!.forEach((_, i) => {
        const copy = structuredClone(s);
        const out = resolveEventChoice(copy, ev, i);
        expect(typeof out.message).toBe('string');
        expect(finite(copy)).toBe(true);
        expect(copy.cash).toBeGreaterThanOrEqual(0);
      });
    }
    expect(fired).toBeGreaterThanOrEqual(STORYLETS.length * 0.75);
  });

  it('choices resolve cleanly for a broke early-game player too', () => {
    const base = createGameState('classic');
    for (const st of STORYLETS) {
      const s = structuredClone(base);
      const ev = fireStorylet(s, st.id, { name: 'Rico', city: 'Atlanta', dealerId: NPC_DEALERS[0].id, amount: 1000 }, !!st.arc);
      if (!ev) continue;
      ev.choices!.forEach((_, i) => {
        const copy = structuredClone(s);
        resolveEventChoice(copy, ev, i);
        expect(finite(copy)).toBe(true);
        expect(copy.cash).toBeGreaterThanOrEqual(0);
      });
    }
  });

  it('a decision is logged to the feed with effect chips', () => {
    const s = busyState();
    const ev = fireStorylet(s, 'abandoned_car')!;
    mockRandomFixed(0.99); // not a sting
    const out = resolveEventChoice(s, ev, 0);
    expect(out.tone).toBe('good');
    expect(out.chips!.some(c => c.startsWith('+$'))).toBe(true);
    const last = s.eventsLog[s.eventsLog.length - 1];
    expect(last.event).toContain('Check the trunk');
    expect(last.chips).toEqual(out.chips);
  });

  it('bold choices can start a fight, handed back as a combat event', () => {
    const s = busyState();
    const ev = fireStorylet(s, 'night_robbery')!;
    const out = resolveEventChoice(s, ev, 0);
    expect(s.combat).not.toBeNull();
    expect(out.events?.[0].type).toBe('combat');
  });

  it('follow-ups fire on the scheduled day', () => {
    const s = busyState();
    const ev = fireStorylet(s, 'rival_truce')!;
    mockRandomFixed(0.5);
    resolveEventChoice(s, ev, 1); // take their corners → payback later
    expect(s.director!.scheduled.some(b => b.id === 'rival_payback')).toBe(true);
    s.director!.scheduled[0].day = s.day + 1;
    vi.restoreAllMocks();
    mockRandomFixed(0.99);
    const events = stayNight(s).events;
    expect(events.some(e => e.storyId === 'rival_payback')).toBe(true);
  });

  it('once-only stories never repeat', () => {
    const s = busyState({ heat: 90, cash: 5_000_000 });
    expect(fireStorylet(s, 'stray_dog')).not.toBeNull();
    expect(s.director!.done).toContain('stray_dog');
  });

  it('skip takes the cautious option and never a disabled one', () => {
    const s = busyState({ cash: 0 });
    const ev = fireStorylet(s, 'junkie_fence')!;
    expect(ev.choices![0].disabled).toBe(true);
    const out = skipEvent(s, ev)!;
    expect(out.message).toMatch(/shuffles off/i);
  });
});

describe('director pacing', () => {
  function beatsPerMonth(pace: 'chill' | 'street' | 'warzone'): number {
    let beats = 0;
    for (let g = 0; g < 60; g++) {
      const s = createGameState('endless', pace);
      s.debt = 0; s.loan = null; s.cash = 50_000;
      for (let d = 0; d < 30; d++) {
        const r = stayNight(s);
        beats += r.events.filter((e: GameEvent) => e.type === 'story').length;
        s.combat = null; s.health = 100;
      }
    }
    return beats / 60;
  }

  it('something asks for a decision most days, more on Warzone, less on Chill', () => {
    const chill = beatsPerMonth('chill');
    const street = beatsPerMonth('street');
    const warzone = beatsPerMonth('warzone');
    expect(street).toBeGreaterThan(9);
    expect(chill).toBeLessThan(street);
    expect(warzone).toBeGreaterThan(street);
  });
});

describe('lender ladder', () => {
  it('bigger lenders unlock as net worth climbs', () => {
    const at = (cash: number) => getAvailableLenders(createTestState({ cash, debt: 0 }) as GameState).map(l => l.id);
    expect(at(1_000)).toEqual(['vinnie']);
    expect(at(300_000)).toEqual(['vinnie', 'kessler']);
    expect(at(6_000_000)).toEqual(['vinnie', 'kessler', 'meridian']);
    expect(at(60_000_000)).toEqual(['vinnie', 'kessler', 'meridian', 'general']);
    expect(at(300_000_000)).toEqual(LENDERS.map(l => l.id));
  });

  it('La Viuda lends more than you are worth', () => {
    const s = createTestState({ cash: 400_000_000, debt: 0 }) as GameState;
    expect(getMaxLoan(s)).toBe(600_000_000);
    const r = borrowLoan(s, 500_000_000, 'widow');
    expect(r.success).toBe(true);
    expect(s.loan!.lenderId).toBe('widow');
    expect(s.loan!.dueDay).toBe(s.day + 30);
  });

  it('a lender you stiffed will not lend again', () => {
    const s = createTestState({ cash: 1_000_000, debt: 0, lenderHostility: { kessler: 1 } }) as GameState;
    const r = borrowLoan(s, 100_000, 'kessler');
    expect(r.success).toBe(false);
  });

  it('paying on time earns better terms next time', () => {
    const s = createTestState({ cash: 400_000, debt: 0 }) as GameState;
    borrowLoan(s, 100_000, 'kessler');
    const firstRate = s.loan!.rate;
    payDebt(s, s.debt);
    expect(s.lenderRep!.kessler).toBe(1);
    borrowLoan(s, 100_000, 'kessler');
    expect(s.loan!.rate).toBeLessThan(firstRate);
  });

  it('extensions move the due date and add a fee, twice at most', () => {
    const s = createTestState({ cash: 400_000, debt: 0 }) as GameState;
    borrowLoan(s, 100_000, 'kessler');
    const due = s.loan!.dueDay;
    expect(extendLoan(s).success).toBe(true);
    expect(s.loan!.dueDay).toBeGreaterThan(due);
    expect(s.debt).toBe(110_000);
    expect(extendLoan(s).success).toBe(true);
    expect(extendLoan(s).success).toBe(false);
  });

  it('hostile lenders hunt you while the debt stands', () => {
    const s = createTestState({
      cash: 0, debt: 50_000, health: 100, lenderHostility: { vinnie: 1 },
      loan: { lenderId: 'vinnie', principal: 20_000, rate: 0.1, borrowedDay: 1, dueDay: 2, strikes: 3, extensions: 0 },
    }) as GameState;
    mockRandomFixed(0.01);
    const events = stayNight(s).events;
    expect(events.some(e => e.type === 'combat' && /HUNTED/.test(e.title))).toBe(true);
    expect(s.combat?.lenderId).toBe('vinnie');
  });
});

describe('security and fights', () => {
  it('buying security upgrades your side of the fight', () => {
    const s = createTestState({ cash: 50_000_000, debt: 0, weapon: WEAPONS.find(w => w.id === 'ak47'), ammo: 20 }) as GameState;
    const merc = enc('merc_kill_team');
    const without = estimateWinChance(s, merc, merc.enemyHP, 400);
    const r = buySecurity(s, 3);
    expect(r.success).toBe(true);
    const withSec = estimateWinChance(s, merc, merc.enemyHP, 400);
    expect(withSec).toBeGreaterThan(without + 0.3);
  });

  it('security upkeep comes out overnight, and they quit when you are broke', () => {
    const s = createTestState({ cash: 300_000, debt: 0 }) as GameState;
    buySecurity(s, 1);
    const cash = s.cash;
    mockRandomFixed(0.99);
    stayNight(s);
    expect(s.cash).toBeLessThanOrEqual(cash - SECURITY_TIERS[0].upkeep + 1);
    s.cash = 0; s.bank = 0;
    const events = stayNight(s).events;
    expect(s.security).toBe(0);
    expect(events.some(e => /QUIT/.test(e.title))).toBe(true);
  });

  it('take cover cuts the hit you take and steadies the next shot', () => {
    const s = createTestState({ health: 100 }) as GameState;
    s.combat = { encounter: { ...enc('dea_raid'), enemyAccuracy: 1, enemyDamage: 40 }, enemyHP: 80, enemyMaxHP: 80, playerTurn: true, log: [], resolved: false, result: null };
    mockRandomFixed(0.5);
    const r = combatAction(s, 'cover')!;
    expect(r.taken).toBeLessThanOrEqual(15);
    expect(s.combat!.braced).toBe(true);
  });

  it('bribes are capped by tier — a beat cop will not take millions', () => {
    const s = createTestState({ cash: 100_000_000 }) as GameState;
    expect(getBribeCost(s, enc('police_chase'))).toBe(5_000);
    expect(getBribeCost(s, enc('task_force'))).toBe(3_000_000);
  });

  it('being in debt does not unlock the big-money hit squads', () => {
    for (let i = 0; i < 50; i++) {
      const s = createGameState('classic');
      s.cash = 0; // net worth well below zero
      mockRandomFixed(0.001); // force a street encounter
      const events = travel(s, 'miami').events;
      vi.restoreAllMocks();
      const fight = events.find(e => e.type === 'combat' && e.encounter);
      if (fight) expect(fight.encounter!.tier ?? 1).toBeLessThanOrEqual(2);
    }
  });
});

describe('feed', () => {
  it('keeps the newest 600 entries', () => {
    const s = createTestState() as GameState;
    for (let i = 0; i < 700; i++) logFeed(s, `entry ${i}`);
    expect(s.eventsLog.length).toBe(600);
    expect(s.eventsLog[599].event).toBe('entry 699');
  });

  it('logs passive events but leaves decisions until they are made', () => {
    const s = createTestState() as GameState;
    logEvents(s, [
      { type: 'windfall', title: '💰 FOUND CASH', message: 'Lucky.', details: ['+$500'] },
      { type: 'story', title: 'Choice', message: 'Pick one', choices: [{ label: 'A', effect: 'story' }] },
    ]);
    expect(s.eventsLog).toHaveLength(1);
    expect(s.eventsLog[0].event).toBe('FOUND CASH — +$500');
    expect(s.eventsLog[0].tone).toBe('good');
  });

  it('travel and nights land in the feed', () => {
    const s = createTestState({ debt: 0 }) as GameState;
    mockRandomFixed(0.99);
    travel(s, 'miami');
    expect(s.eventsLog.some(e => e.kind === 'travel')).toBe(true);
  });
});

describe('endgame', () => {
  it('kingpins earn more from every city', () => {
    const s = createTestState({ debt: 0 }) as GameState;
    for (const d of NPC_DEALERS) claimTerritory(s, d.id);
    const base = getTerritoryIncome({ ...s, kingpin: false });
    s.kingpin = true;
    expect(getTerritoryIncome(s)).toBe(Math.round(base * 1.5));
  });

  it('shortMoney reads cleanly at every scale', () => {
    expect(shortMoney(950)).toBe('$950');
    expect(shortMoney(12_400)).toBe('$12.4K');
    expect(shortMoney(-3_500)).toBe('-$3,500');
    expect(shortMoney(2_500_000_000)).toBe('$2.50B');
    expect(getNetWorth(createTestState({ cash: 10, debt: 0 }) as GameState)).toBe(10);
  });
});
