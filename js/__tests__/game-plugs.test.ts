import { vi, describe, it, expect, afterEach } from 'vitest';
import {
  hirePlug,
  assignDrugsToPlug,
  autoAssignPlugs,
  collectFromPlug,
  huntPlug,
} from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';

afterEach(() => vi.restoreAllMocks());

// Default test state: cash=2000, plugs=[]

describe('hirePlug', () => {
  it('deducts hire cost from cash', () => {
    const state = createTestState({ cash: 5000 });
    hirePlug(state, 'runner'); // hireCost = 1000
    expect(state.cash).toBe(4000);
  });

  it('adds plug in idle status', () => {
    const state = createTestState({ cash: 5000 });
    const result = hirePlug(state, 'runner');
    expect(result.success).toBe(true);
    expect(state.plugs).toHaveLength(1);
    expect(state.plugs[0].status).toBe('idle');
    expect(state.plugs[0].type).toBe('runner');
  });

  it('fails with invalid plug type ID', () => {
    const state = createTestState({ cash: 50000 });
    const result = hirePlug(state, 'nonexistent');
    expect(result.success).toBe(false);
    expect(state.plugs).toHaveLength(0);
  });

  it('fails when insufficient cash', () => {
    const state = createTestState({ cash: 500 }); // runner costs 1000
    const result = hirePlug(state, 'runner');
    expect(result.success).toBe(false);
    expect(state.cash).toBe(500); // unchanged
  });
});

describe('assignDrugsToPlug', () => {
  /** Hire a runner and return the plug id. */
  function hireRunner(state: any): string {
    hirePlug(state, 'runner');
    return state.plugs[state.plugs.length - 1].id;
  }

  it('moves drugs from inventory to plug', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 10 } });
    const plugId = hireRunner(state);
    const result = assignDrugsToPlug(state, plugId, 'weed', 6);
    expect(result.success).toBe(true);
    expect(state.inventory.weed).toBe(4);
    const plug = state.plugs.find((p: any) => p.id === plugId);
    expect(plug.drugId).toBe('weed');
    expect(plug.drugQty).toBe(6);
  });

  it('sets plug status to working', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 10 } });
    const plugId = hireRunner(state);
    assignDrugsToPlug(state, plugId, 'weed', 5);
    const plug = state.plugs.find((p: any) => p.id === plugId);
    expect(plug.status).toBe('working');
  });

  it('reduces costBasis', () => {
    const state = createTestState({
      cash: 5000,
      inventory: { weed: 10 },
      costBasis: { weed: { totalCost: 5000, totalQty: 10 } },
    });
    const plugId = hireRunner(state);
    assignDrugsToPlug(state, plugId, 'weed', 4);
    // avgCost = 5000/10 = 500, removed = 500*4 = 2000
    expect(state.costBasis.weed.totalCost).toBe(3000);
    expect(state.costBasis.weed.totalQty).toBe(6);
  });

  it('fails when plug not found', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 10 } });
    const result = assignDrugsToPlug(state, 'bogus-id', 'weed', 5);
    expect(result.success).toBe(false);
  });

  it('fails when plug is not idle', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 20 } });
    const plugId = hireRunner(state);
    assignDrugsToPlug(state, plugId, 'weed', 5); // now working
    const result = assignDrugsToPlug(state, plugId, 'weed', 5);
    expect(result.success).toBe(false);
  });

  it('fails when insufficient inventory', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 3 } });
    const plugId = hireRunner(state);
    const result = assignDrugsToPlug(state, plugId, 'weed', 10);
    expect(result.success).toBe(false);
    expect(state.inventory.weed).toBe(3); // unchanged
  });

  it('binds plug to hiring city', () => {
    const state = createTestState({ cash: 5000 });
    hirePlug(state, 'runner');
    expect(state.plugs[0].location).toBe('atlanta');
  });

  it('sets transit when assigning to plug in different city', () => {
    const state = createTestState({ cash: 5000, inventory: { weed: 10 } });
    hirePlug(state, 'runner');
    // Move player to a different USA city
    const miami = { id: 'miami', name: 'Miami', description: '', region: 'usa', color: '', dangerLevel: 5, travelCost: 0 };
    state.location = miami as any;
    const plugId = state.plugs[0].id;
    const result = assignDrugsToPlug(state, plugId, 'weed', 5);
    expect(result.success).toBe(true);
    expect(result.message).toMatch(/transit/i);
    expect(state.plugs[0].transitDays).toBe(1); // same region = 1 day
    expect(state.plugs[0].status).toBe('idle'); // not working yet
  });
});

