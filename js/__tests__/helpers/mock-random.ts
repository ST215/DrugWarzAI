import { vi } from 'vitest';

/**
 * Mock Math.random to return values from a sequence, cycling through them.
 */
export function mockRandomSequence(values: number[]) {
  let i = 0;
  return vi.spyOn(Math, 'random').mockImplementation(() => {
    const val = values[i % values.length];
    i++;
    return val;
  });
}

/**
 * Mock Math.random to always return a fixed value.
 */
export function mockRandomFixed(value: number) {
  return vi.spyOn(Math, 'random').mockReturnValue(value);
}
