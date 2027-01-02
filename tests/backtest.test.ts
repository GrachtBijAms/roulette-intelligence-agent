import { describe, expect, it } from 'vitest';
import { parseSpinImport } from '../src/services/spinImporter.js';
import { runRangeBacktest } from '../src/services/backtestService.js';

describe('spin importer', () => {
  it('parses CSV values including zero', () => {
    expect(parseSpinImport('csv', 'number\n0\n17\n36')).toEqual([0, 17, 36]);
  });

  it('parses JSON arrays and object records', () => {
    expect(parseSpinImport('json', '[0,17,36]')).toEqual([0, 17, 36]);
    expect(parseSpinImport('json', [{ number: 4 }, { number: 9 }])).toEqual([4, 9]);
  });

  it('rejects invalid numbers and malformed JSON', () => {
    expect(() => parseSpinImport('csv', '1,37')).toThrow(/integer from 0 to 36/);
    expect(() => parseSpinImport('json', '{bad json')).toThrow(/valid JSON/);
  });
});

describe('walk-forward range backtest', () => {
  it('uses only prior spins and reports the theoretical baseline', () => {
    const result = runRangeBacktest([1, 1, 1, 1, 1, 1], { rangeSize: 1, minHistorySpins: 2, rollingWindow: 2 });
    expect(result.totalHistoricalSpins).toBe(6);
    expect(result.evaluatedSpins).toBe(4);
    expect(result.hits).toBe(4);
    expect(result.hitRate).toBe(1);
    expect(result.longestWinStreak).toBe(4);
    expect(result.longestMissStreak).toBe(0);
    expect(result.theoreticalHitRate).toBe(0.027);
  });

  it('includes zero in the available numerical ranges', () => {
    const result = runRangeBacktest([0, 0, 0, 0], { rangeSize: 1, minHistorySpins: 1 });
    expect(result.selectedRangeCounts[0]).toEqual({ start: 0, end: 0, selections: 3 });
  });

  it('rejects invalid backtest settings', () => {
    expect(() => runRangeBacktest([1, 2], { rangeSize: 38 })).toThrow(/rangeSize/);
    expect(() => runRangeBacktest([1, 2], { rangeSize: 2, minHistorySpins: 2 })).toThrow(/minHistorySpins/);
  });
});

describe('large historical imports', () => {
  it('accepts 100000 valid spin outcomes', () => {
    const values = Array<number>(100000).fill(0).map((_, index) => index % 37);
    const imported = parseSpinImport('json', values);
    expect(imported).toHaveLength(100000);
    expect(imported[99999]).toBe(99999 % 37);
  });

  it('rejects imports larger than 100000 outcomes', () => {
    const values = Array<number>(100001).fill(7);
    expect(() => parseSpinImport('json', values)).toThrow(/100,000/);
  });
});