describe('autoAssignPlugs', () => {
  it('distributes drugs to idle plugs', () => {
    const state = createTestState({ cash: 10000, inventory: { cocaine: 20 } });
    hirePlug(state, 'runner');
    hirePlug(state, 'runner');
    const result = autoAssignPlugs(state);
    expect(result.success).toBe(true);
    // Both plugs should be working
    const working = state.plugs.filter((p: any) => p.status === 'working');
    expect(working).toHaveLength(2);
    // Total drug qty assigned should equal original inventory
    const totalAssigned = working.reduce((sum: number, p: any) => sum + p.drugQty, 0);
    expect(totalAssigned).toBe(20);
    // Inventory should be depleted
    expect(state.inventory.cocaine ?? 0).toBe(0);
  });

  it('fails when no idle plugs', () => {
    const state = createTestState({ cash: 10000, inventory: { weed: 10 } });
    // No plugs at all
    const result = autoAssignPlugs(state);
    expect(result.success).toBe(false);
  });

  it('fails when no inventory', () => {
    const state = createTestState({ cash: 5000 });
    hirePlug(state, 'runner');
    const result = autoAssignPlugs(state);
    expect(result.success).toBe(false);
  });
});

describe('collectFromPlug', () => {
  it('adds earnings to cash', () => {
    const state = createTestState({
      cash: 1000,
      plugs: [
        { id: 'p1', type: 'runner', name: 'Test', drugId: 'weed', drugQty: 5, earnings: 3000, daysActive: 2, status: 'working' },
      ],
    });
    const result = collectFromPlug(state, 'p1');
    expect(result.success).toBe(true);
    expect(state.cash).toBe(4000);
  });

  it('resets plug earnings to 0', () => {
    const state = createTestState({
      cash: 0,
      plugs: [
        { id: 'p1', type: 'runner', name: 'Test', drugId: 'weed', drugQty: 5, earnings: 500, daysActive: 1, status: 'working' },
      ],
    });
    collectFromPlug(state, 'p1');
    expect(state.plugs[0].earnings).toBe(0);
  });

  it('sets idle when drugQty is 0', () => {
    const state = createTestState({
      cash: 0,
      plugs: [
        { id: 'p1', type: 'runner', name: 'Test', drugId: 'weed', drugQty: 0, earnings: 1000, daysActive: 3, status: 'working' },
      ],
    });
    collectFromPlug(state, 'p1');
    expect(state.plugs[0].status).toBe('idle');
    expect(state.plugs[0].drugId).toBeNull();
  });

  it('fails when no earnings', () => {
    const state = createTestState({
      cash: 500,
      plugs: [
        { id: 'p1', type: 'runner', name: 'Test', drugId: 'weed', drugQty: 5, earnings: 0, daysActive: 1, status: 'working' },
      ],
    });
    const result = collectFromPlug(state, 'p1');
    expect(result.success).toBe(false);
    expect(state.cash).toBe(500); // unchanged
  });
});

describe('huntPlug', () => {
  function makeFledPlug(overrides: Record<string, any> = {}) {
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

  it('success recovers stolen earnings and removes plug', () => {
    // Mock Math.random:
    //   1st call in rand() for huntCost: floor(random*(5000-2000+1))+2000
    //     random=0.1 => floor(0.1*3001)+2000 = 300+2000 = 2300
    //   2nd call: Math.random() < 0.55 => 0.1 < 0.55 = true (success)
    //   3rd call: recoveryPct = 0.4 + 0.1 * 0.4 = 0.44 => recovered = round(10000*0.44) = 4400
    mockRandomFixed(0.1);
    const state = createTestState({
      cash: 20000,
      heat: 10,
      plugs: [makeFledPlug()],
    });
    const result = huntPlug(state, 'fled1');
    expect(result.success).toBe(true);
    // cash = 20000 - 2300 + 4400 = 22100
    expect(state.cash).toBe(22100);
    expect(state.heat).toBe(15);
    expect(state.plugs).toHaveLength(0); // plug removed
  });

  it('failure removes plug with no recovery', () => {
    // random=0.9 => huntCost = floor(0.9*3001)+2000 = 2700+2000 = 4700
    // 0.9 >= 0.55 => failure branch
    mockRandomFixed(0.9);
    const state = createTestState({
      cash: 20000,
      heat: 0,
      plugs: [makeFledPlug()],
    });
    const result = huntPlug(state, 'fled1');
    expect(result.success).toBe(true); // action succeeded, outcome bad
    // cash = 20000 - 4700 = 15300
    expect(state.cash).toBe(15300);
    expect(state.heat).toBe(5);
    expect(state.plugs).toHaveLength(0); // plug removed anyway
  });

  it('fails on non-fled plug', () => {
    const state = createTestState({
      cash: 20000,
      plugs: [makeFledPlug({ status: 'working', huntAvailable: false })],
    });
    const result = huntPlug(state, 'fled1');
    expect(result.success).toBe(false);
    expect(state.plugs).toHaveLength(1); // plug NOT removed
    expect(state.cash).toBe(20000); // unchanged
  });
});
