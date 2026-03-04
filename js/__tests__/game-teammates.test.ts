import { vi, describe, it, expect, afterEach } from 'bun:test';
import {
  hireTeammate,
  assignDrugsToTeammate,
  autoAssignTeammates,
  collectFromTeammate,
  huntTeammate,
} from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';

afterEach(() => vi.restoreAllMocks());

// Default test state: cash=2000, teammates=[]

describe('hireTeammate', () => {
  it('deducts hire cost from cash', () => {
    const state = createTestState({ cash: 5000 });
    hireTeammate(state, 'runner'); // hireCost = 1000
    expect(state.cash).toBe(4000);
  });

  it('adds teammate in idle status', () => {
    const state = createTestState({ cash: 5000 });
    const result = hireTeammate(state, 'runner');
    expect(result.success).toBe(true);
    expect(state.teammates).toHaveLength(1);
    expect(state.teammates[0].status).toBe('idle');
    expect(state.teammates[0].type).toBe('runner');
  });

  it('fails with invalid teammate type ID', () => {
    const state = createTestState({ cash: 50000 });
    const result = hireTeammate(state, 'nonexistent');
    expect(result.success).toBe(false);
    expect(state.teammates).toHaveLength(0);
  });

  it('fails when insufficient cash', () => {
    const state = createTestState({ cash: 500 }); // runner costs 1000
    const result = hireTeammate(state, 'runner');
    expect(result.success).toBe(false);
    expect(state.cash).toBe(500); // unchanged
  });
});

describe('assignDrugsToTeammate', () => {
  /** Hire a runner and return the teammate id. */
  function hireRunner(state: any): string {
    hireTeammate(state, 'runner');
    return state.teammates[state.teammates.length - 1].id;
  }

  it('moves drugs from inventory to teammate', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 10 } });
    const tmId = hireRunner(state);
    const result = assignDrugsToTeammate(state, tmId, 'weed', 6);
    expect(result.success).toBe(true);
    expect(state.inventory.weed).toBe(4);
    const tm = state.teammates.find((p: any) => p.id === tmId);
    expect(tm.drugId).toBe('weed');
    expect(tm.drugQty).toBe(6);
  });

  it('sets teammate status to working', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 10 } });
    const tmId = hireRunner(state);
    assignDrugsToTeammate(state, tmId, 'weed', 5);
    const tm = state.teammates.find((p: any) => p.id === tmId);
    expect(tm.status).toBe('working');
  });

  it('reduces costBasis', () => {
    const state = createTestState({
      cash: 5000,
      inventory: { weed: 10 },
      costBasis: { weed: { totalCost: 5000, totalQty: 10 } },
    });
    const tmId = hireRunner(state);
    assignDrugsToTeammate(state, tmId, 'weed', 4);
    // avgCost = 5000/10 = 500, removed = 500*4 = 2000
    expect(state.costBasis.weed.totalCost).toBe(3000);
    expect(state.costBasis.weed.totalQty).toBe(6);
  });

  it('fails when teammate not found', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 10 } });
    const result = assignDrugsToTeammate(state, 'bogus-id', 'weed', 5);
    expect(result.success).toBe(false);
  });

  it('fails when teammate is not idle', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 20 } });
    const tmId = hireRunner(state);
    assignDrugsToTeammate(state, tmId, 'weed', 5); // now working
    const result = assignDrugsToTeammate(state, tmId, 'weed', 5);
    expect(result.success).toBe(false);
  });

  it('fails when insufficient inventory', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 3 } });
    const tmId = hireRunner(state);
    const result = assignDrugsToTeammate(state, tmId, 'weed', 10);
    expect(result.success).toBe(false);
    expect(state.inventory.weed).toBe(3); // unchanged
  });

  it('binds teammate to hiring city', () => {
    const state = createTestState({ cash: 5000 });
    hireTeammate(state, 'runner');
    expect(state.teammates[0].location).toBe('atlanta');
  });

  it('sets transit when assigning to teammate in different city', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 10 } });
    hireTeammate(state, 'runner');
    // Move player to a different USA city
    const miami = { id: 'miami', name: 'Miami', description: '', region: 'usa', color: '', dangerLevel: 5, travelCost: 0 };
    state.location = miami as any;
    const tmId = state.teammates[0].id;
    const result = assignDrugsToTeammate(state, tmId, 'weed', 5);
    expect(result.success).toBe(true);
    expect(result.message).toMatch(/transit/i);
    expect(state.teammates[0].transitDays).toBe(1); // same region = 1 day
    expect(state.teammates[0].status).toBe('idle'); // not working yet
  });
});

