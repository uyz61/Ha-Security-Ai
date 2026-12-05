import {
  Activity,
  AlertTriangle,
  BatteryLow,
  BatteryWarning,
  Bot,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Database,
  Download,
  ExternalLink,
  FileWarning,
  Ghost,
  GitBranch,
  GitCommit,
  Globe,
  HardDriveDownload,
  HelpCircle,
  KeyRound,
  Layers,
  Link2,
  ListChecks,
  PackageCheck,
  Puzzle,
  Radio,
  RotateCw,
  Search,
  ShieldAlert,
  ShieldOff,
  Sparkles,
  Trash2,
  UploadCloud,
  UserX,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { GitStatusPayload } from '../lib/gitHelpers';
import { GROUP_LABELS, UI_COPY } from '../lib/i18n';
import {
  evaluateTone,
  type FaultSeverity,
  type GroupId,
  type Language,
  type ModuleId,
  type OrphanReason,
  type SystemHubSnapshot,
  type Tone,
} from '../lib/systemHubEngine';
import { HubCard, HubRow, HubStatBox } from './HubCard';

interface ModulesViewProps {
  lang: Language;
  dark: boolean;
  activeGroup: GroupId;
  snapshot: SystemHubSnapshot;
  gitStatus?: GitStatusPayload | null;
  gitPushing?: boolean;
  onRefreshGitStatus?: () => void;
  onOpenGitHubPush?: () => void;
  onQuickGitPush?: () => Promise<void>;
  onUpdateSnapshot: (updater: (prev: SystemHubSnapshot) => SystemHubSnapshot) => void;
  onDiagnoseTelemetry: (payload: {
    module: ModuleId;
    integration: string;
    severity: FaultSeverity;
    title: string;
    rawError: string;
  }) => void;
}

const ORPHAN_REASON_LABELS: Record<Language, Record<OrphanReason, string>> = {
  tr: {
    integration_removed: 'Entegrasyon kaldırıldı',
    not_loaded: 'Yüklenmedi',
    not_provided: 'Sağlanmıyor',
    unavailable: 'Erişilemiyor',
    unknown: 'Bilinmiyor',
  },
  en: {
    integration_removed: 'Integration removed',
    not_loaded: 'Integration not loaded',
    not_provided: 'Not provided',
    unavailable: 'Unavailable',
    unknown: 'Unknown',
  },
};

function CpuGauge({
  label,
  value,
  display,
  tone,
}: {
  label: string;
  value: number;
  display: string;
  tone: Tone;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const r = 24;
  const c = 2 * Math.PI * r;
  const dash = ((clamped / 100) * c).toFixed(1);
  const stroke =
    tone === 'bad' ? '#e5484d' : tone === 'warn' ? '#f5a623' : '#2f80ed';

  return (
    <div className="flex flex-col items-center rounded-xl bg-[#f1f3f5] px-2 py-3 dark:bg-slate-800/70">
      <div className="relative grid h-16 w-16 place-items-center">
        <svg className="h-16 w-16 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            className="stroke-slate-200 dark:stroke-slate-700"
            strokeWidth="5"
          />
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke={stroke}
            strokeWidth="5"
            strokeDasharray={`${dash} ${c.toFixed(1)}`}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
          {display}
        </span>
      </div>
      <span className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>
    </div>
  );
}

export function ModulesView({
  lang,
  dark,
  activeGroup,
  snapshot,
  gitStatus,
  gitPushing = false,
  onRefreshGitStatus,
  onOpenGitHubPush,
  onQuickGitPush,
  onUpdateSnapshot,
  onDiagnoseTelemetry,
}: ModulesViewProps) {
  const t = UI_COPY[lang];
  const tr = lang === 'tr';

  const [refreshingKey, setRefreshingKey] = useState<string | null>(null);
  const [secExpanded, setSecExpanded] = useState(false);
  const [autoShowFailed, setAutoShowFailed] = useState(false);
  const [autoShowLinked, setAutoShowLinked] = useState(false);
  const [gitShowFiles, setGitShowFiles] = useState(true);
  const [orphanSearch, setOrphanSearch] = useState('');
  const [orphanIntegration, setOrphanIntegration] = useState('all');
  const [orphanReasonFilter, setOrphanReasonFilter] = useState<'all' | OrphanReason>('all');
  const [selectedOrphans, setSelectedOrphans] = useState<string[]>([]);
  const [actionToast, setActionToast] = useState<string | null>(null);

  function pulseRefresh(key: string, label: string) {
    setRefreshingKey(key);
    setActionToast(label);
    setTimeout(() => setRefreshingKey((curr) => (curr === key ? null : curr)), 600);
    setTimeout(() => setActionToast((curr) => (curr === label ? null : curr)), 2600);
  }

  function renderAiBtn(payload: {
    module: ModuleId;
    integration: string;
    severity: FaultSeverity;
    title: string;
    rawError: string;
  }) {
    return (
      <button
        type="button"
        onClick={() => onDiagnoseTelemetry(payload)}
        className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-sky-700 ring-1 ring-sky-200 transition-colors hover:bg-sky-50 dark:bg-slate-900 dark:text-sky-300 dark:ring-sky-800 dark:hover:bg-slate-800 whitespace-nowrap"
      >
        <Sparkles className="h-3 w-3" />
        <span>{t.analyzeWithAi}</span>
      </button>
    );
  }

  // Compute live orphan list & filter counts
  const activeOrphans = useMemo(
    () => (snapshot.orphans.items ?? []).filter((o) => !o.removed && !o.ignored),
    [snapshot.orphans.items]
  );

  const orphanIntegrations = useMemo(
    () => Array.from(new Set(activeOrphans.map((o) => o.integration))),
    [activeOrphans]
  );

  const filteredOrphans = useMemo(() => {
    const q = orphanSearch.trim().toLowerCase();
    return activeOrphans.filter((o) => {
      if (orphanIntegration !== 'all' && o.integration !== orphanIntegration) return false;
      if (orphanReasonFilter !== 'all' && o.reason !== orphanReasonFilter) return false;
      if (q && !o.name.toLowerCase().includes(q) && !o.entityId.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [activeOrphans, orphanIntegration, orphanReasonFilter, orphanSearch]);

  const reasonCounts = useMemo(() => {
    const counts: Record<OrphanReason, number> = {
      integration_removed: 0,
      not_loaded: 0,
      not_provided: 0,
      unavailable: 0,
      unknown: 0,
    };
    for (const o of activeOrphans) counts[o.reason] += 1;
    return counts;
  }, [activeOrphans]);

  return (
    <div className="space-y-4">
      {/* Subtle feedback banner for interactive card actions */}
      {actionToast && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-medium text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200"
        >
          <span>{actionToast}</span>
          <span className="text-[11px] opacity-75">{GROUP_LABELS[lang][activeGroup]}</span>
        </div>
      )}

      {/* ───────────────────────────── SYSTEM GROUP ───────────────────────────── */}
      {activeGroup === 'system' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Resources Card */}
          {(() => {
            const r = snapshot.resources;
            const th = snapshot.thresholds;
            const tones = [
              evaluateTone(r.cpuPercent, th.cpu[0], th.cpu[1]),
              evaluateTone(r.ramPercent, th.ram[0], th.ram[1]),
              evaluateTone(r.diskPercent, th.disk[0], th.disk[1]),
              evaluateTone(r.temperatureC, th.temperature[0], th.temperature[1]),
            ];
            const cardTone: Tone = tones.includes('bad') ? 'bad' : tones.includes('warn') ? 'warn' : 'good';
            return (
              <HubCard
                title={tr ? 'Sistem Kaynakları' : 'System Resources'}
                subtitle={`Home Assistant ${snapshot.haVersion} · OS ${snapshot.osVersion} · Load ${r.load1m}`}
                statusText={
                  cardTone === 'good'
                    ? tr
                      ? 'Tümü normal'
                      : 'All normal'
                    : tr
                      ? 'Yüksek kaynak yükü'
                      : 'High load'
                }
                tone={cardTone}
                scene="system"
                icon={<Cpu className="h-5 w-5" />}
                dark={dark}
                refreshing={refreshingKey === 'resources'}
                onRefresh={() =>
                  pulseRefresh('resources', tr ? 'Sistem metrikleri yenilendi.' : 'System telemetry refreshed.')
                }
                aiLabel={t.analyzeWithAi}
                onAiDiagnose={() =>
                  onDiagnoseTelemetry({
                    module: 'system',
                    integration: 'System Monitor',
                    severity: cardTone === 'bad' ? 'critical' : 'warning',
                    title: `Sistem kaynak analizi (CPU ${r.cpuPercent}%, RAM ${r.ramPercent}%)`,
                    rawError: `CPU=${r.cpuPercent}%, RAM=${r.ramPercent}%, Disk=${r.diskPercent}%, Temp=${r.temperatureC}°C, load_1m=${r.load1m}`,
                  })
                }
              >
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <CpuGauge label="CPU" value={r.cpuPercent} display={`${r.cpuPercent}%`} tone={tones[0]} />
                  <CpuGauge label="RAM" value={r.ramPercent} display={`${r.ramPercent}%`} tone={tones[1]} />
                  <CpuGauge label="Disk" value={r.diskPercent} display={`${r.diskPercent}%`} tone={tones[2]} />
                  <CpuGauge
                    label={tr ? 'Sıcaklık' : 'Temp'}
                    value={r.temperatureC}
                    display={`${r.temperatureC}°C`}
                    tone={tones[3]}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <HubStatBox
                    value={`↓${r.networkInKbps} KB/s`}
                    label={tr ? 'Ağ indirme hızı' : 'Network inbound'}
                  />
                  <HubStatBox
                    value={`↑${r.networkOutKbps} KB/s`}
                    label={tr ? 'Ağ yükleme hızı' : 'Network outbound'}
                  />
                </div>
              </HubCard>
            );
          })()}

          {/* Containers Card */}
          {(() => {
            const down = snapshot.containers.filter((c) => c.state !== 'started');
            const cTone: Tone = down.length > 0 ? 'bad' : 'good';
            return (
              <HubCard
                title={tr ? 'Konteynerler & Eklentiler' : 'Containers & Add-ons'}
                subtitle={`${snapshot.containers.length - down.length}/${snapshot.containers.length} ${
                  tr ? 'aktif çalışıyor' : 'running'
                }`}
                statusText={
                  down.length > 0
                    ? tr
                      ? `${down.length} durdu`
                      : `${down.length} stopped`
                    : tr
                      ? 'Tümü çalışıyor'
                      : 'All running'
                }
                tone={cTone}
                scene="containers"
                icon={<Box className="h-5 w-5" />}
                dark={dark}
                refreshing={refreshingKey === 'containers'}
                onRefresh={() =>
                  pulseRefresh('containers', tr ? 'Konteyner durumları doğrulandı.' : 'Containers inspected.')
                }
              >
                <div className="space-y-2">
                  {snapshot.containers.map((c) => (
                    <HubRow
                      key={c.slug}
                      tone={c.state !== 'started' ? 'bad' : 'neutral'}
                      icon={<Box className="h-4 w-4" />}
                      primary={c.name}
                      secondary={`v${c.version} · CPU ${c.cpuPercent.toFixed(1)}% · ${c.memoryMb} MB`}
                      rightPrimary={
                        c.state === 'started' ? (tr ? 'Çalışıyor' : 'Running') : tr ? 'Durdu' : 'Error'
                      }
                      action={
                        c.state !== 'started'
                          ? renderAiBtn({
                              module: 'containers',
                              integration: c.name,
                              severity: 'critical',
                              title: `${c.name} konteyneri beklenmedik şekilde durdu`,
                              rawError: `Supervisor container ${c.slug} (v${c.version}) entered state '${c.state}' with exit code 1.`,
                            })
                          : undefined
                      }
                    />
                  ))}
                </div>
              </HubCard>
            );
          })()}

          {/* Database Recorder Card */}
          {(() => {
            const db = snapshot.database;
            const pct = Math.min(100, Math.round((db.sizeMb / db.maxSizeMb) * 100));
            const dbTone: Tone = pct >= 90 ? 'warn' : pct >= 40 ? 'info' : 'good';
            const maxWriter = Math.max(...db.topWriters.map((w) => w.events24h), 1);
            return (
              <HubCard
                title={`${db.engine} Recorder`}
                subtitle={`${db.keepDays} ${tr ? 'gün saklama' : 'days retention'} · ${db.statesPerDay.toLocaleString()} ${
                  tr ? 'durum/gün' : 'states/day'
                }`}
                statusText={`${(db.sizeMb / 1024).toFixed(2)} GiB`}
                tone={dbTone}
                scene="database"
                icon={<Database className="h-5 w-5" />}
                dark={dark}
                aiLabel={tr ? 'Optimize Et' : 'Optimize'}
                onAiDiagnose={() =>
                  onDiagnoseTelemetry({
                    module: 'database',
                    integration: `Recorder (${db.engine})`,
                    severity: 'warning',
                    title: `${db.engine} veritabanı büyümesi (${db.sizeMb} MB)`,
                    rawError: `Top writers: ${db.topWriters.map((w) => `${w.entityId}=${w.events24h}`).join(', ')}`,
                  })
                }
              >
                <div className="rounded-xl bg-[#f1f3f5] p-3 dark:bg-slate-800/70">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>{tr ? 'Veritabanı Boyutu' : 'Database Size'}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {(db.sizeMb / 1024).toFixed(2)} / {(db.maxSizeMb / 1024).toFixed(1)} GiB ({pct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div className="h-full rounded-full bg-[#2f80ed]" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="pt-1 text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                  {tr ? 'EN ÇOK KAYIT YAZAN VARLIKLAR (24 SA)' : 'TOP STATE WRITERS (24H)'}
                </div>
                <div className="space-y-2">
                  {db.topWriters.map((w) => (
                    <div
                      key={w.entityId}
                      className="rounded-xl bg-[#f1f3f5] px-3 py-2 dark:bg-slate-800/65"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-mono font-medium text-slate-800 dark:text-slate-200">
                          {w.entityId}
                        </span>
                        <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                          {w.events24h.toLocaleString()}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className="h-full rounded-full bg-amber-500"
                          style={{ width: `${Math.round((w.events24h / maxWriter) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </HubCard>
            );
          })()}
        </div>
      )}

      {/* ───────────────────────────── SECURITY GROUP ───────────────────────────── */}
      {activeGroup === 'security' && (
        <div className="mx-auto max-w-2xl">
          {(() => {
            const critCount = snapshot.security.filter((s) => s.severity === 'critical').length;
            const warnCount = snapshot.security.filter((s) => s.severity === 'warning').length;
            const secTone: Tone = critCount > 0 ? 'bad' : warnCount > 0 ? 'warn' : 'good';
            const displayed = secExpanded ? snapshot.security : snapshot.security.slice(0, 6);

            const secIcon = (cat: string) => {
              if (cat === 'refused_login') return <ShieldAlert className="h-4 w-4" />;
              if (cat === 'unprotected_addon') return <Puzzle className="h-4 w-4" />;
              if (cat === 'no_mfa') return <UserX className="h-4 w-4" />;
              if (cat === 'outbound') return <Globe className="h-4 w-4" />;
              return <KeyRound className="h-4 w-4" />;
            };

            return (
              <HubCard
                title={tr ? 'Güvenlik' : 'Security'}
                subtitle={tr ? '15 dakika önce tarandı' : 'Scanned 15 minutes ago'}
                statusText={
                  tr
                    ? `${critCount} düzeltilecek · ${warnCount + (snapshot.securityExtraCount ?? 0)} kontrol`
                    : `${critCount} to fix · ${warnCount + (snapshot.securityExtraCount ?? 0)} to check`
                }
                tone={secTone}
                scene="security"
                icon={<ShieldAlert className="h-5 w-5" />}
                dark={dark}
                refreshing={refreshingKey === 'security'}
                onRefresh={() =>
                  pulseRefresh('security', tr ? 'Güvenlik denetimi yeniden tarandı.' : 'Security audit refreshed.')
                }
              >
                <div className="space-y-2">
                  {displayed.map((sec) => (
                    <HubRow
                      key={sec.id}
                      tone={sec.severity === 'critical' ? 'bad' : 'warn'}
                      icon={secIcon(sec.category)}
                      primary={sec.title}
                      secondary={sec.detail}
                      monoPrimary={
                        sec.category === 'refused_login' || sec.category === 'outbound'
                      }
                      rightPrimary={sec.rightLabel}
                      action={renderAiBtn({
                        module: 'security',
                        integration: 'Security Audit',
                        severity: sec.severity,
                        title: `${sec.title} — ${sec.rightLabel ?? ''}`,
                        rawError: sec.detail,
                      })}
                    />
                  ))}

                  {(snapshot.securityExtraCount ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => setSecExpanded((v) => !v)}
                      className="flex w-full items-center justify-between rounded-xl bg-[#f1f3f5] px-3 py-2.5 text-left transition-colors hover:bg-slate-200/75 dark:bg-slate-800/65 dark:hover:bg-slate-800"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-200 text-xs font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                          ···
                        </span>
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                          +{snapshot.securityExtraCount} {tr ? 'daha fazla' : 'more'}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {secExpanded
                          ? tr
                            ? 'Daralt'
                            : 'Collapse'
                          : tr
                            ? 'Detayları görüntüle'
                            : 'Inspect details'}
                      </span>
                    </button>
                  )}

                  {secExpanded && (
                    <div className="space-y-2">
                      <HubRow
                        tone="warn"
                        icon={<KeyRound className="h-4 w-4" />}
                        primary="secrets.yaml"
                        secondary={tr ? '2 zayıf şifre politikası uyarısı' : '2 weak credential hints'}
                        rightPrimary={tr ? 'Zayıf' : 'Weak'}
                      />
                    </div>
                  )}

                  <HubRow
                    tone="good"
                    icon={<CheckCircle2 className="h-4 w-4" />}
                    primary={tr ? 'Diğer güvenlik kontrolleri yolunda' : 'The rest is in order'}
                    secondary={
                      snapshot.securityRestSummary ??
                      (tr
                        ? 'HTTPS aktif · IP yasaklama açık · 2FA etkin'
                        : 'HTTPS · IP ban on · 1 of 2 admins with 2FA')
                    }
                  />
                </div>
              </HubCard>
            );
          })()}
        </div>
      )}

      {/* ───────────────────────────── RELIABILITY GROUP ───────────────────────────── */}
      {activeGroup === 'reliability' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Watchdog Card matching card-watchdog_f42df47d.png */}
          {(() => {
            const events = snapshot.watchdog.events;
            const recent = snapshot.watchdog.recentReloads ?? [];
            const gaveUpCount = events.filter((e) => e.kind === 'gave_up' || e.kind === 'reload_failed').length;
            const wdTone: Tone = gaveUpCount > 0 ? 'bad' : events.length > 0 ? 'warn' : 'good';

            return (
              <HubCard
                title="Watchdog"
                subtitle={tr ? '2 dakika önce kontrol edildi' : 'Checked 2 minutes ago'}
                statusText={
                  tr
                    ? `${events.length} ulaşılamıyor · ${gaveUpCount} vazgeçildi`
                    : `${events.length} unavailable · ${gaveUpCount} given up`
                }
                tone={wdTone}
                scene="watchdog"
                icon={<ShieldOff className="h-5 w-5" />}
                dark={dark}
                refreshing={refreshingKey === 'watchdog'}
                onRefresh={() =>
                  pulseRefresh('watchdog', tr ? 'Watchdog entegrasyon durumu yenilendi.' : 'Watchdog refreshed.')
                }
              >
                <div className="grid grid-cols-3 gap-2.5">
                  <HubStatBox
                    value={events.length}
                    label={tr ? 'Erişilemeyen' : 'Unavailable'}
                    tone={events.length > 0 ? 'warn' : 'neutral'}
                  />
                  <HubStatBox value={recent.length + 1} label={tr ? 'Yeniden yükleme' : 'Reloads'} />
                  <HubStatBox
                    value={snapshot.watchdog.ignoredCount ?? 0}
                    label={tr ? 'Yok sayılan' : 'Ignored'}
                  />
                </div>

                <div className="pt-1 text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                  {tr ? 'ULAŞILAMAYAN ENTEGRASYONLAR' : 'UNAVAILABLE INTEGRATIONS'}
                </div>
                <div className="space-y-2">
                  {events.length === 0 ? (
                    <HubRow
                      tone="good"
                      icon={<CheckCircle2 className="h-4 w-4" />}
                      primary={tr ? 'Tüm entegrasyonlar sağlıklı' : 'All integrations healthy'}
                    />
                  ) : (
                    events.map((ev) => {
                      const isBad = ev.kind === 'gave_up' || ev.kind === 'reload_failed';
                      const rightText =
                        ev.kind === 'gave_up'
                          ? tr
                            ? 'Vazgeçildi'
                            : 'Given up'
                          : ev.kind === 'grace_period'
                            ? tr
                              ? 'Bekleme süresi'
                              : 'Grace period'
                            : `${ev.attempts}/${ev.maxAttempts ?? 3} ${tr ? 'deneme' : 'reloads'}`;

                      return (
                        <HubRow
                          key={ev.id}
                          tone={isBad ? 'bad' : 'warn'}
                          icon={<Puzzle className="h-4 w-4" />}
                          primary={ev.integration}
                          secondary={`${ev.domain ?? ev.entryId} · ${ev.durationLabel ?? ev.details}`}
                          rightPrimary={rightText}
                          action={
                            <div className="flex items-center gap-1.5">
                              {isBad &&
                                renderAiBtn({
                                  module: 'watchdog',
                                  integration: ev.integration,
                                  severity: 'critical',
                                  title: `Watchdog ${ev.integration} entegrasyonundan vazgeçti`,
                                  rawError: ev.details,
                                })}
                              <button
                                type="button"
                                title={tr ? 'Entegrasyonu yeniden yükle' : 'Reload integration'}
                                onClick={() => {
                                  onUpdateSnapshot((prev) => ({
                                    ...prev,
                                    watchdog: {
                                      ...prev.watchdog,
                                      events: prev.watchdog.events.filter((item) => item.id !== ev.id),
                                      recentReloads: [
                                        {
                                          ...ev,
                                          id: `reload-${Date.now()}`,
                                          kind: 'reloaded' as const,
                                          attempts: 1,
                                          relativeTime: tr ? 'Az önce' : 'Just now',
                                          details: `${ev.domain ?? ev.entryId} · manuel reload`,
                                        },
                                        ...(prev.watchdog.recentReloads ?? []),
                                      ].slice(0, 5),
                                    },
                                  }));
                                  pulseRefresh(
                                    'watchdog',
                                    tr
                                      ? `${ev.integration} manuel olarak yeniden yüklendi.`
                                      : `${ev.integration} reloaded.`
                                  );
                                }}
                                className="grid h-8 w-8 place-items-center rounded-full border border-red-200 bg-white text-[#d1383e] transition-colors hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300"
                              >
                                <RotateCw className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          }
                        />
                      );
                    })
                  )}
                </div>

                <div className="pt-1 text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                  {tr ? 'SON YENİDEN YÜKLEMELER' : 'RECENT RELOADS'}
                </div>
                <div className="space-y-2">
                  {recent.map((r) => {
                    const isBad = r.kind === 'gave_up' || r.kind === 'reload_failed';
                    return (
                      <HubRow
                        key={r.id}
                        tone={isBad ? 'bad' : 'neutral'}
                        icon={isBad ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                        primary={r.integration}
                        secondary={r.details}
                        rightPrimary={
                          isBad
                            ? tr
                              ? 'Vazgeçildi'
                              : 'Given up'
                            : tr
                              ? 'Yenilendi'
                              : 'Reloaded'
                        }
                        rightSecondary={r.relativeTime}
                      />
                    );
                  })}
                </div>
              </HubCard>
            );
          })()}

          {/* Automation Monitor Card matching card-automation-monitor_7a55a444.png */}
          <div className="space-y-5">
            {(() => {
              const failedAutos = snapshot.automations;
              const linked = snapshot.automationLinkedEntities ?? [];
              const totalProblems = failedAutos.length + linked.length;
              const autoTone: Tone = failedAutos.length > 0 ? 'bad' : linked.length > 0 ? 'warn' : 'good';

              return (
                <HubCard
                  title={tr ? 'Otomasyon İzleyici' : 'Automation Monitor'}
                  subtitle={
                    failedAutos[0]?.lastTriggered
                      ? tr
                        ? `Son hata ${failedAutos[0].lastTriggered}`
                        : `Last failure ${failedAutos[0].lastTriggered}`
                      : tr
                        ? 'Kesintisiz çalışıyor'
                        : 'Operating cleanly'
                  }
                  statusText={
                    totalProblems > 0
                      ? tr
                        ? `${totalProblems} sorun`
                        : `${totalProblems} problems`
                      : tr
                        ? 'Sorunsuz'
                        : 'Healthy'
                  }
                  tone={autoTone}
                  scene="automations"
                  icon={<Bot className="h-5 w-5" />}
                  dark={dark}
                  refreshing={refreshingKey === 'automations'}
                  onRefresh={() =>
                    pulseRefresh(
                      'automations',
                      tr ? 'Otomasyon izleme kayıtları güncellendi.' : 'Automation monitor refreshed.'
                    )
                  }
                >
                  <div className="grid grid-cols-2 gap-2.5">
                    <HubStatBox
                      horizontal
                      tone={failedAutos.length > 0 ? 'bad' : 'good'}
                      icon={
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-[#ead2d2] text-[#c9373d] dark:bg-red-900/50 dark:text-red-300">
                          <Bot className="h-4 w-4" />
                        </div>
                      }
                      value={failedAutos.length}
                      label={tr ? 'Başarısız otomasyon' : 'Failed automations'}
                    />
                    <HubStatBox
                      horizontal
                      tone={linked.length > 0 ? 'warn' : 'good'}
                      icon={
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-[#ecdcb8] text-[#bd7b06] dark:bg-amber-900/50 dark:text-amber-300">
                          <Link2 className="h-4 w-4" />
                        </div>
                      }
                      value={linked.length}
                      label={tr ? 'Erişilemeyen bağlı varlık' : 'Unavailable linked entities'}
                    />
                  </div>

                  {/* Collapsible Failed Automations Header + Clear all */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setAutoShowFailed((v) => !v)}
                      className="inline-flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>{tr ? 'BAŞARISIZ OTOMASYONLAR' : 'FAILED AUTOMATIONS'}</span>
                    </button>

                    <div className="flex items-center gap-2">
                      {failedAutos.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSnapshot((prev) => ({ ...prev, automations: [] }));
                            pulseRefresh(
                              'automations',
                              tr ? 'Başarısız otomasyon kayıtları temizlendi.' : 'Failed automations cleared.'
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#f1f3f5] px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <ListChecks className="h-3.5 w-3.5 text-sky-600" />
                          <span>{tr ? 'Tümünü temizle' : 'Clear all'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAutoShowFailed((v) => !v)}
                        className="inline-flex items-center gap-1 font-mono text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400"
                      >
                        <span>
                          {failedAutos.length}/{failedAutos.length}
                        </span>
                        {autoShowFailed ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {autoShowFailed && failedAutos.length > 0 && (
                    <div className="space-y-2">
                      {failedAutos.map((a) => (
                        <HubRow
                          key={a.id}
                          tone="bad"
                          icon={<Bot className="h-4 w-4" />}
                          primary={a.name}
                          secondary={a.lastError}
                          rightPrimary={`${a.consecutiveFailures}×`}
                          action={renderAiBtn({
                            module: 'automations',
                            integration: 'Automation Monitor',
                            severity: 'warning',
                            title: `${a.name} (${a.consecutiveFailures}× hata)`,
                            rawError: a.lastError,
                          })}
                        />
                      ))}
                    </div>
                  )}

                  {/* Collapsible Unavailable Linked Entities */}
                  <button
                    type="button"
                    onClick={() => setAutoShowLinked((v) => !v)}
                    className="flex w-full items-center justify-between pt-1 text-left"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-slate-600 dark:text-slate-300">
                      <Link2 className="h-3.5 w-3.5" />
                      <span>
                        {tr ? 'BAĞLI ERİŞİLEMEYEN VARLIKLAR' : 'UNAVAILABLE LINKED ENTITIES'}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {linked.length}/{linked.length}
                      </span>
                      {autoShowLinked ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </button>

                  {autoShowLinked && linked.length > 0 && (
                    <div className="space-y-2">
                      {linked.map((le) => (
                        <HubRow
                          key={le.entityId}
                          tone="warn"
                          monoPrimary
                          icon={<Link2 className="h-4 w-4" />}
                          primary={le.entityId}
                          secondary={le.automationName}
                          rightPrimary={le.state}
                        />
                      ))}
                    </div>
                  )}
                </HubCard>
              );
            })()}

            {/* System Logs Card */}
            {(() => {
              const frequent = snapshot.logs.groups.filter(
                (g) => g.errors24h >= snapshot.logs.errorThreshold
              );
              const totalFreq = frequent.reduce((s, g) => s + g.errors24h, 0);
              const logTone: Tone = frequent.length > 0 ? 'bad' : 'good';
              return (
                <HubCard
                  title={tr ? 'Sistem Günlükleri' : 'System Logs'}
                  subtitle={
                    tr
                      ? `24 saatlik eşik ≥ ${snapshot.logs.errorThreshold} hata`
                      : `24h threshold ≥ ${snapshot.logs.errorThreshold} errors`
                  }
                  statusText={
                    totalFreq > 0
                      ? tr
                        ? `${totalFreq} sık hata`
                        : `${totalFreq} frequent errors`
                      : tr
                        ? 'Temiz'
                        : 'Clean'
                  }
                  tone={logTone}
                  scene="logs"
                  icon={<FileWarning className="h-5 w-5" />}
                  dark={dark}
                >
                  <div className="space-y-2">
                    {snapshot.logs.groups.map((g) => (
                      <div
                        key={g.domain}
                        className={`rounded-xl p-3 ${
                          g.errors24h >= snapshot.logs.errorThreshold
                            ? 'bg-[#f6e9e9] dark:bg-red-950/35'
                            : 'bg-[#f1f3f5] dark:bg-slate-800/65'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                            {g.domain} · ×{g.errors24h}
                          </span>
                          {renderAiBtn({
                            module: 'logs',
                            integration: g.domain,
                            severity: g.errors24h >= snapshot.logs.errorThreshold ? 'critical' : 'warning',
                            title: `${g.domain} son 24 saatte ${g.errors24h} hata üretti`,
                            rawError: g.sampleMessage,
                          })}
                        </div>
                        <p className="mt-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:bg-slate-950/70 dark:text-slate-300">
                          {g.sampleMessage}
                        </p>
                      </div>
                    ))}
                  </div>
                </HubCard>
              );
            })()}
          </div>
        </div>
      )}

      {/* ───────────────────────────── MAINTENANCE GROUP ───────────────────────────── */}
      {activeGroup === 'maintenance' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Marketplace Updates Card matching card-marketplace_f2815871.png */}
          {(() => {
            const updates = snapshot.updates.marketplaceUpdates;
            const failed = snapshot.updates.failedChecks ?? [];
            const mTone: Tone = updates.length > 0 || failed.length > 0 ? 'warn' : 'good';

            return (
              <HubCard
                title={tr ? 'Pazar Yeri Güncellemeleri' : 'Marketplace updates'}
                subtitle={
                  tr
                    ? `${snapshot.updates.checkedAgo ?? '3 saat önce'} kontrol edildi · sonraki ${
                        snapshot.updates.nextCheckIn ?? '21 saat'
                      }`
                    : `Checked ${snapshot.updates.checkedAgo ?? '3h ago'} · next in ${
                        snapshot.updates.nextCheckIn ?? '21h'
                      }`
                }
                statusText={
                  updates.length === 0 && failed.length === 0
                    ? tr
                      ? 'Tüm paketler güncel'
                      : 'Up to date'
                    : tr
                      ? `${updates.length} güncelleme · ${failed.length} hata`
                      : `${updates.length} updates · ${failed.length} failed`
                }
                tone={mTone}
                scene="marketplace"
                icon={<PackageCheck className="h-5 w-5" />}
                dark={dark}
                refreshing={refreshingKey === 'marketplace'}
                onRefresh={() =>
                  pulseRefresh(
                    'marketplace',
                    tr ? 'HACS / Pazar yeri güncellemeleri kontrol edildi.' : 'Marketplace checked.'
                  )
                }
              >
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-xs font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                    {tr ? 'MEVCUT GÜNCELLEMELER' : 'UPDATES AVAILABLE'} ·{' '}
                    <span className="font-mono tabular-nums">{updates.length}</span>
                  </span>

                  {updates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSnapshot((prev) => ({
                          ...prev,
                          updates: { ...prev.updates, marketplaceUpdates: [] },
                        }));
                        pulseRefresh(
                          'marketplace',
                          tr
                            ? `${updates.length} bileşen başarıyla güncellendi.`
                            : `Updated ${updates.length} items.`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-sky-400 bg-white px-3 py-1 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-50 dark:border-sky-600 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {tr ? `Tümünü güncelle (${updates.length})` : `Update all (${updates.length})`}
                      </span>
                    </button>
                  )}
                </div>

                {updates.length === 0 ? (
                  <HubRow
                    tone="good"
                    icon={<CheckCircle2 className="h-4 w-4" />}
                    primary={tr ? 'Tüm HACS bileşenleri güncel' : 'All HACS packages up to date'}
                  />
                ) : (
                  <div className="space-y-2">
                    {updates.map((u) => (
                      <HubRow
                        key={u.title}
                        tone="neutral"
                        icon={<Download className="h-4 w-4 text-[#2563eb] dark:text-sky-400" />}
                        primary={u.title}
                        secondary={`${u.current} → ${u.latest}`}
                        action={
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateSnapshot((prev) => ({
                                ...prev,
                                updates: {
                                  ...prev.updates,
                                  marketplaceUpdates: prev.updates.marketplaceUpdates.filter(
                                    (item) => item.title !== u.title
                                  ),
                                },
                              }));
                              pulseRefresh(
                                'marketplace',
                                tr ? `${u.title} (${u.latest}) güncellendi.` : `Updated ${u.title}.`
                              );
                            }}
                            aria-label={`Update ${u.title}`}
                            className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-white hover:text-sky-600 dark:hover:bg-slate-700"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        }
                      />
                    ))}
                  </div>
                )}

                {failed.length > 0 && (
                  <>
                    <div className="pt-1 text-xs font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                      {tr ? 'KONTROL EDİLEMEDİ' : 'COULD NOT BE CHECKED'}
                    </div>
                    <div className="space-y-2">
                      {failed.map((f) => (
                        <HubRow
                          key={f.repo}
                          tone="warn"
                          icon={<AlertTriangle className="h-4 w-4" />}
                          primary={f.repo}
                          secondary={f.error}
                          action={renderAiBtn({
                            module: 'marketplace',
                            integration: f.repo,
                            severity: 'warning',
                            title: `HACS deposu erişilemiyor: ${f.repo} (${f.error})`,
                            rawError: `Marketplace refresh failed for repository '${f.repo}' with error: ${f.error}`,
                          })}
                        />
                      ))}
                    </div>
                  </>
                )}
              </HubCard>
            );
          })()}

          {/* Git Sync Card matching card-git-sync_932c5500.png */}
          {(() => {
            const g = snapshot.gitSync;
            const liveChangedFiles = gitStatus
              ? gitStatus.changedFiles.map((f) => `${f.status} ${f.path}`)
              : g.changedFileList ?? [];
            const liveChangedCount = gitStatus ? gitStatus.changedFiles.length : g.changedFiles;
            const liveBranch = gitStatus?.branch || g.branch;
            const liveRemoteLabel =
              gitStatus?.webUrl?.replace('https://github.com/', '') ||
              g.remoteRepo ||
              'homeassistant-config';
            const liveCommitHash = gitStatus?.lastCommit?.shortHash || g.lastCommitHash || '3f9c2ab';
            const liveCommitMsg =
              gitStatus?.lastCommit?.message || g.lastCommitMessage || 'chore(config): automated sync';
            const liveCommitAgo = gitStatus?.lastCommit?.relativeTime || g.lastCommitAgo || '42 dk önce';

            const gTone: Tone = g.lastError ? 'bad' : liveChangedCount > 0 ? 'warn' : 'good';

            return (
              <HubCard
                title="Git Sync"
                subtitle={`${liveBranch} → ${liveRemoteLabel}`}
                statusText={
                  g.lastError
                    ? tr
                      ? 'Hata'
                      : 'Error'
                    : liveChangedCount > 0
                      ? tr
                        ? 'Değişiklik var'
                        : 'Changes'
                      : tr
                        ? 'Temiz'
                        : 'Clean'
                }
                tone={gTone}
                scene="git"
                icon={<GitBranch className="h-5 w-5" />}
                dark={dark}
                refreshing={refreshingKey === 'git'}
                onRefresh={() => {
                  onRefreshGitStatus?.();
                  pulseRefresh('git', tr ? 'Git çalışma ağacı tarandı.' : 'Git tree refreshed.');
                }}
                headerAction={
                  onOpenGitHubPush ? (
                    <button
                      type="button"
                      onClick={onOpenGitHubPush}
                      className="inline-flex h-6 items-center gap-1 rounded-full bg-white/75 px-2 text-[11px] font-semibold text-sky-800 ring-1 ring-white/80 backdrop-blur-xs transition-colors hover:bg-white dark:bg-white/12 dark:text-sky-200 dark:ring-white/20 dark:hover:bg-white/20"
                    >
                      <UploadCloud className="h-3 w-3" />
                      <span>{tr ? 'Ayarla' : 'Setup'}</span>
                    </button>
                  ) : undefined
                }
              >
                <div className="rounded-xl bg-[#f1f3f5] p-3.5 dark:bg-slate-800/70">
                  <div className="text-[11px] font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
                    {tr ? 'SON COMMIT' : 'LAST COMMIT'}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {liveCommitMsg}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {liveCommitHash} · {liveCommitAgo}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setGitShowFiles((v) => !v)}
                  className="flex w-full items-center justify-between pt-0.5 text-left text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    {gitShowFiles ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    <span>{tr ? 'Değişen dosyalar' : 'Changed files'}</span>
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {liveChangedCount} {tr ? 'dosya' : 'files'}
                  </span>
                </button>

                {gitShowFiles && liveChangedFiles.length > 0 && (
                  <div className="max-h-40 space-y-1 overflow-y-auto pl-5 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {liveChangedFiles.map((f) => (
                      <div key={f} className="truncate">
                        {f}
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-2">
                      <UploadCloud className="h-4 w-4 text-slate-400" />
                      <span>{tr ? 'Son push' : 'Last push'}</span>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {g.lastPushAgo ?? liveCommitAgo}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-2">
                      <Layers className="h-4 w-4 text-slate-400" />
                      <span>{tr ? 'Pano dışa aktarma' : 'Dashboard export'}</span>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {g.lastExportAgo ?? '6 saat önce'} · {g.exportFilesCount ?? 3}{' '}
                      {tr ? 'dosya' : 'files'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={gitPushing}
                    onClick={async () => {
                      if (onQuickGitPush) {
                        await onQuickGitPush();
                      } else if (onOpenGitHubPush) {
                        onOpenGitHubPush();
                      }
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-sky-400 bg-white px-3.5 py-2 text-xs font-semibold text-sky-600 transition-colors hover:bg-sky-50 disabled:opacity-50 dark:border-sky-600 dark:bg-slate-900 dark:text-sky-400 dark:hover:bg-slate-800"
                  >
                    <GitCommit className="h-3.5 w-3.5" />
                    <span>
                      {gitPushing
                        ? tr
                          ? 'Yükleniyor...'
                          : 'Pushing...'
                        : tr
                          ? "GitHub'a Yükle"
                          : 'Commit & push'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSnapshot((prev) => ({
                        ...prev,
                        gitSync: {
                          ...prev.gitSync,
                          lastExportAgo: tr ? 'Az önce' : 'Just now',
                          exportFilesCount: (prev.gitSync.exportFilesCount ?? 3) + 1,
                        },
                      }));
                      pulseRefresh(
                        'git',
                        tr ? 'Lovelace panoları YAML olarak dışa aktarıldı.' : 'Dashboards exported.'
                      );
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-sky-400 bg-white px-3.5 py-2 text-xs font-semibold text-sky-600 transition-colors hover:bg-sky-50 dark:border-sky-600 dark:bg-slate-900 dark:text-sky-400 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{tr ? 'Panoları dışa aktar' : 'Export dashboards'}</span>
                  </button>
                </div>
              </HubCard>
            );
          })()}

          {/* Backups Card */}
          {(() => {
            const bk = snapshot.backups;
            const bkTone: Tone = bk.lastFailed
              ? 'bad'
              : bk.lastSuccessHoursAgo > bk.maxAgeHours
                ? 'warn'
                : 'good';
            const history = bk.dailyHistory ?? [];

            return (
              <HubCard
                title={tr ? 'Yedeklemeler' : 'Backups'}
                subtitle={
                  tr
                    ? `Sonraki otomatik yedekleme ${bk.nextBackupInHours} saat içinde`
                    : `Next backup in ${bk.nextBackupInHours}h`
                }
                statusText={
                  bk.lastFailed
                    ? tr
                      ? 'Son yedekleme başarısız'
                      : 'Backup failed'
                    : tr
                      ? `${bk.lastSuccessHoursAgo} sa önce alındı`
                      : `${bk.lastSuccessHoursAgo}h ago`
                }
                tone={bkTone}
                scene="backups"
                icon={<HardDriveDownload className="h-5 w-5" />}
                dark={dark}
                onAiDiagnose={
                  bkTone !== 'good'
                    ? () =>
                        onDiagnoseTelemetry({
                          module: 'backups',
                          integration: 'Backup',
                          severity: 'warning',
                          title: 'Yedekleme gecikmesi / disk uyarısı',
                          rawError: `Last backup ${bk.lastSuccessHoursAgo}h ago (threshold ${bk.maxAgeHours}h)`,
                        })
                    : undefined
                }
              >
                <div className="rounded-xl bg-[#f1f3f5] p-3 dark:bg-slate-800/70">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                    <span>{tr ? 'Son 14 Gün Yedekleme Geçmişi' : '14-Day Backup History'}</span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-400">100%</span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-14 gap-1">
                    {history.map((day, i) => (
                      <div
                        key={i}
                        className={`h-4 rounded ${
                          day === 'bad'
                            ? 'bg-[#e5484d]'
                            : day === 'skip'
                              ? 'bg-amber-400'
                              : 'bg-[#43a047]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </HubCard>
            );
          })()}

          {/* Purge Card */}
          {snapshot.purge && (
            <HubCard
              title={tr ? 'Temizlik (Purge)' : 'Purge'}
              subtitle={
                tr
                  ? `${snapshot.purge.lastRunHoursAgo} sa önce · Her gece çalışır`
                  : `${snapshot.purge.lastRunHoursAgo}h ago · Every night`
              }
              statusText={`${snapshot.purge.deletedFiles} ${tr ? 'dosya silindi' : 'deleted'}, ${snapshot.purge.freedMb.toFixed(2)} MB`}
              tone={snapshot.purge.errorsCount > 0 ? 'warn' : 'good'}
              scene="purge"
              icon={<Trash2 className="h-5 w-5" />}
              dark={dark}
            >
              <div className="grid grid-cols-3 gap-2.5">
                <HubStatBox
                  value={snapshot.purge.deletedFiles}
                  label={tr ? 'Silinen dosya' : 'Deleted files'}
                />
                <HubStatBox
                  value={`${snapshot.purge.freedMb.toFixed(2)} MB`}
                  label={tr ? 'Açılan alan' : 'Freed space'}
                  tone="good"
                />
                <HubStatBox
                  value={`${snapshot.purge.maxAgeDays} g`}
                  label={tr ? 'Saklama kuralı' : 'Max age'}
                />
              </div>
            </HubCard>
          )}
        </div>
      )}

      {/* ───────────────────────────── DEVICES GROUP ───────────────────────────── */}
      {activeGroup === 'devices' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Batteries Card matching card-batteries_45fac8b1.png */}
          {(() => {
            const lowCount = snapshot.batteries.filter((b) => b.low).length;
            const unavailCount = snapshot.batteries.filter((b) => b.unavailable).length;
            const bTone: Tone = unavailCount > 0 || lowCount >= 3 ? 'bad' : lowCount > 0 ? 'warn' : 'good';

            return (
              <HubCard
                title={tr ? 'Piller' : 'Batteries'}
                subtitle={`${snapshot.batteries.length} ${tr ? 'pil sensörü izleniyor' : 'battery sensors tracked'}`}
                statusText={
                  tr
                    ? `${lowCount} düşük · ${unavailCount} erişilemiyor`
                    : `${lowCount} low · ${unavailCount} unavailable`
                }
                tone={bTone}
                scene="batteries"
                icon={<BatteryWarning className="h-5 w-5" />}
                dark={dark}
                aiLabel={t.analyzeWithAi}
                onAiDiagnose={() => {
                  const firstLow = snapshot.batteries.find((b) => b.low || b.unavailable);
                  if (firstLow) {
                    onDiagnoseTelemetry({
                      module: 'batteries',
                      integration: 'Battery Monitor',
                      severity: 'warning',
                      title: `${firstLow.name} düşük/erişilemeyen pil uyarısı`,
                      rawError: `Device '${firstLow.name}' (${firstLow.room ?? ''}) ${firstLow.batteryType}: level=${firstLow.level ?? 'unavailable'}, note=${firstLow.statusNote ?? ''}`,
                    });
                  }
                }}
              >
                <div className="space-y-2">
                  {snapshot.batteries.map((bat) => {
                    const rowTone = bat.unavailable
                      ? 'bad'
                      : bat.level !== null && bat.level <= 12
                        ? 'bad'
                        : bat.low
                          ? 'warn'
                          : 'neutral';
                    const pct = bat.level ?? 0;
                    const barColor =
                      rowTone === 'bad'
                        ? 'bg-[#e5484d]'
                        : rowTone === 'warn'
                          ? 'bg-[#f5a623]'
                          : 'bg-[#43a047]';

                    const subParts = [bat.room, bat.batteryType, bat.statusNote].filter(Boolean);

                    return (
                      <HubRow
                        key={bat.id}
                        tone={rowTone}
                        icon={
                          bat.unavailable ? (
                            <HelpCircle className="h-4 w-4" />
                          ) : bat.low ? (
                            <BatteryLow className="h-4 w-4" />
                          ) : (
                            <BatteryWarning className="h-4 w-4" />
                          )
                        }
                        primary={bat.name}
                        secondary={
                          subParts.length > 0
                            ? subParts.join(' · ')
                            : bat.daysRemaining
                              ? `≈ ${bat.daysRemaining} ${tr ? 'gün kaldı' : 'd left'}`
                              : bat.batteryType
                        }
                        action={
                          <div className="flex w-20 flex-col items-end gap-1">
                            <span
                              className={`font-mono text-xs font-bold tabular-nums ${
                                rowTone === 'bad'
                                  ? 'text-[#a1272b] dark:text-red-300'
                                  : rowTone === 'warn'
                                    ? 'text-[#925902] dark:text-amber-300'
                                    : 'text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {bat.unavailable
                                ? tr
                                  ? 'Erişilemiyor'
                                  : 'Unavailable'
                                : bat.level === null
                                  ? tr
                                    ? 'Düşük'
                                    : 'Low'
                                  : `${bat.level} %`}
                            </span>
                            {bat.level !== null && (
                              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                              </div>
                            )}
                          </div>
                        }
                      />
                    );
                  })}
                </div>
              </HubCard>
            );
          })()}

          {/* Orphan Entities Card matching orphans-card_d5426750.png + Silent Devices */}
          <div className="space-y-5">
            <HubCard
              title={tr ? 'Yetim Varlıklar' : 'Orphan Entities'}
              subtitle={tr ? '2 dakika önce tarandı' : 'Scanned 2 minutes ago'}
              statusText={
                activeOrphans.length > 0
                  ? tr
                    ? `${activeOrphans.length} yetim`
                    : `${activeOrphans.length} orphans`
                  : tr
                    ? 'Temiz'
                    : 'Clean'
              }
              tone={activeOrphans.length > 0 ? 'warn' : 'good'}
              scene="orphans"
              icon={<Ghost className="h-5 w-5" />}
              dark={dark}
              refreshing={refreshingKey === 'orphans'}
              onRefresh={() =>
                pulseRefresh('orphans', tr ? 'Kayıt defteri yetim taraması yenilendi.' : 'Orphans rescanned.')
              }
            >
              <div className="grid grid-cols-3 gap-2.5">
                <HubStatBox
                  value={activeOrphans.length}
                  label={tr ? 'Yetim' : 'Orphans'}
                  tone={activeOrphans.length > 0 ? 'warn' : 'neutral'}
                />
                <HubStatBox value={snapshot.orphans.removedCount ?? 0} label={tr ? 'Kaldırıldı' : 'Removed'} />
                <HubStatBox value={snapshot.orphans.ignoredCount ?? 0} label={tr ? 'Yok sayıldı' : 'Ignored'} />
              </div>

              {/* Search & Integration Dropdown */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <div className="relative min-w-[160px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={orphanSearch}
                    onChange={(e) => setOrphanSearch(e.target.value)}
                    placeholder={tr ? 'Ara...' : 'Search...'}
                    aria-label={tr ? 'Yetim varlık ara' : 'Search orphan entities'}
                    className="w-full rounded-full border border-slate-200 bg-[#f1f3f5] py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-sky-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <select
                  value={orphanIntegration}
                  onChange={(e) => setOrphanIntegration(e.target.value)}
                  aria-label={tr ? 'Entegrasyon filtresi' : 'Filter by integration'}
                  className="rounded-full border border-slate-200 bg-[#f1f3f5] px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="all">{tr ? 'Tüm entegrasyonlar' : 'All integrations'}</option>
                  {orphanIntegrations.map((integ) => (
                    <option key={integ} value={integ}>
                      {integ}
                    </option>
                  ))}
                </select>
              </div>

              {/* Reason Filter Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOrphanReasonFilter('all')}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    orphanReasonFilter === 'all'
                      ? 'border border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                      : 'bg-[#eef0f2] text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {tr ? 'Tümü' : 'All'} {activeOrphans.length}
                </button>
                {(Object.keys(reasonCounts) as OrphanReason[]).map((reason) => {
                  const cnt = reasonCounts[reason];
                  if (cnt === 0) return null;
                  const active = orphanReasonFilter === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setOrphanReasonFilter(reason)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                          : 'bg-[#eef0f2] text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {ORPHAN_REASON_LABELS[lang][reason]} {cnt}
                    </button>
                  );
                })}
              </div>

              {/* Select All + Bulk Actions */}
              {filteredOrphans.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-0.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={
                        filteredOrphans.length > 0 &&
                        filteredOrphans.every((o) => selectedOrphans.includes(o.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedOrphans(filteredOrphans.map((o) => o.id));
                        } else {
                          setSelectedOrphans([]);
                        }
                      }}
                      className="h-4 w-4 rounded accent-sky-600"
                    />
                    <span>
                      {tr
                        ? `Gösterilen ${filteredOrphans.length} varlığı seç`
                        : `Select the ${filteredOrphans.length} shown`}
                    </span>
                  </label>

                  {selectedOrphans.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const count = selectedOrphans.length;
                          onUpdateSnapshot((prev) => ({
                            ...prev,
                            orphans: {
                              ...prev.orphans,
                              removedCount: (prev.orphans.removedCount ?? 0) + count,
                              items: (prev.orphans.items ?? []).map((item) =>
                                selectedOrphans.includes(item.id) ? { ...item, removed: true } : item
                              ),
                            },
                          }));
                          setSelectedOrphans([]);
                          pulseRefresh(
                            'orphans',
                            tr ? `${count} yetim varlık kaldırıldı.` : `Removed ${count} orphan entities.`
                          );
                        }}
                        className="rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                      >
                        {tr ? `Kaldır (${selectedOrphans.length})` : `Remove (${selectedOrphans.length})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const count = selectedOrphans.length;
                          onUpdateSnapshot((prev) => ({
                            ...prev,
                            orphans: {
                              ...prev.orphans,
                              ignoredCount: (prev.orphans.ignoredCount ?? 0) + count,
                              items: (prev.orphans.items ?? []).map((item) =>
                                selectedOrphans.includes(item.id) ? { ...item, ignored: true } : item
                              ),
                            },
                          }));
                          setSelectedOrphans([]);
                          pulseRefresh(
                            'orphans',
                            tr ? `${count} varlık yok sayıldı.` : `Ignored ${count} entities.`
                          );
                        }}
                        className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {tr ? 'Yok say' : 'Ignore'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Orphan Rows */}
              <div className="space-y-2">
                {filteredOrphans.length === 0 ? (
                  <HubRow
                    tone="good"
                    icon={<Check className="h-4 w-4" />}
                    primary={tr ? 'Gösterilecek yetim varlık yok' : 'No orphan entities matching filter'}
                  />
                ) : (
                  filteredOrphans.map((item) => {
                    const isCriticalReason =
                      item.reason === 'integration_removed' ||
                      item.reason === 'not_loaded' ||
                      item.reason === 'not_provided';
                    const checked = selectedOrphans.includes(item.id);
                    return (
                      <HubRow
                        key={item.id}
                        tone={isCriticalReason ? 'bad' : 'warn'}
                        leading={
                          <input
                            type="checkbox"
                            checked={checked}
                            aria-label={`Select ${item.name}`}
                            onChange={(e) => {
                              setSelectedOrphans((prev) =>
                                e.target.checked
                                  ? [...prev, item.id]
                                  : prev.filter((id) => id !== item.id)
                              );
                            }}
                            className="h-4 w-4 shrink-0 rounded accent-sky-600"
                          />
                        }
                        icon={
                          item.reason === 'not_provided' ? (
                            <Ghost className="h-4 w-4" />
                          ) : item.reason === 'unavailable' ? (
                            <Link2 className="h-4 w-4" />
                          ) : item.reason === 'unknown' ? (
                            <HelpCircle className="h-4 w-4" />
                          ) : (
                            <Puzzle className="h-4 w-4" />
                          )
                        }
                        primary={item.name}
                        secondary={`${item.entityId} · ${item.integration}`}
                        rightPrimary={ORPHAN_REASON_LABELS[lang][item.reason]}
                        rightSecondary={item.durationLabel}
                        action={
                          item.usedByCount ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#ecdcb8] px-2.5 py-1 text-[11px] font-semibold text-[#7a5009] dark:bg-amber-900/50 dark:text-amber-200 whitespace-nowrap">
                              <Link2 className="h-3 w-3" />
                              <span>
                                {tr ? `${item.usedByCount} kullanım` : `Used by ${item.usedByCount}`}
                              </span>
                            </span>
                          ) : undefined
                        }
                      />
                    );
                  })
                )}
              </div>
            </HubCard>

            {/* Silent Devices Card */}
            {(() => {
              const silentCount = snapshot.silentDevices.filter((d) => d.silent).length;
              const sTone: Tone = silentCount > 0 ? 'warn' : 'good';
              return (
                <HubCard
                  title={tr ? 'Sessiz Cihazlar' : 'Silent Devices'}
                  subtitle={`${snapshot.silentDevices.length} ${tr ? 'cihaz izleniyor' : 'devices monitored'}`}
                  statusText={
                    silentCount > 0
                      ? tr
                        ? `${silentCount} sessiz`
                        : `${silentCount} silent`
                      : tr
                        ? 'Tümü aktif'
                        : 'All active'
                  }
                  tone={sTone}
                  scene="silent"
                  icon={<Radio className="h-5 w-5" />}
                  dark={dark}
                >
                  <div className="space-y-2">
                    {snapshot.silentDevices.map((dev) => (
                      <HubRow
                        key={dev.id}
                        tone={dev.silent ? 'warn' : 'neutral'}
                        icon={<Radio className="h-4 w-4" />}
                        primary={dev.name}
                        secondary={`${dev.protocol} · ${dev.lastSeenMinutesAgo} dk · LQI ${dev.signalLqi ?? '—'}`}
                        rightPrimary={dev.silent ? (tr ? 'Sessiz' : 'Silent') : tr ? 'Çevrimiçi' : 'Online'}
                        action={
                          dev.silent
                            ? renderAiBtn({
                                module: 'silent',
                                integration: dev.protocol,
                                severity: 'warning',
                                title: `${dev.name} (${dev.protocol}) ${dev.lastSeenMinutesAgo} dakikadır sessiz`,
                                rawError: `Device '${dev.name}' via ${dev.protocol} last heard ${dev.lastSeenMinutesAgo}m ago (LQI=${dev.signalLqi ?? 'unknown'}).`,
                              })
                            : undefined
                        }
                      />
                    ))}
                  </div>
                </HubCard>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
