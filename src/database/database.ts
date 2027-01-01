import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export type SqliteDatabase = InstanceType<typeof Database>;

export function createDatabase(filename = process.env.DATABASE_PATH ?? './data/roulette.sqlite'): SqliteDatabase {
  const absolutePath = filename === ':memory:' ? filename : resolve(filename);
  if (absolutePath !== ':memory:') mkdirSync(dirname(absolutePath), { recursive: true });

  const db = new Database(absolutePath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS spins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      number INTEGER NOT NULL CHECK(number BETWEEN 0 AND 36),
      sequence INTEGER NOT NULL CHECK(sequence >= 1),
      created_at TEXT NOT NULL,
      FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      UNIQUE(session_id, sequence)
    );

    CREATE INDEX IF NOT EXISTS idx_spins_session_sequence
      ON spins(session_id, sequence);
  `);

  return db;
}
