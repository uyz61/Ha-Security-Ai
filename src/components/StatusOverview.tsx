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
  Trash2,
  Wrench,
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
  solvingFaultId: string | null;
  onSelectFault: (faultId: string) => void;
  onAutoSolveFault: (fault: FaultRecord) => void;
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

function toneHeadlineClass(tone: Tone): string {
  if (tone === 'bad') return 'text-red-800 dark:text-red-300';
  if (tone === 'warn') return 'text-amber-800 dark:text-amber-300';
  if (tone === 'info') return 'text-teal-800 dark:text-teal-300';
  return 'text-emerald-800 dark:text-emerald-300';
}

function toneIconClass(tone: Tone): string {
  if (tone === 'bad') return 'border border-red-700/50 bg-red-100/80 text-red-800 dark:border-red-500/50 dark:bg-red-950/60 dark:text-red-300';
  if (tone === 'warn') return 'border border-amber-700/50 bg-amber-100/80 text-amber-900 dark:border-amber-500/50 dark:bg-amber-950/60 dark:text-amber-300';
  if (tone === 'info') return 'border border-teal-700/50 bg-teal-100/75 text-teal-900 dark:border-teal-500/50 dark:bg-teal-950/60 dark:text-teal-300';
  return 'border border-[var(--retro-border)]/35 bg-[var(--retro-well)] text-[var(--retro-ink)]';
}

function toneLabel(tone: Tone, tr: boolean): string {
  if (tone === 'bad') return tr ? 'KRİTİK' : 'CRIT';
  if (tone === 'warn') return tr ? 'UYARI' : 'WARN';
  if (tone === 'info') return tr ? 'BİLGİ' : 'INFO';
  return tr ? 'NORMAL' : 'OK';
}

