import { describe, it, expect, afterEach, vi } from 'bun:test';
import {
  advanceMarket, generatePrices, PRICE_REVERSION, buyDrug, sellDrug, addStock, getStockPurity,
  payTribute, bulkDeal, requestConsignment, repayConsignment, cutTies, makePeace, buyOutPlug,
  getPlugTrust, getBuyoutCost, getMaxFront, interactDealer, combatAction, getFleeChance,
  claimTerritory, upgradeTerritory, loseTerritoryLevel, getTerritoryIncome, getTerritoryDiscount,
  isKingpin, getFlightRisk, getWealthPressure, getWealthEventChance, applyEventChoice,
  stayNight, travel, retire, resolveEventChoice, getNetWorth, getBankInterest, getMaxLoan, borrowLoan, getLoanSharkThresholds,
} from '../../js/game.ts';
import { DRUGS, LOCATIONS, NPC_DEALERS, TERRITORY_LEVELS, ENCOUNTER_TYPES } from '../../js/data.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed, mockRandomSequence } from './helpers/mock-random.ts';

const loc = (id: string) => LOCATIONS.find(l => l.id === id)!;
const dealer = (id: string) => NPC_DEALERS.find(d => d.id === id)!;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('price memory', () => {
  it('a city keeps its prices until a day passes', () => {
    const state = createTestState();
    const m1 = advanceMarket(state, loc('miami'));
    const first = { ...m1.level };
    const m2 = advanceMarket(state, loc('miami'));
    expect(m2.level).toEqual(first);
  });

  it('with no noise, a price reverts toward its long-run level by PRICE_REVERSION per day', () => {
    const state = createTestState();
    const market = advanceMarket(state, loc('atlanta'));
    // Find the neutral level by advancing with zero noise from a neutral start
    mockRandomSequence([1, 0.25]); // gauss() = sqrt(-2 ln 1) * cos(pi/2) = 0
    const start = market.level.weed;
    market.level.weed = start * 4; // shock it far above
    const shocked = Math.log(market.level.weed);
    state.day += 1;
    advanceMarket(state, loc('atlanta'));
    const after1 = Math.log(market.level.weed);
    state.day += 1;
    advanceMarket(state, loc('atlanta'));
    const after2 = Math.log(market.level.weed);
    // The deviation shrinks geometrically: (after2 - mu) / (after1 - mu) == PRICE_REVERSION
    const mu = (after2 - PRICE_REVERSION * after1) / (1 - PRICE_REVERSION);
    expect((after1 - mu) / (shocked - mu)).toBeCloseTo(PRICE_REVERSION, 1);
    expect(after1).toBeLessThan(shocked);
  });

  it('records the previous price in history when advancing', () => {
    const state = createTestState();
    const market = advanceMarket(state, loc('miami'));
    const before = market.level.cocaine;
    state.day += 3;
    advanceMarket(state, loc('miami'));
    expect(market.history.cocaine).toEqual([before]);
  });

  it('day-to-day moves are smaller than fresh re-rolls on average', () => {
    const state = createTestState();
    const city = loc('nyc');
    let memoryMoves = 0, rerollMoves = 0;
    const market = advanceMarket(state, city);
    let prev = market.level.cocaine;
    let prevRoll = generatePrices(city).cocaine;
    for (let i = 0; i < 400; i++) {
      state.day += 1;
      advanceMarket(state, city);
      memoryMoves += Math.abs(Math.log(market.level.cocaine / prev));
      prev = market.level.cocaine;
      const roll = generatePrices(city).cocaine;
      rerollMoves += Math.abs(Math.log(roll / prevRoll));
      prevRoll = roll;
    }
    expect(memoryMoves).toBeLessThan(rerollMoves * 0.75);
  });

  it('average price level matches the city midpoint (within 20%)', () => {
    const city = loc('chicago');
    let total = 0;
    const n = 3000;
    for (let i = 0; i < n; i++) total += generatePrices(city).oxy;
    const oxy = DRUGS.find(d => d.id === 'oxy')!;
    const mid = ((oxy.minPrice + oxy.maxPrice) / 2) * (city.priceModifiers?.oxy ?? 1);
    expect(total / n).toBeGreaterThan(mid * 0.8);
    expect(total / n).toBeLessThan(mid * 1.2);
  });

  it('price spikes are one-day events: stayNight restores the remembered level', () => {
    const state = createTestState();
    state.markets = {};
    mockRandomFixed(0.999999); // near-zero market noise, no random events
    stayNight(state);
    const remembered = state.markets.atlanta.level.weed;
    state.prices.weed = remembered * 5; // a spike event today
    stayNight(state);
    expect(state.prices.weed).toBeLessThan(remembered * 2);
  });
});

