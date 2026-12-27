import React from 'react';
import { ExportFormat, PipelineUiState, WorkerSlotState } from './types';

interface PipelineSvgProps {
  state: PipelineUiState;
  query: string;
  source: string;
  exportFormat: ExportFormat;
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function workerToneColor(status: WorkerSlotState['status']): string {
  switch (status) {
    case 'fetching':
      return 'var(--sps-accent)';
    case 'throttled':
      return 'var(--sps-warning)';
    case 'retrying':
      return 'var(--sps-danger)';
    case 'done':
      return 'var(--sps-success)';
    default:
      return 'var(--sps-text-muted)';
  }
}

function workerBadgeText(status: WorkerSlotState['status']): string {
  switch (status) {
    case 'fetching':
      return 'FETCH';
    case 'throttled':
      return '429';
    case 'retrying':
      return 'RETRY';
    case 'done':
      return 'DONE';
    default:
      return 'IDLE';
  }
}

function packetColor(tone: NonNullable<PipelineUiState['packet']>['tone']): string {
  switch (tone) {
    case 'warning':
      return 'var(--sps-warning)';
    case 'danger':
      return 'var(--sps-danger)';
    case 'success':
      return 'var(--sps-success)';
    case 'checkpoint':
      return 'var(--sps-checkpoint)';
    default:
      return 'var(--sps-accent)';
  }
}

export function PipelineSvg({ state, query, source, exportFormat }: PipelineSvgProps) {
  const { workers, backoff, lastDupKey, metrics, activeStage, packet } = state;
  const gateHot = backoff.active || activeStage === 'extraction' && backoff.mode === 'throttle' && state.status === 'throttled';
  const gateStroke = backoff.active
    ? 'var(--sps-warning)'
    : packet?.toStage === 'gate' && packet.tone === 'danger'
      ? 'var(--sps-danger)'
      : 'var(--sps-border)';
  const ratio = backoff.totalS > 0 ? Math.max(0, Math.min(1, backoff.remainingS / backoff.totalS)) : 0;
  const dedupHot = packet?.toStage === 'dedup' && packet.tone === 'danger';
  const ckptHot = activeStage === 'checkpoint';
  const exportHot = activeStage === 'export' && state.metrics.exportedCount > 0;

  const workerYs = [52, 136, 220];

  return (
    <div className="sps-diagram-wrap" role="img" aria-label="Animated scraper pipeline diagram showing query discovery, three parallel workers, anti-block backoff gate, deduplication filter, and checkpoint/export sink">
      {/* Desktop Horizontal Pipeline (>=768px) */}
      <svg className="sps-svg-desktop" viewBox="0 0 960 272" width="960" height="272" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="sps-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M1 1 L7 4 L1 7" fill="none" stroke="var(--sps-border-strong)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </marker>
        </defs>

        {/* Connectors: Discovery -> 3 Workers */}
        {workerYs.map((y, idx) => (
          <path
            key={`c-in-${idx}`}
            d={`M156 136 C192 136, 192 ${y}, 224 ${y}`}
            fill="none"
            stroke={workers[idx].status === 'fetching' ? 'var(--sps-accent)' : 'var(--sps-border-strong)'}
            strokeWidth={workers[idx].status === 'fetching' ? 2 : 1.5}
            strokeDasharray="5 5"
            className="sps-flow-line"
            markerEnd="url(#sps-arrow)"
          />
        ))}

        {/* Connectors: 3 Workers -> Backoff Gate */}
        {workerYs.map((y, idx) => (
          <path
            key={`c-out-${idx}`}
            d={`M376 ${y} C404 ${y}, 404 136, 430 136`}
            fill="none"
            stroke={workers[idx].status === 'throttled' ? 'var(--sps-warning)' : workers[idx].status === 'retrying' ? 'var(--sps-danger)' : 'var(--sps-border-strong)'}
            strokeWidth={workers[idx].status === 'throttled' || workers[idx].status === 'retrying' ? 2 : 1.5}
            strokeDasharray="5 5"
            className="sps-flow-line"
            markerEnd="url(#sps-arrow)"
          />
        ))}

        {/* Gate -> Dedup -> Sink */}
        <line x1="588" y1="136" x2="628" y2="136" stroke={dedupHot ? 'var(--sps-danger)' : 'var(--sps-border-strong)'} strokeWidth="1.8" strokeDasharray="5 5" className="sps-flow-line" markerEnd="url(#sps-arrow)" />
        <line x1="776" y1="136" x2="808" y2="136" stroke={exportHot ? 'var(--sps-success)' : ckptHot ? 'var(--sps-checkpoint)' : 'var(--sps-border-strong)'} strokeWidth="1.8" strokeDasharray="5 5" className="sps-flow-line" markerEnd="url(#sps-arrow)" />

        {/* Stage 1: Discovery / Query Input */}
        <g>
          <rect
            x="16" y="84" width="140" height="104" rx="14"
            fill="var(--sps-surface)"
            stroke={activeStage === 'discovery' ? 'var(--sps-accent)' : 'var(--sps-border)'}
            strokeWidth={activeStage === 'discovery' ? 2 : 1.4}
          />
          <rect x="28" y="96" width="58" height="20" rx="6" fill="var(--sps-accent-soft)" />
          <text x="57" y="110" textAnchor="middle" fill="var(--sps-accent)" fontSize="10.5" fontWeight="700" fontFamily="var(--sps-font-mono)">QUERY</text>
          <text x="28" y="138" fill="var(--sps-text)" fontSize="12.5" fontWeight="700" fontFamily="var(--sps-font-sans)">{truncate(query || 'default', 16)}</text>
          <text x="28" y="158" fill="var(--sps-text-muted)" fontSize="11" fontFamily="var(--sps-font-mono)">{truncate(source, 16)}</text>
          <text x="28" y="175" fill="var(--sps-text-muted)" fontSize="10.5" fontFamily="var(--sps-font-mono)">targets: {metrics.targetsTotal}</text>
        </g>

        {/* Stage 2: 3 Parallel Workers */}
        {workers.map((worker, idx) => {
          const y = workerYs[idx] - 32;
          const tone = workerToneColor(worker.status);
          return (
            <g key={worker.id}>
              <rect
                x="224" y={y} width="152" height="64" rx="12"
                fill="var(--sps-surface)"
                stroke={worker.status === 'idle' ? 'var(--sps-border)' : tone}
                strokeWidth={worker.status === 'idle' ? 1.3 : 1.9}
              />
              <circle
                cx="242" cy={y + 22} r="4.5"
                fill={tone}
                className={worker.status === 'fetching' || worker.status === 'throttled' ? 'sps-dot-pulse' : ''}
              />
              <text x="254" y={y + 26} fill="var(--sps-text)" fontSize="12" fontWeight="700" fontFamily="var(--sps-font-mono)">{worker.id}</text>
              <text x="364" y={y + 25} textAnchor="end" fill={tone} fontSize="10" fontWeight="700" fontFamily="var(--sps-font-mono)">{workerBadgeText(worker.status)}</text>
              <text x="238" y={y + 47} fill="var(--sps-text-muted)" fontSize="10.5" fontFamily="var(--sps-font-mono)">{truncate(worker.taskLabel, 19)}</text>
            </g>
          );
        })}

        {/* Stage 3: Anti-Block Throttle & Backoff Gate */}
        <g>
          <rect
            x="430" y="72" width="158" height="128" rx="14"
            fill={gateHot ? 'var(--sps-warning-soft)' : 'var(--sps-surface)'}
            stroke={gateStroke}
            strokeWidth={gateHot ? 2.2 : 1.4}
          />
          <rect x="442" y="84" width="90" height="20" rx="6" fill={gateHot ? 'var(--sps-warning-soft)' : 'var(--sps-surface-2)'} />
          <text x="487" y="98" textAnchor="middle" fill={gateHot ? 'var(--sps-warning)' : 'var(--sps-text-muted)'} fontSize="10" fontWeight="700" fontFamily="var(--sps-font-mono)">BACKOFF GATE</text>
          <text x="442" y="124" fill="var(--sps-text)" fontSize="12.5" fontWeight="700" fontFamily="var(--sps-font-sans)">
            {backoff.active ? `HTTP 429 (${backoff.workerId})` : 'Rate Limit + Jitter'}
          </text>
          <text x="442" y="143" fill={backoff.active ? 'var(--sps-warning)' : 'var(--sps-text-muted)'} fontSize="11" fontFamily="var(--sps-font-mono)">
            {backoff.active ? `retry in ${backoff.remainingS.toFixed(1)}s` : `throttles: ${metrics.throttles} · retries: ${metrics.retries}`}
          </text>
          {/* Progress Track */}
          <rect x="442" y="158" width="134" height="8" rx="4" fill="var(--sps-surface-2)" />
          <rect
            x="442" y="158" width="134" height="8" rx="4"
            fill={backoff.active ? 'var(--sps-warning)' : 'var(--sps-accent)'}
            style={{
              transformOrigin: '442px 162px',
              transform: `scaleX(${backoff.active ? ratio : metrics.retries > 0 ? 1 : 0.18})`,
              transition: 'transform 120ms linear',
            }}
          />
          <text x="442" y="185" fill="var(--sps-text-muted)" fontSize="10" fontFamily="var(--sps-font-mono)">UA rotation · Retry-After</text>
        </g>

        {/* Stage 4: Deduplication Filter */}
        <g>
          <rect
            x="628" y="72" width="148" height="128" rx="14"
            fill={dedupHot ? 'var(--sps-danger-soft)' : 'var(--sps-surface)'}
            stroke={dedupHot ? 'var(--sps-danger)' : 'var(--sps-border)'}
            strokeWidth={dedupHot ? 2.1 : 1.4}
          />
          <rect x="640" y="84" width="84" height="20" rx="6" fill={dedupHot ? 'var(--sps-danger-soft)' : 'var(--sps-surface-2)'} />
          <text x="682" y="98" textAnchor="middle" fill={dedupHot ? 'var(--sps-danger)' : 'var(--sps-text-muted)'} fontSize="10" fontWeight="700" fontFamily="var(--sps-font-mono)">DEDUP FILTER</text>
          <text x="640" y="124" fill="var(--sps-text)" fontSize="12.5" fontWeight="700" fontFamily="var(--sps-font-sans)">
            In: {metrics.recordsSeen} · Drop: {metrics.duplicatesDropped}
          </text>
          <text x="640" y="143" fill="var(--sps-text-muted)" fontSize="10.5" fontFamily="var(--sps-font-mono)">place_id · phone · url</text>
          <rect x="640" y="154" width="124" height="26" rx="7" fill="var(--sps-surface-2)" />
          <text x="648" y="171" fill={lastDupKey ? 'var(--sps-danger)' : 'var(--sps-text-muted)'} fontSize="9.8" fontFamily="var(--sps-font-mono)">
            {lastDupKey ? truncate(lastDupKey, 18) : 'no dup matched yet'}
          </text>
        </g>

        {/* Stage 5: Checkpoint & Export Sink */}
        <g>
          <rect
            x="808" y="56" width="136" height="72" rx="12"
            fill={ckptHot ? 'var(--sps-checkpoint-soft)' : 'var(--sps-surface)'}
            stroke={ckptHot ? 'var(--sps-checkpoint)' : 'var(--sps-border)'}
            strokeWidth={ckptHot ? 2.1 : 1.4}
          />
          <text x="820" y="79" fill="var(--sps-checkpoint)" fontSize="10.5" fontWeight="700" fontFamily="var(--sps-font-mono)">CHECKPOINT</text>
          <text x="820" y="99" fill="var(--sps-text)" fontSize="12" fontWeight="700" fontFamily="var(--sps-font-sans)">Atomic Sync</text>
          <text x="820" y="116" fill="var(--sps-text-muted)" fontSize="10.5" fontFamily="var(--sps-font-mono)">flushes: {metrics.checkpoints}</text>

          <rect
            x="808" y="144" width="136" height="72" rx="12"
            fill={exportHot ? 'var(--sps-success-soft)' : 'var(--sps-surface)'}
            stroke={exportHot ? 'var(--sps-success)' : 'var(--sps-border)'}
            strokeWidth={exportHot ? 2.1 : 1.4}
          />
          <text x="820" y="167" fill="var(--sps-success)" fontSize="10.5" fontWeight="700" fontFamily="var(--sps-font-mono)">EXPORT SINK</text>
          <text x="820" y="187" fill="var(--sps-text)" fontSize="12.5" fontWeight="700" fontFamily="var(--sps-font-mono)">{exportFormat.toUpperCase()}</text>
          <text x="820" y="204" fill="var(--sps-text-muted)" fontSize="10.5" fontFamily="var(--sps-font-mono)">sent: {metrics.exportedCount}</text>
        </g>

        {/* Animated Packet Dot */}
        {packet && (
          <g key={`pkt-${packet.id}`} className={`sps-packet sps-packet-${packet.fromStage}-to-${packet.toStage}`}>
            <circle cx="0" cy="0" r="6" fill={packetColor(packet.tone)} />
            <circle cx="0" cy="0" r="11" fill={packetColor(packet.tone)} opacity="0.22" />
          </g>
        )}
      </svg>

      {/* Mobile Vertical Pipeline (<768px) */}
      <svg className="sps-svg-mobile" viewBox="0 0 360 600" width="360" height="600" xmlns="http://www.w3.org/2000/svg">
        {/* Connectors */}
        <line x1="180" y1="84" x2="180" y2="112" stroke="var(--sps-border-strong)" strokeWidth="1.6" strokeDasharray="4 4" className="sps-flow-line" />
        <line x1="180" y1="224" x2="180" y2="252" stroke="var(--sps-border-strong)" strokeWidth="1.6" strokeDasharray="4 4" className="sps-flow-line" />
        <line x1="180" y1="348" x2="180" y2="376" stroke="var(--sps-border-strong)" strokeWidth="1.6" strokeDasharray="4 4" className="sps-flow-line" />
        <line x1="180" y1="472" x2="180" y2="498" stroke="var(--sps-border-strong)" strokeWidth="1.6" strokeDasharray="4 4" className="sps-flow-line" />

        {/* 1. Query */}
        <rect x="20" y="16" width="320" height="68" rx="12" fill="var(--sps-surface)" stroke={activeStage === 'discovery' ? 'var(--sps-accent)' : 'var(--sps-border)'} strokeWidth="1.6" />
        <text x="36" y="42" fill="var(--sps-accent)" fontSize="11" fontWeight="700" fontFamily="var(--sps-font-mono)">1. QUERY / DISCOVERY</text>
        <text x="36" y="65" fill="var(--sps-text)" fontSize="13.5" fontWeight="700" fontFamily="var(--sps-font-sans)">{truncate(query || 'default', 26)} ({source})</text>

        {/* 2. 3 Parallel Workers */}
        <rect x="20" y="112" width="320" height="112" rx="12" fill="var(--sps-surface)" stroke="var(--sps-border)" strokeWidth="1.4" />
        <text x="36" y="136" fill="var(--sps-text-muted)" fontSize="11" fontWeight="700" fontFamily="var(--sps-font-mono)">2. PARALLEL WORKERS</text>
        {workers.map((w, idx) => {
          const x = 32 + idx * 102;
          const tone = workerToneColor(w.status);
          return (
            <g key={`m-${w.id}`}>
              <rect x={x} y="150" width="92" height="58" rx="9" fill="var(--sps-surface-2)" stroke={w.status === 'idle' ? 'var(--sps-border)' : tone} strokeWidth="1.5" />
              <circle cx={x + 14} cy="168" r="4" fill={tone} />
              <text x={x + 24} y="172" fill="var(--sps-text)" fontSize="11.5" fontWeight="700" fontFamily="var(--sps-font-mono)">W{idx + 1}</text>
              <text x={x + 12} y="194" fill={tone} fontSize="10.5" fontWeight="700" fontFamily="var(--sps-font-mono)">{workerBadgeText(w.status)}</text>
            </g>
          );
        })}

        {/* 3. Backoff Gate */}
        <rect x="20" y="252" width="320" height="96" rx="12" fill={gateHot ? 'var(--sps-warning-soft)' : 'var(--sps-surface)'} stroke={gateStroke} strokeWidth="1.8" />
        <text x="36" y="278" fill={gateHot ? 'var(--sps-warning)' : 'var(--sps-text-muted)'} fontSize="11" fontWeight="700" fontFamily="var(--sps-font-mono)">3. ANTI-BLOCK BACKOFF GATE</text>
        <text x="36" y="302" fill="var(--sps-text)" fontSize="13" fontWeight="700" fontFamily="var(--sps-font-sans)">
          {backoff.active ? `429 Backoff: ${backoff.remainingS.toFixed(1)}s` : `Throttles: ${metrics.throttles} · Retries: ${metrics.retries}`}
        </text>
        <rect x="36" y="316" width="288" height="10" rx="5" fill="var(--sps-surface-2)" />
        <rect
          x="36" y="316" width="288" height="10" rx="5"
          fill={backoff.active ? 'var(--sps-warning)' : 'var(--sps-accent)'}
          style={{
            transformOrigin: '36px 321px',
            transform: `scaleX(${backoff.active ? ratio : 0.2})`,
            transition: 'transform 120ms linear',
          }}
        />

        {/* 4. Dedup Filter */}
        <rect x="20" y="376" width="320" height="96" rx="12" fill={dedupHot ? 'var(--sps-danger-soft)' : 'var(--sps-surface)'} stroke={dedupHot ? 'var(--sps-danger)' : 'var(--sps-border)'} strokeWidth="1.6" />
        <text x="36" y="402" fill={dedupHot ? 'var(--sps-danger)' : 'var(--sps-text-muted)'} fontSize="11" fontWeight="700" fontFamily="var(--sps-font-mono)">4. DEDUPLICATION FILTER</text>
        <text x="36" y="426" fill="var(--sps-text)" fontSize="13" fontWeight="700" fontFamily="var(--sps-font-sans)">Seen: {metrics.recordsSeen} · Dropped: {metrics.duplicatesDropped}</text>
        <text x="36" y="450" fill={lastDupKey ? 'var(--sps-danger)' : 'var(--sps-text-muted)'} fontSize="11.5" fontFamily="var(--sps-font-mono)">
          {lastDupKey ? truncate(lastDupKey, 33) : 'Waiting for records…'}
        </text>

        {/* 5. Checkpoint & Export Sink */}
        <rect x="20" y="498" width="154" height="84" rx="12" fill={ckptHot ? 'var(--sps-checkpoint-soft)' : 'var(--sps-surface)'} stroke={ckptHot ? 'var(--sps-checkpoint)' : 'var(--sps-border)'} strokeWidth="1.6" />
        <text x="34" y="524" fill="var(--sps-checkpoint)" fontSize="11" fontWeight="700" fontFamily="var(--sps-font-mono)">CHECKPOINT</text>
        <text x="34" y="550" fill="var(--sps-text)" fontSize="13.5" fontWeight="700" fontFamily="var(--sps-font-sans)">{metrics.checkpoints} Flushes</text>
        <text x="34" y="569" fill="var(--sps-text-muted)" fontSize="10.5" fontFamily="var(--sps-font-mono)">atomic replace</text>

        <rect x="186" y="498" width="154" height="84" rx="12" fill={exportHot ? 'var(--sps-success-soft)' : 'var(--sps-surface)'} stroke={exportHot ? 'var(--sps-success)' : 'var(--sps-border)'} strokeWidth="1.6" />
        <text x="200" y="524" fill="var(--sps-success)" fontSize="11" fontWeight="700" fontFamily="var(--sps-font-mono)">EXPORT SINK</text>
        <text x="200" y="550" fill="var(--sps-text)" fontSize="13.5" fontWeight="700" fontFamily="var(--sps-font-mono)">{exportFormat.toUpperCase()}</text>
        <text x="200" y="569" fill="var(--sps-text-muted)" fontSize="10.5" fontFamily="var(--sps-font-mono)">sent: {metrics.exportedCount}</text>
      </svg>
    </div>
  );
}