export function StatusOverview({
  lang,
  health,
  areas,
  faults,
  analyzingFaultId,
  solvingFaultId,
  onSelectFault,
  onAutoSolveFault,
  onNavigateModule,
  onNavigateAlerts,
}: StatusOverviewProps) {
  const t = UI_COPY[lang];
  const tr = lang === 'tr';
  const openFaults = faults.filter((f) => !f.resolved);

  const activeAreas = areas.filter(
    (area) =>
      (area.module !== 'purge' && area.module !== 'git_sync') ||
      area.dataAvailable === true ||
      area.faultCount > 0
  );

  const healthColor =
    health.tone === 'bad'
      ? 'text-red-800 dark:text-red-300'
      : health.tone === 'warn'
        ? 'text-amber-800 dark:text-amber-300'
        : health.tone === 'info'
          ? 'text-teal-800 dark:text-teal-300'
          : 'text-emerald-800 dark:text-emerald-300';

  const healthIconBox = toneIconClass(health.tone);

  return (
    <div className="space-y-6">
      {/* Retro 4-Meter KPI Strip */}
      <section aria-label={tr ? 'Sistem Sağlığı Özeti' : 'System Health Summary'}>
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="retro-panel flex items-center gap-3.5 px-4 py-3.5">
            <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-[3px] ${healthIconBox}`}>
              <HeartPulse className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className={`font-mono text-xl font-bold leading-tight tabular-nums ${healthColor}`}>
                {health.coveragePercent === 0 ? '—' : `${health.score}/100`}
              </div>
              <div className="truncate text-xs text-[var(--retro-muted)]">
                {health.coveragePercent === 0
                  ? (tr ? 'Ölçüm bekleniyor' : 'Awaiting data')
                  : `${t.healthScore} · %${health.coveragePercent}`}
              </div>
            </div>
          </div>

          <div className="retro-panel flex items-center gap-3.5 px-4 py-3.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[3px] border border-red-700/50 bg-red-100/80 text-red-800 dark:border-red-500/50 dark:bg-red-950/60 dark:text-red-300">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-xl font-bold leading-tight tabular-nums text-red-800 dark:text-red-300">
                {health.counts.bad}
              </div>
              <div className="text-xs text-[var(--retro-muted)]">{t.criticalCap}</div>
            </div>
          </div>

          <div className="retro-panel flex items-center gap-3.5 px-4 py-3.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[3px] border border-amber-700/50 bg-amber-100/80 text-amber-900 dark:border-amber-500/50 dark:bg-amber-950/60 dark:text-amber-300">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-xl font-bold leading-tight tabular-nums text-amber-800 dark:text-amber-300">
                {health.counts.warn}
              </div>
              <div className="text-xs text-[var(--retro-muted)]">{t.warningCap}</div>
            </div>
          </div>

          <div className="retro-panel flex items-center gap-3.5 px-4 py-3.5">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[3px] border border-emerald-700/50 bg-emerald-100/80 text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-xl font-bold leading-tight tabular-nums text-[var(--retro-ink)]">
                {health.counts.good}
              </div>
              <div className="text-xs text-[var(--retro-muted)]">{t.healthyCap}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Priority Intervention Queue with 1-Click AI Auto-Solve */}
      <section aria-labelledby="priority-faults-heading" className="retro-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--retro-border)]/20 pb-2.5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#D94E1F] dark:text-amber-400" />
            <h2
              id="priority-faults-heading"
              className="font-display text-lg font-bold text-[var(--retro-ink)]"
            >
              {tr ? 'Öncelikli Arızalar & Otomatik Müdahale' : 'Priority Faults & AI Auto-Solve'}
            </h2>
            <span className="font-mono text-xs text-[var(--retro-muted)] tabular-nums">
              / {openFaults.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onNavigateAlerts}
            className="text-xs font-semibold text-[#D94E1F] hover:underline dark:text-amber-400 whitespace-nowrap"
          >
            {tr ? 'Arızalar & AI’da Yönet →' : 'Manage in Faults & AI →'}
          </button>
        </div>

        {openFaults.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-[3px] border border-emerald-700/40 bg-emerald-100/60 px-3.5 py-2.5 text-sm text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/25 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {tr
                ? 'Aktif arıza bulunmuyor. Tüm izlenen bileşenler normal çalışıyor.'
                : 'No active faults detected. All monitored components are healthy.'}
            </span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {openFaults.slice(0, 5).map((fault) => {
              const isCritical = fault.severity === 'critical';
              const isBusy = analyzingFaultId === fault.id || solvingFaultId === fault.id;
              const autoSupported = fault.diagnosis?.autoFix?.supported;
              return (
                <div
                  key={fault.id}
                  className={`flex flex-col gap-2.5 rounded-[3px] border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                    isCritical
                      ? 'border-red-700/45 bg-red-100/65 dark:border-red-500/45 dark:bg-red-950/30'
                      : 'border-amber-700/45 bg-amber-100/65 dark:border-amber-500/45 dark:bg-amber-950/25'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-[3px] ${
                        isCritical
                          ? 'bg-red-200/80 text-red-900 dark:bg-red-900/50 dark:text-red-300'
                          : 'bg-amber-200/80 text-amber-900 dark:bg-amber-900/50 dark:text-amber-300'
                      }`}
                    >
                      {MODULE_ICONS[fault.module]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-[var(--retro-ink)]">
                        {fault.title}
                      </div>
                      <div className="truncate text-xs text-[var(--retro-muted)]">
                        {fault.integration} ·{' '}
                        <span className="font-mono tabular-nums">{fault.occurrences}×</span> ·{' '}
                        {fault.rawError}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onAutoSolveFault(fault)}
                      className="retro-btn-ai inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      <span>
                        {solvingFaultId === fault.id
                          ? t.solvingNow
                          : analyzingFaultId === fault.id
                            ? t.analyzing
                            : autoSupported
                              ? fault.diagnosis?.autoFix?.buttonLabel || t.applyAiFix
                              : t.autoSolveNow}
                      </span>
                    </button>

                    {fault.diagnosis && (
                      <button
                        type="button"
                        onClick={() => onSelectFault(fault.id)}
                        className="retro-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>{t.viewSolution}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onNavigateModule(fault.module)}
                      className="retro-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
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

      {/* Retro Instrument Grid */}
      <section aria-labelledby="module-groups-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="module-groups-heading" className="font-display text-lg font-bold text-[var(--retro-ink)]">
            {tr ? 'Sistem & Modül Durumu' : 'System & Module Status'}
          </h2>
          <span className="text-xs text-[var(--retro-muted)]">
            {tr ? 'Detay için karta tıklayın' : 'Click any card to inspect'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {activeAreas.map((area) => (
            <button
              key={area.module}
              type="button"
              onClick={() => onNavigateModule(area.module)}
              className="retro-panel flex items-start gap-3 p-3.5 text-left transition-transform duration-100 hover:-translate-x-[0.5px] hover:-translate-y-[0.5px] active:translate-x-[1.5px] active:translate-y-[1.5px] active:shadow-none focus-visible:outline-2 focus-visible:outline-[#D94E1F]"
            >
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-[3px] ${toneIconClass(area.tone)}`}>
                {MODULE_ICONS[area.module]}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-display text-base font-bold text-[var(--retro-ink)]">
                    {MODULE_LABELS[lang][area.module]}
                  </span>
                  <span className={`font-mono text-[11px] font-semibold shrink-0 ${toneHeadlineClass(area.tone)}`}>
                    {toneLabel(area.tone, tr)}
                  </span>
                </div>
                <div className={`mt-0.5 truncate text-xs font-semibold ${toneHeadlineClass(area.tone)}`}>
                  {area.headline}
                </div>
                <div className="mt-0.5 truncate text-xs text-[var(--retro-muted)]">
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
