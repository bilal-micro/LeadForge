/**
 * Exact TypeScript contracts mirroring `core/events.py`, `core/models.py`,
 * and `core/config.py` for the Lead & Market Intelligence Scraping Suite.
 */

export type RecordType = 'business' | 'job' | 'order' | 'customer' | 'product';

export type EventType =
  | 'job_started'
  | 'worker_dispatched'
  | 'throttle_backoff'
  | 'retry_scheduled'
  | 'record_extracted'
  | 'record_deduplicated'
  | 'checkpoint_saved'
  | 'export_completed'
  | 'job_finished'
  | 'error';

export type PipelineStage =
  | 'discovery'
  | 'extraction'
  | 'normalization'
  | 'deduplication'
  | 'checkpoint'
  | 'export';

export type ExportFormat = 'json' | 'jsonl' | 'csv' | 'webhook';

export type PacingProfileKey = 'safe' | 'balanced' | 'fast';

export type ScraperSourceKey =
  | 'gmaps'
  | 'freelancer'
  | 'mostaql'
  | 'truelancer'
  | 'workana'
  | 'thiqah_ksa'
  | 'opensooq'
  | 'dalylak'
  | 'syrtelephone'
  | 'woocommerce_admin';

export interface LeadRecord {
  source: string;
  record_type: RecordType;
  title: string;
  category: string;
  phone: string;
  email: string;
  website: string;
  url: string;
  place_id: string;
  source_record_id: string;
  address: string;
  city: string;
  region: string;
  country: string;
  lat: number | null;
  lon: number | null;
  rating: number | null;
  reviews_count: number | null;
  budget: string;
  skills: string[];
  scraped_at: string;
  raw_metadata: Record<string, unknown>;
}

