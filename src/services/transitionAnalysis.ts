import { WHEEL_SECTORS } from './wheelSectors.js';

export interface TransitionPocket {
  number: number;
  count: number;
  rate: number;
  theoreticalRate: number;
  differenceFromBaseline: number;
}

export interface TransitionRange {
  start: number;
  end: number;
  pocketCount: number;
  hits: number;
  rate: number;
  theoreticalRate: number;
  differenceFromBaseline: number;
}

export interface NumberTransitionAnalysis {
  triggerNumber: number;
  occurrences: number;
  evaluatedTransitions: number;
  nextNumberCounts: TransitionPocket[];
  mostFrequentRange: TransitionRange | null;
  sectorCounts: Array<{ id: string; name: string; pocketCount: number; hits: number; rate: number; theoreticalRate: number; differenceFromBaseline: number }>;
}

export function analyseNumberTransitions(spins: number[], triggerNumber: number, rangeSize = 5): NumberTransitionAnalysis {
  if (!Number.isInteger(triggerNumber) || triggerNumber < 0 || triggerNumber > 36) {
    throw new Error('Trigger number must be an integer from 0 to 36.');
  }
  if (!Number.isInteger(rangeSize) || rangeSize < 1 || rangeSize > 37) {
    throw new Error('Range size must be an integer from 1 to 37.');
  }
  for (const number of spins) {
    if (!Number.isInteger(number) || number < 0 || number > 36) {
      throw new Error('Spin history must contain integers from 0 to 36.');
    }
  }

  const nextNumbers: number[] = [];
  for (let index = 0; index < spins.length - 1; index += 1) {
    if (spins[index] === triggerNumber) nextNumbers.push(spins[index + 1]!);
  }
  const counts = Array<number>(37).fill(0);
  nextNumbers.forEach((number) => { counts[number] = (counts[number] ?? 0) + 1; });
  const evaluatedTransitions = nextNumbers.length;
  const nextNumberCounts = counts.map((count, number) => ({
    number,
    count,
    rate: evaluatedTransitions ? count / evaluatedTransitions : 0,
    theoreticalRate: 1 / 37,
    differenceFromBaseline: evaluatedTransitions ? count / evaluatedTransitions - 1 / 37 : 0,
  })).filter((item) => item.count > 0).sort((a, b) => b.count - a.count || a.number - b.number);

  let mostFrequentRange: TransitionRange | null = null;
  if (evaluatedTransitions) {
    for (let start = 0; start <= 37 - rangeSize; start += 1) {
      const hits = counts.slice(start, start + rangeSize).reduce((sum, count) => sum + count, 0);
      const candidate = {
        start, end: start + rangeSize - 1, pocketCount: rangeSize, hits,
        rate: hits / evaluatedTransitions, theoreticalRate: rangeSize / 37,
        differenceFromBaseline: hits / evaluatedTransitions - rangeSize / 37,
      };
      if (!mostFrequentRange || candidate.hits > mostFrequentRange.hits) mostFrequentRange = candidate;
    }
  }

  const sectorCounts = WHEEL_SECTORS.map((sector) => {
    const hits = nextNumbers.filter((number) => sector.numbers.includes(number)).length;
    const rate = evaluatedTransitions ? hits / evaluatedTransitions : 0;
    const theoreticalRate = sector.numbers.length / 37;
    return { id: sector.id, name: sector.name, pocketCount: sector.numbers.length, hits, rate, theoreticalRate, differenceFromBaseline: rate - theoreticalRate };
  });
  return { triggerNumber, occurrences: spins.filter((number) => number === triggerNumber).length, evaluatedTransitions, nextNumberCounts, mostFrequentRange, sectorCounts };
}
