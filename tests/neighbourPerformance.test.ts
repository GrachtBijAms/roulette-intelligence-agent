import { describe, expect, it } from 'vitest';
import { analyseNeighbourPerformance, analyseSectorWalkForward } from '../src/services/neighbourPerformance.js';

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
  it('walks forward across all four fixed French wheel series', () => {
    const result = analyseSectorWalkForward([0, 32, 15, 5]);
    const all = result.find((window) => window.label === 'All history')!;
    expect(all.evaluatedSpins).toBe(3);
    expect(all.sectors.map((sector) => sector.name)).toEqual([
      'Neighbours of Zero', 'Thirds of the Wheel', 'Orphans', 'Zero Game',
    ]);
    const voisins = all.sectors.find((sector) => sector.id === 'voisins-du-zero')!;
    expect(voisins.hits).toBe(2);
    expect(voisins.theoreticalRate).toBeCloseTo(17 / 37);
    const tiers = all.sectors.find((sector) => sector.id === 'tiers-du-cylindre')!;
    expect(tiers.hits).toBe(1);
    const orphelins = all.sectors.find((sector) => sector.id === 'orphelins')!;
    expect(orphelins.hits).toBe(0);
    const jeuZero = all.sectors.find((sector) => sector.id === 'jeu-zero')!;
    expect(jeuZero.hits).toBe(2);
    expect(result.map((window) => window.label)).toEqual(['Last 120', 'Last 500', 'All history']);
  });

});
