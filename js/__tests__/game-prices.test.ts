import { vi, describe, it, expect, afterEach } from 'bun:test';
import { generatePrices, generatePurity } from '../../js/game.ts';
import { DRUGS, LOCATIONS } from '../../js/data.ts';
import { createTestState } from './helpers/state-factory.ts';
import { mockRandomFixed } from './helpers/mock-random.ts';

const medellin = LOCATIONS.find(l => l.id === 'medellin')!;
const miami = LOCATIONS.find(l => l.id === 'miami')!;
const atlanta = LOCATIONS.find(l => l.id === 'atlanta')!;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('generatePrices', () => {
  it('returns prices for all 12 drugs', () => {
    mockRandomFixed(0.5);
    const prices = generatePrices(atlanta);
    const keys = Object.keys(prices);
    expect(keys).toHaveLength(12);
    for (const drug of DRUGS) {
      expect(prices[drug.id]).toBeDefined();
    }
  });

  it('prices are within bounds (minPrice*0.1 to maxPrice*4)', () => {
    // Test with extreme random values to exercise clamping
    for (const fixedVal of [0.0, 0.5, 0.999]) {
      mockRandomFixed(fixedVal);
      const prices = generatePrices(atlanta);
      for (const drug of DRUGS) {
        const lower = Math.round(drug.minPrice * 0.1);
        const upper = Math.round(drug.maxPrice * 4);
        expect(prices[drug.id]).toBeGreaterThanOrEqual(lower);
        expect(prices[drug.id]).toBeLessThanOrEqual(upper);
      }
      vi.restoreAllMocks();
    }
  });

  it('priceModifiers produce cheaper prices at source (medellin cocaine < miami cocaine)', () => {
    // With fixed random at 0.5:
    // rand(min, max) = floor(0.5 * (max - min + 1)) + min  =>  midpoint
    // cocaine: min=8000, max=45000 => base = floor(0.5 * 37001) + 8000 = 18500 + 8000 = 26500
    // medellin mod 0.25: Math.round(26500 * 0.25) = 6625
    // miami mod 0.7: Math.round(26500 * 0.7) = 18550
    // volatility variance: 1 + (0.5 - 0.5) * 0.8 = 1.0 (no change)
    mockRandomFixed(0.5);
    const medellinPrices = generatePrices(medellin);
    vi.restoreAllMocks();

    mockRandomFixed(0.5);
    const miamiPrices = generatePrices(miami);

    expect(medellinPrices.cocaine).toBeLessThan(miamiPrices.cocaine);
  });

  it('all prices are numbers greater than 0', () => {
    mockRandomFixed(0.5);
    const prices = generatePrices(atlanta);
    for (const drug of DRUGS) {
      expect(typeof prices[drug.id]).toBe('number');
      expect(prices[drug.id]).toBeGreaterThan(0);
    }
  });
});

describe('generatePurity', () => {
  it('returns purity for all 12 drugs', () => {
    mockRandomFixed(0.5);
    const purity = generatePurity(atlanta);
    const keys = Object.keys(purity);
    expect(keys).toHaveLength(12);
    for (const drug of DRUGS) {
      expect(purity[drug.id]).toBeDefined();
    }
  });

  it('purity values are in 40-100 range', () => {
    for (const fixedVal of [0.0, 0.5, 0.999]) {
      mockRandomFixed(fixedVal);
      const purity = generatePurity(atlanta);
      for (const drug of DRUGS) {
        expect(purity[drug.id]).toBeGreaterThanOrEqual(40);
        expect(purity[drug.id]).toBeLessThanOrEqual(100);
      }
      vi.restoreAllMocks();
    }
  });

  it('source locations have higher purity (medellin cocaine mod 0.25 < 0.5 gives 70-100)', () => {
    // medellin has cocaine: 0.25 which is < 0.5, so basePurity = 70 + floor(random*31)
    // With random=0.5: 70 + floor(0.5*31) = 70 + 15 = 85
    mockRandomFixed(0.5);
    const purity = generatePurity(medellin);
    expect(purity.cocaine).toBe(85);
    // Confirm it's in the 70-100 range
    expect(purity.cocaine).toBeGreaterThanOrEqual(70);
    expect(purity.cocaine).toBeLessThanOrEqual(100);
  });

  it('consumer locations have lower purity range (atlanta cocaine mod 1.1 gives 40-70)', () => {
    // atlanta has cocaine: 1.1 which is >= 0.8, so basePurity = 40 + floor(random*31)
    // With random=0.5: 40 + floor(0.5*31) = 40 + 15 = 55
    mockRandomFixed(0.5);
    const purity = generatePurity(atlanta);
    expect(purity.cocaine).toBe(55);
    // Confirm it's in the 40-70 range
    expect(purity.cocaine).toBeGreaterThanOrEqual(40);
    expect(purity.cocaine).toBeLessThanOrEqual(70);
  });
});