export interface PipelineEvent {
  event_type: EventType;
  run_id: string;
  source: string;
  stage: PipelineStage;
  worker_id: string;
  message: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

export interface RunSummary {
  run_id: string;
  source: string;
  query: string;
  status: 'completed' | 'interrupted' | 'failed';
  started_at: string;
  finished_at: string;
  targets_total: number;
  targets_processed: number;
  records_seen: number;
  records_unique: number;
  duplicates_dropped: number;
  retries: number;
  throttles: number;
  errors: number;
  export_format: ExportFormat;
  export_target: string;
  resumed_from_checkpoint: boolean;
  checkpoint_path: string;
}

export interface PacingPreset {
  key: PacingProfileKey;
  label: string;
  minDelayS: number;
  maxDelayS: number;
  backoffBaseS: number;
  backoffMaxS: number;
  rateLimitRps: number;
  breakEveryTargets: number;
  breakDurationS: [number, number];
  stepIntervalMs: number;
}

export const PACING_PRESETS: Record<PacingProfileKey, PacingPreset> = {
  safe: {
    key: 'safe',
    label: 'Safe',
    minDelayS: 1.3,
    maxDelayS: 2.5,
    backoffBaseS: 2.0,
    backoffMaxS: 60.0,
    rateLimitRps: 0.4,
    breakEveryTargets: 8,
    breakDurationS: [35, 65],
    stepIntervalMs: 1150,
  },
  balanced: {
    key: 'balanced',
    label: 'Balanced',
    minDelayS: 0.9,
    maxDelayS: 1.7,
    backoffBaseS: 1.5,
    backoffMaxS: 45.0,
    rateLimitRps: 0.75,
    breakEveryTargets: 14,
    breakDurationS: [20, 40],
    stepIntervalMs: 760,
  },
  fast: {
    key: 'fast',
    label: 'Fast',
    minDelayS: 0.4,
    maxDelayS: 0.9,
    backoffBaseS: 1.0,
    backoffMaxS: 20.0,
    rateLimitRps: 1.5,
    breakEveryTargets: 22,
    breakDurationS: [10, 20],
    stepIntervalMs: 430,
  },
};

export interface SourceCatalogEntry {
  key: ScraperSourceKey;
  label: string;
  recordType: RecordType;
  defaultQuery: string;
  regionHint: string;
}

export const SOURCE_CATALOG: SourceCatalogEntry[] = [
  { key: 'gmaps', label: 'Google Maps (gmaps)', recordType: 'business', defaultQuery: 'clinics in Cairo', regionHint: 'EG' },
  { key: 'freelancer', label: 'Freelancer (freelancer)', recordType: 'job', defaultQuery: 'python automation', regionHint: 'Global' },
  { key: 'mostaql', label: 'Mostaql (mostaql)', recordType: 'job', defaultQuery: 'web scraping api', regionHint: 'MENA' },
  { key: 'truelancer', label: 'Truelancer (truelancer)', recordType: 'job', defaultQuery: 'data extraction', regionHint: 'Global' },
  { key: 'workana', label: 'Workana (workana)', recordType: 'job', defaultQuery: 'playwright scraper', regionHint: 'LATAM/Global' },
  { key: 'thiqah_ksa', label: 'Thiqah KSA (thiqah_ksa)', recordType: 'business', defaultQuery: 'vehicle inspection Riyadh', regionHint: 'SA' },
  { key: 'opensooq', label: 'OpenSooq (opensooq)', recordType: 'business', defaultQuery: 'automotive centers Jeddah', regionHint: 'SA' },
  { key: 'dalylak', label: 'Dalylak (dalylak)', recordType: 'business', defaultQuery: 'car agencies Damascus', regionHint: 'SY' },
  { key: 'syrtelephone', label: 'SyrTelephone (syrtelephone)', recordType: 'business', defaultQuery: 'repair stores Aleppo', regionHint: 'SY' },
  { key: 'woocommerce_admin', label: 'WooCommerce Admin (woocommerce_admin)', recordType: 'order', defaultQuery: 'completed orders last 7d', regionHint: 'Store' },
];

export type WorkerStatus = 'idle' | 'fetching' | 'throttled' | 'retrying' | 'done';

export interface WorkerSlotState {
  id: 'worker-1' | 'worker-2' | 'worker-3';
  status: WorkerStatus;
  taskLabel: string;
  lastEventType?: EventType;
}

export interface AcceptedLeadRow extends LeadRecord {
  rowKey: string;
  dedupKey: string;
  isNew: boolean;
}

export interface BackoffState {
  active: boolean;
  reason: string;
  attempt: number;
  totalS: number;
  remainingS: number;
  workerId: string;
  mode: 'throttle' | 'retry';
}

export interface PacketPulse {
  id: number;
  fromStage: 'query' | 'workers' | 'gate' | 'dedup' | 'sink';
  toStage: 'workers' | 'gate' | 'dedup' | 'sink';
  tone: 'accent' | 'warning' | 'danger' | 'success' | 'checkpoint';
  workerIndex?: 0 | 1 | 2;
  label?: string;
}

export interface SimulatorMetrics {
  targetsTotal: number;
  targetsProcessed: number;
  recordsSeen: number;
  recordsUnique: number;
  duplicatesDropped: number;
  retries: number;
  throttles: number;
  errors: number;
  checkpoints: number;
  exportedCount: number;
}

export interface PipelineUiState {
  runId: string;
  status: 'idle' | 'running' | 'paused' | 'throttled' | 'completed' | 'failed';
  activeStage: PipelineStage | null;
  workers: [WorkerSlotState, WorkerSlotState, WorkerSlotState];
  backoff: BackoffState;
  lastDupKey: string | null;
  lastDupTitle: string | null;
  checkpointPulse: number;
  exportPulse: number;
  discoveryPulse: number;
  packet: PacketPulse | null;
  metrics: SimulatorMetrics;
  leads: AcceptedLeadRow[];
  eventLog: PipelineEvent[];
  summary: RunSummary | null;
}

export interface ScraperPipelineSimulatorProps {
  /** Optional real JSONL events from `scrape run ... --emit-events events.jsonl`. */
  events?: PipelineEvent[];
  initialQuery?: string;
  initialSource?: ScraperSourceKey;
  initialExport?: ExportFormat;
  initialProfile?: PacingProfileKey;
  defaultTheme?: 'dark' | 'light' | 'system';
  /** Hide the inner dark/light theme switcher (e.g. when embedded in a dark-only host). */
  hideThemeToggle?: boolean;
  className?: string;
}
