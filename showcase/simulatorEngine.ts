/**
 * Deterministic client-side simulation & JSONL replay engine for
 * `ScraperPipelineSimulator`. Zero external network calls.
 */

import { buildPrimaryDedupKey, buildSourceFixtures, makeLead } from './fixtures';
import {
  AcceptedLeadRow,
  ExportFormat,
  LeadRecord,
  PACING_PRESETS,
  PacingProfileKey,
  PipelineEvent,
  PipelineUiState,
  RunSummary,
  ScraperSourceKey,
  WorkerSlotState,
} from './types';

export { buildPrimaryDedupKey, normalizePhone } from './fixtures';

const MAX_EVENT_LOG = 80;

const WORKER_IDS: Array<'worker-1' | 'worker-2' | 'worker-3'> = [
  'worker-1',
  'worker-2',
  'worker-3',
];

function nowIso(): string {
  return new Date().toISOString();
}

function makeRunId(source: string): string {
  const stamp = Math.floor(Date.now() / 1000).toString(36).slice(-4);
  return `${source}_${stamp}01`;
}

export function createInitialState(source: ScraperSourceKey): PipelineUiState {
  return {
    runId: `${source}_ready`,
    status: 'idle',
    activeStage: null,
    workers: [
      { id: 'worker-1', status: 'idle', taskLabel: 'standby' },
      { id: 'worker-2', status: 'idle', taskLabel: 'standby' },
      { id: 'worker-3', status: 'idle', taskLabel: 'standby' },
    ],
    backoff: {
      active: false,
      reason: '',
      attempt: 0,
      totalS: 0,
      remainingS: 0,
      workerId: 'worker-1',
      mode: 'throttle',
    },
    lastDupKey: null,
    lastDupTitle: null,
    checkpointPulse: 0,
    exportPulse: 0,
    discoveryPulse: 0,
    packet: null,
    metrics: {
      targetsTotal: 6,
      targetsProcessed: 0,
      recordsSeen: 0,
      recordsUnique: 0,
      duplicatesDropped: 0,
      retries: 0,
      throttles: 0,
      errors: 0,
      checkpoints: 0,
      exportedCount: 0,
    },
    leads: [],
    eventLog: [],
    summary: null,
  };
}