describe('stock purity', () => {
  it('buying blends market purity into what you hold', () => {
    const state = createTestState({ cash: 100000, stockPurity: {}, purity: { weed: 90 } });
    buyDrug(state, 'weed', 10);
    expect(getStockPurity(state, 'weed')).toBe(90);
    state.purity.weed = 40;
    buyDrug(state, 'weed', 10);
    expect(getStockPurity(state, 'weed')).toBe(65);
  });

  it('selling pays for the purity you hold, not the local street purity', () => {
    const state = createTestState({ inventory: { weed: 10 }, stockPurity: { weed: 100 }, purity: { weed: 10 } });
    sellDrug(state, 'weed', 10);
    expect(state.cash).toBe(2000 + Math.round(700 * 10 * 1.3));
  });

  it('addStock defaults unknown product to 50%', () => {
    const state = createTestState({ stockPurity: {} });
    addStock(state, 'acid', 4);
    expect(getStockPurity(state, 'acid')).toBe(50);
  });
});

describe('plug relationships', () => {
  it('tribute starts trust at 20', () => {
    const state = createTestState({ cash: 10000 });
    payTribute(state, 'professor');
    expect(state.dealers.professor.status).toBe('allied');
    expect(getPlugTrust(state, 'professor')).toBe(20);
  });

  it('tribute only works on neutral plugs', () => {
    const state = createTestState({ cash: 10000 });
    state.dealers.professor.status = 'hostile';
    expect(payTribute(state, 'professor').success).toBe(false);
  });

  it('big bulk buys and on-time repayments build trust', () => {
    const state = createTestState({ cash: 1_000_000, inventorySize: 1000 });
    payTribute(state, 'professor');
    bulkDeal(state, 'professor', 'dmt', 10, 'buy');
    expect(getPlugTrust(state, 'professor')).toBe(25);
    requestConsignment(state, 'professor', 2);
    repayConsignment(state, 'professor');
    expect(getPlugTrust(state, 'professor')).toBe(35);
  });

  it('trust raises the front limit', () => {
    const state = createTestState();
    state.dealers.professor.status = 'allied';
    state.dealers.professor.trust = 0;
    const low = getMaxFront(state, dealer('professor'));
    state.dealers.professor.trust = 100;
    expect(getMaxFront(state, dealer('professor'))).toBeGreaterThan(low * 4);
  });

  it('cut ties returns an ally to neutral, but not while you owe them', () => {
    const state = createTestState({ cash: 100000 });
    payTribute(state, 'professor');
    requestConsignment(state, 'professor', 1);
    expect(cutTies(state, 'professor').success).toBe(false);
    repayConsignment(state, 'professor');
    expect(cutTies(state, 'professor').success).toBe(true);
    expect(state.dealers.professor.status).toBe('neutral');
  });

  it('make peace costs 2x tribute and ends a war', () => {
    const state = createTestState({ cash: 10000 });
    state.dealers.professor.status = 'hostile';
    expect(makePeace(state, 'professor').success).toBe(true);
    expect(state.cash).toBe(10000 - 6000);
    expect(state.dealers.professor.status).toBe('neutral');
  });

  it('buyout needs trust, then hands you the city', () => {
    const state = createTestState({ cash: 10_000_000 });
    payTribute(state, 'professor');
    expect(buyOutPlug(state, 'professor').success).toBe(false);
    state.dealers.professor.trust = 60;
    const r = buyOutPlug(state, 'professor');
    expect(r.success).toBe(true);
    expect(state.dealers.professor.status).toBe('defeated');
    expect(state.territories.portland.level).toBe(1);
    expect(state.cash).toBe(10_000_000 - 3000 - getBuyoutCost(dealer('professor')));
  });

  it('betraying an ally fights a weakened crew and costs trust with other allies', () => {
    const state = createTestState({ cash: 100000, location: loc('portland') });
    payTribute(state, 'professor');
    state.dealers.escobar.status = 'allied';
    state.dealers.escobar.trust = 50;
    const r = interactDealer(state, 'professor', 'confront');
    expect(r.combat).toBe(true);
    expect(state.combat!.enemyHP).toBe(Math.round((80 + 30) * 0.7));
    expect(state.dealers.escobar.trust).toBe(25);
  });

  it('confronting requires being in the plug city', () => {
    const state = createTestState();
    expect(interactDealer(state, 'escobar', 'confront').success).toBe(false);
  });

  it('winning the HQ fight claims territory inside the engine', () => {
    const state = createTestState({ location: loc('medellin') });
    interactDealer(state, 'escobar', 'confront');
    state.combat!.enemyHP = 1;
    mockRandomFixed(0); // always hit
    const r = combatAction(state, 'fight');
    expect(r!.result).toBe('win');
    expect(state.dealers.escobar.status).toBe('defeated');
    expect(state.territories.medellin).toBeDefined();
  });

  it('hostile plugs ambush you in their city', () => {
    const state = createTestState({ location: loc('medellin'), heat: 0 });
    state.dealers.escobar.status = 'hostile';
    mockRandomFixed(0.3); // under the 35% ambush roll, over most event rolls
    const r = stayNight(state);
    expect(r.events.some(e => e.encounter?.id === 'ambush_escobar')).toBe(true);
  });
});

