import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { browserApi as api, clearPersistentData, getStorageMode, setStorageMode } from './browserApi';
import { analyseNextSpinCandidates } from '../../src/services/nextSpinCandidates';

type Session = { id: string; name: string; createdAt: string; spinCount?: number; latestNumber?: number | null };
type Spin = { id: number; number: number; sequence: number; createdAt: string };
type SessionDetails = Session & { spinCount: number; spins: Spin[] };
type Sector = { id: string; name: string; alternateNames: string[]; numbers: number[]; pocketCount: number; hits: number; observedRate: number; theoreticalRate: number; differenceFromBaseline: number };
type SectorAnalysis = { spinCount: number; latestNumber: number | null; neighbourRadius: number; physicalNeighbours: number[]; sectors: Sector[] };
type NeighbourRadiusResult = { radius: number; pocketCount: number; evaluatedSpins: number; hits: number; hitRate: number; longestWinStreak: number; longestMissStreak: number; theoreticalRate: number; differenceFromBaseline: number };
type NeighbourWindowResult = { label: string; requestedSpins: number | null; availableSpins: number; evaluatedSpins: number; radii: NeighbourRadiusResult[]; bestRadiusVsBaseline: number | null };
type SectorWalkForwardResult = { id: string; name: string; pocketCount: number; evaluatedSpins: number; hits: number; hitRate: number; theoreticalRate: number; differenceFromBaseline: number; longestWinStreak: number; longestMissStreak: number };
type SectorWalkForwardWindow = { label: string; availableSpins: number; evaluatedSpins: number; sectors: SectorWalkForwardResult[] };
type NeighbourPerformance = { totalSpins: number; windows: NeighbourWindowResult[]; sectorWindows: SectorWalkForwardWindow[] };
type TransitionAnalysis = {
  triggerNumber: number; occurrences: number; evaluatedTransitions: number;
  nextNumberCounts: Array<{ number: number; count: number; rate: number; theoreticalRate: number; differenceFromBaseline: number }>;
  mostFrequentRange: { start: number; end: number; pocketCount: number; hits: number; rate: number; theoreticalRate: number; differenceFromBaseline: number } | null;
  sectorCounts: Array<{ id: string; name: string; pocketCount: number; hits: number; rate: number; theoreticalRate: number; differenceFromBaseline: number }>;
};
type Backtest = {
  totalHistoricalSpins: number; evaluatedSpins: number; rangeSize: number;
  hits: number; misses: number; hitRate: number; theoreticalHitRate: number;
  expectedHitsAtRandom: number; liftVsRandom: number; longestMissStreak: number; longestWinStreak: number;
  rollingWindow: number; rollingHitRates: number[];
  selectedRangeCounts: Array<{ start: number; end: number; selections: number }>;
  interpretation: string;
};

const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

function pocketBallClass(number: number) {
  return `result-ball ${number === 0 ? 'zero' : RED_NUMBERS.has(number) ? 'red' : 'black'}`;
}

