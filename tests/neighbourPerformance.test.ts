import { describe, expect, it } from 'vitest';
import { analyseNeighbourPerformance } from '../src/services/neighbourPerformance.js';

describe('walk-forward wheel neighbour performance', () => {
  it('checks each next spin against the physical neighbours of the previous spin', () => {
    // In the European order, 32 is immediately next to 0.
    const result = analyseNeighbourPerformance([0, 32, 0, 15]);
    const all = result.windows.find((window) => window.label === 'All history')!;
    expect(all.evaluatedSpins).toBe(3);
    expect(all.radii[0]?.hits).toBe(0);
    expect(all.radii[1]?.hits).toBe(2);
    expect(all.radii[1]?.longestWinStreak).toBe(2);
    expect(all.radii[1]?.longestMissStreak).toBe(1);
    expect(all.radii[1]?.theoreticalRate).toBeCloseTo(3 / 37);
    expect(all.radii[2]?.hits).toBe(3);
  });

  it('returns last-120, last-500 and full-history windows', () => {
    const result = analyseNeighbourPerformance(Array.from({ length: 600 }, (_, index) => index % 37));
    expect(result.windows.map((window) => window.label)).toEqual(['Last 120', 'Last 500', 'All history']);
    expect(result.windows.map((window) => window.availableSpins)).toEqual([120, 500, 600]);
    expect(result.windows.map((window) => window.evaluatedSpins)).toEqual([119, 499, 599]);
  });

  it('handles insufficient history and rejects invalid outcomes', () => {
    const result = analyseNeighbourPerformance([7]);
    expect(result.windows[0]?.evaluatedSpins).toBe(0);
    expect(result.windows[0]?.bestRadiusVsBaseline).toBeNull();
    expect(() => analyseNeighbourPerformance([37])).toThrow(/0 to 36/);
  });
});
