export interface BacktestOptions {
  rangeSize: number;
  minHistorySpins?: number;
  rollingWindow?: number;
}

export interface BacktestResult {
  totalHistoricalSpins: number;
  evaluatedSpins: number;
  rangeSize: number;
  minHistorySpins: number;
  hits: number;
  misses: number;
  hitRate: number;
  theoreticalHitRate: number;
  expectedHitsAtRandom: number;
  liftVsRandom: number;
  longestMissStreak: number;
  longestWinStreak: number;
  rollingWindow: number;
  rollingHitRates: number[];
  selectedRangeCounts: Array<{ start: number; end: number; selections: number }>;
  interpretation: string;
}

function assertNumber(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 36) {
    throw new Error(`${label} must be an integer from 0 to 36.`);
  }
}

/**
 * Walk-forward test: for each target spin, choose the contiguous numeric
 * range with the highest count in prior observations only. Ties choose the
 * lowest starting number. This is a transparent baseline strategy, not a
 * prediction of an independent roulette outcome.
 */
export function runRangeBacktest(numbers: number[], options: BacktestOptions): BacktestResult {
  const { rangeSize } = options;
  const minHistorySpins = options.minHistorySpins ?? 37;
  const rollingWindow = options.rollingWindow ?? 50;

  if (!Array.isArray(numbers) || numbers.length < 2) throw new Error('Provide at least two historical spins.');
  numbers.forEach((number, index) => assertNumber(number, `Spin at index ${index}`));
  if (!Number.isInteger(rangeSize) || rangeSize < 1 || rangeSize > 37) {
    throw new Error('rangeSize must be an integer from 1 to 37.');
  }
  if (!Number.isInteger(minHistorySpins) || minHistorySpins < 1 || minHistorySpins >= numbers.length) {
    throw new Error('minHistorySpins must be at least 1 and less than the number of spins.');
  }
  if (!Number.isInteger(rollingWindow) || rollingWindow < 1) {
    throw new Error('rollingWindow must be a positive integer.');
  }

  const selectionCounts = new Map<number, number>();
  const hitFlags: boolean[] = [];
  let longestMissStreak = 0;
  let currentMissStreak = 0;
  let longestWinStreak = 0;
  let currentWinStreak = 0;

  for (let targetIndex = minHistorySpins; targetIndex < numbers.length; targetIndex += 1) {
    const historyCounts = Array<number>(37).fill(0);
    for (let i = 0; i < targetIndex; i += 1) {
      const number = numbers[i]!;
      historyCounts[number] = (historyCounts[number] ?? 0) + 1;
    }

    let bestStart = 0;
    let bestCount = -1;
    for (let start = 0; start <= 37 - rangeSize; start += 1) {
      let count = 0;
      for (let value = start; value < start + rangeSize; value += 1) count += historyCounts[value]!;
      if (count > bestCount) {
        bestCount = count;
        bestStart = start;
      }
    }

    selectionCounts.set(bestStart, (selectionCounts.get(bestStart) ?? 0) + 1);
    const hit = numbers[targetIndex]! >= bestStart && numbers[targetIndex]! < bestStart + rangeSize;
    hitFlags.push(hit);
    if (hit) {
      currentMissStreak = 0;
      currentWinStreak += 1;
      longestWinStreak = Math.max(longestWinStreak, currentWinStreak);
    } else {
      currentWinStreak = 0;
      currentMissStreak += 1;
      longestMissStreak = Math.max(longestMissStreak, currentMissStreak);
    }
  }

  const hits = hitFlags.filter(Boolean).length;
  const evaluatedSpins = hitFlags.length;
  const hitRate = hits / evaluatedSpins;
  const theoreticalHitRate = rangeSize / 37;
  const rollingHitRates: number[] = [];
  for (let end = rollingWindow; end <= hitFlags.length; end += rollingWindow) {
    const slice = hitFlags.slice(end - rollingWindow, end);
    rollingHitRates.push(slice.filter(Boolean).length / slice.length);
  }

  return {
    totalHistoricalSpins: numbers.length,
    evaluatedSpins,
    rangeSize,
    minHistorySpins,
    hits,
    misses: evaluatedSpins - hits,
    hitRate: Number(hitRate.toFixed(4)),
    theoreticalHitRate: Number(theoreticalHitRate.toFixed(4)),
    expectedHitsAtRandom: Number((evaluatedSpins * theoreticalHitRate).toFixed(2)),
    liftVsRandom: Number((hitRate - theoreticalHitRate).toFixed(4)),
    longestMissStreak,
    longestWinStreak,
    rollingWindow,
    rollingHitRates,
    selectedRangeCounts: [...selectionCounts.entries()]
      .map(([start, selections]) => ({ start, end: start + rangeSize - 1, selections }))
      .sort((a, b) => a.start - b.start),
    interpretation: 'Past outcomes do not change the next-spin probabilities. This walk-forward result describes this selection rule on this sample; it does not establish a betting edge.',
  };
}
