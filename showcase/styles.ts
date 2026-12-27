/**
 * Scoped token-first stylesheet for `ScraperPipelineSimulator`.
 * Zero external CSS/Tailwind/font dependencies; supports dark/light themes
 * via `data-theme` and respects `prefers-reduced-motion`.
 */
export const SPS_STYLES = `
.sps-root {
  --sps-bg: #0b1120;
  --sps-surface: #111827;
  --sps-surface-2: #1e293b;
  --sps-border: #2a3548;
  --sps-border-strong: #475569;
  --sps-text: #f1f5f9;
  --sps-text-muted: #94a3b8;
  --sps-accent: #38bdf8;
  --sps-accent-soft: rgba(56, 189, 248, 0.14);
  --sps-accent-ink: #08121f;
  --sps-success: #10b981;
  --sps-success-soft: rgba(16, 185, 129, 0.14);
  --sps-warning: #f59e0b;
  --sps-warning-soft: rgba(245, 158, 11, 0.15);
  --sps-danger: #f87171;
  --sps-danger-soft: rgba(248, 113, 113, 0.15);
  --sps-checkpoint: #a78bfa;
  --sps-checkpoint-soft: rgba(167, 139, 250, 0.16);
  --sps-font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --sps-font-mono: ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, monospace;
  box-sizing: border-box;
  width: 100%;
  max-width: 1120px;
  margin-inline: auto;
  padding: 18px;
  background: var(--sps-bg);
  color: var(--sps-text);
  border: 1px solid var(--sps-border);
  border-radius: 18px;
  font-family: var(--sps-font-sans);
  overflow-x: clip;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sps-root[data-theme="light"] {
  --sps-bg: #f8fafc;
  --sps-surface: #ffffff;
  --sps-surface-2: #f1f5f9;
  --sps-border: #e2e8f0;
  --sps-border-strong: #cbd5e1;
  --sps-text: #0f172a;
  --sps-text-muted: #475569;
  --sps-accent: #0284c7;
  --sps-accent-soft: rgba(2, 132, 199, 0.12);
  --sps-accent-ink: #ffffff;
  --sps-success: #059669;
  --sps-success-soft: rgba(5, 150, 105, 0.12);
  --sps-warning: #d97706;
  --sps-warning-soft: rgba(217, 119, 6, 0.12);
  --sps-danger: #dc2626;
  --sps-danger-soft: rgba(220, 38, 38, 0.11);
  --sps-checkpoint: #7c3aed;
  --sps-checkpoint-soft: rgba(124, 58, 237, 0.12);
}
.sps-root *, .sps-root *::before, .sps-root *::after { box-sizing: border-box; }
.sps-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sps-title-group { min-width: 0; flex: 1 1 280px; }
.sps-brand-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sps-title { margin: 0; font-size: 20px; line-height: 1.25; font-weight: 700; color: var(--sps-text); }
.sps-subtitle { margin: 6px 0 0; font-size: 14px; line-height: 1.5; color: var(--sps-text-muted); }
.sps-status-pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; white-space: nowrap; background: var(--sps-surface-2); color: var(--sps-text-muted); border: 1px solid var(--sps-border); }
.sps-status-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.sps-status-running { color: var(--sps-accent); background: var(--sps-accent-soft); border-color: var(--sps-accent); }
.sps-status-throttled { color: var(--sps-warning); background: var(--sps-warning-soft); border-color: var(--sps-warning); }
.sps-status-completed { color: var(--sps-success); background: var(--sps-success-soft); border-color: var(--sps-success); }
.sps-status-failed { color: var(--sps-danger); background: var(--sps-danger-soft); border-color: var(--sps-danger); }
.sps-replay-badge { padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; background: var(--sps-checkpoint-soft); color: var(--sps-checkpoint); border: 1px solid var(--sps-checkpoint); white-space: nowrap; }
.sps-icon-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sps-border); background: var(--sps-surface); color: var(--sps-text); font-size: 13px; font-weight: 600; cursor: pointer; }
.sps-icon-btn:hover { border-color: var(--sps-border-strong); background: var(--sps-surface-2); }
.sps-controls { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.sps-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.sps-label { font-size: 12.5px; font-weight: 600; color: var(--sps-text-muted); }
.sps-input, .sps-select { width: 100%; min-height: 42px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sps-border); background: var(--sps-surface); color: var(--sps-text); font-size: 14px; font-family: var(--sps-font-sans); }
.sps-input:focus-visible, .sps-select:focus-visible, .sps-btn:focus-visible, .sps-seg-btn:focus-visible, .sps-icon-btn:focus-visible, .sps-log-toggle:focus-visible { outline: 2px solid var(--sps-accent); outline-offset: 2px; }
.sps-segmented { display: grid; grid-template-columns: repeat(3, 1fr); background: var(--sps-surface); border: 1px solid var(--sps-border); border-radius: 10px; padding: 3px; min-height: 42px; gap: 2px; }
.sps-seg-btn { border: 0; border-radius: 7px; background: transparent; color: var(--sps-text-muted); font-size: 13px; font-weight: 600; cursor: pointer; transition: background 140ms ease, color 140ms ease; }
.sps-seg-btn.is-active { background: var(--sps-accent-soft); color: var(--sps-accent); }
.sps-actions { display: grid; grid-template-columns: repeat(4, minmax(0, max-content)); gap: 8px; }
.sps-btn { min-height: 42px; padding: 0 16px; border-radius: 10px; border: 1px solid var(--sps-border); background: var(--sps-surface); color: var(--sps-text); font-size: 14px; font-weight: 600; cursor: pointer; transition: transform 100ms ease, background 140ms ease, border-color 140ms ease; white-space: nowrap; }
.sps-btn:active:not(:disabled) { transform: scale(0.98); }
.sps-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.sps-btn-primary { background: var(--sps-accent); border-color: var(--sps-accent); color: var(--sps-accent-ink); }
.sps-btn-warning { background: var(--sps-warning-soft); border-color: var(--sps-warning); color: var(--sps-warning); }
.sps-btn-ghost { background: transparent; }
.sps-kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
.sps-kpi { background: var(--sps-surface); border: 1px solid var(--sps-border); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.sps-kpi-label { font-size: 12px; color: var(--sps-text-muted); font-weight: 600; }
.sps-kpi-val { font-size: 20px; font-weight: 700; font-family: var(--sps-font-mono); font-variant-numeric: tabular-nums; color: var(--sps-text); }
.sps-text-success { color: var(--sps-success); }
.sps-text-danger { color: var(--sps-danger); }
.sps-text-warning { color: var(--sps-warning); }
.sps-diagram-wrap { background: var(--sps-surface); border: 1px solid var(--sps-border); border-radius: 14px; padding: 12px; overflow-x: clip; }
.sps-svg-desktop { width: 100%; height: auto; display: block; }
.sps-svg-mobile { width: 100%; max-width: 360px; height: auto; margin-inline: auto; display: none; }
.sps-flow-line { animation: sps-dash 1.8s linear infinite; }
.sps-dot-pulse { animation: sps-pulse 1.1s ease-in-out infinite; transform-origin: center; }
.sps-packet { animation-duration: 580ms; animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); animation-fill-mode: both; }
.sps-packet-query-to-workers { animation-name: sps-move-q-w; }
.sps-packet-workers-to-gate { animation-name: sps-move-w-g; }
.sps-packet-gate-to-dedup { animation-name: sps-move-g-d; }
.sps-packet-dedup-to-sink { animation-name: sps-move-d-s; }
.sps-panel { background: var(--sps-surface); border: 1px solid var(--sps-border); border-radius: 14px; overflow: hidden; }
.sps-panel-head, .sps-log-toggle { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border: 0; background: transparent; color: var(--sps-text); text-align: start; border-bottom: 1px solid var(--sps-border); }
.sps-log-toggle { cursor: pointer; }
.sps-panel-title { margin: 0; font-size: 14.5px; font-weight: 700; }
.sps-log-meta { display: inline-flex; align-items: center; gap: 8px; color: var(--sps-text-muted); font-size: 12px; }
.sps-count-chip { padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 600; font-family: var(--sps-font-mono); font-variant-numeric: tabular-nums; background: var(--sps-surface-2); color: var(--sps-text-muted); white-space: nowrap; }
.sps-empty { padding: 28px 16px; text-align: center; }
.sps-empty-title { margin: 0 0 6px; font-size: 15px; font-weight: 700; }
.sps-empty-sub { margin: 0; font-size: 13.5px; color: var(--sps-text-muted); }
.sps-table-wrap { width: 100%; overflow-x: auto; }
.sps-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.sps-table th { text-align: start; padding: 10px 14px; font-size: 12px; font-weight: 700; color: var(--sps-text-muted); background: var(--sps-surface-2); white-space: nowrap; border-bottom: 1px solid var(--sps-border); }
.sps-table td { padding: 11px 14px; border-bottom: 1px solid var(--sps-border); vertical-align: middle; }
.sps-table tbody tr:last-child td { border-bottom: 0; }
.sps-cell-title { font-weight: 600; min-width: 180px; }
.sps-mono { font-family: var(--sps-font-mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
.sps-code-pill { display: inline-block; padding: 2px 8px; border-radius: 6px; background: var(--sps-surface-2); color: var(--sps-text); font-family: var(--sps-font-mono); font-size: 12px; white-space: nowrap; }
.sps-badge-unique { display: inline-block; padding: 3px 9px; border-radius: 999px; background: var(--sps-success-soft); color: var(--sps-success); font-size: 12px; font-weight: 700; white-space: nowrap; }
.sps-row-enter { animation: sps-row-in 240ms cubic-bezier(0.2, 0, 0, 1) both; }
.sps-grouped-list { display: none; list-style: none; margin: 0; padding: 0; }
.sps-list-row { padding: 12px 14px; border-bottom: 1px solid var(--sps-border); display: flex; flex-direction: column; gap: 6px; }
.sps-list-row:last-child { border-bottom: 0; }
.sps-list-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.sps-list-title { font-size: 14.5px; font-weight: 700; min-width: 0; }
.sps-list-meta { display: flex; flex-wrap: wrap; gap: 8px; font-size: 13px; color: var(--sps-text-muted); }
.sps-log-body { max-height: 220px; overflow-y: auto; padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; }
.sps-log-empty { margin: 8px 4px; font-size: 13px; color: var(--sps-text-muted); }
.sps-log-row { display: grid; grid-template-columns: 74px 104px 76px minmax(0, 1fr); gap: 8px; align-items: center; font-size: 12.5px; padding: 5px 8px; border-radius: 8px; background: var(--sps-surface-2); }
.sps-log-ts, .sps-log-worker { color: var(--sps-text-muted); font-size: 12px; }
.sps-log-msg { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sps-stage-pill { display: inline-block; text-align: center; padding: 2px 7px; border-radius: 6px; font-size: 12px; font-weight: 700; font-family: var(--sps-font-mono); white-space: nowrap; }
.sps-stage-discovery { background: var(--sps-accent-soft); color: var(--sps-accent); }
.sps-stage-extraction { background: var(--sps-warning-soft); color: var(--sps-warning); }
.sps-stage-normalization { background: var(--sps-success-soft); color: var(--sps-success); }
.sps-stage-deduplication { background: var(--sps-danger-soft); color: var(--sps-danger); }
.sps-stage-checkpoint { background: var(--sps-checkpoint-soft); color: var(--sps-checkpoint); }
.sps-stage-export { background: var(--sps-success-soft); color: var(--sps-success); }
@keyframes sps-dash { to { stroke-dashoffset: -20; } }
@keyframes sps-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
@keyframes sps-row-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
@keyframes sps-move-q-w { from { transform: translate(156px, 136px); opacity: 0; } 20% { opacity: 1; } to { transform: translate(224px, 136px); opacity: 0; } }
@keyframes sps-move-w-g { from { transform: translate(376px, 136px); opacity: 0; } 20% { opacity: 1; } to { transform: translate(430px, 136px); opacity: 0; } }
@keyframes sps-move-g-d { from { transform: translate(588px, 136px); opacity: 0; } 20% { opacity: 1; } to { transform: translate(628px, 136px); opacity: 0; } }
@keyframes sps-move-d-s { from { transform: translate(776px, 136px); opacity: 0; } 20% { opacity: 1; } to { transform: translate(808px, 136px); opacity: 0; } }
@media (max-width: 767px) {
  .sps-root { padding: 12px; border-radius: 14px; }
  .sps-controls { grid-template-columns: 1fr; }
  .sps-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sps-btn, .sps-input, .sps-select, .sps-icon-btn { min-height: 44px; }
  .sps-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sps-kpi-wide { grid-column: 1 / -1; }
  .sps-svg-desktop { display: none; }
  .sps-svg-mobile { display: block; }
  .sps-table-wrap { display: none; }
  .sps-grouped-list { display: block; }
  .sps-log-row { grid-template-columns: 68px 1fr; gap: 4px 8px; }
  .sps-log-worker { display: none; }
  .sps-log-msg { grid-column: 1 / -1; white-space: normal; }
}
@media (prefers-reduced-motion: reduce) {
  .sps-flow-line, .sps-dot-pulse, .sps-packet, .sps-row-enter { animation: none !important; }
  .sps-packet { opacity: 0; }
}
`;
