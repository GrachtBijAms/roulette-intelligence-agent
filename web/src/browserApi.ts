import { runRangeBacktest } from '../../src/services/backtestService';
import { parseSpinImport } from '../../src/services/spinImporter';
import { analyseWheelSectors } from '../../src/services/sectorAnalysis';
import { analyseNeighbourPerformance, analyseSectorWalkForward } from '../../src/services/neighbourPerformance';
import { analyseNumberTransitions } from '../../src/services/transitionAnalysis';

export type BrowserStorageMode = 'persistent' | 'temporary';
type Spin = { id: number; sessionId: string; number: number; sequence: number; createdAt: string };
type Session = { id: string; name: string; createdAt: string };
type State = { sessions: Session[]; spins: Spin[]; nextSpinId: number };
const DB_NAME = 'roulette-intelligence-agent';
const STORE_NAME = 'app-state';
const STATE_KEY = 'roulette-state';
let storageMode: BrowserStorageMode = 'persistent';
let temporaryState: State = { sessions: [], spins: [], nextSpinId: 1 };

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open browser database.'));
  });
}

async function readPersistentState(): Promise<State> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(STATE_KEY);
    request.onsuccess = () => resolve((request.result as State | undefined) ?? { sessions: [], spins: [], nextSpinId: 1 });
    request.onerror = () => reject(request.error ?? new Error('Could not read browser database.'));
    request.onsuccess = () => { resolve((request.result as State | undefined) ?? { sessions: [], spins: [], nextSpinId: 1 }); db.close(); };
  });
}

async function writePersistentState(state: State): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(state, STATE_KEY);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('Could not save browser database.')); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error('Browser database write was cancelled.')); };
  });
}

async function readState(): Promise<State> {
  return storageMode === 'persistent' ? readPersistentState() : structuredClone(temporaryState);
}
async function writeState(state: State): Promise<void> {
  if (storageMode === 'persistent') await writePersistentState(state);
  else temporaryState = state;
}
export function getStorageMode(): BrowserStorageMode { return storageMode; }
export async function setStorageMode(mode: BrowserStorageMode): Promise<void> {
  storageMode = mode;
  if (mode === 'temporary') temporaryState = { sessions: [], spins: [], nextSpinId: 1 };
}
export async function clearPersistentData(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).delete(STATE_KEY);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('Could not clear browser database.')); };
  });
}
function sessionDetails(state: State, id: string) {
  const session = state.sessions.find((item) => item.id === id);
  if (!session) throw new Error(`Session '${id}' was not found.`);
  const spins = state.spins.filter((spin) => spin.sessionId === id).sort((a, b) => a.sequence - b.sequence);
  return { ...session, spinCount: spins.length, spins };
}
function sessionSummaries(state: State) {
  return state.sessions.map((session) => {
    const spins = state.spins.filter((spin) => spin.sessionId === session.id).sort((a, b) => a.sequence - b.sequence);
    return { ...session, spinCount: spins.length, latestNumber: spins.at(-1)?.number ?? null };
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
function addNumbers(state: State, sessionId: string, numbers: number[]) {
  if (!state.sessions.some((session) => session.id === sessionId)) throw new Error(`Session '${sessionId}' was not found.`);
  if (!numbers.length || numbers.length > 100000) throw new Error('Provide between 1 and 100,000 spin results.');
  const current = state.spins.filter((spin) => spin.sessionId === sessionId);
  let sequence = current.length ? Math.max(...current.map((spin) => spin.sequence)) + 1 : 1;
  const createdAt = new Date().toISOString();
  for (const number of numbers) {
    if (!Number.isInteger(number) || number < 0 || number > 36) throw new Error('European roulette accepts integers from 0 to 36.');
    state.spins.push({ id: state.nextSpinId++, sessionId, number, sequence: sequence++, createdAt });
  }
}
function parsePath(path: string) {
  const url = new URL(path, window.location.origin);
  return { pathname: url.pathname.replace(/^\/api/, ''), query: url.searchParams };
}

export async function browserApi<T>(path: string, init?: RequestInit): Promise<T> {
  const { pathname, query } = parsePath(path);
  const method = (init?.method ?? 'GET').toUpperCase();
  const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
  const state = await readState();
  let result: unknown;
  if (pathname === '/sessions' && method === 'GET') result = { sessions: sessionSummaries(state) };
  else if (pathname === '/sessions' && method === 'POST') {
    const name = String(body.name ?? '').trim();
    if (!name || name.length > 100) throw new Error('Session name must contain between 1 and 100 characters.');
    const session = { id: crypto.randomUUID(), name, createdAt: new Date().toISOString() };
    state.sessions.push(session); await writeState(state); result = { session };
  } else {
    const match = pathname.match(/^\/sessions\/([^/]+)(?:\/(.*))?$/);
    if (!match) throw new Error('Unknown local application route.');
    const id = decodeURIComponent(match[1]!);
    const action = match[2] ?? '';
    if (!action && method === 'GET') result = { session: sessionDetails(state, id) };
    else if (action === 'spins' && method === 'POST') {
      const numbers = Array.isArray(body.numbers) ? body.numbers as number[] : [Number(body.number)];
      addNumbers(state, id, numbers); await writeState(state); result = { added: numbers.length };
    } else if (action === 'import' && method === 'POST') {
      const format = body.format;
      if (format !== 'csv' && format !== 'json') throw new Error('Import format must be CSV or JSON.');
      const numbers = parseSpinImport(format, body.data as string | unknown[]);
      addNumbers(state, id, numbers); await writeState(state); result = { imported: numbers.length };
    } else if (action === 'undo' && method === 'POST') {
      const session = sessionDetails(state, id);
      const last = session.spins.at(-1);
      if (!last) throw new Error('There are no spins to undo in this session.');
      state.spins = state.spins.filter((spin) => spin.id !== last.id);
      await writeState(state); result = { undone: last };
    } else if (action === 'backtest' && method === 'POST') {
      const numbers = sessionDetails(state, id).spins.map((spin) => spin.number);
      result = { backtest: runRangeBacktest(numbers, { rangeSize: Number(body.rangeSize), minHistorySpins: Number(body.minHistorySpins), rollingWindow: Number(body.rollingWindow ?? 50) }) };
    } else if (action === 'sectors' && method === 'GET') {
      result = { analysis: analyseWheelSectors(sessionDetails(state, id).spins.map((spin) => spin.number), Number(query.get('radius') ?? 2)) };
    } else if (action === 'neighbour-performance' && method === 'GET') {
      const numbers = sessionDetails(state, id).spins.map((spin) => spin.number);
      result = { analysis: analyseNeighbourPerformance(numbers), sectorWindows: analyseSectorWalkForward(numbers) };
    } else if (action.startsWith('transitions/') && method === 'GET') {
      const number = Number(action.split('/')[1]);
      const numbers = sessionDetails(state, id).spins.map((spin) => spin.number);
      result = { analysis: analyseNumberTransitions(numbers, number, Number(query.get('rangeSize') ?? 5)) };
    } else throw new Error('Unsupported local application operation.');
  }
  return result as T;
}
