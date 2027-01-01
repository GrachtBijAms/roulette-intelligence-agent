import { randomUUID } from 'node:crypto';
import type { SqliteDatabase } from '../database/database.js';
import type { Session, SessionDetails, SessionStats, SessionSummary, Spin } from '../types/roulette.js';

export class NotFoundError extends Error {}
export class ValidationError extends Error {}

interface SessionRow { id: string; name: string; created_at: string }
interface SpinRow { id: number; session_id: string; number: number; sequence: number; created_at: string }

const mapSession = (row: SessionRow): Session => ({ id: row.id, name: row.name, createdAt: row.created_at });
const mapSpin = (row: SpinRow): Spin => ({
  id: row.id,
  sessionId: row.session_id,
  number: row.number,
  sequence: row.sequence,
  createdAt: row.created_at,
});

export class RouletteService {
  constructor(private readonly db: SqliteDatabase) {}

  createSession(name: string): Session {
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 100) {
      throw new ValidationError('Session name must contain between 1 and 100 characters.');
    }

    const session: Session = { id: randomUUID(), name: cleanName, createdAt: new Date().toISOString() };
    this.db.prepare('INSERT INTO sessions (id, name, created_at) VALUES (?, ?, ?)')
      .run(session.id, session.name, session.createdAt);
    return session;
  }

  listSessions(): SessionSummary[] {
    const rows = this.db.prepare(`
      SELECT s.id, s.name, s.created_at,
             COUNT(p.id) AS spin_count,
             (SELECT p2.number FROM spins p2 WHERE p2.session_id = s.id ORDER BY p2.sequence DESC LIMIT 1) AS latest_number
      FROM sessions s
      LEFT JOIN spins p ON p.session_id = s.id
      GROUP BY s.id
      ORDER BY s.created_at DESC
    `).all() as Array<SessionRow & { spin_count: number; latest_number: number | null }>;

    return rows.map((row) => ({
      ...mapSession(row),
      spinCount: row.spin_count,
      latestNumber: row.latest_number,
    }));
  }

  getSession(sessionId: string): SessionDetails {
    const row = this.db.prepare('SELECT id, name, created_at FROM sessions WHERE id = ?').get(sessionId) as SessionRow | undefined;
    if (!row) throw new NotFoundError(`Session '${sessionId}' was not found.`);

    const spins = this.db.prepare(`
      SELECT id, session_id, number, sequence, created_at
      FROM spins WHERE session_id = ? ORDER BY sequence ASC
    `).all(sessionId) as SpinRow[];

    return { ...mapSession(row), spinCount: spins.length, spins: spins.map(mapSpin) };
  }

  addSpins(sessionId: string, numbers: number[]): Spin[] {
    this.assertSessionExists(sessionId);
    if (numbers.length < 1 || numbers.length > 500) {
      throw new ValidationError('Provide between 1 and 500 spin results per request.');
    }
    for (const number of numbers) {
      if (!Number.isInteger(number) || number < 0 || number > 36) {
        throw new ValidationError(`Invalid roulette number '${number}'. European roulette accepts integers from 0 to 36.`);
      }
    }

    const getNextSequence = this.db.prepare('SELECT COALESCE(MAX(sequence), 0) + 1 AS next FROM spins WHERE session_id = ?');
    const insert = this.db.prepare('INSERT INTO spins (session_id, number, sequence, created_at) VALUES (?, ?, ?, ?)');
    const getInserted = this.db.prepare('SELECT id, session_id, number, sequence, created_at FROM spins WHERE id = ?');

    const transaction = this.db.transaction((values: number[]) => {
      let sequence = (getNextSequence.get(sessionId) as { next: number }).next;
      const created: Spin[] = [];
      for (const number of values) {
        const timestamp = new Date().toISOString();
        const result = insert.run(sessionId, number, sequence, timestamp);
        const row = getInserted.get(Number(result.lastInsertRowid)) as SpinRow;
        created.push(mapSpin(row));
        sequence += 1;
      }
      return created;
    });

    return transaction(numbers);
  }

  deleteSpin(sessionId: string, spinId: number): void {
    this.assertSessionExists(sessionId);
    const row = this.db.prepare('SELECT sequence FROM spins WHERE id = ? AND session_id = ?').get(spinId, sessionId) as { sequence: number } | undefined;
    if (!row) throw new NotFoundError(`Spin '${spinId}' was not found in this session.`);

    const transaction = this.db.transaction(() => {
      this.db.prepare('DELETE FROM spins WHERE id = ? AND session_id = ?').run(spinId, sessionId);

      // Shift later rows above the current maximum first. This keeps every
      // intermediate value positive and avoids UNIQUE(sequence) collisions.
      const maxRow = this.db.prepare(
        'SELECT COALESCE(MAX(sequence), 0) AS max_sequence FROM spins WHERE session_id = ?',
      ).get(sessionId) as { max_sequence: number };
      const offset = maxRow.max_sequence + 1;

      this.db.prepare(`
        UPDATE spins
        SET sequence = sequence + ?
        WHERE session_id = ? AND sequence > ?
      `).run(offset, sessionId, row.sequence);

      // Restore consecutive sequence numbers after the deleted spin.
      this.db.prepare(`
        UPDATE spins
        SET sequence = sequence - ? - 1
        WHERE session_id = ? AND sequence > ?
      `).run(offset, sessionId, offset);
    });
    transaction();
  }

  undoLastSpin(sessionId: string): Spin {
    this.assertSessionExists(sessionId);
    const row = this.db.prepare(`
      SELECT id, session_id, number, sequence, created_at FROM spins
      WHERE session_id = ? ORDER BY sequence DESC LIMIT 1
    `).get(sessionId) as SpinRow | undefined;
    if (!row) throw new NotFoundError('There are no spins to undo in this session.');
    this.db.prepare('DELETE FROM spins WHERE id = ?').run(row.id);
    return mapSpin(row);
  }

  getSessionStats(sessionId: string): SessionStats {
    this.assertSessionExists(sessionId);
    const row = this.db.prepare(`
      SELECT COUNT(*) AS spin_count,
             SUM(CASE WHEN number = 0 THEN 1 ELSE 0 END) AS zero_count,
             MIN(created_at) AS first_spin_at,
             MAX(created_at) AS latest_spin_at
      FROM spins WHERE session_id = ?
    `).get(sessionId) as { spin_count: number; zero_count: number | null; first_spin_at: string | null; latest_spin_at: string | null };
    const latest = this.db.prepare('SELECT number FROM spins WHERE session_id = ? ORDER BY sequence DESC LIMIT 1').get(sessionId) as { number: number } | undefined;
    const zeroCount = row.zero_count ?? 0;

    return {
      sessionId,
      spinCount: row.spin_count,
      zeroCount,
      zeroPercentage: row.spin_count ? Number(((zeroCount / row.spin_count) * 100).toFixed(2)) : 0,
      latestNumber: latest?.number ?? null,
      firstSpinAt: row.first_spin_at,
      latestSpinAt: row.latest_spin_at,
    };
  }

  private assertSessionExists(sessionId: string): void {
    const row = this.db.prepare('SELECT id FROM sessions WHERE id = ?').get(sessionId);
    if (!row) throw new NotFoundError(`Session '${sessionId}' was not found.`);
  }
}