describe('territory', () => {
  it('levels raise income and discount', () => {
    const state = createTestState({ cash: 10_000_000, location: loc('medellin') });
    claimTerritory(state, 'escobar');
    expect(getTerritoryIncome(state)).toBe(TERRITORY_LEVELS[0].incomePerDay);
    expect(upgradeTerritory(state).success).toBe(true);
    expect(getTerritoryIncome(state)).toBe(TERRITORY_LEVELS[1].incomePerDay);
    expect(getTerritoryDiscount(state, 'medellin')).toBe(TERRITORY_LEVELS[1].discount);
  });

  it('territory income lands overnight', () => {
    const state = createTestState({ cash: 0, debt: 0 });
    claimTerritory(state, 'escobar');
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.cash).toBe(TERRITORY_LEVELS[0].incomePerDay);
  });

  it('losing level 1 gives the city back and turns the plug hostile', () => {
    const state = createTestState();
    claimTerritory(state, 'escobar');
    loseTerritoryLevel(state, 'medellin');
    expect(state.territories.medellin).toBeUndefined();
    expect(state.dealers.escobar.status).toBe('hostile');
  });

  it('turf war choices: paying holds, yielding drops a level', () => {
    const state = createTestState({ cash: 1_000_000 });
    claimTerritory(state, 'escobar');
    state.territories.medellin.level = 3;
    applyEventChoice(state, 'turf_pay', { locationId: 'medellin', cost: 1000 });
    expect(state.territories.medellin.level).toBe(3);
    applyEventChoice(state, 'turf_yield', { locationId: 'medellin' });
    expect(state.territories.medellin.level).toBe(2);
  });

  it('kingpin when every plug city is yours', () => {
    const state = createTestState();
    for (const d of NPC_DEALERS) claimTerritory(state, d.id);
    expect(isKingpin(state)).toBe(true);
  });
});

