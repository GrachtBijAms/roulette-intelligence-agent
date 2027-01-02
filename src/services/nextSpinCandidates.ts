import { EUROPEAN_WHEEL_ORDER, WHEEL_SECTORS } from './wheelSectors.js';

export interface NextSpinCandidate {
  number: number;
  score: number;
  recentCount: number;
  recentRate: number;
  transitionCount: number;
  transitionRate: number;
  wheelDistance: number;
  sectorName: string;
}
export interface NextSpinCandidateAnalysis {
  latestNumber: number | null;
  historySpins: number;
  recentWindowSpins: number;
  transitionCount: number;
  candidates: NextSpinCandidate[];
  signalWeights: { recentFrequency: number; historicalTransition: number; wheelProximity: number };
}

/**
 * Exploratory shortlist only. Component scores are percentile ranks within this
 * dataset/window, not probabilities. They do not alter roulette's 1/37 baseline.
 */
export function analyseNextSpinCandidates(spins: number[], candidateCount = 7, recentWindow = 120): NextSpinCandidateAnalysis {
  if (!Number.isInteger(candidateCount) || candidateCount < 1 || candidateCount > 37) {
    throw new Error('Candidate count must be an integer from 1 to 37.');
  }
  if (!Number.isInteger(recentWindow) || recentWindow < 1) {
    throw new Error('Recent window must be a positive integer.');
  }
  for (const number of spins) {
    if (!Number.isInteger(number) || number < 0 || number > 36) {
      throw new Error('Spin history must contain integers from 0 to 36.');
    }
  }

  const latestNumber = spins.at(-1) ?? null;
  const recent = spins.slice(-recentWindow);
  const recentCounts = Array<number>(37).fill(0);
  const transitionCounts = Array<number>(37).fill(0);
  recent.forEach((number) => { recentCounts[number] = (recentCounts[number] ?? 0) + 1; });

  let transitionCount = 0;
  if (latestNumber !== null) {
    for (let index = 0; index < spins.length - 1; index += 1) {
      if (spins[index] === latestNumber) {
        const nextNumber = spins[index + 1]!;\n        transitionCounts[nextNumber] = (transitionCounts[nextNumber] ?? 0) + 1;
        transitionCount += 1;
      }
    }
  }

  const latestWheelIndex = latestNumber === null ? -1 : EUROPEAN_WHEEL_ORDER.indexOf(latestNumber as typeof EUROPEAN_WHEEL_ORDER[number]);
  const raw = Array.from({ length: 37 }, (_, number) => {
    const sector = WHEEL_SECTORS.find((item) => item.numbers.includes(number));
    const directDistance = latestWheelIndex < 0 ? 18 : Math.abs(EUROPEAN_WHEEL_ORDER.indexOf(number as typeof EUROPEAN_WHEEL_ORDER[number]) - latestWheelIndex);
    const wheelDistance = latestWheelIndex < 0 ? 18 : Math.min(directDistance, 37 - directDistance);
    return { number, recentCount: recentCounts[number]!, recentRate: recent.length ? recentCounts[number]! / recent.length : 0,
      transitionCount: transitionCounts[number]!, transitionRate: transitionCount ? transitionCounts[number]! / transitionCount : 0,
      wheelDistance, sectorName: sector?.name ?? 'Unassigned' };
  });

  const percentile = (values: number[], value: number) => values.length <= 1 ? 0.5
    : values.filter((item) => item < value).length / (values.length - 1);
  const recentValues = raw.map((item) => item.recentCount);
  const transitionValues = raw.map((item) => item.transitionCount);
  const proximityValues = raw.map((item) => 18 - item.wheelDistance);
  const candidates = raw.map((item) => {
    const recentScore = percentile(recentValues, item.recentCount);
    const transitionScore = transitionCount ? percentile(transitionValues, item.transitionCount) : 0.5;
    const proximityScore = percentile(proximityValues, 18 - item.wheelDistance);
    return { ...item, score: (recentScore * 0.4 + transitionScore * 0.4 + proximityScore * 0.2) * 100 };
  }).sort((a, b) => b.score - a.score || a.number - b.number).slice(0, candidateCount);

  return { latestNumber, historySpins: spins.length, recentWindowSpins: recent.length, transitionCount,
    candidates, signalWeights: { recentFrequency: 0.4, historicalTransition: 0.4, wheelProximity: 0.2 } };
}
