import { EUROPEAN_WHEEL_ORDER } from './wheelSectors.js';

export interface NeighbourRadiusResult {
  radius: number;
  pocketCount: number;
  evaluatedSpins: number;
  hits: number;
  hitRate: number;
  longestWinStreak: number;
  longestMissStreak: number;
  theoreticalRate: number;
  differenceFromBaseline: number;
}

export interface NeighbourWindowResult {
  label: string;
  requestedSpins: number | null;
  availableSpins: number;
  evaluatedSpins: number;
  radii: NeighbourRadiusResult[];
  bestRadiusVsBaseline: number | null;
}

export interface WheelNeighbourPerformance {
  totalSpins: number;
  windows: NeighbourWindowResult[];
}

/**
 * Walk-forward test: each previous spin defines a physical wheel window;
 * the immediately following spin is checked against that window.
 */
export function analyseNeighbourPerformance(spins: number[]): WheelNeighbourPerformance {
  for (const number of spins) {
    if (!Number.isInteger(number) || number < 0 || number > 36) {
      throw new Error('Spin history must contain integers from 0 to 36.');
    }
  }

  const definitions: Array<{ label: string; requestedSpins: number | null }> = [
    { label: 'Last 120', requestedSpins: 120 },
    { label: 'Last 500', requestedSpins: 500 },
    { label: 'All history', requestedSpins: null },
  ];

  const windows = definitions.map(({ label, requestedSpins }): NeighbourWindowResult => {
    const sample = requestedSpins === null ? spins : spins.slice(-requestedSpins);
    const evaluatedSpins = Math.max(0, sample.length - 1);
    const radii: NeighbourRadiusResult[] = Array.from({ length: 19 }, (_, radius) => {
      let hits = 0;
      let currentWinStreak = 0;
      let currentMissStreak = 0;
      let longestWinStreak = 0;
      let longestMissStreak = 0;
      for (let index = 0; index < sample.length - 1; index += 1) {
        const previous = sample[index]!;
        const next = sample[index + 1]!;
        const wheelIndex = EUROPEAN_WHEEL_ORDER.indexOf(previous);
        let matched = false;
        for (let offset = -radius; offset <= radius; offset += 1) {
          const candidateIndex = (wheelIndex + offset + EUROPEAN_WHEEL_ORDER.length) % EUROPEAN_WHEEL_ORDER.length;
          if (EUROPEAN_WHEEL_ORDER[candidateIndex] === next) {
            matched = true;
            break;
          }
        }
        if (matched) {
          hits += 1;
          currentWinStreak += 1;
          currentMissStreak = 0;
          longestWinStreak = Math.max(longestWinStreak, currentWinStreak);
        } else {
          currentMissStreak += 1;
          currentWinStreak = 0;
          longestMissStreak = Math.max(longestMissStreak, currentMissStreak);
        }
      }
      const pocketCount = radius * 2 + 1;
      const hitRate = evaluatedSpins ? hits / evaluatedSpins : 0;
      const theoreticalRate = pocketCount / 37;
      return { radius, pocketCount, evaluatedSpins, hits, hitRate, longestWinStreak, longestMissStreak, theoreticalRate, differenceFromBaseline: hitRate - theoreticalRate };
    });
    const best = evaluatedSpins ? [...radii].sort((a, b) => b.differenceFromBaseline - a.differenceFromBaseline || a.radius - b.radius)[0] : undefined;
    return { label, requestedSpins, availableSpins: sample.length, evaluatedSpins, radii, bestRadiusVsBaseline: best?.radius ?? null };
  });

  return { totalSpins: spins.length, windows };
}
