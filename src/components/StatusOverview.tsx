import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BatteryWarning,
  Bot,
  Box,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Database,
  FileWarning,
  Ghost,
  GitBranch,
  HardDriveDownload,
  HeartPulse,
  PackageCheck,
  Radio,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { GROUP_LABELS, MODULE_LABELS, UI_COPY } from '../lib/i18n';
import type {
  FaultRecord,
  GroupId,
  HealthScoreSummary,
  Language,
  ModuleAreaStatus,
  ModuleId,
  Tone,
} from '../lib/systemHubEngine';

interface StatusOverviewProps {
  lang: Language;
  health: HealthScoreSummary;
  areas: ModuleAreaStatus[];
  faults: FaultRecord[];
  analyzingFaultId: string | null;
  onSelectFault: (faultId: string) => void;
  onAnalyzeFault: (fault: FaultRecord) => void;
  onNavigateModule: (mod: ModuleId) => void;
  onNavigateAlerts: () => void;
}

const MODULE_ICONS: Record<ModuleId, ReactNode> = {
  system: <Cpu className="h-4 w-4" />,
  containers: <Box className="h-4 w-4" />,
  database: <Database className="h-4 w-4" />,
  security: <ShieldAlert className="h-4 w-4" />,
  logs: <FileWarning className="h-4 w-4" />,
  watchdog: <Activity className="h-4 w-4" />,
  automations: <Bot className="h-4 w-4" />,
  marketplace: <PackageCheck className="h-4 w-4" />,
  backups: <HardDriveDownload className="h-4 w-4" />,
  purge: <Trash2 className="h-4 w-4" />,
  git_sync: <GitBranch className="h-4 w-4" />,
  silent: <Radio className="h-4 w-4" />,
  batteries: <BatteryWarning className="h-4 w-4" />,
  orphans: <Ghost className="h-4 w-4" />,
};

function toneDotClass(tone: Tone): string {
  if (tone === 'bad') return 'bg-red-500';
  if (tone === 'warn') return 'bg-amber-500';
  if (tone === 'info') return 'bg-sky-500';
  return 'bg-emerald-500';
}

function toneHeadlineClass(tone: Tone): string {
  if (tone === 'bad') return 'text-red-700 dark:text-red-400';
  if (tone === 'warn') return 'text-amber-700 dark:text-amber-400';
  if (tone === 'info') return 'text-sky-700 dark:text-sky-400';
  return 'text-emerald-700 dark:text-emerald-400';
}

function toneIconClass(tone: Tone): string {
  if (tone === 'bad') return 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-300';
  if (tone === 'warn') return 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300';
  if (tone === 'info') return 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
}