export default function App() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState('');
  const [details, setDetails] = useState<SessionDetails | null>(null);
  const [sectorAnalysis, setSectorAnalysis] = useState<SectorAnalysis | null>(null);
  const [neighbourPerformance, setNeighbourPerformance] = useState<NeighbourPerformance | null>(null);
  const [neighbourRadius, setNeighbourRadius] = useState(2);
  const [sessionName, setSessionName] = useState('My roulette session');
  const [spinValue, setSpinValue] = useState('');
  const [rangeSize, setRangeSize] = useState(12);
  const [minHistory, setMinHistory] = useState(37);
  const [backtest, setBacktest] = useState<Backtest | null>(null);
  const [transitionNumber, setTransitionNumber] = useState('5');
  const [transitionRangeSize, setTransitionRangeSize] = useState(5);
  const [transitionAnalysis, setTransitionAnalysis] = useState<TransitionAnalysis | null>(null);

  const [storageMode, setStorageModeState] = useState<'persistent' | 'temporary'>(getStorageMode());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function refreshSessions(preferredId?: string) {
    const result = await api<{ sessions: Session[] }>('/sessions');
    setSessions(result.sessions);
    const nextId = preferredId !== undefined ? preferredId : activeId || result.sessions[0]?.id || '';
    if (nextId) setActiveId(nextId);
    else setDetails(null);
  }

  async function refreshDetails(id = activeId) {
    if (!id) return;
    const result = await api<{ session: SessionDetails }>(`/sessions/${id}`);
    setDetails(result.session);
    const sectorResult = await api<{ analysis: SectorAnalysis }>(`/sessions/${id}/sectors?radius=${neighbourRadius}`);
    setSectorAnalysis(sectorResult.analysis);
    const performanceResult = await api<{ analysis: Omit<NeighbourPerformance, 'sectorWindows'>; sectorWindows: SectorWalkForwardWindow[] }>(`/sessions/${id}/neighbour-performance`);
    setNeighbourPerformance({ ...performanceResult.analysis, sectorWindows: performanceResult.sectorWindows });
    setBacktest(null);
  }

  useEffect(() => {
    refreshSessions().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not load sessions.'));
  }, []);

  useEffect(() => {
    if (activeId) refreshDetails(activeId).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not load session.'));
  }, [activeId, neighbourRadius]);

  const frequencies = useMemo(() => {
    const counts = Array<number>(37).fill(0);
    details?.spins.forEach((spin) => { counts[spin.number] = (counts[spin.number] ?? 0) + 1; });
    return counts;
  }, [details]);
  const maxFrequency = Math.max(1, ...frequencies);
  const zeroCount = frequencies[0] ?? 0;
  const recent = details?.spins.slice(-12).reverse() ?? [];
  const nextSpinIntelligence = useMemo(() => analyseNextSpinCandidates(details?.spins.map((spin) => spin.number) ?? []), [details]);
  const landingCandidates = useMemo(() => {
    const history = details?.spins.slice(-120) ?? [];
    const counts = Array<number>(37).fill(0);
    history.forEach((spin) => { counts[spin.number] = (counts[spin.number] ?? 0) + 1; });
    return counts.map((count, number) => ({ number, count, rate: history.length ? count / history.length : 0 }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count || a.number - b.number)
      .slice(0, 7);
  }, [details]);


  async function changeStorageMode(mode: 'persistent' | 'temporary') {
    if (mode === storageMode) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await setStorageMode(mode);
      setStorageModeState(mode);
      setActiveId('');
      setDetails(null);
      setSectorAnalysis(null);
      setNeighbourPerformance(null);
      setBacktest(null);
      setTransitionAnalysis(null);
      await refreshSessions('');
      setMessage(mode === 'persistent' ? 'Persistent browser storage enabled.' : 'Temporary mode enabled. Data will be discarded when this page is closed or refreshed.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not change storage mode.'); }
    finally { setBusy(false); }
  }

  async function clearSavedData() {
    if (!window.confirm('Delete all persistent roulette sessions and spin history from this browser? This cannot be undone.')) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await clearPersistentData();
      if (storageMode === 'persistent') {
        setActiveId(''); setDetails(null); setSectorAnalysis(null); setNeighbourPerformance(null);
        await refreshSessions('');
      }
      setMessage('Persistent browser data cleared.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not clear saved data.'); }
    finally { setBusy(false); }
  }

  async function createSession(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await api<{ session: Session }>('/sessions', { method: 'POST', body: JSON.stringify({ name: sessionName }) });
      await refreshSessions(result.session.id);
      setMessage('Session created.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create session.'); }
    finally { setBusy(false); }
  }

  async function addSpin(event: React.FormEvent) {
    event.preventDefault();
    const number = Number(spinValue);
    if (!Number.isInteger(number) || spinValue.trim() === '' || number < 0 || number > 36) {
      setError('Enter a whole number from 0 to 36.'); return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      await api(`/sessions/${activeId}/spins`, { method: 'POST', body: JSON.stringify({ number }) });
      setSpinValue('');
      await refreshDetails();
      await refreshSessions(activeId);
      setMessage(`Spin ${number} added.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not add spin.'); }
    finally { setBusy(false); }
  }

  async function importFile(file?: File) {
    if (!file || !activeId) return;
    if (file.size > 4 * 1024 * 1024) { setError('CSV/JSON file is larger than 4 MB. Split it into smaller files.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const data = await file.text();
      const format = file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv';
      const result = await api<{ imported: number }>(`/sessions/${activeId}/import`, {
        method: 'POST', body: JSON.stringify({ format, data }),
      });
      await refreshDetails();
      await refreshSessions(activeId);
      setMessage(`Successfully imported ${result.imported.toLocaleString()} spin results.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Import failed.'); }
    finally { setBusy(false); }
  }

  async function runBacktest() {
    if (!activeId) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await api<{ backtest: Backtest }>(`/sessions/${activeId}/backtest`, {
        method: 'POST', body: JSON.stringify({ rangeSize, minHistorySpins: minHistory, rollingWindow: 50 }),
      });
      setBacktest(result.backtest);
      setMessage('Backtest completed using historical spins only.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Backtest failed.'); }
    finally { setBusy(false); }
  }

  async function runTransitionAnalysis() {
    if (!activeId) return;
    const number = Number(transitionNumber);
    if (!Number.isInteger(number) || number < 0 || number > 36) {
      setError('Choose a trigger number from 0 to 36.'); return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await api<{ analysis: TransitionAnalysis }>(`/sessions/${activeId}/transitions/${number}?rangeSize=${transitionRangeSize}`);
      setTransitionAnalysis(result.analysis);
      setMessage(`Historical transitions after ${number} analysed.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Transition analysis failed.'); }
    finally { setBusy(false); }
  }

  function exportSession() {
    if (!details) return;
    const backup = { name: details.name, exportedAt: new Date().toISOString(), spins: details.spins.map((spin) => spin.number) };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${details.name.trim().replace(/[^a-z0-9-_]+/gi, '-') || 'roulette-session'}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage('Session backup exported as JSON.');
  }

  async function undoLast() {
    if (!activeId) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await api(`/sessions/${activeId}/undo`, { method: 'POST' });
      await refreshDetails();
      await refreshSessions(activeId);
      setMessage('Latest spin removed.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Undo failed.'); }
    finally { setBusy(false); }
  }

  return (
    <main className="shell">
      <header className="topbar" id="top">
        <a className="brand" href="#top"><span className="brand-mark">R</span><span>Roulette <b>Intelligence</b><small>EUROPEAN ROULETTE LAB</small></span></a>
        <span className="live-tag"><i /> BROWSER DATA · 0–36</span>
      </header>
      <nav className="mobile-dock" aria-label="Dashboard shortcuts">
        <a href="#session-overview"><span>◉</span>Session</a>
        <a href="#wheel-vision"><span>◎</span>Wheel</a>
        <a href="#probability-intelligence"><span>▥</span>Stats</a>
        <a href="#history-analysis"><span>↗</span>Analysis</a>
      </nav>

      <section className="intro">
        <div><p className="eyebrow">OBSERVE · IMPORT · TEST</p><h1>Understand the history.<br /><em>Measure the pattern.</em></h1><p className="intro-copy">A private workspace for recording roulette outcomes and testing numerical-range ideas against historical data.</p></div>
        <div className="wheel-art" aria-hidden="true"><div className="wheel-inner">0<br /><span>18 · 7 · 29</span></div></div>
      </section>

      {(error || message) && <div className={error ? 'notice error' : 'notice success'}>{error || message}<button onClick={() => { setError(''); setMessage(''); }}>×</button></div>}

      <section className="panel storage-panel">
        <div className="panel-heading"><div><p className="eyebrow">DATA LOCATION</p><h2>Browser storage</h2></div><span className="analysis-tag">{storageMode === 'persistent' ? 'SAVED' : 'TEMPORARY'}</span></div>
        <div className="storage-controls">
          <label>Storage mode<select value={storageMode} disabled={busy} onChange={(event) => void changeStorageMode(event.target.value as 'persistent' | 'temporary')}>
            <option value="persistent">Persistent · IndexedDB</option>
            <option value="temporary">Temporary · memory only</option>
          </select></label>
          <p>{storageMode === 'persistent' ? 'Sessions and spin history are saved in this browser and remain available after closing and reopening it.' : 'Sessions and spin history exist only while this page remains open. Refreshing or closing the page clears temporary data.'}</p>
          <button className="secondary" onClick={() => void clearSavedData()} disabled={busy}>Clear saved browser data</button>
        </div>
      </section>

      <section className="workspace">
        <aside className="panel session-panel">
          <div className="panel-heading"><div><p className="eyebrow">WORKSPACE</p><h2>Sessions</h2></div><span className="count-pill">{sessions.length}</span></div>
          <form onSubmit={createSession} className="create-form"><input value={sessionName} onChange={(e) => setSessionName(e.target.value)} aria-label="New session name" maxLength={100} /><button className="primary small" disabled={busy}>＋ Create</button></form>
          <div className="session-list">
            {sessions.map((session) => <button key={session.id} className={session.id === activeId ? 'session-item selected' : 'session-item'} onClick={() => setActiveId(session.id)}><span className="session-dot" /><span className="session-meta"><b>{session.name}</b><small>{session.spinCount ?? 0} spins</small></span><span className="chevron">›</span></button>)}
            {!sessions.length && <p className="empty">Create a session to start recording.</p>}
          </div>
          <div className="panel-foot"><span className="status-dot" /> {storageMode === 'persistent' ? 'Saved in browser · IndexedDB' : 'Temporary memory session'}</div>
        </aside>

        <div className="main-column">
          <section className="panel" id="session-overview">
            <div className="panel-heading"><div><p className="eyebrow">SESSION OVERVIEW</p><h2>{details?.name ?? 'Select a session'}</h2></div><span className="muted">{details?.createdAt ? new Date(details.createdAt).toLocaleDateString() : '—'}</span></div>
            <div className="metric-grid">
              <Metric label="Recorded spins" value={String(details?.spinCount ?? 0)} hint="All imported + manual results" />
              <Metric label="Zero appearances" value={String(zeroCount)} hint={details?.spinCount ? `${((zeroCount / details.spinCount) * 100).toFixed(1)}% of recorded spins` : '0 pocket included'} />
              <Metric label="Latest result" value={details?.spins.at(-1)?.number.toString() ?? '—'} hint="Most recently recorded" />
            </div>
            <div className="entry-row">
              <form className="spin-form" onSubmit={addSpin}><label htmlFor="spin-number">Add a spin</label><input id="spin-number" type="number" min="0" max="36" step="1" value={spinValue} onChange={(e) => setSpinValue(e.target.value)} placeholder="0–36" disabled={!activeId} /><button className="primary" disabled={!activeId || busy}>Add result</button></form>
              <div className="import-control"><label className="secondary file-label">⇧ Import CSV / JSON (up to 100k)<input type="file" accept=".csv,.json,text/csv,application/json" disabled={!activeId || busy} onChange={(e) => { void importFile(e.target.files?.[0]); e.currentTarget.value = ''; }} /></label><button className="secondary" onClick={exportSession} disabled={!details || busy}>Export session</button><button className="secondary" onClick={() => void undoLast()} disabled={!details?.spinCount || busy}>Undo latest</button></div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading"><div><p className="eyebrow">DISTRIBUTION</p><h2>Number frequency</h2></div><span className="muted">0–36 · recorded results</span></div>
            <div className="frequency-chart">
              {frequencies.map((count, number) => <div className="bar-column" key={number} title={`Number ${number}: ${count} occurrences`}><span className="bar-value">{count || ''}</span><div className={number === 0 ? 'bar zero-bar' : 'bar'} style={{ height: `${Math.max(count ? 5 : 1, (count / maxFrequency) * 100)}%` }} /><span className={number === 0 ? 'bar-label zero-label' : 'bar-label'}>{number}</span></div>)}
            </div>
            <p className="chart-caption">Observed frequency is descriptive. On a fair European wheel, every pocket has a 1/37 chance on each spin.</p>
          </section>

          <section className="panel next-spin-panel">
            <div className="panel-heading"><div><p className="eyebrow">COMBINED HISTORICAL SIGNALS</p><h2>Next Spin Intelligence</h2></div><span className="analysis-tag">EXPLORATORY</span></div>
            <p className="section-copy">A transparent shortlist combining recent frequency (40%), historical followers of the latest result (40%), and physical wheel proximity (20%). Scores are relative ranking points, not probabilities.</p>
            <div className="next-spin-context">
              <div><span>Latest recorded pocket</span><b>{nextSpinIntelligence.latestNumber ?? '—'}</b></div>
              <div><span>Historical transitions after it</span><b>{nextSpinIntelligence.transitionCount.toLocaleString()}</b></div>
              <div><span>Recent frequency window</span><b>{nextSpinIntelligence.recentWindowSpins} spins</b></div>
            </div>
            <div className="candidate-list">
              {nextSpinIntelligence.candidates.map((candidate, index) => <div className="candidate-row" key={candidate.number}>
                <b className="candidate-rank">#{index + 1}</b>
                <span className={pocketBallClass(candidate.number)}>{candidate.number}</span>
                <div className="candidate-details"><strong>{candidate.score.toFixed(1)} ranking points</strong><small>Recent: {candidate.recentCount} · After {nextSpinIntelligence.latestNumber ?? '—'}: {candidate.transitionCount} · Wheel distance: {candidate.wheelDistance} pockets · {candidate.sectorName}</small>
                  <div className="candidate-score-track"><i style={{ width: `${candidate.score}%` }} /></div>
                </div>
              </div>)}
            </div>
            <p className="disclaimer">This score is not a probability estimate and does not establish an advantage. The component weights are exploratory and should be judged only with separate walk-forward validation. On a fair European wheel, every pocket remains 1/37 on the next spin.</p>
          </section>

          <section className="panel probability-panel" id="probability-intelligence">
            <div className="panel-heading"><div><p className="eyebrow">EUROPEAN ROULETTE · 37 POCKETS</p><h2>Probability Intelligence</h2></div><span className="analysis-tag">LIVE SESSION</span></div>
            <p className="section-copy">Observed outcomes from this session compared with the fixed probability on a fair European wheel. Zero is excluded from even/odd and red/black, and from all three dozens.</p>
            <div className="probability-grid">
              {[
                { label: 'Even', hits: frequencies.reduce((sum, count, number) => sum + (number !== 0 && number % 2 === 0 ? count : 0), 0), pockets: 18 },
                { label: 'Odd', hits: frequencies.reduce((sum, count, number) => sum + (number % 2 === 1 ? count : 0), 0), pockets: 18 },
                { label: 'Red', hits: frequencies.reduce((sum, count, number) => sum + (RED_NUMBERS.has(number) ? count : 0), 0), pockets: 18 },
                { label: 'Black', hits: frequencies.reduce((sum, count, number) => sum + (number !== 0 && !RED_NUMBERS.has(number) ? count : 0), 0), pockets: 18 },
                { label: '1st dozen', hits: frequencies.slice(1, 13).reduce((a, b) => a + b, 0), pockets: 12 },
                { label: '2nd dozen', hits: frequencies.slice(13, 25).reduce((a, b) => a + b, 0), pockets: 12 },
                { label: '3rd dozen', hits: frequencies.slice(25, 37).reduce((a, b) => a + b, 0), pockets: 12 },
              ].map((item) => {
                const observed = details?.spinCount ? item.hits / details.spinCount : 0;
                const baseline = item.pockets / 37;
                return <article className="probability-card" key={item.label}>
                  <div className="probability-card-heading"><h3>{item.label}</h3><span>{item.pockets}/37 pockets</span></div>
                  <strong>{details?.spinCount ? (observed * 100).toFixed(2) + '%' : '—'}</strong>
                  <div className="probability-track"><i style={{ width: (observed * 100) + '%' }} /></div>
                  <div className="probability-values"><span>Observed <b>{item.hits}</b></span><span>Expected <b>{(baseline * 100).toFixed(2)}%</b></span></div>
                  <small className={observed >= baseline ? 'probability-difference positive' : 'probability-difference'}>{details?.spinCount ? (observed >= baseline ? '+' : '') + ((observed - baseline) * 100).toFixed(2) + ' pp vs baseline' : 'No spins recorded'}</small>
                </article>;
              })}
            </div>
            <div className="hot-cold-grid">
              <article className="hot-cold-card"><div className="probability-card-heading"><h3>🔥 Hot numbers</h3><span>Top 5 · most frequent</span></div>
                {details?.spinCount ? [...frequencies.keys()].sort((a, b) => (frequencies[b] ?? 0) - (frequencies[a] ?? 0) || a - b).slice(0, 5).map((number) => <div className="hot-cold-row" key={number}><span className={pocketBallClass(number)}>{number}</span><div><b>{frequencies[number]} appearances</b><small>{((frequencies[number] / details.spinCount) * 100).toFixed(2)}% observed · {(100 / 37).toFixed(2)}% theoretical</small></div></div>) : <p className="empty">Add spins to identify hot numbers.</p>}
              </article>
              <article className="hot-cold-card"><div className="probability-card-heading"><h3>❄️ Cold numbers</h3><span>Bottom 5 · least frequent</span></div>
                {details?.spinCount ? [...frequencies.keys()].sort((a, b) => (frequencies[a] ?? 0) - (frequencies[b] ?? 0) || a - b).slice(0, 5).map((number) => <div className="hot-cold-row" key={number}><span className={number === 0 ? 'result-ball zero' : 'result-ball'}>{number}</span><div><b>{frequencies[number]} appearances</b><small>{((frequencies[number] / details.spinCount) * 100).toFixed(2)}% observed · {(100 / 37).toFixed(2)}% theoretical</small></div></div>) : <p className="empty">Add spins to identify cold numbers.</p>}
              </article>
            </div>
            <p className="disclaimer">Theoretical probability per spin: even 18/37, odd 18/37, red 18/37, black 18/37, each dozen 12/37. Zero (1/37) is neither even nor odd, neither red nor black, and outside the dozens. Hot/cold labels describe this sample only; they do not make a number more or less likely on the next spin.</p>
          </section>

          <section className="panel">
            <div className="panel-heading"><div><p className="eyebrow">HISTORY</p><h2>Recent results</h2></div><span className="muted">Newest first</span></div>
            <div className="result-strip">{recent.length ? recent.map((spin) => <span className={pocketBallClass(spin.number)} key={spin.id}>{spin.number}</span>) : <p className="empty">No results yet. Add a spin or import a history file.</p>}</div>
          </section>

          <section className="panel wheel-vision-panel" id="wheel-vision">
            <div className="panel-heading"><div><p className="eyebrow">EUROPEAN WHEEL · SECTOR MAP</p><h2>Wheel Sector Intelligence</h2></div><span className="analysis-tag">DESCRIPTIVE</span></div>
            <p className="section-copy">Sector membership follows the standard European wheel layout. French names are available as alternate labels; Thirds of the Wheel is also known as Tiers du Cylindre, Petite Série and 5/8 Series.</p>
            <div className="neighbour-controls"><label>Neighbours on each side<select value={neighbourRadius} onChange={(e) => setNeighbourRadius(Number(e.target.value))}>{Array.from({ length: 19 }, (_, radius) => <option key={radius} value={radius}>{radius} {radius === 1 ? 'neighbour' : 'neighbours'} · {radius * 2 + 1} pockets total</option>)}</select></label><span>Adjusts the physical wheel window around the latest result.</span></div>
            <div className="neighbour-box">
              <div><span className="mini-label">LATEST NUMBER</span><strong>{sectorAnalysis?.latestNumber ?? '—'}</strong></div>
              <div className="neighbour-detail"><span className="mini-label">PHYSICAL WHEEL · {neighbourRadius} NEIGHBOURS EACH SIDE</span><div className="neighbour-balls">{sectorAnalysis?.physicalNeighbours.length ? sectorAnalysis.physicalNeighbours.map((number, index) => <span className={number === 0 ? 'result-ball zero' : 'result-ball'} key={index}>{number}</span>) : <span className="empty">Add results to calculate wheel neighbours.</span>}</div></div>
              <WheelDiagram latestNumber={sectorAnalysis?.latestNumber ?? null} radius={neighbourRadius} />
            </div>
            <div className="sector-grid">
              {sectorAnalysis?.sectors.map((sector) => <article className="sector-card" key={sector.id}>
                <div className="sector-title"><h3>{sector.name}</h3><span>{sector.pocketCount} pockets</span></div>
                {sector.alternateNames.length > 0 && <p className="sector-alias">{sector.alternateNames.join(' · ')}</p>}
                <p className="sector-numbers">{sector.numbers.join(' · ')}</p>
                <div className="sector-stats"><div><span>Observed</span><b>{(sector.observedRate * 100).toFixed(1)}%</b></div><div><span>Baseline</span><b>{(sector.theoreticalRate * 100).toFixed(1)}%</b></div><div><span>Hits</span><b>{sector.hits}</b></div></div>
                <div className="sector-track"><i style={{ width: (Math.min(100, sector.observedRate * 100)) + '%' }} /></div>
                <small className={sector.differenceFromBaseline >= 0 ? 'sector-difference positive' : 'sector-difference'}>{sector.differenceFromBaseline >= 0 ? '+' : ''}{(sector.differenceFromBaseline * 100).toFixed(2)} pp vs baseline</small>
              </article>)}
            </div>
            <p className="chart-caption">The highlighted wheel window is an exploratory neighbour set, not a prediction. Observed rates describe this session only; recent history does not change the next-spin probability.</p>
          </section>


          <section className="panel" id="history-analysis">
            <div className="panel-heading"><div><p className="eyebrow">WALK-FORWARD · PHYSICAL WHEEL</p><h2>Neighbour Performance Analysis</h2></div><span className="analysis-tag">HISTORICAL</span></div>
            <p className="section-copy">For each pair of consecutive spins, the previous number defines a wheel window and the next number is checked against it. Each radius is tested independently on the same historical window.</p>
            <div className="neighbour-performance-grid">
              {neighbourPerformance?.windows.map((window) => {
                const best = window.bestRadiusVsBaseline === null ? null : window.radii[window.bestRadiusVsBaseline];
                return <article className="performance-card" key={window.label}>
                  <div className="performance-heading"><h3>{window.label}</h3><span>{window.availableSpins.toLocaleString()} spins</span></div>
                  <div className="performance-summary"><div><span>Evaluated transitions</span><b>{window.evaluatedSpins.toLocaleString()}</b></div><div><span>Largest excess vs baseline</span><b>{best ? `${(best.hitRate * 100).toFixed(2)}%` : '—'}</b></div><div><span>Radius with largest excess</span><b>{best ? `${best.radius} · ${best.pocketCount} pockets` : '—'}</b></div></div>
                  <div className="performance-table-wrap"><table className="performance-table"><thead><tr><th>Radius</th><th>Pockets</th><th>Hits</th><th>Observed</th><th>Baseline</th><th>Difference</th><th>Longest win</th></tr></thead><tbody>
                    {window.radii.map((item) => <tr key={item.radius} className={item.radius === window.bestRadiusVsBaseline ? 'best-radius' : ''}><td>{item.radius}</td><td>{item.pocketCount}</td><td>{item.hits}</td><td>{(item.hitRate * 100).toFixed(2)}%</td><td>{(item.theoreticalRate * 100).toFixed(2)}%</td><td className={item.differenceFromBaseline >= 0 ? 'positive' : ''}>{item.differenceFromBaseline >= 0 ? '+' : ''}{(item.differenceFromBaseline * 100).toFixed(2)} pp</td><td>{item.longestWinStreak}</td></tr>)}
                  </tbody></table></div>
                  <p className="chart-caption">Largest historical excess over baseline is descriptive only; checking many radii creates selection bias.</p>
                </article>;
              })}
            </div>
            <div className="sector-walkforward">
              <div className="landing-heading"><div><p className="eyebrow">FIXED WHEEL SECTORS · WALK-FORWARD</p><h3>Four Sector Performance</h3></div><span className="analysis-tag">HISTORICAL</span></div>
              <p className="section-copy">Each next spin is checked against the four predefined sector groups. This evaluates fixed coverage, rather than choosing a sector after seeing the next result.</p>
              {neighbourPerformance?.sectorWindows.map((window) => <article className="performance-card" key={window.label}>
                <div className="performance-heading"><h3>{window.label}</h3><span>{window.evaluatedSpins.toLocaleString()} transitions</span></div>
                <div className="performance-table-wrap"><table className="performance-table"><thead><tr><th>Sector</th><th>Pockets</th><th>Hits</th><th>Observed</th><th>Baseline</th><th>Difference</th><th>Longest win</th><th>Longest miss</th></tr></thead><tbody>
                  {window.sectors.map((sector) => <tr key={sector.id}><td>{sector.name}</td><td>{sector.pocketCount}</td><td>{sector.hits.toLocaleString()}</td><td>{(sector.hitRate * 100).toFixed(2)}%</td><td>{(sector.theoreticalRate * 100).toFixed(2)}%</td><td className={sector.differenceFromBaseline >= 0 ? 'positive' : ''}>{sector.differenceFromBaseline >= 0 ? '+' : ''}{(sector.differenceFromBaseline * 100).toFixed(2)} pp</td><td>{sector.longestWinStreak}</td><td>{sector.longestMissStreak}</td></tr>)}
                </tbody></table></div>
              </article>)}
              <p className="disclaimer">Neighbours of Zero, Thirds of the Wheel and Orphans partition the wheel. Zero Game overlaps Neighbours of Zero, so these four hit rates are not mutually exclusive and should not be added together. Theoretical coverage is fixed at pocket count / 37.</p>
            </div>
            <p className="disclaimer">This is a historical walk-forward comparison, not a predictive model. Testing many radii and selecting the best after seeing the data creates selection bias; fair roulette spins remain independent. The theoretical baseline for radius r is (2r + 1) / 37.</p>
          </section>

          <section className="panel">
            <div className="panel-heading"><div><p className="eyebrow">CONDITIONAL HISTORY · NEXT-SPIN TRANSITIONS</p><h2>What followed a number?</h2></div><span className="analysis-tag">EXPLORATORY</span></div>
            <p className="section-copy">Choose a winning number, such as 5. The analysis finds every occurrence in sequence and counts the immediately following result. It also checks the most frequent numerical range and the four French sectors.</p>
            <div className="backtest-controls">
              <label>Previous winning number<input type="number" min="0" max="36" step="1" value={transitionNumber} onChange={(event) => setTransitionNumber(event.target.value)} /></label>
              <label>Numerical range size<select value={transitionRangeSize} onChange={(event) => setTransitionRangeSize(Number(event.target.value))}>{[3,5,7,9,12,17].map((size) => <option key={size} value={size}>{size} pockets</option>)}</select></label>
              <button className="primary" onClick={() => void runTransitionAnalysis()} disabled={!activeId || busy}>Analyse next numbers</button>
            </div>
            {transitionAnalysis && <div className="backtest-results">
              <div className="performance-summary">
                <div><span>Occurrences of {transitionAnalysis.triggerNumber}</span><b>{transitionAnalysis.occurrences.toLocaleString()}</b></div>
                <div><span>Following results found</span><b>{transitionAnalysis.evaluatedTransitions.toLocaleString()}</b></div>
                <div><span>Most frequent range</span><b>{transitionAnalysis.mostFrequentRange ? `${transitionAnalysis.mostFrequentRange.start}–${transitionAnalysis.mostFrequentRange.end}` : '—'}</b></div>
              </div>
              <h3 className="transition-subheading">Numbers that came immediately after {transitionAnalysis.triggerNumber}</h3>
              {transitionAnalysis.nextNumberCounts.length ? <div className="transition-pocket-grid">{transitionAnalysis.nextNumberCounts.slice(0,12).map((item) => <div className="transition-pocket" key={item.number}><span className={pocketBallClass(item.number)}>{item.number}</span><b>{item.count} times</b><small>{(item.rate * 100).toFixed(2)}%</small></div>)}</div> : <p className="empty">No occurrence with a following spin was found.</p>}
              {transitionAnalysis.mostFrequentRange && <p className="comparison">Most frequent {transitionAnalysis.mostFrequentRange.pocketCount}-number range: <b>{transitionAnalysis.mostFrequentRange.start}–{transitionAnalysis.mostFrequentRange.end}</b> · {(transitionAnalysis.mostFrequentRange.rate * 100).toFixed(2)}% observed vs {(transitionAnalysis.mostFrequentRange.theoreticalRate * 100).toFixed(2)}% baseline</p>}
              <h3 className="transition-subheading">Four sectors among the following results</h3>
              <div className="performance-table-wrap"><table className="performance-table"><thead><tr><th>Series</th><th>Hits</th><th>Observed</th><th>Baseline</th><th>Difference</th></tr></thead><tbody>
                {transitionAnalysis.sectorCounts.map((sector) => <tr key={sector.id}><td>{sector.name}</td><td>{sector.hits}</td><td>{(sector.rate * 100).toFixed(2)}%</td><td>{(sector.theoreticalRate * 100).toFixed(2)}%</td><td className={sector.differenceFromBaseline >= 0 ? 'positive' : ''}>{sector.differenceFromBaseline >= 0 ? '+' : ''}{(sector.differenceFromBaseline * 100).toFixed(2)} pp</td></tr>)}
              </tbody></table></div>
              <p className="disclaimer">This is a conditional historical description: it answers what followed {transitionAnalysis.triggerNumber} in this dataset. The theoretical next-pocket probability remains 1/37; a frequent historical follower is not more likely on the next spin.</p>
            </div>}
          </section>

          <section className="panel physical-assumption-panel">
            <div className="panel-heading"><div><p className="eyebrow">ASSUMPTION-BASED MODEL</p><h2>Physical Spin Timing Profile</h2></div><span className="analysis-tag">EXPLORATORY</span></div>
            <p className="section-copy">A fixed timing profile based on the operating assumptions discussed. RPM is deliberately left unknown; this panel does not generate a predicted pocket.</p>
            <div className="assumption-grid">
              <div className="assumption-card"><span>Rotor reference</span><b>Previous winning pocket</b><small>Used as the next spin's starting reference</small></div>
              <div className="assumption-card"><span>Starting positions</span><b>Repeatable</b><small>Wheel and ball start from assumed repeatable positions</small></div>
              <div className="assumption-card"><span>Directions</span><b>Consistent</b><small>Wheel and ball directions assumed consistent</small></div>
              <div className="assumption-card"><span>Rotation speeds</span><b>Unknown</b><small>No RPM value is assumed or inferred</small></div>
            </div>
            <div className="timing-scenarios">
              <div className="timing-scenario-heading"><h3>Timing scenarios</h3><span>Seconds from spin start</span></div>
              <div className="timing-line"><span>Betting window</span><b>0–30 s</b><i><em style={{ width: '75%' }} /></i></div>
              <div className="timing-line"><span>Ball leaves track</span><b>≈25 s</b><i><em style={{ width: '62.5%' }} /></i></div>
              {[10, 12.5, 15].map((settle) => <div className="timing-scenario" key={settle}><span>{settle === 12.5 ? 'Midpoint' : settle === 10 ? 'Fast settle' : 'Slow settle'}</span><b>{(25 + settle).toFixed(settle % 1 ? 1 : 0)} s</b><small>Ball settles {settle} s after leaving the track</small></div>)}
            </div>
            <div className="physical-observation">
              <div><span className="mini-label">PREVIOUS RESULT · ROTOR REFERENCE</span><strong>{details?.spins.at(-2)?.number ?? '—'}</strong></div>
              <div><span className="mini-label">LATEST RECORDED RESULT</span><strong>{details?.spins.at(-1)?.number ?? '—'}</strong></div>
              <p>These are recorded consecutive outcomes, not a model prediction. Without wheel and ball angular speeds, the release position relative to the moving pockets and the final landing pocket cannot be calculated.</p>
            </div>
            <p className="disclaimer">Assumptions are not measurements. This timing profile can organise observations, but it cannot establish a repeatable physical landing relationship or a betting advantage.</p>
            <div className="landing-estimate">
              <div className="landing-heading"><div><p className="eyebrow">LAST 120 RESULTS · FREQUENCY RANKING</p><h3>Pictorial Landing Estimate</h3></div><span className="analysis-tag">EXPLORATORY</span></div>
              <p className="section-copy">Gold rings mark the seven most frequent pockets in the latest 120 recorded outcomes. This is a recent-frequency shortlist, not a physical projection from the rotor.</p>
              <div className="landing-visual">
                <WheelDiagram latestNumber={details?.spins.at(-1)?.number ?? null} radius={0} candidateNumbers={landingCandidates.map((item) => item.number)} />
                <div className="landing-rankings"><span className="mini-label">RANKED CANDIDATE POCKETS</span>
                  {landingCandidates.length ? landingCandidates.map((item, index) => <div className="landing-rank" key={item.number}><b>#{index + 1}</b><span className={item.number === 0 ? 'result-ball zero' : 'result-ball'}>{item.number}</span><div><strong>{item.count} hits</strong><small>{(item.rate * 100).toFixed(1)}% of latest {Math.min(details?.spinCount ?? 0, 120)} results</small></div></div>) : <p className="empty">Add at least one result to display candidate pockets.</p>}
                </div>
              </div>
              <div className="landing-timing-row"><div><span>35 s · fast settle</span><b>Same ranked shortlist</b></div><div><span>37.5 s · midpoint</span><b>Same ranked shortlist</b></div><div><span>40 s · slow settle</span><b>Same ranked shortlist</b></div></div>
              <p className="disclaimer">The three timing scenarios cannot produce different landing pockets without wheel and ball speed measurements. The highlighted pockets are ranked only by frequency in the latest 120 outcomes; past results do not make them more likely on the next independent spin.</p>
            </div>
          </section>


          <section className="panel backtest-panel">
            <div className="panel-heading"><div><p className="eyebrow">WALK-FORWARD ANALYSIS</p><h2>Range backtest</h2></div><span className="analysis-tag">NO LOOK-AHEAD</span></div>
            <p className="section-copy">At each step, the engine selects the most frequent contiguous numerical range using earlier spins only, then evaluates the next result.</p>
            <div className="backtest-controls"><label>Range size<select value={rangeSize} onChange={(e) => setRangeSize(Number(e.target.value))}>{Array.from({ length: 37 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} pockets</option>)}</select></label><label>Warm-up spins<input type="number" min="1" max={Math.max(1, (details?.spinCount ?? 2) - 1)} value={minHistory} onChange={(e) => setMinHistory(Number(e.target.value))} /></label><button className="primary" onClick={() => void runBacktest()} disabled={!activeId || busy || (details?.spinCount ?? 0) <= minHistory}>Run backtest</button></div>
            {(details?.spinCount ?? 0) <= minHistory && <p className="hint">Record at least {minHistory + 1} spins to run this backtest.</p>}
            {backtest && <div className="backtest-results">
              <div className="metric-grid result-metrics"><Metric label="Observed hit rate" value={`${(backtest.hitRate * 100).toFixed(1)}%`} hint={`${backtest.hits} hits · ${backtest.misses} misses`} /><Metric label="Theoretical baseline" value={`${(backtest.theoreticalHitRate * 100).toFixed(1)}%`} hint={`${backtest.rangeSize} / 37 pockets`} /><Metric label="Expected hits" value={backtest.expectedHitsAtRandom.toFixed(1)} hint={`${backtest.evaluatedSpins} evaluated spins`} /><Metric label="Longest miss streak" value={String(backtest.longestMissStreak)} hint="Consecutive misses" /><Metric label="Longest win streak" value={String(backtest.longestWinStreak)} hint="Consecutive hits" /></div>
              <div className="comparison"><span>Difference from baseline</span><b>{backtest.liftVsRandom >= 0 ? '+' : ''}{(backtest.liftVsRandom * 100).toFixed(1)} percentage points</b></div>
              <div className="range-list"><h3>Ranges selected during the test</h3>{backtest.selectedRangeCounts.map((range) => <div className="range-row" key={range.start}><span>{range.start}–{range.end}</span><div className="range-track"><i style={{ width: `${(range.selections / Math.max(1, backtest.evaluatedSpins)) * 100}%` }} /></div><b>{range.selections}</b></div>)}</div>
              <p className="disclaimer">{backtest.interpretation}</p>
            </div>}
          </section>
        </div>
      </section>
      <footer>ROULETTE INTELLIGENCE AGENT <span>Independent spins · descriptive analysis · no betting advice</span></footer>
    </main>
  );
}

const EUROPEAN_WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26] as const;
const RED_POCKETS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const WHEEL_SECTOR_COLORS: Record<string, string> = {
  'Neighbours of Zero': '#45b99b',
  'Thirds of the Wheel': '#6e9de0',
  Orphans: '#c18bd8',
  'Zero Game': '#e0b45f',
};
const WHEEL_SECTOR_NUMBERS: Record<string, Set<number>> = {
  'Neighbours of Zero': new Set([0, 2, 3, 4, 7, 12, 15, 18, 19, 21, 22, 25, 26, 28, 29, 32, 35]),
  'Thirds of the Wheel': new Set([5, 8, 10, 11, 13, 16, 23, 24, 27, 30, 33, 36]),
  Orphans: new Set([1, 6, 9, 14, 17, 20, 31, 34]),
  'Zero Game': new Set([0, 3, 12, 15, 26, 32, 35]),
};

function WheelDiagram({ latestNumber, radius, candidateNumbers = [] }: { latestNumber: number | null; radius: number; candidateNumbers?: number[] }) {
  const active = new Set<number>();
  const candidates = new Set<number>(candidateNumbers);
  if (latestNumber !== null) {
    const center = EUROPEAN_WHEEL_ORDER.indexOf(latestNumber as typeof EUROPEAN_WHEEL_ORDER[number]);
    for (let offset = -radius; offset <= radius; offset += 1) {
      active.add(EUROPEAN_WHEEL_ORDER[(center + offset + 37) % 37]!);
    }
  }
  return <div className="wheel-diagram-wrap">
    <span className="mini-label">CIRCULAR WHEEL VIEW</span>
    <svg className="wheel-diagram" viewBox="0 0 320 320" role="img" aria-label={latestNumber === null ? "European roulette wheel layout" : `European roulette wheel with recent-frequency candidate pockets highlighted`}>
      <circle cx="160" cy="160" r="151" fill="#0b1522" stroke="#718397" strokeWidth="2" />
      <circle cx="160" cy="160" r="112" fill="#142331" stroke="#63788a" strokeWidth="2" />
      {EUROPEAN_WHEEL_ORDER.map((number, index) => {
        const angle = (index / 37) * Math.PI * 2 - Math.PI / 2;
        const x = 160 + Math.cos(angle) * 130;
        const y = 160 + Math.sin(angle) * 130;
        const isActive = active.has(number);
        const fill = number === 0 ? "#26845a" : RED_POCKETS.has(number) ? "#a83b49" : "#18222e";
        return <g key={number}>
          {Object.entries(WHEEL_SECTOR_NUMBERS).filter(([, pockets]) => pockets.has(number)).map(([sectorName], sectorIndex) => <circle key={sectorName} cx={x} cy={y} r={sectorIndex === 0 ? 17 : 19} fill="none" stroke={WHEEL_SECTOR_COLORS[sectorName]} strokeWidth="2" opacity=".9" />)}
          {(isActive || candidates.has(number)) && <circle cx={x} cy={y} r="23" fill="none" stroke="#f2cf7d" strokeWidth={candidates.has(number) ? 3 : 2.5} strokeDasharray={candidates.has(number) ? "none" : "3 2"} />}
          <circle cx={x} cy={y} r="12" fill={fill} stroke={isActive ? "#f5d47f" : "#718397"} strokeWidth={isActive ? 2 : 0.8} />
          <text x={x} y={y + 3.2} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#fff">{number}</text>
        </g>;
      })}
      <circle cx="160" cy="160" r="91" fill="#10202c" stroke="#3b5d62" strokeWidth="1.5" />
      <text x="160" y="151" textAnchor="middle" fontSize="11" fill="#8ca4b5" letterSpacing="1">{candidateNumbers.length ? "LAST RESULT" : "LATEST"}</text>
      <text x="160" y="181" textAnchor="middle" fontSize="30" fontWeight="700" fill="#f1d18a">{latestNumber ?? "—"}</text>
      <text x="160" y="199" textAnchor="middle" fontSize="9" fill="#91a5b8">{candidateNumbers.length ? `${candidateNumbers.length} ranked pockets` : latestNumber === null ? "No spin yet" : `±${radius} wheel pockets`}</text>
    </svg>
    <div className="wheel-vision-legend">
      <span><i className="candidate-key" /> {candidateNumbers.length ? "Recent-frequency candidate" : "Latest wheel window"}</span>
      {Object.entries(WHEEL_SECTOR_COLORS).map(([name, color]) => <span key={name}><i style={{ background: color }} />{name}</span>)}
    </div>
  </div>;
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return <div className="metric"><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>;
}
