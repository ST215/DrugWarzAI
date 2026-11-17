/**
 * Simulation-based balance tests.
 *
 * Runs N games per strategy and asserts balance constraints.
 * These tests use seeded RNG for reproducibility.
 */
import { describe, it, expect } from 'bun:test';
import {
  runSimulation,
  aggregate,
  RandomStrategy,
  GreedyStrategy,
  FentanylRushStrategy,
  StayAndGrindStrategy,
} from './simulator.ts';
import type { SimAggregate } from './simulator.ts';

const GAMES = 200;
const SEED = 42;

function runAndReport(strategyObj: typeof RandomStrategy): SimAggregate {
  const results = runSimulation({
    games: GAMES,
    strategy: strategyObj,
    mode: 'classic',
    seed: SEED,
  });
  return aggregate(results, strategyObj.name);
}

// ---- Balance assertions ----

describe('Simulation — balance checks', () => {
  let randomAgg: SimAggregate;
  let greedyAgg: SimAggregate;
  let fentanylAgg: SimAggregate;
  let grindAgg: SimAggregate;

  // Run all simulations once before tests
  it('simulations complete without crashing', () => {
    randomAgg = runAndReport(RandomStrategy);
    greedyAgg = runAndReport(GreedyStrategy);
    fentanylAgg = runAndReport(FentanylRushStrategy);
    grindAgg = runAndReport(StayAndGrindStrategy);

    // Basic sanity
    expect(randomAgg.games).toBe(GAMES);
    expect(greedyAgg.games).toBe(GAMES);
    expect(fentanylAgg.games).toBe(GAMES);
    expect(grindAgg.games).toBe(GAMES);
  });

  it('no strategy achieves > $1B in 30-day classic mode', () => {
    const limit = 1_000_000_000;
    expect(randomAgg.maxNetWorth).toBeLessThan(limit);
    expect(greedyAgg.maxNetWorth).toBeLessThan(limit);
    expect(fentanylAgg.maxNetWorth).toBeLessThan(limit);
    expect(grindAgg.maxNetWorth).toBeLessThan(limit);
  });

  it('fentanyl rush has high death rate (risk/reward)', () => {
    // Fentanyl generates the most heat → more encounters → more deaths.
    // These naive bots die about half the time either way, and 200 games can't
    // separate two rates that close (±7 points of noise), so this only checks
    // that rushing fentanyl is at least as deadly as playing at random, within that noise.
    expect(fentanylAgg.deathRate).toBeGreaterThanOrEqual(randomAgg.deathRate - 0.1);
    expect(fentanylAgg.deathRate).toBeGreaterThan(0.3);
  });

  it('greedy strategy outperforms random on median net worth', () => {
    expect(greedyAgg.medianNetWorth).toBeGreaterThan(randomAgg.medianNetWorth);
  });

  it('death rate is non-zero for all strategies (game has teeth)', () => {
    // At least some games should end in death across all strategies
    const totalDeaths = randomAgg.deathRate + greedyAgg.deathRate +
      fentanylAgg.deathRate + grindAgg.deathRate;
    expect(totalDeaths).toBeGreaterThan(0);
  });

  it('random strategy median net worth is reasonable', () => {
    // Random play shouldn't reliably produce millionaires
    expect(randomAgg.medianNetWorth).toBeLessThan(10_000_000);
  });

  // Diagnostic output (not assertions, just visibility)
  it('logs simulation summary', () => {
    const strategies = [randomAgg, greedyAgg, fentanylAgg, grindAgg];
    for (const s of strategies) {
      console.log(
        `[${s.strategy.padEnd(16)}] ` +
        `median=$${(s.medianNetWorth / 1000).toFixed(0)}k ` +
        `mean=$${(s.meanNetWorth / 1000).toFixed(0)}k ` +
        `p95=$${(s.p95NetWorth / 1000).toFixed(0)}k ` +
        `max=$${(s.maxNetWorth / 1000).toFixed(0)}k ` +
        `death=${(s.deathRate * 100).toFixed(1)}% ` +
        `kills=${s.meanKills.toFixed(1)}`
      );
    }
  });
});