export function StatusOverview({
  lang,
  health,
  areas,
  faults,
  analyzingFaultId,
  onSelectFault,
  onAnalyzeFault,
  onNavigateModule,
  onNavigateAlerts,
}: StatusOverviewProps) {
  const t = UI_COPY[lang];
  const tr = lang === 'tr';
  const openFaults = faults.filter((f) => !f.resolved);

  // Only surface modules backed by real telemetry or active faults (hide unimplemented purge/git_sync dead ends).
  const activeAreas = areas.filter(
    (area) =>
      (area.module !== 'purge' && area.module !== 'git_sync') ||
      area.dataAvailable === true ||
      area.faultCount > 0
  );

  const healthColor =
    health.tone === 'bad'
      ? 'text-red-700 dark:text-red-400'
      : health.tone === 'warn'
        ? 'text-amber-700 dark:text-amber-400'
        : health.tone === 'info'
          ? 'text-sky-700 dark:text-sky-400'
          : 'text-emerald-700 dark:text-emerald-400';

  const healthCircle =
    health.tone === 'bad'
      ? 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400'
      : health.tone === 'warn'
        ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
        : health.tone === 'info'
          ? 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300'
          : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400';

  return (
    <div className="space-y-6">
      {/* Clean 4-Card KPI Summary */}
      <section aria-label={tr ? 'Sistem Sağlığı Özeti' : 'System Health Summary'}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
            <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${healthCircle}`}>
              <HeartPulse className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className={`font-mono text-xl font-bold leading-tight tabular-nums ${healthColor}`}>
                {health.coveragePercent === 0 ? '—' : `${health.score}/100`}
              </div>
              <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                {health.coveragePercent === 0
                  ? (tr ? 'Ölçüm bekleniyor' : 'Awaiting data')
                  : `${t.healthScore} · %${health.coveragePercent}`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-xl font-bold leading-tight tabular-nums text-red-700 dark:text-red-400">
                {health.counts.bad}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.criticalCap}</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-xl font-bold leading-tight tabular-nums text-amber-700 dark:text-amber-400">
                {health.counts.warn}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.warningCap}</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-xl font-bold leading-tight tabular-nums text-slate-900 dark:text-slate-100">
                {health.counts.good}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.healthyCap}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Priority Intervention Queue */}
      <section
        aria-labelledby="priority-faults-heading"
        className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <h2
              id="priority-faults-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              {tr ? 'Öncelikli Arızalar' : 'Priority Faults'} ·{' '}
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">{openFaults.length}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onNavigateAlerts}
            className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400 whitespace-nowrap"
          >
            {tr ? 'Arızalar & AI’da Yönet →' : 'Manage in Faults & AI →'}
          </button>
        </div>

        {openFaults.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-lg bg-emerald-50/80 px-3.5 py-2.5 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {tr
                ? 'Aktif arıza bulunmuyor. Tüm izlenen bileşenler normal.'
                : 'No active faults detected. All monitored components are healthy.'}
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            {openFaults.slice(0, 5).map((fault) => {
              const isCritical = fault.severity === 'critical';
              const isBusy = analyzingFaultId === fault.id;
              return (
                <div
                  key={fault.id}
                  className={`flex flex-col gap-2.5 rounded-lg px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                    isCritical
                      ? 'bg-red-50/85 dark:bg-red-950/35'
                      : 'bg-amber-50/85 dark:bg-amber-950/30'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                        isCritical
                          ? 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                      }`}
                    >
                      {MODULE_ICONS[fault.module]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {fault.title}
                      </div>
                      <div className="truncate text-xs text-slate-600 dark:text-slate-400">
                        {fault.integration} ·{' '}
                        <span className="font-mono tabular-nums">{fault.occurrences}×</span> ·{' '}
                        {fault.rawError}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {fault.diagnosis ? (
                      <button
                        type="button"
                        onClick={() => onSelectFault(fault.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300 whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{t.viewSolution}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onAnalyzeFault(fault)}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-60 whitespace-nowrap"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{isBusy ? t.analyzing : t.analyzeWithAi}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onNavigateModule(fault.module)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                    >
                      <span>{t.viewModule}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Clean Active Module Grid */}
      <section aria-labelledby="module-groups-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="module-groups-heading" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {tr ? 'Sistem & Modül Durumu' : 'System & Module Status'}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {tr ? 'Detay için karta tıklayın' : 'Click any card to inspect'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {activeAreas.map((area) => (
            <button
              key={area.module}
              type="button"
              onClick={() => onNavigateModule(area.module)}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-sky-300 hover:bg-slate-50/50 focus-visible:outline-2 focus-visible:outline-sky-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700 dark:hover:bg-slate-800/40"
            >
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${toneIconClass(area.tone)}`}>
                {MODULE_ICONS[area.module]}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {MODULE_LABELS[lang][area.module]}
                  </span>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${toneDotClass(area.tone)}`} aria-hidden="true" />
                </div>
                <div className={`mt-0.5 truncate text-xs font-medium ${toneHeadlineClass(area.tone)}`}>
                  {area.headline}
                </div>
                <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  {GROUP_LABELS[lang][area.group as GroupId]} · {area.details}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