export function createSimulationQueue(
  source: ScraperSourceKey,
  query: string,
  exportFormat: ExportFormat,
  profileKey: PacingProfileKey,
): PipelineEvent[] {
  const runId = makeRunId(source);
  const profile = PACING_PRESETS[profileKey];
  const fixtures = buildSourceFixtures(source, query);
  const events: PipelineEvent[] = [];
  let uniqueSoFar = 0;

  events.push({
    event_type: 'job_started',
    run_id: runId,
    source,
    stage: 'discovery',
    worker_id: 'worker-1',
    message: `Starting ${source} (query='${query || 'default'}', profile=${profileKey})`,
    payload: { query: query || 'default', dry_run: true, resumed: false, targets_total: fixtures.length },
    timestamp: nowIso(),
  });

  fixtures.forEach((item, idx) => {
    const workerId = WORKER_IDS[idx % WORKER_IDS.length];
    events.push({
      event_type: 'worker_dispatched',
      run_id: runId,
      source,
      stage: 'extraction',
      worker_id: workerId,
      message: `Target ${source}:block-${idx + 1}`,
      payload: { target_id: `${source}:block-${idx + 1}`, index: idx + 1 },
      timestamp: nowIso(),
    });

    if (idx === 1) {
      const delayS = Number((profile.backoffBaseS * 1.2).toFixed(2));
      events.push({
        event_type: 'throttle_backoff',
        run_id: runId,
        source,
        stage: 'extraction',
        worker_id: workerId,
        message: `http_429 — backoff ${delayS.toFixed(2)}s (attempt 1)`,
        payload: { reason: 'http_429', attempt: 1, delay_s: delayS },
        timestamp: nowIso(),
      });
      events.push({
        event_type: 'retry_scheduled',
        run_id: runId,
        source,
        stage: 'extraction',
        worker_id: workerId,
        message: `Retrying ${source}:block-${idx + 1} with rotated UA`,
        payload: { attempt: 2, ua_rotated: true },
        timestamp: nowIso(),
      });
    }

    if (item.duplicateKey) {
      events.push({
        event_type: 'record_deduplicated',
        run_id: runId,
        source,
        stage: 'deduplication',
        worker_id: workerId,
        message: `Duplicate dropped (${item.duplicateKey})`,
        payload: { dup_key: item.duplicateKey, title: item.lead.title },
        timestamp: nowIso(),
      });
    } else {
      uniqueSoFar += 1;
      events.push({
        event_type: 'record_extracted',
        run_id: runId,
        source,
        stage: 'normalization',
        worker_id: workerId,
        message: item.lead.title,
        payload: item.lead as unknown as Record<string, unknown>,
        timestamp: nowIso(),
      });
    }

    if (uniqueSoFar > 0 && uniqueSoFar % 2 === 0 && idx < fixtures.length - 1) {
      events.push({
        event_type: 'checkpoint_saved',
        run_id: runId,
        source,
        stage: 'checkpoint',
        worker_id: 'worker-1',
        message: `Atomic tmp+replace saved ${uniqueSoFar} leads`,
        payload: { count: uniqueSoFar, path: `checkpoints/${runId}.json` },
        timestamp: nowIso(),
      });
    }
  });

  events.push({
    event_type: 'checkpoint_saved',
    run_id: runId,
    source,
    stage: 'checkpoint',
    worker_id: 'worker-1',
    message: `Final checkpoint synced (${uniqueSoFar} unique leads)`,
    payload: { count: uniqueSoFar, path: `checkpoints/${runId}.json` },
    timestamp: nowIso(),
  });

  events.push({
    event_type: 'export_completed',
    run_id: runId,
    source,
    stage: 'export',
    worker_id: 'worker-1',
    message: `Exported ${uniqueSoFar} leads to ${exportFormat.toUpperCase()}`,
    payload: { format: exportFormat, count: uniqueSoFar },
    timestamp: nowIso(),
  });

  events.push({
    event_type: 'job_finished',
    run_id: runId,
    source,
    stage: 'export',
    worker_id: 'worker-1',
    message: `Completed run ${runId} (${uniqueSoFar} unique)`,
    payload: {
      status: 'completed',
      records_unique: uniqueSoFar,
      export_format: exportFormat,
      checkpoint_path: `checkpoints/${runId}.json`,
    },
    timestamp: nowIso(),
  });

  return events;
}

export function createInjectedThrottleEvents(
  runId: string,
  source: string,
  profileKey: PacingProfileKey,
  attempt: number,
): PipelineEvent[] {
  const profile = PACING_PRESETS[profileKey];
  const rawDelay = Math.min(profile.backoffMaxS, profile.backoffBaseS * Math.pow(2, attempt - 1));
  const delayS = Number(Math.min(rawDelay, 4.5).toFixed(2));
  const workerId = WORKER_IDS[attempt % WORKER_IDS.length];
  return [
    {
      event_type: 'throttle_backoff',
      run_id: runId,
      source,
      stage: 'extraction',
      worker_id: workerId,
      message: `Injected http_429 — backoff ${delayS.toFixed(2)}s (attempt ${attempt})`,
      payload: { reason: 'http_429_injected', attempt, delay_s: delayS, injected: true },
      timestamp: nowIso(),
    },
    {
      event_type: 'retry_scheduled',
      run_id: runId,
      source,
      stage: 'extraction',
      worker_id: workerId,
      message: `Rotating User-Agent & resuming ${workerId}`,
      payload: { attempt: attempt + 1, ua_rotated: true },
      timestamp: nowIso(),
    },
  ];
}

function workerIdxFromId(workerId: string): 0 | 1 | 2 {
  if (workerId === 'worker-2') return 1;
  if (workerId === 'worker-3') return 2;
  return 0;
}