describe('autoAssignTeammates', () => {
  it('distributes drugs to idle teammates', () => {
    const state = createTestState({ cash: 10000, inventory: { cocaine: 20 } });
    hireTeammate(state, 'runner');
    hireTeammate(state, 'runner');
    const result = autoAssignTeammates(state);
    expect(result.success).toBe(true);
    // Both teammates should be working
    const working = state.teammates.filter((p: any) => p.status === 'working');
    expect(working).toHaveLength(2);
    // Total drug qty assigned should equal original inventory
    const totalAssigned = working.reduce((sum: number, p: any) => sum + p.drugQty, 0);
    expect(totalAssigned).toBe(20);
    // Inventory should be depleted
    expect(state.inventory.cocaine ?? 0).toBe(0);
  });

  it('fails when no idle teammates', () => {
    const state = createTestState({ cash: 10000, inventory: { weed: 10 } });
    // No teammates at all
    const result = autoAssignTeammates(state);
    expect(result.success).toBe(false);
  });

  it('fails when no inventory', () => {
    const state = createTestState({ cash: 5000 });
    hireTeammate(state, 'runner');
    const result = autoAssignTeammates(state);
    expect(result.success).toBe(false);
  });
});

describe('collectFromTeammate', () => {
  it('adds earnings to cash', () => {
    const state = createTestState({
      cash: 1000,
      teammates: [
        { id: 'p1', type: 'runner', name: 'Test', drugId: 'weed', drugQty: 5, earnings: 3000, daysActive: 2, status: 'working' },
      ],
    });
    const result = collectFromTeammate(state, 'p1');
    expect(result.success).toBe(true);
    expect(state.cash).toBe(4000);
  });

  it('resets teammate earnings to 0', () => {
    const state = createTestState({
      cash: 0,
      teammates: [
        { id: 'p1', type: 'runner', name: 'Test', drugId: 'weed', drugQty: 5, earnings: 500, daysActive: 1, status: 'working' },
      ],
    });
    collectFromTeammate(state, 'p1');
    expect(state.teammates[0].earnings).toBe(0);
  });

  it('sets idle when drugQty is 0', () => {
    const state = createTestState({
      cash: 0,
      teammates: [
        { id: 'p1', type: 'runner', name: 'Test', drugId: 'weed', drugQty: 0, earnings: 1000, daysActive: 3, status: 'working' },
      ],
    });
    collectFromTeammate(state, 'p1');
    expect(state.teammates[0].status).toBe('idle');
    expect(state.teammates[0].drugId).toBeNull();
  });

  it('fails when no earnings', () => {
    const state = createTestState({
      cash: 500,
      teammates: [
        { id: 'p1', type: 'runner', name: 'Test', drugId: 'weed', drugQty: 5, earnings: 0, daysActive: 1, status: 'working' },
      ],
    });
    const result = collectFromTeammate(state, 'p1');
    expect(result.success).toBe(false);
    expect(state.cash).toBe(500); // unchanged
  });
});

describe('huntTeammate', () => {
  function makeFledTeammate(overrides: Record<string, any> = {}) {
    return {
      id: 'fled1',
      type: 'runner',
      name: 'Snitch',
      drugId: null,
      drugQty: 0,
      earnings: 0,
      daysActive: 5,
      status: 'fled',
      huntAvailable: true,
      stolenEarnings: 10000,
      ...overrides,
    };
  }

  it('success recovers stolen earnings and removes teammate', () => {
    // Mock Math.random:
    //   1st call in rand() for huntCost: floor(random*(5000-2000+1))+2000
    //     random=0.1 => floor(0.1*3001)+2000 = 300+2000 = 2300
    //   2nd call: Math.random() < 0.55 => 0.1 < 0.55 = true (success)
    //   3rd call: recoveryPct = 0.4 + 0.1 * 0.4 = 0.44 => recovered = round(10000*0.44) = 4400
    mockRandomFixed(0.1);
    const state = createTestState({
      cash: 20000,
      heat: 10,
      teammates: [makeFledTeammate()],
    });
    const result = huntTeammate(state, 'fled1');
    expect(result.success).toBe(true);
    // cash = 20000 - 2300 + 4400 = 22100
    expect(state.cash).toBe(22100);
    expect(state.heat).toBe(15);
    expect(state.teammates).toHaveLength(0); // teammate removed
  });

  it('failure removes teammate with no recovery', () => {
    // random=0.9 => huntCost = floor(0.9*3001)+2000 = 2700+2000 = 4700
    // 0.9 >= 0.55 => failure branch
    mockRandomFixed(0.9);
    const state = createTestState({
      cash: 20000,
      heat: 0,
      teammates: [makeFledTeammate()],
    });
    const result = huntTeammate(state, 'fled1');
    expect(result.success).toBe(true); // action succeeded, outcome bad
    // cash = 20000 - 4700 = 15300
    expect(state.cash).toBe(15300);
    expect(state.heat).toBe(5);
    expect(state.teammates).toHaveLength(0); // teammate removed anyway
  });

  it('fails on non-fled teammate', () => {
    const state = createTestState({
      cash: 20000,
      teammates: [makeFledTeammate({ status: 'working', huntAvailable: false })],
    });
    const result = huntTeammate(state, 'fled1');
    expect(result.success).toBe(false);
    expect(state.teammates).toHaveLength(1); // teammate NOT removed
    expect(state.cash).toBe(20000); // unchanged
  });
});
