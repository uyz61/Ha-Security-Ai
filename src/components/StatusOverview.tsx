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
  Layers,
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
  haConnected: boolean;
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
  if (tone === 'bad') return 'bg-[#e5484d]';
  if (tone === 'warn') return 'bg-[#f5a623]';
  if (tone === 'info') return 'bg-[#2f80ed]';
  return 'bg-[#43a047]';
}

function toneHeadlineClass(tone: Tone): string {
  if (tone === 'bad') return 'text-[#a1272b] dark:text-red-400';
  if (tone === 'warn') return 'text-[#925902] dark:text-amber-400';
  if (tone === 'info') return 'text-[#1d5ec4] dark:text-sky-400';
  return 'text-[#256b29] dark:text-emerald-400';
}

function toneCircleClass(tone: Tone): string {
  if (tone === 'bad') return 'bg-[#f6e2e2] text-[#c9373d] dark:bg-red-950/60 dark:text-red-300';
  if (tone === 'warn') return 'bg-[#f6ebd3] text-[#bd7b06] dark:bg-amber-950/60 dark:text-amber-300';
  if (tone === 'info') return 'bg-[#e3eefb] text-[#2563eb] dark:bg-sky-950/60 dark:text-sky-300';
  return 'bg-[#edf0f3] text-slate-600 dark:bg-slate-800 dark:text-slate-300';
}

function worstTone(tones: Tone[]): Tone {
  if (tones.includes('bad')) return 'bad';
  if (tones.includes('warn')) return 'warn';
  if (tones.includes('info')) return 'info';
  return 'good';
}