describe('combat escapes', () => {
  it('each failed run attempt raises the next escape chance by 15 points', () => {
    const state = createTestState({ health: 100 });
    const enc = ENCOUNTER_TYPES.find(e => e.id === 'cartel_soldiers')!;
    state.combat = { encounter: enc, enemyHP: 100, enemyMaxHP: 100, playerTurn: true, log: [], resolved: false, result: null };
    expect(getFleeChance(state)).toBeCloseTo(0.25);
    mockRandomFixed(0.99); // fail to flee, enemy misses
    combatAction(state, 'run');
    expect(getFleeChance(state)).toBeCloseTo(0.40);
  });

  it('surrender ends the fight: lose the stash and some cash, keep your life', () => {
    const state = createTestState({ cash: 10000, inventory: { cocaine: 20 }, health: 5 });
    const enc = ENCOUNTER_TYPES.find(e => e.id === 'dea_raid')!;
    state.combat = { encounter: enc, enemyHP: 80, enemyMaxHP: 80, playerTurn: true, log: [], resolved: false, result: null };
    const r = combatAction(state, 'surrender');
    expect(r!.result).toBe('surrendered');
    expect(state.inventory).toEqual({});
    expect(state.cash).toBe(8500);
    expect(state.health).toBe(5);
    expect(state.combat).toBeNull();
  });
});

describe('crew flight risk', () => {
  const tm = (over: Record<string, any> = {}) => ({
    id: 't', type: 'runner', name: 'Rico', location: 'atlanta', drugId: 'weed', drugQty: 5,
    earnings: 0, daysActive: 1, status: 'working' as const, tenure: 0, unpaidDays: 0, ...over,
  });

  it('no risk with nothing worth stealing', () => {
    expect(getFlightRisk(tm({ earnings: 100 }))).toBe(0);
  });

  it('more uncollected cash means more risk', () => {
    expect(getFlightRisk(tm({ earnings: 50_000 }))).toBeGreaterThan(getFlightRisk(tm({ earnings: 1_000 })));
  });

  it('tenure lowers risk; missed payroll raises it', () => {
    const base = getFlightRisk(tm({ earnings: 5_000 }));
    expect(getFlightRisk(tm({ earnings: 5_000, tenure: 20 }))).toBeLessThan(base);
    expect(getFlightRisk(tm({ earnings: 5_000, unpaidDays: 2 }))).toBeGreaterThan(base);
  });

  it('a fresh runner sitting on cash is well under the old ~30%/day', () => {
    expect(getFlightRisk(tm({ earnings: 20_000 }))).toBeLessThan(0.15);
  });
});

describe('wealth pressure', () => {
  it('is 0 below $50K and 1 at $1B', () => {
    expect(getWealthPressure(40_000)).toBe(0);
    expect(getWealthPressure(1_000_000_000)).toBeCloseTo(1);
  });

  it('daily event odds rise smoothly with no jumps at the old tiers', () => {
    let prev = getWealthEventChance(60_000);
    for (let nw = 60_000; nw < 2_000_000_000; nw *= 1.05) {
      const p = getWealthEventChance(nw);
      expect(p).toBeGreaterThanOrEqual(prev);
      expect(p - prev).toBeLessThan(0.005);
      prev = p;
    }
    expect(getWealthEventChance(1_000_000)).toBeLessThan(0.11);
  });
});

describe('economy scaling', () => {
  it('bank interest tapers above $100K and $1M', () => {
    expect(getBankInterest(100_000)).toBe(1500);
    expect(getBankInterest(1_000_000)).toBe(1500 + 4500);
    expect(getBankInterest(11_000_000)).toBe(1500 + 4500 + 10_000);
  });

  it('loans scale past $1M', () => {
    // $100M net worth qualifies for The General, who lends 1x net worth
    const state = createTestState({ cash: 100_000_000, debt: 0 });
    expect(getMaxLoan(state)).toBe(100_000_000);
  });
});

