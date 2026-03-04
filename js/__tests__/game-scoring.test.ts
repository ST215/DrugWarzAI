import { mock, describe, it, expect, afterEach, beforeEach } from 'bun:test';
import { saveGame, loadGame, deleteSave, getHighScores, addHighScore } from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';

// Mock localStorage
const storage: Record<string, string> = {};
const mockLocalStorage = {
  getItem: mock((key: string) => storage[key] ?? null),
  setItem: mock((key: string, value: string) => { storage[key] = value; }),
  removeItem: mock((key: string) => { delete storage[key]; }),
};
Object.defineProperty(globalThis, 'localStorage', { value: mockLocalStorage, writable: true, configurable: true });

beforeEach(() => {
  // Clear storage between tests
  for (const key of Object.keys(storage)) {
    delete storage[key];
  }
  mockLocalStorage.getItem.mockClear();
  mockLocalStorage.setItem.mockClear();
  mockLocalStorage.removeItem.mockClear();
});

afterEach(() => {
  // Restore is handled at module level
});

describe('saveGame', () => {
  it('stores state in localStorage', () => {
    const state = createTestState();
    saveGame(state);
    expect(mockLocalStorage.setItem).toHaveBeenCalledWith(
      'drugwarz_save',
      expect.any(String),
    );
    // Verify the stored data is valid JSON
    const stored = JSON.parse(storage['drugwarz_save']);
    expect(stored.cash).toBe(state.cash);
    expect(stored.day).toBe(state.day);
  });
});

describe('loadGame', () => {
  it('returns state from localStorage', () => {
    const state = createTestState();
    saveGame(state);
    const loaded = loadGame();
    expect(loaded).not.toBeNull();
    expect(loaded!.cash).toBe(state.cash);
    expect(loaded!.day).toBe(state.day);
  });

  it('round-trip produces equivalent state (cash, day, location.id)', () => {
    const state = createTestState({ cash: 5000, day: 15 });
    saveGame(state);
    const loaded = loadGame();
    expect(loaded).not.toBeNull();
    expect(loaded!.cash).toBe(5000);
    expect(loaded!.day).toBe(15);
    expect(loaded!.location.id).toBe('atlanta');
  });

  it('returns null when no save exists', () => {
    const loaded = loadGame();
    expect(loaded).toBeNull();
  });

  it('applies migration guards (costBasis, territories, stats fields)', () => {
    // Save a minimal state missing migration fields
    const minimal: any = {
      locationId: 'atlanta',
      cash: 1000,
      day: 5,
      weapon: { id: 'fists' },
      dealers: {},
      totalSells: 500,
      totalBuys: 300,
      kills: 2,
    };
    storage['drugwarz_save'] = JSON.stringify(minimal);

    const loaded = loadGame();
    expect(loaded).not.toBeNull();
    // costBasis should be initialized
    expect(loaded!.costBasis).toEqual({});
    // territories should be initialized
    expect(loaded!.territories).toEqual({});
    // sessionHighLow should be initialized
    expect(loaded!.sessionHighLow).toEqual({});
    // purity should be initialized
    expect(loaded!.purity).toEqual({});
    // dealersKilled should default to 0
    expect(loaded!.dealersKilled).toBe(0);
    // heatReduceUses should default to 0
    expect(loaded!.heatReduceUses).toBe(0);
    // stats should be created from legacy fields
    expect(loaded!.stats).toBeDefined();
    expect(loaded!.stats.totalRevenue).toBe(500); // from totalSells
    expect(loaded!.stats.totalSpent).toBe(300);   // from totalBuys
    expect(loaded!.stats.combatsWon).toBe(2);      // from kills
  });
});

describe('deleteSave', () => {
  it('removes save from localStorage', () => {
    const state = createTestState();
    saveGame(state);
    expect(storage['drugwarz_save']).toBeDefined();
    deleteSave();
    expect(mockLocalStorage.removeItem).toHaveBeenCalledWith('drugwarz_save');
    expect(storage['drugwarz_save']).toBeUndefined();
  });
});

describe('getHighScores', () => {
  it('returns empty array when none exist', () => {
    const scores = getHighScores();
    expect(scores).toEqual([]);
  });
});

describe('addHighScore', () => {
  it('adds a score and returns sorted array', () => {
    const result = addHighScore('Player1', 5000, 'classic', 30);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Player1');
    expect(result[0].score).toBe(5000);
    expect(result[0].mode).toBe('classic');
    expect(result[0].days).toBe(30);
    expect(result[0].date).toBeDefined();
  });

  it('limits to 10 entries', () => {
    // Add 12 scores
    for (let i = 0; i < 12; i++) {
      addHighScore(`Player${i}`, i * 1000, 'classic', 30);
    }
    const scores = getHighScores();
    expect(scores).toHaveLength(10);
  });

  it('sorts descending by score', () => {
    addHighScore('Low', 1000, 'classic', 30);
    addHighScore('High', 9000, 'classic', 30);
    addHighScore('Mid', 5000, 'classic', 30);

    const scores = getHighScores();
    expect(scores).toHaveLength(3);
    expect(scores[0].score).toBe(9000);
    expect(scores[0].name).toBe('High');
    expect(scores[1].score).toBe(5000);
    expect(scores[1].name).toBe('Mid');
    expect(scores[2].score).toBe(1000);
    expect(scores[2].name).toBe('Low');
  });
});
