import { describe, it, expect, afterEach, vi } from 'bun:test';
import {
  createGameState, stayNight, travel, fireStorylet, resolveEventChoice, skipEvent, getStoryPerks,
  getDepositFee, depositBank, getLenderRate, getFlightRisk, getStockPurity, addStock, sellDrug, newDirector,
} from '../../js/game.ts';
import { STORYLETS } from '../../js/storylets.ts';
import { ARCS, ARC_STORYLETS, getArc, storyRecap, arcEnding } from '../../js/arcs.ts';
import { LENDERS, LOCATIONS, NPC_DEALERS } from '../../js/data.ts';
import type { GameState, GameEvent, ArcProgress } from '../../js/types.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

function richState(overrides: Record<string, any> = {}): GameState {
  const s = createTestState({
    mode: 'endless', maxDays: Infinity, day: 40, cash: 60_000_000, debt: 0, heat: 50, health: 100,
    inventory: { cocaine: 30, weed: 40 }, ...overrides,
  }) as GameState;
  s.director = newDirector();
  return s;
}

const done = (s: GameState, id: string, ending: string) => {
  s.director!.arcs![id] = { chapter: getArc(id)!.chapters, status: 'done', ending, day: s.day, log: [] };
};

/** Answer every card with `pick`, fight fights to the end, keep the player alive */
function settle(s: GameState, events: GameEvent[], pick: (e: GameEvent) => number): void {
  const queue = [...events];
  while (queue.length) {
    const e = queue.shift()!;
    if (e.choices?.length) {
      const out = resolveEventChoice(s, e, pick(e));
      if (out.events) queue.push(...out.events);
    }
  }
  s.combat = null;
  s.health = 100;
  s.gameOver = false;
}

describe('storylines: structure', () => {
  it('every storyline has each chapter written, and every chapter belongs to a storyline', () => {
    for (const st of ARC_STORYLETS) {
      const arc = getArc(st.arc!);
      expect(arc).toBeDefined();
      expect(st.chapter).toBeGreaterThanOrEqual(1);
      expect(st.chapter).toBeLessThanOrEqual(arc!.chapters);
    }
    for (const arc of ARCS) {
      for (let c = 1; c <= arc.chapters; c++) {
        expect(ARC_STORYLETS.some(st => st.arc === arc.id && st.chapter === c)).toBe(true);
      }
      expect(arc.tease.length).toBeGreaterThan(10);
    }
  });

  it('every choice closes its chapter or ends the story with a declared ending', () => {
    for (const st of ARC_STORYLETS) {
      const arc = getArc(st.arc!)!;
      const base = richState();
      const ev = fireStorylet(base, st.id, { name: 'Rico' }, true)!;
      expect(ev).not.toBeNull();
      expect(ev.arc?.id).toBe(arc.id);
      expect(ev.scene).toBeTruthy();
      ev.choices!.forEach((_, i) => {
        const s = structuredClone(base);
        resolveEventChoice(s, ev, i);
        const p = s.director!.arcs![arc.id];
        expect(p.chapter).toBe(st.chapter!);
        expect(p.log.length).toBeGreaterThan(0);
        if (p.status === 'done') expect(arc.endings[p.ending!]).toBeDefined();
        // The last chapter must end the story; an earlier one must say what comes next
        if (st.chapter === arc.chapters) expect(p.status).toBe('done');
        else if (p.status === 'active') expect(p.next).toBeTruthy();
      });
    }
  });

  it('every ending a storyline declares can actually be reached', () => {
    const reached = new Set<string>();
    for (const st of ARC_STORYLETS) {
      // Outcomes can depend on earlier choices, so try each one with relationships low and high
      for (const mood of [-5, 5]) {
        const base = richState();
        for (const key of ['kid_bond', 'nia', 'okafor_rep', 'silk', 'vale']) base.director!.flags[key] = mood;
        const ev = fireStorylet(base, st.id, {}, true)!;
        ev.choices!.forEach((_, i) => {
          const s = structuredClone(base);
          resolveEventChoice(s, ev, i);
          const p = s.director!.arcs![st.arc!];
          if (p.status === 'done') reached.add(`${st.arc}:${p.ending}`);
        });
      }
    }
    for (const arc of ARCS) for (const key of Object.keys(arc.endings)) expect(reached).toContain(`${arc.id}:${key}`);
  });

  it('whatever you chose earlier, some version of the next chapter can fire', () => {
    const variants = (arc: string, chapter: number) => ARC_STORYLETS.filter(st => st.arc === arc && st.chapter === chapter && !st.followUp);
    const fires = (s: GameState, arc: string, chapter: number) => variants(arc, chapter).filter(st => {
      const copy = structuredClone(s);
      copy.director!.arcs![arc] = { chapter: chapter - 1, status: 'active', day: 0, log: [] };
      return fireStorylet(copy, st.id) !== null;
    }).length;

    for (const path of ['street', 'school', 'gone']) for (const armed of [true, false]) {
      const s = richState(); s.director!.flags = { kid_path: path, kid_armed: armed };
      expect(fires(s, 'kid', 5)).toBe(1);
    }
    for (let rep = -5; rep <= 6; rep++) {
      const s = richState(); s.director!.flags = { okafor_rep: rep };
      expect(fires(s, 'okafor', 5)).toBe(1);
    }
    for (const clinic of ['clean', 'front', undefined]) {
      const s = richState(); s.director!.flags = { clinic };
      expect(fires(s, 'nia', 4)).toBe(1);
    }
    for (const loyal of [true, false]) {
      const s = richState(); s.director!.flags = { vale_loyal: loyal };
      expect(fires(s, 'vale', 4)).toBe(1);
    }
    for (const path of ['partner', 'war']) {
      const s = richState(); s.director!.flags = { silk_path: path };
      expect(fires(s, 'silk', 4)).toBe(1);
    }
    for (const flags of [{}, { agency_burn: true }, { agency_curious: true }]) {
      const s = richState(); s.director!.flags = flags;
      expect(fires(s, 'agency', 4)).toBe(1);
    }
  });
});

