import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../src/database/database.js';
import { NotFoundError, RouletteService, ValidationError } from '../src/services/rouletteService.js';
import type { SqliteDatabase } from '../src/database/database.js';

let db: SqliteDatabase | undefined;
afterEach(() => { db?.close(); db = undefined; });
function setup() {
  db = createDatabase(':memory:');
  return new RouletteService(db);
}

describe('RouletteService - Phase 1', () => {
  it('creates a session and lists it', () => {
    const service = setup();
    const session = service.createSession('Friday table');
    expect(service.listSessions()).toMatchObject([{ id: session.id, name: 'Friday table', spinCount: 0, latestNumber: null }]);
  });

  it('trims and validates session names', () => {
    const service = setup();
    expect(service.createSession('  Evening  ').name).toBe('Evening');
    expect(() => service.createSession('  ')).toThrow(ValidationError);
    expect(() => service.createSession('x'.repeat(101))).toThrow(ValidationError);
  });

  it('stores single and multiple spins in chronological order, including zero', () => {
    const service = setup();
    const session = service.createSession('Test');
    service.addSpins(session.id, [0, 17, 36]);
    const details = service.getSession(session.id);
    expect(details.spins.map((spin) => spin.number)).toEqual([0, 17, 36]);
    expect(details.spins.map((spin) => spin.sequence)).toEqual([1, 2, 3]);
  });

  it('rejects values outside the European roulette range', () => {
    const service = setup();
    const session = service.createSession('Test');
    expect(() => service.addSpins(session.id, [-1])).toThrow(ValidationError);
    expect(() => service.addSpins(session.id, [37])).toThrow(ValidationError);
    expect(() => service.addSpins(session.id, [1.5])).toThrow(ValidationError);
    expect(() => service.addSpins(session.id, [])).toThrow(ValidationError);
  });

  it('undoes only the latest spin', () => {
    const service = setup();
    const session = service.createSession('Test');
    service.addSpins(session.id, [4, 8, 15]);
    expect(service.undoLastSpin(session.id).number).toBe(15);
    expect(service.getSession(session.id).spins.map((spin) => spin.number)).toEqual([4, 8]);
  });

  it('deletes a spin and compacts sequence numbers', () => {
    const service = setup();
    const session = service.createSession('Test');
    const spins = service.addSpins(session.id, [2, 9, 21]);
    service.deleteSpin(session.id, spins[1]!.id);
    expect(service.getSession(session.id).spins.map((spin) => [spin.number, spin.sequence])).toEqual([[2, 1], [21, 2]]);
  });

  it('reports basic session statistics', () => {
    const service = setup();
    const session = service.createSession('Test');
    service.addSpins(session.id, [0, 12, 0, 31]);
    expect(service.getSessionStats(session.id)).toMatchObject({ spinCount: 4, zeroCount: 2, zeroPercentage: 50, latestNumber: 31 });
  });

  it('throws when a session does not exist', () => {
    const service = setup();
    expect(() => service.getSession('missing')).toThrow(NotFoundError);
    expect(() => service.addSpins('missing', [1])).toThrow(NotFoundError);
  });
});
