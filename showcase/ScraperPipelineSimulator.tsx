'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PipelineSvg } from './PipelineSvg';
import { SPS_STYLES } from './styles';
import {
  createInitialState,
  createInjectedThrottleEvents,
  createSimulationQueue,
  reducePipelineState,
} from './simulatorEngine';
import {
  ExportFormat,
  PACING_PRESETS,
  PacingProfileKey,
  PipelineEvent,
  PipelineStage,
  PipelineUiState,
  SOURCE_CATALOG,
  ScraperPipelineSimulatorProps,
  ScraperSourceKey,
} from './types';

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function stageClass(stage: PipelineStage): string {
  switch (stage) {
    case 'discovery':
      return 'sps-stage-discovery';
    case 'extraction':
      return 'sps-stage-extraction';
    case 'normalization':
      return 'sps-stage-normalization';
    case 'deduplication':
      return 'sps-stage-deduplication';
    case 'checkpoint':
      return 'sps-stage-checkpoint';
    case 'export':
      return 'sps-stage-export';
  }
}

export function ScraperPipelineSimulator({
  events,
  initialQuery = 'clinics in Cairo',
  initialSource = 'gmaps',
  initialExport = 'webhook',
  initialProfile = 'balanced',
  defaultTheme = 'system',
  hideThemeToggle = false,
  className = '',
}: ScraperPipelineSimulatorProps) {
  const isReplayMode = Boolean(events && events.length > 0);
  const [query, setQuery] = useState(initialQuery);
  const [source, setSource] = useState<ScraperSourceKey>(initialSource);
  const [exportFormat, setExportFormat] = useState<ExportFormat>(initialExport);
  const [profile, setProfile] = useState<PacingProfileKey>(initialProfile);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (defaultTheme === 'dark' || defaultTheme === 'light') return defaultTheme;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
    return 'dark';
  });
  const [logOpen, setLogOpen] = useState(true);
  const [state, setState] = useState<PipelineUiState>(() => createInitialState(initialSource));
  const [isPaused, setIsPaused] = useState(false);

  const queueRef = useRef<PipelineEvent[]>([]);
  const cursorRef = useRef(0);
  const packetSeqRef = useRef(1);
  const throttleAttemptRef = useRef(1);
  const timerRef = useRef<number | null>(null);
  const countdownRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  const runNextStep = useCallback(() => {
    const queue = queueRef.current;
    if (cursorRef.current >= queue.length) return;
    const nextEvent = queue[cursorRef.current];
    cursorRef.current += 1;
    packetSeqRef.current += 1;
    const seq = packetSeqRef.current;

    setState((prev) => reducePipelineState(prev, nextEvent, seq, exportFormat, query));

    const delayMs = nextEvent.event_type === 'throttle_backoff'
      ? Math.min(2600, Math.max(1200, Number(nextEvent.payload.delay_s ?? 2.0) * 650))
      : PACING_PRESETS[profile].stepIntervalMs;

    if (cursorRef.current < queue.length) {
      timerRef.current = window.setTimeout(() => runNextStep(), delayMs);
    }
  }, [exportFormat, profile, query]);

  // Live backoff countdown bar tick
  useEffect(() => {
    if (!state.backoff.active || isPaused) {
      if (countdownRef.current !== null) {
        window.clearInterval(countdownRef.current);
        countdownRef.current = null;
      }
      return;
    }
    countdownRef.current = window.setInterval(() => {
      setState((prev) => {
        if (!prev.backoff.active) return prev;
        const nextRem = Math.max(0, Number((prev.backoff.remainingS - 0.1).toFixed(1)));
        return {
          ...prev,
          backoff: { ...prev.backoff, remainingS: nextRem },
        };
      });
    }, 100);
    return () => {
      if (countdownRef.current !== null) {
        window.clearInterval(countdownRef.current);
        countdownRef.current = null;
      }
    };
  }, [state.backoff.active, isPaused]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const startSimulation = useCallback(() => {
    clearTimers();
    setIsPaused(false);
    throttleAttemptRef.current = 1;
    const nextQueue = isReplayMode && events
      ? events
      : createSimulationQueue(source, query, exportFormat, profile);
    queueRef.current = nextQueue;
    cursorRef.current = 0;
    const fresh = createInitialState(source);
    fresh.metrics.targetsTotal = isReplayMode
      ? Math.max(1, nextQueue.filter((e) => e.event_type === 'worker_dispatched').length || 1)
      : nextQueue.filter((e) => e.event_type === 'worker_dispatched').length;
    setState(fresh);
    timerRef.current = window.setTimeout(() => runNextStep(), 60);
  }, [clearTimers, events, exportFormat, isReplayMode, profile, query, runNextStep, source]);

  const togglePause = useCallback(() => {
    if (state.status === 'idle' || state.status === 'completed' || state.status === 'failed') return;
    setIsPaused((prevPaused) => {
      const nextPaused = !prevPaused;
      if (nextPaused) {
        clearTimers();
        setState((s) => ({ ...s, status: 'paused' }));
      } else {
        setState((s) => ({ ...s, status: s.backoff.active ? 'throttled' : 'running' }));
        timerRef.current = window.setTimeout(() => runNextStep(), 240);
      }
      return nextPaused;
    });
  }, [clearTimers, runNextStep, state.status]);

  const injectThrottle = useCallback(() => {
    const attempt = throttleAttemptRef.current;
    throttleAttemptRef.current += 1;
    const injected = createInjectedThrottleEvents(state.runId, source, profile, attempt);
    if (state.status === 'idle' || state.status === 'completed') {
      packetSeqRef.current += 1;
      setState((prev) => reducePipelineState(prev, injected[0], packetSeqRef.current, exportFormat, query));
      return;
    }
    queueRef.current.splice(cursorRef.current, 0, ...injected);
    if (!isPaused) {
      clearTimers();
      runNextStep();
    }
  }, [clearTimers, exportFormat, isPaused, profile, query, runNextStep, source, state.runId, state.status]);

  const resetSimulation = useCallback(() => {
    clearTimers();
    queueRef.current = [];
    cursorRef.current = 0;
    throttleAttemptRef.current = 1;
    setIsPaused(false);
    setState(createInitialState(source));
  }, [clearTimers, source]);

  const isRunning = state.status === 'running' || state.status === 'throttled' || state.status === 'paused';
  const statusLabel = useMemo(() => {
    if (state.status === 'throttled') return 'Throttled (429)';
    if (state.status === 'paused') return 'Paused';
    if (state.status === 'running') return isReplayMode ? 'Replaying' : 'Running';
    if (state.status === 'completed') return 'Completed';
    if (state.status === 'failed') return 'Failed';
    return isReplayMode ? 'Replay Ready' : 'Idle';
  }, [isReplayMode, state.status]);

  const handleSourceChange = (next: ScraperSourceKey) => {
    setSource(next);
    const meta = SOURCE_CATALOG.find((s) => s.key === next);
    if (meta && !isRunning) {
      setQuery(meta.defaultQuery);
      setState(createInitialState(next));
    }
  };

  return (
    <section
      className={`sps-root ${className}`.trim()}
      data-theme={theme}
      aria-label="Interactive Scraper Pipeline Simulator"
    >
      <style>{SPS_STYLES}</style>

      {/* Header Toolbar */}
      <header className="sps-header">
        <div className="sps-title-group">
          <div className="sps-brand-row">
            <h2 className="sps-title">Lead &amp; Market Intelligence Pipeline</h2>
            <span className={`sps-status-pill sps-status-${state.status}`} aria-live="polite">
              <span className="sps-status-dot" />
              {statusLabel}
            </span>
            {isReplayMode && (
              <span className="sps-replay-badge" dir="ltr">JSONL Replay ({events?.length})</span>
            )}
          </div>
          <p className="sps-subtitle">
            Live visualization of <span dir="ltr">BaseScraper</span> discovery, parallel workers, HTTP 429 exponential backoff, multi-key dedup, checkpointing, and export.
          </p>
        </div>
        {!hideThemeToggle && (
          <button
            type="button"
            className="sps-icon-btn"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
              </svg>
            )}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        )}
      </header>

      {/* Controls Bar */}
      <div className="sps-controls">
        <label className="sps-field sps-field-query">
          <span className="sps-label">Search Query</span>
          <input
            type="text"
            className="sps-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. clinics in Cairo"
            disabled={isReplayMode}
          />
        </label>

        <label className="sps-field">
          <span className="sps-label">Source Plugin</span>
          <select
            className="sps-select"
            value={source}
            onChange={(e) => handleSourceChange(e.target.value as ScraperSourceKey)}
            disabled={isReplayMode}
          >
            {SOURCE_CATALOG.map((item) => (
              <option key={item.key} value={item.key}>{item.label}</option>
            ))}
          </select>
        </label>

        <label className="sps-field">
          <span className="sps-label">Export Sink</span>
          <select
            className="sps-select"
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
          >
            <option value="json">JSON</option>
            <option value="csv">CSV (UTF-8 BOM)</option>
            <option value="webhook">Webhook (HMAC)</option>
          </select>
        </label>

        <div className="sps-field">
          <span className="sps-label">Pacing Profile</span>
          <div className="sps-segmented" role="group" aria-label="Pacing profile">
            {(['safe', 'balanced', 'fast'] as PacingProfileKey[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`sps-seg-btn ${profile === key ? 'is-active' : ''}`}
                onClick={() => setProfile(key)}
                aria-pressed={profile === key}
              >
                {PACING_PRESETS[key].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="sps-actions">
        <button type="button" className="sps-btn sps-btn-primary" onClick={startSimulation}>
          {isRunning ? 'Restart Run' : isReplayMode ? 'Play Replay' : 'Start Simulation'}
        </button>
        <button
          type="button"
          className="sps-btn"
          onClick={togglePause}
          disabled={!isRunning}
        >
          {isPaused ? 'Resume' : 'Pause'}
        </button>
        <button type="button" className="sps-btn sps-btn-warning" onClick={injectThrottle}>
          Inject 429 Throttle
        </button>
        <button type="button" className="sps-btn sps-btn-ghost" onClick={resetSimulation}>
          Reset
        </button>
      </div>

      {/* KPI Metrics Strip */}
      <div className="sps-kpi-grid" aria-label="Pipeline metrics">
        <div className="sps-kpi">
          <span className="sps-kpi-label">Targets Processed</span>
          <span className="sps-kpi-val" dir="ltr">{state.metrics.targetsProcessed} / {state.metrics.targetsTotal}</span>
        </div>
        <div className="sps-kpi">
          <span className="sps-kpi-label">Records Seen</span>
          <span className="sps-kpi-val" dir="ltr">{state.metrics.recordsSeen}</span>
        </div>
        <div className="sps-kpi">
          <span className="sps-kpi-label">Unique Leads</span>
          <span className="sps-kpi-val sps-text-success" dir="ltr">{state.metrics.recordsUnique}</span>
        </div>
        <div className="sps-kpi">
          <span className="sps-kpi-label">Duplicates Dropped</span>
          <span className="sps-kpi-val sps-text-danger" dir="ltr">{state.metrics.duplicatesDropped}</span>
        </div>
        <div className="sps-kpi sps-kpi-wide">
          <span className="sps-kpi-label">Retries / Throttles</span>
          <span className="sps-kpi-val sps-text-warning" dir="ltr">{state.metrics.retries} / {state.metrics.throttles}</span>
        </div>
      </div>

      {/* Animated SVG Pipeline */}
      <PipelineSvg state={state} query={query} source={source} exportFormat={exportFormat} />

      {/* Live Structured Leads Table (Desktop) + Grouped List (Mobile) */}
      <div className="sps-panel">
        <div className="sps-panel-head">
          <h3 className="sps-panel-title">Accepted Unique Leads</h3>
          <span className="sps-count-chip" dir="ltr">{state.leads.length} unique</span>
        </div>

        {state.leads.length === 0 ? (
          <div className="sps-empty">
            <p className="sps-empty-title">No leads ingested yet</p>
            <p className="sps-empty-sub">Press <strong>Start Simulation</strong> to stream normalized records, watch 429 backoff recovery, and inspect dropped duplicates.</p>
          </div>
        ) : (
          <>
            <div className="sps-table-wrap">
              <table className="sps-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Source</th>
                    <th>Category</th>
                    <th>Phone</th>
                    <th>City</th>
                    <th>Rating / Budget</th>
                    <th>Dedup Status</th>
                  </tr>
                </thead>
                <tbody>
                  {state.leads.map((row) => (
                    <tr key={row.rowKey} className={row.isNew ? 'sps-row-enter' : ''}>
                      <td className="sps-cell-title">{row.title}</td>
                      <td><span className="sps-code-pill" dir="ltr">{row.source}</span></td>
                      <td>{row.category || '—'}</td>
                      <td><span dir="ltr" className="sps-mono">{row.phone || '—'}</span></td>
                      <td>{row.city || '—'}</td>
                      <td className="sps-mono" dir="ltr">
                        {row.rating !== null ? `★ ${row.rating.toFixed(1)} (${row.reviews_count ?? 0})` : row.budget || '—'}
                      </td>
                      <td><span className="sps-badge-unique">Unique</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="sps-grouped-list" aria-label="Accepted unique leads list">
              {state.leads.map((row) => (
                <li key={`m-${row.rowKey}`} className={`sps-list-row ${row.isNew ? 'sps-row-enter' : ''}`}>
                  <div className="sps-list-top">
                    <span className="sps-list-title">{row.title}</span>
                    <span className="sps-badge-unique">Unique</span>
                  </div>
                  <div className="sps-list-meta">
                    <span className="sps-code-pill" dir="ltr">{row.source}</span>
                    <span>{row.category || '—'}</span>
                    <span>{row.city || '—'}</span>
                  </div>
                  <div className="sps-list-meta sps-mono" dir="ltr">
                    <span>{row.phone || 'No phone'}</span>
                    <span>{row.rating !== null ? `★ ${row.rating.toFixed(1)}` : row.budget || '—'}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {/* Collapsible Telemetry Event Log */}
      <div className="sps-panel">
        <button
          type="button"
          className="sps-log-toggle"
          onClick={() => setLogOpen((o) => !o)}
          aria-expanded={logOpen}
        >
          <span className="sps-panel-title">Telemetry Event Log</span>
          <span className="sps-log-meta">
            <span className="sps-count-chip" dir="ltr">{state.eventLog.length} events</span>
            <span aria-hidden="true">{logOpen ? '▲' : '▼'}</span>
          </span>
        </button>
        {logOpen && (
          <div className="sps-log-body" role="log" aria-live="polite">
            {state.eventLog.length === 0 ? (
              <p className="sps-log-empty">Events from <span dir="ltr">core/events.py</span> will appear here during simulation or JSONL replay.</p>
            ) : (
              state.eventLog.map((ev, idx) => (
                <div key={`${ev.timestamp}-${idx}`} className="sps-log-row">
                  <span className="sps-log-ts sps-mono" dir="ltr">{formatTime(ev.timestamp)}</span>
                  <span className={`sps-stage-pill ${stageClass(ev.stage)}`} dir="ltr">{ev.stage}</span>
                  <span className="sps-log-worker sps-mono" dir="ltr">{ev.worker_id}</span>
                  <span className="sps-log-msg">{ev.message}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default ScraperPipelineSimulator;
