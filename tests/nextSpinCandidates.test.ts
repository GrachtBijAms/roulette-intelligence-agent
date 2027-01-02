import { describe, expect, it } from 'vitest';
import { analyseNextSpinCandidates } from '../src/services/nextSpinCandidates.js';

describe('analyseNextSpinCandidates', () => {
  it('returns a bounded shortlist and identifies the latest trigger', () => {
    const result = analyseNextSpinCandidates([5, 2, 5, 3, 5, 7, 5, 3, 3, 3], 5, 120);
    expect(result.latestNumber).toBe(3);
    expect(result.candidates).toHaveLength(5);
    expect(result.candidates.every((item) => item.number >= 0 && item.number <= 36)).toBe(true);
    expect(result.transitionCount).toBe(4);
  });
  it('handles empty history without inventing transition evidence', () => {
    const result = analyseNextSpinCandidates([]);
    expect(result.latestNumber).toBeNull();
    expect(result.transitionCount).toBe(0);
    expect(result.candidates).toHaveLength(7);
  });
  it('rejects invalid values', () => {
    expect(() => analyseNextSpinCandidates([37])).toThrow();
    expect(() => analyseNextSpinCandidates([1], 0)).toThrow();
    expect(() => analyseNextSpinCandidates([1], 7, 0)).toThrow();
  });
});