describe('storylines: the director', () => {
  it('chapters only fire in order', () => {
    const s = richState();
    expect(fireStorylet(s, 'kid_3')).toBeNull();
    expect(fireStorylet(s, 'kid_1')).not.toBeNull();
  });

  it('the next chapter waits a few days', () => {
    const s = richState();
    const ev = fireStorylet(s, 'kid_1')!;
    resolveEventChoice(s, ev, 0);
    expect(s.director!.arcs!.kid.chapter).toBe(1);
    expect(fireStorylet(s, 'kid_2')).toBeNull();
    s.day += 3;
    expect(fireStorylet(s, 'kid_2')).not.toBeNull();
  });

  it('no more than three storylines run at once', () => {
    const s = richState();
    for (const id of ['kid_1', 'nia_1', 'okafor_1']) resolveEventChoice(s, fireStorylet(s, id)!, 0);
    expect(fireStorylet(s, 'silk_1')).toBeNull();
    done(s, 'kid', 'scholar');
    expect(fireStorylet(s, 'silk_1')).not.toBeNull();
  });

  it('a finished storyline never comes back', () => {
    const s = richState();
    done(s, 'paulie', 'declined');
    for (const st of ARC_STORYLETS.filter(x => x.arc === 'paulie')) expect(fireStorylet(s, st.id)).toBeNull();
  });

  it('showing up where the Agency sent you triggers the drop the same night', () => {
    const s = richState({ heat: 60 });
    s.director!.arcs!.agency = { chapter: 1, status: 'active', day: 30, log: [] };
    mockRandomFixed(0);
    const ev = fireStorylet(s, 'agency_2')!;
    const target = ev.storyData!.city as string;
    resolveEventChoice(s, ev, 0);
    expect(s.director!.flags.agency_city).toBe(target);
    expect(s.director!.arcs!.agency.next).toContain(LOCATIONS.find(l => l.id === target)!.name);
    vi.restoreAllMocks();
    mockRandomFixed(0.99); // the dice say "quiet night" — the drop fires anyway
    const r = travel(s, target);
    expect(r.events.some((e: GameEvent) => e.storyId === 'agency_3_drop')).toBe(true);
  });

  it('missing the deadline fires the late chapter, but not if you delivered', () => {
    const late = richState();
    late.director!.arcs!.agency = { chapter: 1, status: 'active', day: 30, log: [] };
    resolveEventChoice(late, fireStorylet(late, 'agency_2')!, 0);
    const delivered = structuredClone(late);
    late.day += 20; delivered.day += 20;
    delivered.director!.arcs!.agency.chapter = 3;
    mockRandomFixed(0.99);
    expect(stayNight(late).events.some((e: GameEvent) => e.storyId === 'agency_late')).toBe(true);
    expect(stayNight(delivered).events.some((e: GameEvent) => e.storyId === 'agency_late')).toBe(false);
  });

  it('a long cautious run finishes most storylines', () => {
    let finished = 0, started = 0;
    const games = 12;
    for (let g = 0; g < games; g++) {
      const s = createGameState('endless', 'street');
      s.debt = 0; s.loan = null; s.cash = 80_000_000; s.heat = 50;
      addStock(s, 'weed', 20, 50);
      for (let d = 0; d < 150; d++) {
        if (s.heat < 40) s.heat = 45; // keep the heat-gated stories reachable
        settle(s, stayNight(s).events, e => e.defaultChoice ?? 0);
      }
      const arcs = Object.values(s.director!.arcs || {}) as ArcProgress[];
      started += arcs.filter(a => a.chapter > 0).length;
      finished += arcs.filter(a => a.status === 'done').length;
    }
    expect(started / games).toBeGreaterThan(5);
    expect(finished / games).toBeGreaterThan(4);
  });

  it('a 30-day Classic run sees several chapters', () => {
    let chapters = 0;
    const games = 40;
    for (let g = 0; g < games; g++) {
      const s = createGameState('classic', 'street');
      s.cash = 20_000;
      for (let d = 0; d < 29; d++) {
        if (d === 3) { s.debt = 0; s.loan = null; }
        const r = stayNight(s);
        chapters += r.events.filter((e: GameEvent) => e.arc).length;
        settle(s, r.events, e => e.defaultChoice ?? 0);
      }
    }
    expect(chapters / games).toBeGreaterThan(5);
  });

  it('survives hundreds of days of random choices without breaking the state', () => {
    for (let g = 0; g < 10; g++) {
      const s = createGameState('endless', 'warzone');
      s.cash = 5_000_000;
      for (let d = 0; d < 200; d++) {
        const dest = LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)];
        const r = d % 3 === 0 && dest.id !== s.location.id ? travel(s, dest.id) : stayNight(s);
        settle(s, r.events || [], e => Math.floor(Math.random() * e.choices!.length));
        expect([s.cash, s.bank, s.debt, s.heat, s.health].every(Number.isFinite)).toBe(true);
        expect(s.cash).toBeGreaterThanOrEqual(0);
        expect(s.heat).toBeGreaterThanOrEqual(0);
        expect(s.heat).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('storylines: what endings leave behind', () => {
  it('no finished stories means the ordinary numbers', () => {
    const s = richState();
    expect(getStoryPerks(s)).toEqual({ cooling: 0, regen: 3, purity: 0, income: 0 });
    expect(getDepositFee(s)).toBe(0.2);
  });

  it('Okafor as an ally and Deuce in school both cool heat faster', () => {
    const s = richState();
    done(s, 'okafor', 'ally');
    expect(getStoryPerks(s).cooling).toBe(2);
    done(s, 'kid', 'scholar');
    expect(getStoryPerks(s).cooling).toBe(3);
    const plain = richState({ heat: 60 }), perked = structuredClone(s);
    perked.heat = 60;
    mockRandomFixed(0.99);
    stayNight(plain); stayNight(perked);
    expect(plain.heat - perked.heat).toBe(3);
  });

  it('Nia patching you up heals faster; using her clinic as a front halves the deposit fee', () => {
    const s = richState({ health: 50 });
    done(s, 'nia', 'family');
    mockRandomFixed(0.99);
    stayNight(s);
    expect(s.health).toBe(58);

    const f = richState({ cash: 1000, bank: 0 });
    done(f, 'nia', 'front');
    expect(getDepositFee(f)).toBe(0.1);
    depositBank(f, 1000);
    expect(f.bank).toBe(900);
  });

  it('a chemist partner lifts the purity of what you hold, night by night', () => {
    const s = richState({ inventory: { weed: 10 } });
    s.stockPurity = { weed: 50 };
    done(s, 'vale', 'partner');
    mockRandomFixed(0.99);
    stayNight(s);
    expect(getStockPurity(s, 'weed')).toBe(58);
    for (let i = 0; i < 10; i++) stayNight(s);
    expect(getStockPurity(s, 'weed')).toBe(96);
  });

  it("Silk's ports pay a nightly cut that grows slower than your net worth", () => {
    const small = richState({ cash: 1_000_000, inventory: {} }), big = richState({ cash: 100_000_000, inventory: {} });
    done(small, 'silk', 'partner'); done(big, 'silk', 'partner');
    const a = getStoryPerks(small).income, b = getStoryPerks(big).income;
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b / a).toBeLessThan(100);
    expect(b).toBeLessThan(big.cash * 0.01);
  });

  it('keeping Paulie halves what Vinnie charges', () => {
    const s = richState();
    const before = getLenderRate(s, LENDERS[0]);
    done(s, 'paulie', 'family');
    expect(getLenderRate(s, LENDERS[0])).toBeCloseTo(before / 2);
    expect(getLenderRate(s, LENDERS[1])).toBe(LENDERS[1].rate);
  });

  it('story crew never run off with your money', () => {
    const s = richState();
    const ev = fireStorylet(s, 'paulie_4', {}, true)!;
    resolveEventChoice(s, ev, 0);
    const paulie = s.teammates.find(t => t.name === 'Paulie')!;
    expect(paulie.loyal).toBe(true);
    paulie.earnings = 1_000_000;
    expect(getFlightRisk(paulie)).toBe(0);
    expect(arcEnding(s.director, 'paulie')).toBe('family');
  });

  it('selling fentanyl is remembered when your sister calls', () => {
    const s = richState({ inventory: { fentanyl: 5 } });
    const clean = fireStorylet(structuredClone(s), 'nia_2', {}, true)!;
    expect(clean.message).toContain("almost sure");
    sellDrug(s, 'fentanyl', 5);
    const dirty = fireStorylet(s, 'nia_2', {}, true)!;
    expect(dirty.message).toContain("honestly don't know");
  });

  it('the recap tells you where everyone ended up, finished stories first', () => {
    const s = richState();
    expect(storyRecap(s.director)).toEqual([]);
    s.director!.arcs!.kid = { chapter: 2, status: 'active', day: 5, log: [] };
    done(s, 'okafor', 'ally');
    const recap = storyRecap(s.director);
    expect(recap.map(r => r.arc.id)).toEqual(['okafor', 'kid']);
    expect(recap[0].text).toContain('lieutenant');
    expect(recap[1].text).toContain('Deuce');
  });
});

describe('scenes outside storylines', () => {
  it('city scenes only fire in their city', () => {
    const s = richState();
    expect(fireStorylet(s, 'miami_storm')).toBeNull();
    s.location = LOCATIONS.find(l => l.id === 'miami')!;
    expect(fireStorylet(s, 'miami_storm')).not.toBeNull();
  });

  it('every scene names an illustration', () => {
    const s = richState();
    s.dealers[NPC_DEALERS[0].id] = { status: 'allied', lastInteraction: 0, trust: 30 };
    for (const st of STORYLETS) {
      const ev = fireStorylet(structuredClone(s), st.id, { name: 'Rico', loan: 1000 }, !!st.arc);
      if (ev) expect(ev.scene).toBeTruthy();
    }
  });

  it("looking out for the block pays off; stepping on people comes back around", () => {
    const s = richState({ heat: 60 });
    expect(fireStorylet(s, 'block_remembers')).toBeNull();
    expect(fireStorylet(s, 'what_goes_around')).toBeNull();
    s.director!.flags.street_rep = 3;
    s.director!.flags.bad_karma = 2;
    const ev = fireStorylet(s, 'block_remembers')!;
    resolveEventChoice(s, ev, 0);
    expect(s.heat).toBe(40);
    expect(fireStorylet(s, 'what_goes_around')).not.toBeNull();
  });

  it("skip takes the mildest open choice when the cautious one is unaffordable, never a fight", () => {
    const s = richState({ cash: 0 });
    const ev = fireStorylet(s, 'nia_2', {}, true)!;
    expect(ev.choices![ev.defaultChoice!].disabled).toBe(true);
    const out = skipEvent(s, ev)!;
    expect(s.combat).toBeNull();
    expect(out.events).toBeUndefined();
  });
});
