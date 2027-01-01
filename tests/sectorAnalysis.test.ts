import { describe, expect, it } from 'vitest';
import { EUROPEAN_WHEEL_ORDER, WHEEL_SECTORS } from '../src/services/wheelSectors.js';
import { analyseWheelSectors } from '../src/services/sectorAnalysis.js';

describe('European wheel sectors', () => {
  it('defines the three main sectors as a non-overlapping partition of all 37 pockets', () => {
    const main = WHEEL_SECTORS.filter((sector) => sector.id !== 'jeu-zero');
    const numbers = main.flatMap((sector) => sector.numbers);
    expect(numbers).toHaveLength(37);
    expect(new Set(numbers).size).toBe(37);
    expect([...numbers].sort((a, b) => a - b)).toEqual(Array.from({ length: 37 }, (_, i) => i));
  });

  it('defines Jeu Zéro as its own overlapping 7-pocket group', () => {
    const zeroGame = WHEEL_SECTORS.find((sector) => sector.id === 'jeu-zero');
    expect(zeroGame?.numbers).toEqual([0, 3, 12, 15, 26, 32, 35]);
  });

  it('labels Petite Série as an alias of Tiers du Cylindre, not a duplicate sector', () => {
    const tiers = WHEEL_SECTORS.find((sector) => sector.id === 'tiers-du-cylindre');
    expect(tiers?.alternateNames).toContain('Petite Série');
    expect(WHEEL_SECTORS.filter((sector) => sector.alternateNames.includes('Petite Série'))).toHaveLength(1);
  });

  it('uses the European wheel order to find physical neighbours around zero', () => {
    expect(EUROPEAN_WHEEL_ORDER).toHaveLength(37);
    const result = analyseWheelSectors([17, 0], 2);
    expect(result.physicalNeighbours).toEqual([19, 4, 21, 2, 25]);
  });

  it('calculates observed and theoretical sector rates from the session history', () => {
    const result = analyseWheelSectors([0, 3, 8, 12]);
    const zeroGame = result.sectors.find((sector) => sector.id === 'jeu-zero');
    expect(zeroGame).toMatchObject({ hits: 3, pocketCount: 7, observedRate: 0.75 });
    expect(zeroGame?.theoreticalRate).toBeCloseTo(7 / 37);
  });

  it('returns no physical neighbours for an empty session and validates radius', () => {
    expect(analyseWheelSectors([]).physicalNeighbours).toEqual([]);
    expect(() => analyseWheelSectors([0], 19)).toThrow(/radius/);
  });
});
