import { describe, expect, it } from 'vitest';
import { analyseNumberTransitions } from '../src/services/transitionAnalysis.js';

describe('historical number transitions', () => {
  it('counts the number immediately following each trigger occurrence', () => {
    const result = analyseNumberTransitions([5, 1, 2, 5, 1, 5, 8, 8], 5, 3);
    expect(result.occurrences).toBe(3);
    expect(result.evaluatedTransitions).toBe(3);
    expect(result.nextNumberCounts[0]).toMatchObject({ number: 1, count: 2 });
    expect(result.mostFrequentRange).toMatchObject({ start: 0, end: 2, hits: 2 });
    expect(result.sectorCounts.find((sector) => sector.id === 'orphelins')?.hits).toBe(3);
  });

  it('does not count a trigger at the end without a following result', () => {
    const result = analyseNumberTransitions([1, 5], 5);
    expect(result.occurrences).toBe(1);
    expect(result.evaluatedTransitions).toBe(0);
    expect(result.mostFrequentRange).toBeNull();
  });

  it('validates trigger and range size', () => {
    expect(() => analyseNumberTransitions([1, 2], 37)).toThrow(/0 to 36/);
    expect(() => analyseNumberTransitions([1, 2], 1, 0)).toThrow(/range size/i);
  });
});