describe('milestones and retiring', () => {
  it('announces each milestone once', () => {
    const state = createTestState({ cash: 1_500_000, debt: 0 });
    mockRandomFixed(0.99);
    const first = stayNight(state).events.filter(e => e.type === 'milestone').map(e => e.title);
    expect(first).toEqual(['💵 SIX FIGURES', '💰 MILLIONAIRE']);
    const second = stayNight(state).events.filter(e => e.type === 'milestone');
    expect(second).toHaveLength(0);
  });

  it('retire ends the run with a score', () => {
    const state = createTestState({ cash: 50_000, debt: 0, mode: 'endless' });
    const r = retire(state);
    expect(r.success).toBe(true);
    expect(state.gameOver).toBe(true);
    expect(state.score).toBeGreaterThan(getNetWorth(state));
  });
});

describe('travel still works end to end', () => {
  it('travel uses remembered prices for a revisited city', () => {
    const state = createTestState({ cash: 100000 });
    travel(state, 'miami');
    const seen = { ...state.markets.miami.level };
    travel(state, 'nyc');
    travel(state, 'miami');
    expect(state.priceHistory.weed[state.priceHistory.weed.length - 1]).toBe(seen.weed);
  });
});

describe('loan shark', () => {
  const lateLoan = (overrides: Record<string, any> = {}) => createTestState({
    day: 12, debt: 30_000, health: 100, loanGraceDays: 0,
    loan: { lenderId: 'vinnie', principal: 20_000, rate: 0.1, borrowedDay: 1, dueDay: 12, strikes: 0, extensions: 0 },
    ...overrides,
  });

  it('collectors show up with choices once you are late', () => {
    const state = lateLoan({ cash: 100_000 });
    mockRandomFixed(0.99);
    const events = stayNight(state).events;
    const collect = events.find(e => e.type === 'lender_collect');
    expect(collect).toBeDefined();
    expect(collect!.choices!.map(c => c.effect)).toEqual(['lender_pay', 'lender_shakedown', 'lender_extend', 'lender_fight']);
    expect(state.loan!.strikes).toBe(1);
  });

  it('enforcers shake you down for cash before they hurt you', () => {
    const state = lateLoan({ cash: 100_000 });
    mockRandomFixed(0.99);
    const collect = stayNight(state).events.find(e => e.type === 'lender_collect')!;
    resolveEventChoice(state, collect, 1);
    // 30000 * 1.1 = 33000 owed; they take it all from the 60% of cash they can grab
    expect(state.debt).toBe(0);
    expect(state.cash).toBe(100_000 - 33_000);
    expect(state.health).toBe(100);
    expect(state.loan).toBeNull();
  });

  it('broke players get beaten', () => {
    const state = lateLoan({ cash: 0 });
    mockRandomFixed(0.99);
    const collect = stayNight(state).events.find(e => e.type === 'lender_collect')!;
    resolveEventChoice(state, collect, 1);
    expect(state.health).toBeLessThan(100);
  });

  it('three strikes and the lender starts hunting you', () => {
    const state = lateLoan({ cash: 0, loan: { lenderId: 'vinnie', principal: 20_000, rate: 0.1, borrowedDay: 1, dueDay: 12, strikes: 2, extensions: 0 } });
    mockRandomFixed(0.99);
    stayNight(state);
    expect(state.lenderHostility!.vinnie).toBe(1);
  });

  it('thresholds scale with what you borrowed', () => {
    const state = createTestState({ cash: 3_000_000, debt: 0 });
    borrowLoan(state, 1_000_000);
    expect(getLoanSharkThresholds(state).violence).toBe(2_000_000);
    expect(state.loanPrincipal).toBe(1_000_000);
  });

  it('interest stops compounding at 10x the principal', () => {
    const state = createTestState({ cash: 0, debt: 54_000, loanPrincipal: 5_500, loanGraceDays: 99, health: 100 });
    mockRandomFixed(0.99);
    stayNight(state);
    stayNight(state);
    expect(state.debt).toBe(55_000);
  });
});
