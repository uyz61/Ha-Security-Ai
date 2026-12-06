import {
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
  FileWarning,
  Ghost,
  Globe,
  HardDriveDownload,
  HelpCircle,
  KeyRound,
  Link2,
  PackageCheck,
  Puzzle,
  Radio,
  Search,
  ShieldAlert,
  ShieldOff,
  Sparkles,
  UserX,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
import { fetchApiJson } from '../lib/safeFetch';

interface ModulesViewProps {
  lang: Language;
  dark: boolean;
  activeGroup: GroupId | 'all';
  onSelectGroup: (group: GroupId | 'all') => void;
  snapshot: SystemHubSnapshot;
  haUrl: string;
  haToken: string;
  onRefreshTelemetry: () => Promise<unknown>;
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

const GROUP_FILTERS: Array<GroupId | 'all'> = ['all', 'system', 'security', 'reliability', 'maintenance', 'devices'];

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
    tone === 'bad' ? '#dc2626' : tone === 'warn' ? '#d97706' : '#2563eb';

  return (
    <div className="flex flex-col items-center rounded-lg bg-slate-100/80 px-2 py-3 dark:bg-slate-800/70">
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
  onSelectGroup,
  snapshot,
  haUrl,
  haToken,
  onDiagnoseTelemetry,
  onRefreshTelemetry,
}: ModulesViewProps) {
  const t = UI_COPY[lang];
  const tr = lang === 'tr';
  const hasLiveData = (module: ModuleId | 'temperature' | 'network' | 'load' | 'cpu' | 'ram' | 'disk') =>
    snapshot.dataAvailability?.[module] !== false;

  const [refreshingKey, setRefreshingKey] = useState<string | null>(null);
  const [secExpanded, setSecExpanded] = useState(false);
  const [autoShowFailed, setAutoShowFailed] = useState(true);
  const [autoShowLinked, setAutoShowLinked] = useState(true);
  const [orphanSearch, setOrphanSearch] = useState('');
  const [orphanIntegration, setOrphanIntegration] = useState('all');
  const [orphanReasonFilter, setOrphanReasonFilter] = useState<'all' | OrphanReason>('all');
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [requestedUpdateIds, setRequestedUpdateIds] = useState<string[]>([]);
  const [updateError, setUpdateError] = useState<string | null>(null);

  useEffect(() => {
    if (!actionToast) return;
    const timer = window.setTimeout(() => setActionToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [actionToast]);

  useEffect(() => {
    const stillPending = requestedUpdateIds.filter((id) =>
      snapshot.updates.marketplaceUpdates.some((item) => 'id' in item && item.id === id)
    );
    if (stillPending.length !== requestedUpdateIds.length) {
      setRequestedUpdateIds(stillPending);
    }
  }, [snapshot.updates.marketplaceUpdates, requestedUpdateIds]);

  useEffect(() => {
    if (requestedUpdateIds.length === 0) return;
    const interval = window.setInterval(() => {
      void onRefreshTelemetry();
    }, 10000);
    return () => window.clearInterval(interval);
  }, [requestedUpdateIds.length, onRefreshTelemetry]);

  async function installHaUpdate(entityId: string) {
    setUpdateError(null);
    setRequestedUpdateIds((current) => (current.includes(entityId) ? current : [...current, entityId]));
    try {
      const { ok, data, status } = await fetchApiJson<{ ok?: boolean; error?: string }>('api/ha/update/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityId, haUrl, haToken }),
      });
      if (!ok || !data.ok) {
        setRequestedUpdateIds((current) => current.filter((id) => id !== entityId));
        throw new Error(data.error || `Home Assistant HTTP ${status}`);
      }
      setActionToast(
        tr
          ? 'Güncelleme isteği Home Assistant’a iletildi. İşlem bitince durum otomatik yenilenecek.'
          : 'Update request sent to Home Assistant. Status will refresh when the update completes.'
      );
      await onRefreshTelemetry();
    } catch (error) {
      setRequestedUpdateIds((current) => current.filter((id) => id !== entityId));
      setUpdateError(
        error instanceof Error ? error.message : tr ? 'Güncelleme başlatılamadı.' : 'Could not start update.'
      );
    }
  }

  async function refreshLiveData(key: string) {
    setRefreshingKey(key);
    try {
      await onRefreshTelemetry();
    } finally {
      setRefreshingKey((current) => (current === key ? null : current));
    }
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
        className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-50 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-slate-800 whitespace-nowrap"
      >
        <Sparkles className="h-3 w-3" />
        <span>{t.analyzeWithAi}</span>
      </button>
    );
  }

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

  const showGroup = (group: GroupId) => activeGroup === 'all' || activeGroup === group;

  return (
    <div className="space-y-5">
      {/* Category Segmented Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={tr ? 'Modül Kategorileri' : 'Module Categories'}
          className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          {GROUP_FILTERS.map((group) => {
            const active = activeGroup === group;
            return (
              <button
                key={group}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectGroup(group)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {group === 'all' ? (tr ? 'Tümü' : 'All') : GROUP_LABELS[lang][group]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dismissible Toast Banner */}
      {actionToast && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200"
        >
          <span>{actionToast}</span>
          <button
            type="button"
            onClick={() => setActionToast(null)}
            aria-label={tr ? 'Bildirimi kapat' : 'Close notice'}
            className="rounded p-0.5 hover:bg-sky-100 dark:hover:bg-sky-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ───────────────────────────── SYSTEM GROUP ───────────────────────────── */}
      {showGroup('system') && (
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
            const resourcesAvailable = hasLiveData('system');
            const cpuAvail = resourcesAvailable && (snapshot.dataAvailability?.cpu !== undefined ? hasLiveData('cpu') : true);
            const ramAvail = resourcesAvailable && (snapshot.dataAvailability?.ram !== undefined ? hasLiveData('ram') : true);
            const diskAvail = resourcesAvailable && (snapshot.dataAvailability?.disk !== undefined ? hasLiveData('disk') : true);
            const measuredTones: Tone[] = [
              ...(cpuAvail ? [tones[0]] : []),
              ...(ramAvail ? [tones[1]] : []),
              ...(diskAvail ? [tones[2]] : []),
              ...(hasLiveData('temperature') ? [tones[3]] : []),
            ];
            const cardTone: Tone =
              !resourcesAvailable || measuredTones.length === 0
                ? 'info'
                : measuredTones.includes('bad')
                  ? 'bad'
                  : measuredTones.includes('warn')
                    ? 'warn'
                    : 'good';

            return (
              <HubCard
                title={tr ? 'Sistem Kaynakları' : 'System Resources'}
                subtitle={
                  resourcesAvailable
                    ? `Home Assistant ${snapshot.haVersion} · OS ${snapshot.osVersion} · Load ${hasLiveData('load') ? r.load1m : '—'}`
                    : tr
                      ? 'Canlı kaynak ölçümleri alınamadı'
                      : 'Live resource measurements unavailable'
                }
                statusText={
                  !resourcesAvailable
                    ? tr ? 'Veri yok' : 'No data'
                    : cardTone === 'good'
                      ? tr ? 'Normal' : 'Normal'
                      : tr ? 'Yüksek yük' : 'High load'
                }
                tone={cardTone}
                icon={<Cpu className="h-4 w-4" />}
                dark={dark}
                refreshing={refreshingKey === 'resources'}
                onRefresh={() => refreshLiveData('resources')}
                aiLabel={resourcesAvailable ? t.analyzeWithAi : undefined}
                onAiDiagnose={
                  resourcesAvailable
                    ? () =>
                        onDiagnoseTelemetry({
                          module: 'system',
                          integration: 'System Monitor',
                          severity: cardTone === 'bad' ? 'critical' : 'warning',
                          title: `Sistem kaynak analizi (CPU ${r.cpuPercent}%, RAM ${r.ramPercent}%)`,
                          rawError: `CPU=${cpuAvail ? `${r.cpuPercent}%` : 'unknown'}, RAM=${ramAvail ? `${r.ramPercent}%` : 'unknown'}, Disk=${diskAvail ? `${r.diskPercent}%` : 'unknown'}, Temp=${hasLiveData('temperature') ? `${r.temperatureC}°C` : 'unknown'}, load_1m=${hasLiveData('load') ? r.load1m : 'unknown'}`,
                        })
                    : undefined
                }
              >
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <CpuGauge label="CPU" value={cpuAvail ? r.cpuPercent : 0} display={cpuAvail ? `${r.cpuPercent}%` : '—'} tone={cpuAvail ? tones[0] : 'info'} />
                  <CpuGauge label="RAM" value={ramAvail ? r.ramPercent : 0} display={ramAvail ? `${r.ramPercent}%` : '—'} tone={ramAvail ? tones[1] : 'info'} />
                  <CpuGauge label="Disk" value={diskAvail ? r.diskPercent : 0} display={diskAvail ? `${r.diskPercent}%` : '—'} tone={diskAvail ? tones[2] : 'info'} />
                  <CpuGauge
                    label={tr ? 'Sıcaklık' : 'Temp'}
                    value={hasLiveData('temperature') ? r.temperatureC : 0}
                    display={hasLiveData('temperature') ? `${r.temperatureC}°C` : '—'}
                    tone={hasLiveData('temperature') ? tones[3] : 'info'}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <HubStatBox
                    value={hasLiveData('network') ? `↓${r.networkInKbps} KB/s` : '—'}
                    label={tr ? 'Ağ indirme hızı' : 'Network inbound'}
                  />
                  <HubStatBox
                    value={hasLiveData('network') ? `↑${r.networkOutKbps} KB/s` : '—'}
                    label={tr ? 'Ağ yükleme hızı' : 'Network outbound'}
                  />
                </div>
              </HubCard>
            );
          })()}

          {/* Containers Card */}
          {(() => {
            const down = snapshot.containers.filter((c) => c.state === 'stopped' || c.state === 'error');
            const unknown = snapshot.containers.filter((c) => c.state === 'unknown');
            const running = snapshot.containers.filter((c) => c.state === 'started').length;
            const containersAvailable = hasLiveData('containers');
            const cTone: Tone = !containersAvailable ? 'info' : down.length > 0 ? 'bad' : unknown.length > 0 ? 'info' : 'good';
            return (
              <HubCard
                title={tr ? 'Konteynerler & Eklentiler' : 'Containers & Add-ons'}
                subtitle={containersAvailable ? `${running}/${snapshot.containers.length} ${tr ? 'aktif çalışıyor' : 'running'}` : tr ? 'Konteyner verisi yok' : 'No container data'}
                statusText={
                  !containersAvailable
                    ? tr ? 'Veri yok' : 'No data'
                    : down.length > 0
                      ? tr ? `${down.length} durdu` : `${down.length} stopped`
                      : unknown.length > 0
                        ? tr ? `${unknown.length} bilinmiyor` : `${unknown.length} unknown`
                        : tr ? 'Tümü çalışıyor' : 'All running'
                }
                tone={cTone}
                icon={<Box className="h-4 w-4" />}
                dark={dark}
                refreshing={refreshingKey === 'containers'}
                onRefresh={() => refreshLiveData('containers')}
              >
                <div className="space-y-2">
                  {snapshot.containers.length === 0 ? (
                    <HubRow
                      tone="info"
                      icon={<HelpCircle className="h-4 w-4" />}
                      primary={tr ? 'Supervisor eklenti listesi henüz alınamadı.' : 'Supervisor add-ons list is not available yet.'}
                    />
                  ) : (
                    snapshot.containers.map((c) => (
                      <HubRow
                        key={c.slug}
                        tone={c.state === 'error' || c.state === 'stopped' ? 'bad' : c.state === 'unknown' ? 'info' : 'neutral'}
                        icon={<Box className="h-4 w-4" />}
                        primary={c.name}
                        secondary={`v${c.version} · CPU ${c.cpuPercent == null ? '—' : `${c.cpuPercent.toFixed(1)}%`} · RAM ${c.memoryMb == null ? '—' : `${c.memoryMb} MB`}`}
                        rightPrimary={
                          c.state === 'started' ? (tr ? 'Çalışıyor' : 'Running') : c.state === 'stopped' ? (tr ? 'Durduruldu' : 'Stopped') : c.state === 'error' ? 'Error' : tr ? 'Bilinmiyor' : 'Unknown'
                        }
                        action={
                          c.state === 'stopped' || c.state === 'error'
                            ? renderAiBtn({
                                module: 'containers',
                                integration: c.name,
                                severity: 'critical',
                                title: `${c.name} konteyneri beklenmedik şekilde durdu`,
                                rawError: `Supervisor container ${c.slug} (v${c.version}) entered state '${c.state}'.`,
                              })
                            : undefined
                        }
                      />
                    ))
                  )}
                </div>
              </HubCard>
            );
          })()}

          {/* Database Recorder Card */}
          {(() => {
            const db = snapshot.database;
            const databaseAvailable = hasLiveData('database');
            const pct = databaseAvailable && db.maxSizeMb > 0 ? Math.min(100, Math.round((db.sizeMb / db.maxSizeMb) * 100)) : 0;
            const dbTone: Tone = !databaseAvailable ? 'info' : pct >= 90 ? 'warn' : pct >= 40 ? 'info' : 'good';
            const maxWriter = Math.max(...db.topWriters.map((w) => w.events24h), 1);
            return (
              <HubCard
                title={db.engine === 'Unknown' ? (tr ? 'Veritabanı' : 'Recorder') : `${db.engine} Recorder`}
                subtitle={
                  !databaseAvailable
                    ? tr ? 'MariaDB bağlantısı veya Recorder ölçümü yok' : 'MariaDB or Recorder metrics unavailable'
                    : `${db.keepDays > 0 ? `${db.keepDays} ${tr ? 'gün saklama' : 'days retention'} · ` : ''}${db.statesPerDay > 0 ? `${db.statesPerDay.toLocaleString()} ${tr ? 'kayıt/gün' : 'records/day'}` : tr ? 'Boyut ölçüldü' : 'Size measured'}`
                }
                statusText={databaseAvailable ? `${(db.sizeMb / 1024).toFixed(2)} GiB` : tr ? 'Ölçüm yok' : 'No data'}
                tone={dbTone}
                icon={<Database className="h-4 w-4" />}
                dark={dark}
                refreshing={refreshingKey === 'database'}
                onRefresh={() => refreshLiveData('database')}
                aiLabel={databaseAvailable ? (tr ? 'Analiz Et' : 'Analyze') : undefined}
                onAiDiagnose={
                  databaseAvailable
                    ? () =>
                        onDiagnoseTelemetry({
                          module: 'database',
                          integration: `Recorder (${db.engine})`,
                          severity: 'warning',
                          title: `${db.engine} veritabanı büyümesi (${db.sizeMb} MB)`,
                          rawError: `Recorder size=${db.sizeMb} MB; top writers: ${db.topWriters.map((w) => `${w.entityId}=${w.events24h}`).join(', ') || 'not available'}`,
                        })
                    : undefined
                }
              >
                {!databaseAvailable ? (
                  <HubRow
                    tone="info"
                    icon={<HelpCircle className="h-4 w-4" />}
                    primary={tr ? 'MariaDB bağlantısı veya Recorder boyut sensörü bulunamadı.' : 'MariaDB connection or Recorder size sensor not found.'}
                    secondary={db.connectionError || (tr ? 'Eklenti yapılandırmasında MariaDB bilgilerini kontrol edin.' : 'Check MariaDB credentials in add-on configuration.')}
                  />
                ) : (
                  <>
                    <div className="rounded-lg bg-slate-100/80 p-3 dark:bg-slate-800/70">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                        <span>{tr ? 'Veritabanı Boyutu' : 'Database Size'}</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {(db.sizeMb / 1024).toFixed(2)} GiB{db.maxSizeMb > 0 ? ` / ${(db.maxSizeMb / 1024).toFixed(1)} GiB (${pct}%)` : ''}
                        </span>
                      </div>
                      {db.maxSizeMb > 0 && (
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                          <div className="h-full rounded-full bg-sky-600" style={{ width: `${pct}%` }} />
                        </div>
                      )}
                    </div>
                    {db.topWriters.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                          {tr ? 'En Çok Kayıt Yazan Varlıklar (24 Sa)' : 'Top State Writers (24h)'}
                        </div>
                        {db.topWriters.map((w) => (
                          <div key={w.entityId} className="rounded-lg bg-slate-100/80 px-3 py-2 dark:bg-slate-800/65">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate font-mono font-medium text-slate-800 dark:text-slate-200">{w.entityId}</span>
                              <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-600 dark:text-slate-300">{w.events24h.toLocaleString()}</span>
                            </div>
                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                              <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.round((w.events24h / maxWriter) * 100)}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </HubCard>
            );
          })()}
        </div>
      )}

      {/* ───────────────────────────── SECURITY GROUP ───────────────────────────── */}
      {showGroup('security') && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {(() => {
            const critCount = snapshot.security.filter((s) => s.severity === 'critical').length;
            const warnCount = snapshot.security.filter((s) => s.severity === 'warning').length;
            const securityAvailable = hasLiveData('security');
            const secTone: Tone = !securityAvailable ? 'info' : critCount > 0 ? 'bad' : warnCount > 0 ? 'warn' : 'good';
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
                title={tr ? 'Güvenlik Taraması' : 'Security Scan'}
                subtitle={securityAvailable ? (tr ? 'Home Assistant Core günlükleri taranıyor' : 'Scanning Home Assistant Core logs') : tr ? 'Günlük kaynağına erişilemiyor' : 'Core log source unavailable'}
                statusText={
                  !securityAvailable
                    ? tr ? 'Veri yok' : 'No data'
                    : critCount + warnCount > 0
                      ? tr ? `${critCount + warnCount} şüpheli kayıt` : `${critCount + warnCount} findings`
                      : tr ? 'Temiz' : 'Clean'
                }
                tone={secTone}
                icon={<ShieldAlert className="h-4 w-4" />}
                dark={dark}
                refreshing={refreshingKey === 'security'}
                onRefresh={() => refreshLiveData('security')}
              >
                <div className="space-y-2">
                  {displayed.map((sec) => (
                    <HubRow
                      key={sec.id}
                      tone={sec.severity === 'critical' ? 'bad' : 'warn'}
                      icon={secIcon(sec.category)}
                      primary={sec.title}
                      secondary={sec.detail}
                      monoPrimary={sec.category === 'refused_login' || sec.category === 'outbound'}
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

                  {snapshot.security.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setSecExpanded((v) => !v)}
                      className="flex w-full items-center justify-between rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/75 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <span>{secExpanded ? (tr ? 'Daha az göster' : 'Show less') : tr ? `+${snapshot.security.length - 6} daha fazla` : `+${snapshot.security.length - 6} more`}</span>
                      {secExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    </button>
                  )}

                  <HubRow
                    tone="info"
                    icon={<HelpCircle className="h-4 w-4" />}
                    primary={tr ? 'Denetim kapsamı' : 'Audit scope'}
                    secondary={snapshot.securityRestSummary || (tr ? 'Yalnızca erişilebilen günlükler incelenir.' : 'Only accessible logs are inspected.')}
                  />
                </div>
              </HubCard>
            );
          })()}
        </div>
      )}

      {/* ───────────────────────────── RELIABILITY GROUP ───────────────────────────── */}
      {showGroup('reliability') && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Watchdog Card */}
          {(() => {
            const events = snapshot.watchdog.events;
            const gaveUpCount = events.filter((e) => e.kind === 'gave_up' || e.kind === 'reload_failed').length;
            const watchdogAvailable = hasLiveData('watchdog');
            const wdTone: Tone = !watchdogAvailable ? 'info' : gaveUpCount > 0 ? 'bad' : events.length > 0 ? 'warn' : 'good';

            return (
              <HubCard
                title={tr ? 'Entegrasyon Kurtarma İzleyicisi' : 'Integration Recovery Monitor'}
                subtitle={watchdogAvailable ? (tr ? 'Home Assistant Core günlüklerinden' : 'From Home Assistant Core logs') : tr ? 'Core günlük kaynağına erişilemiyor' : 'Core log source unavailable'}
                statusText={
                  !watchdogAvailable
                    ? tr ? 'Veri yok' : 'No data'
                    : events.length > 0
                      ? tr ? `${events.length} kurulum hatası` : `${events.length} setup errors`
                      : tr ? 'Sorun yok' : 'No errors'
                }
                tone={wdTone}
                icon={<ShieldOff className="h-4 w-4" />}
                dark={dark}
                refreshing={refreshingKey === 'watchdog'}
                onRefresh={() => refreshLiveData('watchdog')}
              >
                <div className="space-y-2">
                  {events.length === 0 ? (
                    <HubRow
                      tone={watchdogAvailable ? 'good' : 'info'}
                      icon={watchdogAvailable ? <CheckCircle2 className="h-4 w-4" /> : <HelpCircle className="h-4 w-4" />}
                      primary={!watchdogAvailable ? (tr ? 'Günlük verisi yok' : 'No log data') : tr ? 'Erişilebilen günlüklerde kurulum hatası bulunmadı' : 'No setup failures found in accessible logs'}
                    />
                  ) : (
                    events.map((ev) => {
                      const isBad = ev.kind === 'gave_up' || ev.kind === 'reload_failed';
                      const rightText =
                        ev.kind === 'gave_up'
                          ? tr ? 'Vazgeçildi' : 'Given up'
                          : ev.kind === 'grace_period'
                            ? tr ? 'Bekleme süresi' : 'Grace period'
                            : `${ev.attempts} ${tr ? 'kayıt' : 'entries'}`;

                      return (
                        <HubRow
                          key={ev.id}
                          tone={isBad ? 'bad' : 'warn'}
                          icon={<Puzzle className="h-4 w-4" />}
                          primary={ev.integration}
                          secondary={`${ev.domain ?? ev.entryId} · ${ev.durationLabel ?? ev.details}`}
                          rightPrimary={rightText}
                          action={
                            isBad
                              ? renderAiBtn({
                                  module: 'watchdog',
                                  integration: ev.integration,
                                  severity: 'critical',
                                  title: `Core log: ${ev.integration} setup failure`,
                                  rawError: ev.details,
                                })
                              : undefined
                          }
                        />
                      );
                    })
                  )}
                </div>
              </HubCard>
            );
          })()}

          {/* Automation Monitor Card */}
          {(() => {
            const failedAutos = snapshot.automations;
            const linked = snapshot.automationLinkedEntities ?? [];
            const totalProblems = failedAutos.length + linked.length;
            const automationsAvailable = hasLiveData('automations');
            const autoTone: Tone = !automationsAvailable ? 'info' : failedAutos.length > 0 ? 'bad' : linked.length > 0 ? 'warn' : 'good';

            return (
              <HubCard
                title={tr ? 'Otomasyon İzleyici' : 'Automation Monitor'}
                subtitle={
                  failedAutos[0]?.lastTriggered
                    ? tr ? `Son hata ${failedAutos[0].lastTriggered}` : `Last failure ${failedAutos[0].lastTriggered}`
                    : !automationsAvailable
                      ? tr ? 'Otomasyon verisi yok' : 'No automation data'
                      : tr ? 'Otomasyon durumları incelendi' : 'Automation states checked'
                }
                statusText={
                  !automationsAvailable
                    ? tr ? 'Veri yok' : 'No data'
                    : totalProblems > 0
                      ? tr ? `${totalProblems} sorun` : `${totalProblems} problems`
                      : tr ? 'Normal' : 'Normal'
                }
                tone={autoTone}
                icon={<Bot className="h-4 w-4" />}
                dark={dark}
                refreshing={refreshingKey === 'automations'}
                onRefresh={() => refreshLiveData('automations')}
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <HubStatBox
                    horizontal
                    tone={failedAutos.length > 0 ? 'bad' : 'good'}
                    icon={<Bot className="h-4 w-4" />}
                    value={failedAutos.length}
                    label={tr ? 'Başarısız otomasyon' : 'Failed automations'}
                  />
                  <HubStatBox
                    horizontal
                    tone={linked.length > 0 ? 'warn' : 'good'}
                    icon={<Link2 className="h-4 w-4" />}
                    value={linked.length}
                    label={tr ? 'Erişilemeyen otomasyon' : 'Unavailable automations'}
                  />
                </div>

                {failedAutos.length === 0 && linked.length === 0 ? (
                  <HubRow
                    tone={automationsAvailable ? 'good' : 'info'}
                    icon={automationsAvailable ? <CheckCircle2 className="h-4 w-4" /> : <HelpCircle className="h-4 w-4" />}
                    primary={
                      automationsAvailable
                        ? tr ? 'Başarısız veya erişilemeyen otomasyon bulunmadı.' : 'No failed or unavailable automations detected.'
                        : tr ? 'Otomasyon durumları henüz alınamadı.' : 'Automation states are not available yet.'
                    }
                  />
                ) : (
                  <div className="space-y-3 pt-1">
                    {failedAutos.length > 0 && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setAutoShowFailed((v) => !v)}
                          className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300"
                        >
                          <span>{tr ? 'Başarısız Otomasyonlar' : 'Failed Automations'} ({failedAutos.length})</span>
                          {autoShowFailed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        </button>
                        {autoShowFailed && (
                          <div className="mt-2 space-y-2">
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
                      </div>
                    )}

                    {linked.length > 0 && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setAutoShowLinked((v) => !v)}
                          className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300"
                        >
                          <span>{tr ? 'Erişilemeyen Otomasyonlar' : 'Unavailable Automations'} ({linked.length})</span>
                          {autoShowLinked ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        </button>
                        {autoShowLinked && (
                          <div className="mt-2 space-y-2">
                            {linked.map((le) => (
                              <HubRow
                                key={le.entityId}
                                tone="warn"
                                monoPrimary
                                icon={<Link2 className="h-4 w-4" />}
                                primary={le.automationName}
                                secondary={le.entityId}
                                rightPrimary={le.state}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}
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
            const logsAvailable = hasLiveData('logs');
            const logTone: Tone = !logsAvailable ? 'info' : frequent.length > 0 ? 'bad' : snapshot.logs.groups.length > 0 ? 'warn' : 'good';
            return (
              <HubCard
                title={tr ? 'Sistem Günlükleri' : 'System Logs'}
                subtitle={tr ? `24 saatlik eşik ≥ ${snapshot.logs.errorThreshold} hata` : `24h threshold ≥ ${snapshot.logs.errorThreshold} errors`}
                statusText={!logsAvailable ? (tr ? 'Günlük verisi yok' : 'No log data') : totalFreq > 0 ? (tr ? `${totalFreq} sık hata` : `${totalFreq} frequent errors`) : tr ? 'Temiz' : 'Clean'}
                tone={logTone}
                icon={<FileWarning className="h-4 w-4" />}
                dark={dark}
                refreshing={refreshingKey === 'logs'}
                onRefresh={() => refreshLiveData('logs')}
              >
                <div className="space-y-2">
                  {logsAvailable && snapshot.logs.groups.length === 0 && (
                    <HubRow tone="good" icon={<CheckCircle2 className="h-4 w-4" />} primary={tr ? 'Erişilebilen günlüklerde hata veya uyarı kaydı yok' : 'No error or warning entries in accessible logs'} />
                  )}
                  {!logsAvailable && (
                    <HubRow tone="info" icon={<HelpCircle className="h-4 w-4" />} primary={tr ? 'Günlük kaynağına erişilemiyor.' : 'Log source unavailable.'} />
                  )}
                  {snapshot.logs.groups.map((g) => (
                    <div
                      key={g.domain}
                      className={`rounded-lg p-3 ${
                        g.errors24h >= snapshot.logs.errorThreshold
                          ? 'bg-red-50/85 dark:bg-red-950/35'
                          : 'bg-slate-100/80 dark:bg-slate-800/65'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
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
                      <p className="mt-1.5 rounded bg-white px-2.5 py-1.5 font-mono text-xs text-slate-700 dark:bg-slate-950/70 dark:text-slate-300">
                        {g.sampleMessage}
                      </p>
                    </div>
                  ))}
                </div>
              </HubCard>
            );
          })()}
        </div>
      )}

      {/* ───────────────────────────── MAINTENANCE GROUP ───────────────────────────── */}
      {showGroup('maintenance') && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Home Assistant Updates Card */}
          {(() => {
            const updates = snapshot.updates.marketplaceUpdates.filter((item) => 'id' in item);
            const marketplaceAvailable = hasLiveData('marketplace');
            const pendingCount = requestedUpdateIds.length;
            return (
              <HubCard
                title={tr ? 'Home Assistant Güncellemeleri' : 'Home Assistant Updates'}
                subtitle={tr ? 'Home Assistant update entity’lerinden canlı durum' : 'Live status from Home Assistant update entities'}
                statusText={
                  !marketplaceAvailable
                    ? tr ? 'Veri alınamadı' : 'Unavailable'
                    : updates.length > 0
                      ? tr ? `${updates.length} güncelleme` : `${updates.length} available`
                      : tr ? 'Güncel' : 'Up to date'
                }
                tone={!marketplaceAvailable ? 'info' : updates.length > 0 ? 'warn' : 'good'}
                icon={<PackageCheck className="h-4 w-4" />}
                dark={dark}
                refreshing={refreshingKey === 'marketplace'}
                onRefresh={() => refreshLiveData('marketplace')}
              >
                {!marketplaceAvailable ? (
                  <HubRow
                    tone="info"
                    icon={<AlertTriangle className="h-4 w-4" />}
                    primary={tr ? 'Home Assistant durumları okunamadı' : 'Home Assistant states could not be read'}
                    secondary={tr ? 'Ayarlar ve bağlantı izinlerini kontrol edin.' : 'Check connection settings and permissions.'}
                  />
                ) : updates.length === 0 ? (
                  <HubRow
                    tone="good"
                    icon={<CheckCircle2 className="h-4 w-4" />}
                    primary={tr ? 'Home Assistant güncelleme listesinde bekleyen işlem yok.' : 'No pending updates in Home Assistant.'}
                  />
                ) : (
                  <div className="space-y-2">
                    {updates.map((item) => {
                      const requested = requestedUpdateIds.includes(item.id) || Boolean('updating' in item && item.updating);
                      return (
                        <HubRow
                          key={item.id}
                          tone="neutral"
                          icon={<Download className="h-4 w-4 text-sky-600" />}
                          primary={item.title}
                          secondary={`${item.current} → ${item.latest}${requested ? (tr ? ' · Güncelleme işleniyor' : ' · Updating') : ''}`}
                          action={
                            <button
                              type="button"
                              disabled={requested}
                              onClick={() => installHaUpdate(item.id)}
                              aria-label={`Install update for ${item.title}`}
                              className="rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-50 disabled:opacity-50 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              {requested ? (tr ? 'Bekliyor...' : 'Pending...') : tr ? 'Güncelle' : 'Update'}
                            </button>
                          }
                        />
                      );
                    })}
                  </div>
                )}

                {updateError && (
                  <div
                    role="alert"
                    className="flex items-start justify-between gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
                  >
                    <span className="break-words">{updateError}</span>
                    <button
                      type="button"
                      onClick={() => setUpdateError(null)}
                      aria-label={tr ? 'Hatayı kapat' : 'Dismiss error'}
                      className="shrink-0 rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {pendingCount > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr
                      ? `${pendingCount} güncelleme isteği Home Assistant tarafından kabul edildi; tamamlanma durumu canlı veriden takip ediliyor.`
                      : `${pendingCount} update request(s) accepted by Home Assistant; completion is tracked from live state.`}
                  </p>
                )}
              </HubCard>
            );
          })()}

          {/* Backups Card */}
          {(() => {
            const bk = snapshot.backups;
            const backupsAvailable = hasLiveData('backups');
            const history = bk.dailyHistory ?? [];
            const noBackupsYet = backupsAvailable && history.length === 0 && bk.lastSuccessHoursAgo >= 999;
            const bkTone: Tone = !backupsAvailable ? 'info' : bk.lastFailed ? 'bad' : noBackupsYet || bk.lastSuccessHoursAgo > bk.maxAgeHours ? 'warn' : 'good';
            const okDays = history.filter((d) => d === 'ok').length;
            const coveragePct = history.length > 0 ? Math.round((okDays / history.length) * 100) : null;

            return (
              <HubCard
                title={tr ? 'Yedeklemeler' : 'Backups'}
                subtitle={
                  !backupsAvailable
                    ? tr ? 'Yedekleme kaynağı bağlı değil' : 'Backup source unavailable'
                    : noBackupsYet
                      ? tr ? 'Supervisor yedek listesi boş' : 'No backups found in Supervisor'
                      : tr ? `Sonraki otomatik yedek ${bk.nextBackupInHours} saat içinde` : `Next backup in ${bk.nextBackupInHours}h`
                }
                statusText={
                  !backupsAvailable
                    ? tr ? 'Veri yok' : 'No data'
                    : noBackupsYet
                      ? tr ? 'Yedek yok' : 'No backups'
                      : bk.lastFailed
                        ? tr ? 'Son yedekleme başarısız' : 'Backup failed'
                        : tr ? `${bk.lastSuccessHoursAgo} sa önce` : `${bk.lastSuccessHoursAgo}h ago`
                }
                tone={bkTone}
                icon={<HardDriveDownload className="h-4 w-4" />}
                dark={dark}
                refreshing={refreshingKey === 'backups'}
                onRefresh={() => refreshLiveData('backups')}
                onAiDiagnose={
                  backupsAvailable && bkTone !== 'good'
                    ? () =>
                        onDiagnoseTelemetry({
                          module: 'backups',
                          integration: 'Backup',
                          severity: 'warning',
                          title: noBackupsYet ? (tr ? 'Henüz yedek alınmamış' : 'No backups found') : tr ? 'Yedekleme gecikmesi / disk uyarısı' : 'Backup overdue / disk warning',
                          rawError: noBackupsYet ? 'Supervisor backups list is empty.' : `Last backup ${bk.lastSuccessHoursAgo}h ago (threshold ${bk.maxAgeHours}h)`,
                        })
                    : undefined
                }
              >
                <div className="rounded-lg bg-slate-100/80 p-3 dark:bg-slate-800/70">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>{tr ? 'Son 14 Gün Yedekleme Geçmişi' : '14-Day Backup History'}</span>
                    <span className="font-mono tabular-nums">
                      {coveragePct === null ? '—' : `${coveragePct}%`}
                    </span>
                  </div>
                  {history.length > 0 ? (
                    <div className="mt-2.5 grid grid-cols-14 gap-1">
                      {history.map((day, i) => (
                        <div
                          key={i}
                          className={`h-4 rounded ${
                            day === 'bad'
                              ? 'bg-red-500'
                              : day === 'skip'
                                ? 'bg-slate-300 dark:bg-slate-700'
                                : 'bg-emerald-500'
                          }`}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      {!backupsAvailable
                        ? tr ? 'Supervisor yedekleme uç noktasına erişilemedi.' : 'Could not reach Supervisor backups endpoint.'
                        : tr ? 'Henüz kayıtlı Home Assistant yedeği bulunmuyor.' : 'No Home Assistant backups recorded yet.'}
                    </p>
                  )}
                </div>
              </HubCard>
            );
          })()}
        </div>
      )}

      {/* ───────────────────────────── DEVICES GROUP ───────────────────────────── */}
      {showGroup('devices') && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Batteries Card */}
          {(() => {
            const lowCount = snapshot.batteries.filter((b) => b.low).length;
            const unavailCount = snapshot.batteries.filter((b) => b.unavailable).length;
            const batteryStatesReadable = hasLiveData('silent');
            const batteriesAvailable = hasLiveData('batteries') && snapshot.batteries.length > 0;
            const bTone: Tone = !batteryStatesReadable ? 'info' : !batteriesAvailable ? 'info' : unavailCount > 0 || lowCount >= 3 ? 'bad' : lowCount > 0 ? 'warn' : 'good';

            return (
              <HubCard
                title={tr ? 'Piller' : 'Batteries'}
                subtitle={!batteryStatesReadable ? (tr ? 'Home Assistant varlık verisi okunamadı' : 'Entity data unavailable') : `${snapshot.batteries.length} ${tr ? 'pil sensörü bulundu' : 'battery sensors found'}`}
                statusText={
                  !batteryStatesReadable
                    ? tr ? 'Veri yok' : 'No data'
                    : snapshot.batteries.length === 0
                      ? tr ? 'Sensör yok' : 'None'
                      : tr ? `${lowCount} düşük · ${unavailCount} erişilemiyor` : `${lowCount} low · ${unavailCount} unavailable`
                }
                tone={bTone}
                icon={<BatteryWarning className="h-4 w-4" />}
                dark={dark}
                refreshing={refreshingKey === 'batteries'}
                onRefresh={() => refreshLiveData('batteries')}
                aiLabel={snapshot.batteries.some((b) => b.low || b.unavailable) ? t.analyzeWithAi : undefined}
                onAiDiagnose={
                  snapshot.batteries.some((b) => b.low || b.unavailable)
                    ? () => {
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
                      }
                    : undefined
                }
              >
                <div className="space-y-2">
                  {snapshot.batteries.length === 0 ? (
                    <HubRow
                      tone="info"
                      icon={<HelpCircle className="h-4 w-4" />}
                      primary={
                        !batteryStatesReadable
                          ? tr ? 'Home Assistant pil verisi mevcut değil.' : 'Home Assistant battery data is unavailable.'
                          : tr ? 'Home Assistant içinde pil sensörü bulunamadı.' : 'No battery sensors found in Home Assistant.'
                      }
                    />
                  ) : (
                    snapshot.batteries.map((bat) => {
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
                          ? 'bg-red-500'
                          : rowTone === 'warn'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500';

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
                          secondary={subParts.length > 0 ? subParts.join(' · ') : bat.batteryType}
                          action={
                            <div className="flex w-20 flex-col items-end gap-1">
                              <span
                                className={`font-mono text-xs font-semibold tabular-nums ${
                                  rowTone === 'bad'
                                    ? 'text-red-700 dark:text-red-300'
                                    : rowTone === 'warn'
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {bat.unavailable
                                  ? tr ? 'Erişilemiyor' : 'Unavailable'
                                  : bat.level === null
                                    ? tr ? 'Seviye yok' : 'N/A'
                                    : `${bat.level}%`}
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
                    })
                  )}
                </div>
              </HubCard>
            );
          })()}

          {/* Silent Devices & Restored Orphan Entities */}
          <div className="space-y-5">
            {/* Silent Devices Card */}
            {(() => {
              const silentCount = snapshot.silentDevices.filter((d) => d.silent).length;
              const silentAvailable = hasLiveData('silent');
              const sTone: Tone = !silentAvailable ? 'info' : silentCount > 0 ? 'warn' : 'good';
              return (
                <HubCard
                  title={tr ? 'Sessiz Cihazlar' : 'Silent Devices'}
                  subtitle={silentAvailable ? (tr ? 'Home Assistant varlık durumları tarandı' : 'Entity states scanned') : tr ? 'Cihaz durumu verisi yok' : 'No device state data'}
                  statusText={
                    silentCount > 0
                      ? tr ? `${silentCount} erişilemiyor` : `${silentCount} silent`
                      : !silentAvailable
                        ? tr ? 'Veri yok' : 'No data'
                        : tr ? 'Tümü çevrimiçi' : 'All online'
                  }
                  tone={sTone}
                  icon={<Radio className="h-4 w-4" />}
                  dark={dark}
                  refreshing={refreshingKey === 'silent'}
                  onRefresh={() => refreshLiveData('silent')}
                >
                  <div className="space-y-2">
                    {snapshot.silentDevices.length === 0 ? (
                      <HubRow
                        tone={silentAvailable ? 'good' : 'info'}
                        icon={silentAvailable ? <CheckCircle2 className="h-4 w-4" /> : <HelpCircle className="h-4 w-4" />}
                        primary={
                          silentAvailable
                            ? tr ? 'Erişilemeyen cihaz veya varlık bulunmadı.' : 'No unavailable devices detected.'
                            : tr ? 'Cihaz durumu verisi henüz alınamadı.' : 'Device states not available yet.'
                        }
                      />
                    ) : (
                      snapshot.silentDevices.map((dev) => (
                        <HubRow
                          key={dev.id}
                          tone={dev.silent ? 'warn' : 'neutral'}
                          icon={<Radio className="h-4 w-4" />}
                          primary={dev.name}
                          secondary={`${dev.protocol} · ${dev.unavailableMinutes == null ? '—' : tr ? `${dev.unavailableMinutes} dk erişilemiyor` : `unavailable ${dev.unavailableMinutes} min`} · LQI ${dev.signalLqi ?? '—'}`}
                          rightPrimary={dev.silent ? (tr ? 'Sessiz' : 'Silent') : tr ? 'Çevrimiçi' : 'Online'}
                          action={
                            dev.silent
                              ? renderAiBtn({
                                  module: 'silent',
                                  integration: dev.protocol,
                                  severity: 'warning',
                                  title: `${dev.name} (${dev.protocol}) ${dev.unavailableMinutes == null ? 'süresi bilinmiyor' : `${dev.unavailableMinutes} dakikadır erişilemiyor`}`,
                                  rawError: `Device '${dev.name}' via ${dev.protocol} unavailable for ${dev.unavailableMinutes == null ? 'an unknown duration' : `${dev.unavailableMinutes} minutes`} (LQI=${dev.signalLqi ?? 'unknown'}).`,
                                })
                              : undefined
                          }
                        />
                      ))
                    )}
                  </div>
                </HubCard>
              );
            })()}

            {/* Orphan Entities Card */}
            <HubCard
              title={tr ? 'Yetim Varlıklar' : 'Orphan Entities'}
              subtitle={hasLiveData('orphans') ? (tr ? 'Kaldırılmış veya geri yüklenmiş (restored) varlıklar' : 'Removed or restored HA entities') : tr ? 'Varlık verisi yok' : 'Entity data unavailable'}
              statusText={!hasLiveData('orphans') ? (tr ? 'Veri yok' : 'No data') : activeOrphans.length > 0 ? (tr ? `${activeOrphans.length} yetim` : `${activeOrphans.length} orphans`) : tr ? 'Temiz' : 'Clean'}
              tone={!hasLiveData('orphans') ? 'info' : activeOrphans.length > 0 ? 'warn' : 'good'}
              icon={<Ghost className="h-4 w-4" />}
              dark={dark}
              refreshing={refreshingKey === 'orphans'}
              onRefresh={() => refreshLiveData('orphans')}
            >
              {activeOrphans.length > 0 && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[160px] flex-1">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={orphanSearch}
                        onChange={(e) => setOrphanSearch(e.target.value)}
                        placeholder={tr ? 'Varlık ara...' : 'Search entity...'}
                        aria-label={tr ? 'Yetim varlık ara' : 'Search orphan entities'}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-sky-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <select
                      value={orphanIntegration}
                      onChange={(e) => setOrphanIntegration(e.target.value)}
                      aria-label={tr ? 'Entegrasyon filtresi' : 'Filter by integration'}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="all">{tr ? 'Tüm alanlar' : 'All domains'}</option>
                      {orphanIntegrations.map((integ) => (
                        <option key={integ} value={integ}>
                          {integ}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOrphanReasonFilter('all')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        orphanReasonFilter === 'all'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {tr ? 'Tümü' : 'All'} ({activeOrphans.length})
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
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {ORPHAN_REASON_LABELS[lang][reason]} ({cnt})
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              <div className="space-y-2">
                {filteredOrphans.length === 0 ? (
                  <HubRow
                    tone={hasLiveData('orphans') ? 'good' : 'info'}
                    icon={hasLiveData('orphans') ? <Check className="h-4 w-4" /> : <HelpCircle className="h-4 w-4" />}
                    primary={
                      !hasLiveData('orphans')
                        ? tr ? 'Home Assistant varlık verisi henüz alınamadı.' : 'Home Assistant entity data not available yet.'
                        : tr ? 'Yetim (restored) varlık bulunmadı.' : 'No orphan entities found.'
                    }
                  />
                ) : (
                  filteredOrphans.map((item) => (
                    <HubRow
                      key={item.id}
                      tone="warn"
                      icon={<Ghost className="h-4 w-4" />}
                      primary={item.name}
                      secondary={`${item.entityId} · ${item.integration}`}
                      rightPrimary={ORPHAN_REASON_LABELS[lang][item.reason]}
                      rightSecondary={item.durationLabel}
                    />
                  ))
                )}
              </div>
            </HubCard>
          </div>
        </div>
      )}
    </div>
  );
}