export function reducePipelineState(
  prev: PipelineUiState,
  event: PipelineEvent,
  packetSeq: number,
  exportFormat: ExportFormat,
  query: string,
): PipelineUiState {
  const wIdx = workerIdxFromId(event.worker_id);
  const workers = prev.workers.map((w) => ({ ...w })) as [
    WorkerSlotState,
    WorkerSlotState,
    WorkerSlotState,
  ];
  const metrics = { ...prev.metrics };
  let status: PipelineUiState['status'] = prev.status === 'paused' ? 'paused' : 'running';
  let backoff = { ...prev.backoff };
  let lastDupKey = prev.lastDupKey;
  let lastDupTitle = prev.lastDupTitle;
  let checkpointPulse = prev.checkpointPulse;
  let exportPulse = prev.exportPulse;
  let discoveryPulse = prev.discoveryPulse;
  let leads: AcceptedLeadRow[] = prev.leads.map((l) => ({ ...l, isNew: false }));
  let packet: PipelineUiState['packet'] = prev.packet;
  let summary: RunSummary | null = prev.summary;

  switch (event.event_type) {
    case 'job_started': {
      discoveryPulse += 1;
      const total = Number(event.payload.targets_total);
      if (Number.isFinite(total) && total > 0) metrics.targetsTotal = total;
      packet = { id: packetSeq, fromStage: 'query', toStage: 'workers', tone: 'accent', workerIndex: 0 };
      break;
    }
    case 'worker_dispatched': {
      workers[wIdx] = {
        ...workers[wIdx],
        status: 'fetching',
        taskLabel: String(event.payload.target_id ?? 'fetching'),
        lastEventType: event.event_type,
      };
      metrics.targetsProcessed = Math.min(metrics.targetsTotal || metrics.targetsProcessed + 1, metrics.targetsProcessed + 1);
      packet = { id: packetSeq, fromStage: 'query', toStage: 'workers', tone: 'accent', workerIndex: wIdx };
      break;
    }
    case 'throttle_backoff': {
      const delayS = Number(event.payload.delay_s ?? 2.4);
      const attempt = Number(event.payload.attempt ?? 1);
      workers[wIdx] = {
        ...workers[wIdx],
        status: 'throttled',
        taskLabel: `429 (${delayS.toFixed(1)}s)`,
        lastEventType: event.event_type,
      };
      metrics.throttles += 1;
      if (status !== 'paused') status = 'throttled';
      backoff = {
        active: true,
        reason: String(event.payload.reason ?? 'http_429'),
        attempt,
        totalS: delayS,
        remainingS: delayS,
        workerId: event.worker_id,
        mode: 'throttle',
      };
      packet = { id: packetSeq, fromStage: 'workers', toStage: 'gate', tone: 'warning', workerIndex: wIdx, label: '429' };
      break;
    }
    case 'retry_scheduled': {
      workers[wIdx] = {
        ...workers[wIdx],
        status: 'retrying',
        taskLabel: 'UA rotated',
        lastEventType: event.event_type,
      };
      metrics.retries += 1;
      backoff = { ...backoff, active: false, remainingS: 0, mode: 'retry' };
      if (status === 'throttled') status = 'running';
      packet = { id: packetSeq, fromStage: 'workers', toStage: 'gate', tone: 'danger', workerIndex: wIdx, label: 'RETRY' };
      break;
    }
    case 'record_extracted': {
      metrics.recordsSeen += 1;
      metrics.recordsUnique += 1;
      workers[wIdx] = { ...workers[wIdx], status: 'fetching', taskLabel: '200 OK', lastEventType: event.event_type };
      backoff = { ...backoff, active: false, remainingS: 0 };
      const p = event.payload;
      const lead = makeLead((event.source as ScraperSourceKey) || 'gmaps', {
        record_type: (p.record_type as LeadRecord['record_type']) ?? undefined,
        title: String(p.title ?? event.message ?? 'Untitled lead'),
        category: String(p.category ?? '—'),
        phone: String(p.phone ?? ''),
        email: String(p.email ?? ''),
        website: String(p.website ?? ''),
        url: String(p.url ?? ''),
        place_id: String(p.place_id ?? ''),
        source_record_id: String(p.source_record_id ?? ''),
        address: String(p.address ?? ''),
        city: String(p.city ?? ''),
        region: String(p.region ?? ''),
        country: String(p.country ?? ''),
        lat: typeof p.lat === 'number' ? p.lat : null,
        lon: typeof p.lon === 'number' ? p.lon : null,
        rating: typeof p.rating === 'number' ? p.rating : null,
        reviews_count: typeof p.reviews_count === 'number' ? p.reviews_count : null,
        budget: String(p.budget ?? ''),
        skills: Array.isArray(p.skills) ? p.skills.map(String) : [],
      });
      const dedupKey = buildPrimaryDedupKey(lead);
      leads = [
        { ...lead, rowKey: `${dedupKey}-${packetSeq}`, dedupKey, isNew: true },
        ...leads,
      ];
      packet = { id: packetSeq, fromStage: 'gate', toStage: 'dedup', tone: 'success', workerIndex: wIdx };
      break;
    }
    case 'record_deduplicated': {
      metrics.recordsSeen += 1;
      metrics.duplicatesDropped += 1;
      lastDupKey = String(event.payload.dup_key ?? 'dup:unknown');
      lastDupTitle = String(event.payload.title ?? event.message);
      packet = { id: packetSeq, fromStage: 'gate', toStage: 'dedup', tone: 'danger', workerIndex: wIdx, label: 'DUP' };
      break;
    }
    case 'checkpoint_saved': {
      checkpointPulse += 1;
      metrics.checkpoints += 1;
      packet = { id: packetSeq, fromStage: 'dedup', toStage: 'sink', tone: 'checkpoint', label: 'CKPT' };
      break;
    }
    case 'export_completed': {
      exportPulse += 1;
      metrics.exportedCount = Number(event.payload.count ?? metrics.recordsUnique);
      packet = { id: packetSeq, fromStage: 'dedup', toStage: 'sink', tone: 'success', label: exportFormat.toUpperCase() };
      break;
    }
    case 'error': {
      metrics.errors += 1;
      workers[wIdx] = { ...workers[wIdx], status: 'retrying', taskLabel: 'error', lastEventType: event.event_type };
      packet = { id: packetSeq, fromStage: 'workers', toStage: 'gate', tone: 'danger', workerIndex: wIdx, label: 'ERR' };
      break;
    }
    case 'job_finished': {
      status = event.payload.status === 'failed' ? 'failed' : 'completed';
      workers.forEach((w) => {
        w.status = 'done';
        w.taskLabel = 'idle';
      });
      backoff = { ...backoff, active: false, remainingS: 0 };
      summary = {
        run_id: event.run_id,
        source: event.source,
        query,
        status: status === 'failed' ? 'failed' : 'completed',
        started_at: prev.eventLog[prev.eventLog.length - 1]?.timestamp ?? event.timestamp,
        finished_at: event.timestamp,
        targets_total: metrics.targetsTotal,
        targets_processed: metrics.targetsProcessed,
        records_seen: metrics.recordsSeen,
        records_unique: metrics.recordsUnique,
        duplicates_dropped: metrics.duplicatesDropped,
        retries: metrics.retries,
        throttles: metrics.throttles,
        errors: metrics.errors,
        export_format: exportFormat,
        export_target: exportFormat === 'webhook' ? 'https://crm.example.com/ingest' : `data/${event.run_id}.${exportFormat}`,
        resumed_from_checkpoint: false,
        checkpoint_path: String(event.payload.checkpoint_path ?? `checkpoints/${event.run_id}.json`),
      };
      break;
    }
  }

  return {
    ...prev,
    runId: event.run_id || prev.runId,
    status,
    activeStage: event.stage,
    workers,
    backoff,
    lastDupKey,
    lastDupTitle,
    checkpointPulse,
    exportPulse,
    discoveryPulse,
    packet,
    metrics,
    leads,
    eventLog: [event, ...prev.eventLog].slice(0, MAX_EVENT_LOG),
    summary,
  };
}