export function StatusOverview({
  lang,
  haConnected,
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
  const openFaults = faults.filter((f) => !f.resolved);
  const groupOrder: GroupId[] = ['system', 'security', 'reliability', 'maintenance', 'devices'];

  const healthColor =
    health.tone === 'bad'
      ? 'text-[#a1272b] dark:text-red-400'
      : health.tone === 'warn'
        ? 'text-[#925902] dark:text-amber-400'
        : 'text-[#256b29] dark:text-emerald-400';

  const healthCircle =
    health.tone === 'bad'
      ? 'bg-[#f6e2e2] text-[#d1383e] dark:bg-red-950/60 dark:text-red-400'
      : health.tone === 'warn'
        ? 'bg-[#f6ebd3] text-[#bd7b06] dark:bg-amber-950/60 dark:text-amber-400'
        : 'bg-[#e4f1e6] text-[#2e7d32] dark:bg-emerald-950/60 dark:text-emerald-400';

  return (
    <div className="space-y-5">
      {!haConnected && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <strong>{lang === 'tr' ? 'Canlı Home Assistant bağlantısı yok.' : 'No live Home Assistant connection.'}</strong>{' '}
          {lang === 'tr'
            ? 'Aşağıdaki sistem metrikleri örnek veridir; gerçek sistem sağlığı veya arıza tespiti olarak değerlendirmeyin.'
            : 'The system metrics below are sample data; do not treat them as actual health status or fault detection.'}
        </div>
      )}
      {/* 5-Column KPI Strip matching panel-status reference */}
      <section aria-label={lang === 'tr' ? 'Sistem Sağlığı Özeti' : 'System Health Summary'}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="col-span-2 sm:col-span-1 flex items-center gap-3.5 rounded-2xl border border-slate-200/85 bg-white px-4 py-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${healthCircle}`}>
              <HeartPulse className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className={`font-mono text-xl font-bold leading-tight tabular-nums ${healthColor}`}>
                {health.score} / 100
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.healthScore}</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/85 bg-white px-4 py-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#f6e2e2] text-[#d1383e] dark:bg-red-950/60 dark:text-red-400">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-xl font-bold leading-tight tabular-nums text-[#a1272b] dark:text-red-400">
                {health.counts.bad}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.critical}</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/85 bg-white px-4 py-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#f6ebd3] text-[#bd7b06] dark:bg-amber-950/60 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-xl font-bold leading-tight tabular-nums text-[#925902] dark:text-amber-400">
                {health.counts.warn}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.warning}</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/85 bg-white px-4 py-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#edf0f3] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Layers className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-xl font-bold leading-tight tabular-nums text-slate-800 dark:text-slate-100">
                {health.counts.info}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.info}</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/85 bg-white px-4 py-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e7f1e8] text-[#2e7d32] dark:bg-emerald-950/60 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-xl font-bold leading-tight tabular-nums text-slate-800 dark:text-slate-100">
                {health.counts.good}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.healthy}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Priority Intervention Queue ("TO HANDLE FIRST · N") */}
      <section
        aria-labelledby="priority-faults-heading"
        className="rounded-2xl border border-slate-200/85 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <h2
              id="priority-faults-heading"
              className="text-xs font-bold tracking-wider uppercase text-slate-600 dark:text-slate-300"
            >
              {t.priorityQueue} · <span className="font-mono tabular-nums">{openFaults.length}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onNavigateAlerts}
            className="text-xs font-medium text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400"
          >
            {lang === 'tr' ? 'önce kritikler · Tümünü Gör' : 'critical first · Manage All'}
          </button>
        </div>

        {openFaults.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl bg-[#e7f1e8] px-4 py-3 text-sm text-[#1f5e23] dark:bg-emerald-950/35 dark:text-emerald-300">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>
              {lang === 'tr'
                ? 'Şu anda aktif arıza bulunmuyor. Tüm System Hub modülleri normal çalışıyor.'
                : 'No active faults detected. All System Hub modules are operating normally.'}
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
                  className={`flex flex-col gap-2.5 rounded-xl px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                    isCritical
                      ? 'bg-[#f6e9e9] dark:bg-red-950/35'
                      : 'bg-[#f5eedc] dark:bg-amber-950/30'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                        isCritical
                          ? 'bg-[#ead2d2] text-[#c9373d] dark:bg-red-900/50 dark:text-red-300'
                          : 'bg-[#ecdcb8] text-[#bd7b06] dark:bg-amber-900/50 dark:text-amber-300'
                      }`}
                    >
                      {MODULE_ICONS[fault.module]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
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
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {MODULE_LABELS[lang][fault.module]}
                    </span>

                    {fault.diagnosis ? (
                      <button
                        type="button"
                        onClick={() => onSelectFault(fault.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#1f5e23] ring-1 ring-emerald-300 hover:bg-white dark:bg-slate-900 dark:text-emerald-300 dark:ring-emerald-800 whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{t.viewSolution}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onAnalyzeFault(fault)}
                        className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60 whitespace-nowrap"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{isBusy ? t.analyzing : t.analyzeWithAi}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onNavigateModule(fault.module)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-300/80 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                      <span>{t.viewModule}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5-Column Group Matrix matching panel-status_b40484b4.png */}
      <section aria-labelledby="module-groups-heading">
        <h2 id="module-groups-heading" className="sr-only">
          {lang === 'tr' ? 'System Hub Modül Grupları' : 'System Hub Module Groups'}
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {groupOrder.map((group) => {
            const groupAreas = areas.filter((a) => a.group === group);
            const gTone = worstTone(groupAreas.map((a) => a.tone));
            return (
              <div key={group} className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${toneDotClass(gTone)}`} />
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {GROUP_LABELS[lang][group]}
                    </h3>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                    {groupAreas.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {groupAreas.map((area) => (
                    <button
                      key={area.module}
                      type="button"
                      onClick={() => onNavigateModule(area.module)}
                      className="relative flex w-full items-center gap-3 rounded-2xl border border-slate-200/85 bg-white p-3 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-sky-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700"
                    >
                      {area.tone !== 'good' && (
                        <span
                          aria-hidden="true"
                          className={`absolute top-2.5 right-2.5 h-2 w-2 rounded-full ${toneDotClass(area.tone)}`}
                        />
                      )}

                      <span
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${toneCircleClass(area.tone)}`}
                      >
                        {MODULE_ICONS[area.module]}
                      </span>

                      <div className="min-w-0 flex-1 pr-2">
                        <div className="truncate text-[13px] font-bold text-slate-900 dark:text-slate-100">
                          {MODULE_LABELS[lang][area.module]}
                        </div>
                        <div className={`truncate text-xs font-semibold ${toneHeadlineClass(area.tone)}`}>
                          {area.headline}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {area.details}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
