export type Tone = 'good' | 'info' | 'warn' | 'bad';
export type FaultSeverity = 'critical' | 'warning' | 'info';
export type Language = 'tr' | 'en';

export type GroupId = 'system' | 'security' | 'reliability' | 'maintenance' | 'devices';

export type ModuleId =
  | 'system'
  | 'containers'
  | 'database'
  | 'security'
  | 'logs'
  | 'watchdog'
  | 'automations'
  | 'marketplace'
  | 'backups'
  | 'purge'
  | 'git_sync'
  | 'silent'
  | 'batteries'
  | 'orphans';

export interface GeminiAutoFixAction {
  supported: boolean;
  kind: 'ha_service' | 'supervisor_action' | 'none';
  buttonLabel: string;
  actionSummary: string;
  domain?: string;
  service?: string;
  entityId?: string;
  entryId?: string;
  addonSlug?: string;
  supervisorAction?: 'start_addon' | 'restart_addon' | 'refresh_updates' | 'check_core';
  serviceDataJson?: string;
}

export interface AutoFixExecutionResult {
  applied: boolean;
  executedAt: string;
  actionLabel: string;
  detail: string;
  error?: string;
}

export interface GeminiDiagnosis {
  shortTitle: string;
  severityLabel: string;
  summary: string;
  rootCause: string;
  impact: string;
  steps: string[];
  fixCommandOrYaml: string;
  verificationCheck: string;
  autoFix?: GeminiAutoFixAction;
  analyzedAt: string;
  model: string;
}

export interface FaultRecord {
  id: string;
  module: ModuleId;
  integration: string;
  title: string;
  rawError: string;
  timestamp: string;
  severity: FaultSeverity;
  occurrences: number;
  resolved: boolean;
  resolvedAt?: string;
  diagnosis: GeminiDiagnosis | null;
  autoFixResult?: AutoFixExecutionResult | null;
  notifiedChannels: string[];
}

export interface NotificationItem {
  id: string;
  faultId: string;
  title: string;
  message: string;
  severity: FaultSeverity;
  module: ModuleId;
  createdAt: string;
  read: boolean;
  channels: ('panel' | 'browser' | 'ha_notify')[];
  hasAiSolution: boolean;
}

export interface ContainerInfo {
  name: string;
  slug: string;
  state: 'started' | 'stopped' | 'error' | 'unknown';
  version: string;
  updateAvailable?: boolean;
  cpuPercent: number | null;
  memoryMb: number | null;
}

export interface LogGroup {
  domain: string;
  errors24h: number;
  warnings24h: number;
  lastSeen: string;
  sampleMessage: string;
}

export interface WatchdogEvent {
  id: string;
  integration: string;
  domain?: string;
  entryId: string;
  kind: 'reloaded' | 'reload_failed' | 'gave_up' | 'power_cycled' | 'grace_period';
  attempts: number;
  maxAttempts?: number;
  durationLabel?: string;
  timestamp: string;
  relativeTime?: string;
  details: string;
}

export interface SilentDevice {
  id: string;
  name: string;
  protocol: 'ZHA' | 'Zigbee2MQTT' | 'Matter' | 'ESPHome' | 'Bluetooth' | 'Unknown';
  unavailableMinutes?: number | null;
  signalLqi?: number;
  silent: boolean;
  weakSignal: boolean;
}

export interface BatteryDevice {
  id: string;
  name: string;
  room?: string;
  level: number | null;
  batteryType: string;
  daysRemaining?: number;
  statusNote?: string;
  low: boolean;
  unavailable?: boolean;
}

export interface SecurityFinding {
  id: string;
  category: 'refused_login' | 'no_mfa' | 'clear_secret' | 'unprotected_addon' | 'http_exposed' | 'outbound' | 'unused_token';
  title: string;
  detail: string;
  severity: FaultSeverity;
  rightLabel?: string;
  count?: number;
}

export interface AutomationIssue {
  id: string;
  name: string;
  consecutiveFailures: number;
  unavailableEntities: string[];
  lastError: string;
  lastTriggered?: string;
}

export type OrphanReason = 'integration_removed' | 'not_loaded' | 'not_provided' | 'unavailable' | 'unknown';

export interface OrphanEntityItem {
  id: string;
  name: string;
  entityId: string;
  integration: string;
  reason: OrphanReason;
  durationLabel: string;
  usedByCount?: number;
  ignored?: boolean;
  removed?: boolean;
}

export interface MarketplaceUpdateItem {
  id: string;
  title: string;
  current: string;
  latest: string;
  updating?: boolean;
}

export interface MarketplaceFailedCheck {
  repo: string;
  error: string;
}

export interface SystemHubSnapshot {
  haVersion: string;
  osVersion: string;
  uptimeHours: number;
  thresholds: {
    cpu: [number, number];
    ram: [number, number];
    disk: [number, number];
    temperature: [number, number];
  };
  resources: {
    cpuPercent: number;
    ramPercent: number;
    diskPercent: number;
    temperatureC: number;
    load1m: number;
    networkInKbps: number;
    networkOutKbps: number;
  };
  containers: ContainerInfo[];
  database: {
    engine: 'Unknown' | 'SQLite' | 'MariaDB' | 'PostgreSQL';
    sizeMb: number;
    maxSizeMb: number;
    keepDays: number;
    statesPerDay: number;
    topWriters: { entityId: string; events24h: number }[];
    connectionError?: string;
  };
  security: SecurityFinding[];
  securityRestSummary?: string;
  securityExtraCount?: number;
  logs: {
    errorThreshold: number;
    groups: LogGroup[];
  };
  watchdog: {
    events: WatchdogEvent[];
    ignoredCount?: number;
    recentReloads?: WatchdogEvent[];
  };
  automations: AutomationIssue[];
  automationLinkedEntities?: { entityId: string; automationName: string; state: string }[];
  updates: {
    coreUpdate?: string;
    marketplaceUpdates: (MarketplaceUpdateItem | { title: string; current: string; latest: string })[];
    failedChecks?: MarketplaceFailedCheck[];
    checkedAgo?: string;
    nextCheckIn?: string;
  };
  backups: {
    lastSuccessHoursAgo: number;
    maxAgeHours: number;
    lastFailed: boolean;
    nextBackupInHours: number;
    dailyHistory?: ('ok' | 'bad' | 'skip')[];
  };
  purge?: {
    lastRunHoursAgo: number;
    deletedFiles: number;
    freedMb: number;
    maxAgeDays: number;
    errorsCount: number;
  };
  silentDevices: SilentDevice[];
  batteries: BatteryDevice[];
  dataAvailability?: Partial<Record<ModuleId | 'temperature' | 'network' | 'load' | 'cpu' | 'ram' | 'disk', boolean>>;
  orphans: {
    entities: number;
    devices: number;
    removedCount?: number;
    ignoredCount?: number;
    items?: OrphanEntityItem[];
  };
  gitSync: {
    branch: string;
    remoteRepo?: string;
    changedFiles: number;
    ahead: number;
    lastError: string | null;
    lastCommitHash?: string;
    lastCommitMessage?: string;
    lastCommitAgo?: string;
    lastPushAgo?: string;
    lastExportAgo?: string;
    exportFilesCount?: number;
    changedFileList?: string[];
  };
}

export interface ModuleAreaStatus {
  dataAvailable?: boolean;
  module: ModuleId;
  group: GroupId;
  tone: Tone;
  headline: string;
  details: string;
  faultCount: number;
}

export const MODULE_GROUP_MAP: Record<ModuleId, GroupId> = {
  system: 'system',
  containers: 'system',
  database: 'system',
  security: 'security',
  logs: 'reliability',
  watchdog: 'reliability',
  automations: 'reliability',
  marketplace: 'maintenance',
  backups: 'maintenance',
  purge: 'maintenance',
  git_sync: 'maintenance',
  silent: 'devices',
  batteries: 'devices',
  orphans: 'devices',
};

// Exact weights from juju35/ha-system-hub src/system-hub-panel/status.js
export const SH_STATUS_WEIGHTS: Record<Tone, number> = {
  bad: 15,
  warn: 5,
  info: 1,
  good: 0,
};

export function evaluateTone(value: number, warnAt: number, badAt: number): Tone {
  if (value >= badAt) return 'bad';
  if (value >= warnAt) return 'warn';
  return 'good';
}

export function severityToTone(severity: FaultSeverity): Tone {
  if (severity === 'critical') return 'bad';
  if (severity === 'warning') return 'warn';
  return 'info';
}

export function evaluateModuleStatuses(
  snapshot: SystemHubSnapshot,
  activeFaults: FaultRecord[],
  lang: Language = 'tr'
): ModuleAreaStatus[] {
  const unresolvedByModule = new Map<ModuleId, FaultRecord[]>();
  for (const fault of activeFaults) {
    if (fault.resolved) continue;
    const list = unresolvedByModule.get(fault.module) ?? [];
    list.push(fault);
    unresolvedByModule.set(fault.module, list);
  }

  const worstToneFromFaults = (mod: ModuleId, baseTone: Tone): Tone => {
    const modFaults = unresolvedByModule.get(mod) ?? [];
    const rank: Record<Tone, number> = { bad: 3, warn: 2, info: 1, good: 0 };
    let worst = baseTone;
    for (const f of modFaults) {
      const t = severityToTone(f.severity);
      if (rank[t] > rank[worst]) worst = t;
    }
    return worst;
  };

  const r = snapshot.resources;
  const th = snapshot.thresholds;
  const da = snapshot.dataAvailability;
  const sysTones: Tone[] = [
    ...(da?.cpu === false ? [] : [evaluateTone(r.cpuPercent, th.cpu[0], th.cpu[1])]),
    ...(da?.ram === false ? [] : [evaluateTone(r.ramPercent, th.ram[0], th.ram[1])]),
    ...(da?.disk === false ? [] : [evaluateTone(r.diskPercent, th.disk[0], th.disk[1])]),
    ...(da?.temperature === false
      ? []
      : [evaluateTone(r.temperatureC, th.temperature[0], th.temperature[1])]),
  ];
  const sysBase: Tone = sysTones.includes('bad') ? 'bad' : sysTones.includes('warn') ? 'warn' : 'good';

  const downContainers = snapshot.containers.filter((c) => c.state === 'stopped' || c.state === 'error');
  const unknownContainers = snapshot.containers.filter((c) => c.state === 'unknown');
  const contBase: Tone = downContainers.length > 0 ? 'bad' : unknownContainers.length > 0 ? 'info' : snapshot.containers.some((c) => c.updateAvailable === true) ? 'warn' : 'good';

  const dbRatio = snapshot.database.sizeMb / Math.max(1, snapshot.database.maxSizeMb);
  const dbBase: Tone = dbRatio >= 1 ? 'warn' : dbRatio >= 0.85 ? 'info' : 'good';

  const secCritical = snapshot.security.some((s) => s.severity === 'critical');
  const secWarn = snapshot.security.some((s) => s.severity === 'warning');
  const secBase: Tone = secCritical ? 'bad' : secWarn ? 'warn' : 'good';

  const frequentLogs = snapshot.logs.groups.filter((g) => g.errors24h >= snapshot.logs.errorThreshold);
  const logBase: Tone = frequentLogs.length > 0 ? 'bad' : snapshot.logs.groups.some((g) => g.errors24h > 0) ? 'info' : 'good';

  const gaveUp = snapshot.watchdog.events.filter((e) => e.kind === 'gave_up' || e.kind === 'reload_failed');
  const wdBase: Tone = gaveUp.length > 0 ? 'bad' : snapshot.watchdog.events.length > 0 ? 'warn' : 'good';

  const repeatedAuto = snapshot.automations.some((a) => a.consecutiveFailures > 1);
  const autoBase: Tone = repeatedAuto ? 'bad' : snapshot.automations.length > 0 ? 'warn' : 'good';

  const updateCount =
    (snapshot.updates.coreUpdate ? 1 : 0) +
    snapshot.updates.marketplaceUpdates.length +
    (snapshot.updates.failedChecks?.length ?? 0);
  const mktBase: Tone = updateCount > 0 ? 'warn' : 'good';

  const bkOverdue = snapshot.backups.lastSuccessHoursAgo > snapshot.backups.maxAgeHours;
  const bkBase: Tone = snapshot.backups.lastFailed ? 'bad' : bkOverdue ? 'warn' : 'good';

  const purgeErrors = snapshot.purge?.errorsCount ?? 0;
  const purgeBase: Tone = purgeErrors > 0 ? 'warn' : 'good';

  const gitErr = Boolean(snapshot.gitSync.lastError);
  const gitBase: Tone = gitErr ? 'bad' : snapshot.gitSync.changedFiles > 0 || snapshot.gitSync.ahead > 0 ? 'warn' : 'good';

  const silentCount = snapshot.silentDevices.filter((d) => d.silent).length;
  const weakCount = snapshot.silentDevices.filter((d) => !d.silent && d.weakSignal).length;
  const silentBase: Tone = silentCount > 0 ? 'warn' : weakCount > 0 ? 'info' : 'good';

  const lowBats = snapshot.batteries.filter((b) => b.low);
  const batBase: Tone = lowBats.length > 0 ? 'warn' : 'good';

  const activeOrphansCount = snapshot.orphans.items
    ? snapshot.orphans.items.filter((i) => !i.ignored && !i.removed).length
    : snapshot.orphans.entities;
  const orphBase: Tone = activeOrphansCount > 0 || snapshot.orphans.devices > 0 ? 'info' : 'good';

  const tr = lang === 'tr';

  const areas: ModuleAreaStatus[] = [
    {
      module: 'system',
      group: 'system',
      tone: worstToneFromFaults('system', sysBase),
      headline: sysBase === 'good'
        ? snapshot.dataAvailability?.temperature === false
          ? (tr ? 'Ölçülen kaynaklar normal' : 'Measured resources normal')
          : (tr ? 'Tümü normal' : 'All normal')
        : (tr ? 'Yüksek kaynak kullanımı' : 'High resource load'),
      details: [
        da?.cpu === false ? null : `CPU ${Math.round(r.cpuPercent)}%`,
        da?.ram === false ? null : `RAM ${Math.round(r.ramPercent)}%`,
        da?.disk === false ? null : `Disk ${Math.round(r.diskPercent)}%`,
        da?.temperature === false ? null : `${Math.round(r.temperatureC)}°C`,
      ].filter(Boolean).join(' · ') || (tr ? 'Ölçüm yok' : 'No measurements'),
      faultCount: (unresolvedByModule.get('system') ?? []).length,
    },
    {
      module: 'containers',
      group: 'system',
      tone: worstToneFromFaults('containers', contBase),
      headline:
        downContainers.length > 0
          ? tr
            ? `${downContainers.length} eklenti durdu`
            : `${downContainers.length} stopped`
          : unknownContainers.length > 0
            ? tr ? `${unknownContainers.length} eklenti durumu bilinmiyor` : `${unknownContainers.length} unknown states`
            : tr
              ? 'Tümü çalışıyor'
              : 'All running',
      details: `${snapshot.containers.filter((c) => c.state === 'started').length}/${snapshot.containers.length} ${tr ? 'aktif' : 'running'}`,
      faultCount: (unresolvedByModule.get('containers') ?? []).length,
    },
    {
      module: 'database',
      group: 'system',
      tone: worstToneFromFaults('database', dbBase),
      headline: `${(snapshot.database.sizeMb / 1024).toFixed(2)} GiB`,
      details: `${snapshot.database.keepDays} ${tr ? 'gün' : 'days'} · ${snapshot.database.statesPerDay.toLocaleString()} ${tr ? 'durum/gün' : 'states/day'}`,
      faultCount: (unresolvedByModule.get('database') ?? []).length,
    },
    {
      module: 'security',
      group: 'security',
      tone: worstToneFromFaults('security', secBase),
      headline:
        snapshot.security.length > 0
          ? tr
            ? `${snapshot.security.filter((s) => s.severity === 'critical').length || snapshot.security.length} güvenlik uyarısı`
            : `${snapshot.security.length} security points`
          : tr
            ? 'Başarısız giriş izi yok'
            : 'No failed-login indicators',
      details: snapshot.security[0]?.title ?? (tr ? 'Erişilebilen Core günlüklerinde eşleşme yok' : 'No matches in accessible Core logs'),
      faultCount: (unresolvedByModule.get('security') ?? []).length,
    },
    {
      module: 'logs',
      group: 'reliability',
      tone: worstToneFromFaults('logs', logBase),
      headline:
        frequentLogs.length > 0
          ? tr
            ? `${frequentLogs.reduce((s, g) => s + g.errors24h, 0)} sık hata`
            : `${frequentLogs.reduce((s, g) => s + g.errors24h, 0)} frequent errors`
          : tr
            ? 'Sık hata yok'
            : 'No frequent errors',
      details: frequentLogs.slice(0, 2).map((g) => `${g.domain} ×${g.errors24h}`).join(' · ') || (tr ? 'Sistem günlüğü temiz' : 'System log healthy'),
      faultCount: (unresolvedByModule.get('logs') ?? []).length,
    },
    {
      module: 'watchdog',
      group: 'reliability',
      tone: worstToneFromFaults('watchdog', wdBase),
      headline:
        gaveUp.length > 0
          ? tr
            ? `${gaveUp.length} vazgeçildi`
            : `${gaveUp.length} gave up`
          : snapshot.watchdog.events.length > 0
            ? tr
              ? `${snapshot.watchdog.events.length} kurtarma işlemi`
              : `${snapshot.watchdog.events.length} recoveries`
            : tr
              ? 'Günlüklerde kurulum hatası bulunmadı'
              : 'No setup failures found in logs',
      details: gaveUp[0]?.integration ?? snapshot.watchdog.events[0]?.integration ?? (tr ? 'Home Assistant Core günlükleri incelendi' : 'Home Assistant Core logs inspected'),
      faultCount: (unresolvedByModule.get('watchdog') ?? []).length,
    },
    {
      module: 'automations',
      group: 'reliability',
      tone: worstToneFromFaults('automations', autoBase),
      headline:
        snapshot.automations.length > 0
          ? tr
            ? `${snapshot.automations.length} otomasyon hatalı`
            : `${snapshot.automations.length} failing`
          : tr
            ? 'Erişilebilen kaynaklarda hata bulunmadı'
            : 'No failures found in accessible sources',
      details: snapshot.automations[0]?.name ?? (tr ? 'Home Assistant durumları ve günlükleri incelendi' : 'Home Assistant states and logs inspected'),
      faultCount: (unresolvedByModule.get('automations') ?? []).length,
    },
    {
      module: 'marketplace',
      group: 'maintenance',
      tone: worstToneFromFaults('marketplace', mktBase),
      headline: updateCount > 0 ? (tr ? `${updateCount} güncelleme` : `${updateCount} available`) : tr ? 'Güncel' : 'Up to date',
      details: snapshot.updates.marketplaceUpdates.slice(0, 2).map((u) => `${u.title} ${u.latest}`).join(' · ') || `Core ${snapshot.haVersion}`,
      faultCount: (unresolvedByModule.get('marketplace') ?? []).length,
    },
    {
      module: 'backups',
      group: 'maintenance',
      tone: worstToneFromFaults('backups', bkBase),
      headline: snapshot.backups.lastFailed
        ? tr
          ? 'Son yedekleme başarısız'
          : 'Backup failed'
        : tr
          ? `${snapshot.backups.lastSuccessHoursAgo} sa önce`
          : `${snapshot.backups.lastSuccessHoursAgo}h ago`,
      details: tr ? `Sonraki: ${snapshot.backups.nextBackupInHours} sa` : `Next in ${snapshot.backups.nextBackupInHours}h`,
      faultCount: (unresolvedByModule.get('backups') ?? []).length,
    },
    {
      module: 'purge',
      group: 'maintenance',
      tone: worstToneFromFaults('purge', purgeBase),
      headline: snapshot.purge
        ? tr
          ? `${snapshot.purge.deletedFiles} dosya, ${snapshot.purge.freedMb.toFixed(1)} MB`
          : `${snapshot.purge.deletedFiles} deleted, ${snapshot.purge.freedMb.toFixed(1)} MB`
        : tr
          ? 'Planlı temizlik'
          : 'Scheduled purge',
      details: snapshot.purge
        ? tr
          ? `${snapshot.purge.lastRunHoursAgo} sa önce · ${snapshot.purge.maxAgeDays} gün kuralı`
          : `${snapshot.purge.lastRunHoursAgo}h ago · Every night`
        : tr
          ? 'Otomatik bakım aktif'
          : 'Auto purge active',
      faultCount: (unresolvedByModule.get('purge') ?? []).length,
    },
    {
      module: 'git_sync',
      group: 'maintenance',
      tone: worstToneFromFaults('git_sync', gitBase),
      headline: gitErr
        ? tr
          ? 'Git hatası'
          : 'Git error'
        : snapshot.gitSync.changedFiles > 0
          ? tr
            ? `${snapshot.gitSync.changedFiles} değişen dosya`
            : `${snapshot.gitSync.changedFiles} changed files`
          : tr
            ? 'Temiz'
            : 'Clean',
      details: `${snapshot.gitSync.branch} · ${snapshot.gitSync.ahead} to push`,
      faultCount: (unresolvedByModule.get('git_sync') ?? []).length,
    },
    {
      module: 'silent',
      group: 'devices',
      tone: worstToneFromFaults('silent', silentBase),
      headline:
        silentCount > 0
          ? tr
            ? `${silentCount} sessiz`
            : `${silentCount} silent`
          : weakCount > 0
            ? tr
              ? `${weakCount} zayıf sinyal`
              : `${weakCount} weak signals`
            : tr
              ? 'Erişilemeyen varlık yok'
              : 'No unavailable entities',
      details: snapshot.silentDevices.filter((d) => d.silent).slice(0, 2).map((d) => d.name).join(' · ') || `${snapshot.silentDevices.length} ${tr ? 'izlenen cihaz' : 'tracked'}`,
      faultCount: (unresolvedByModule.get('silent') ?? []).length,
    },
    {
      module: 'batteries',
      group: 'devices',
      tone: worstToneFromFaults('batteries', batBase),
      headline:
        snapshot.batteries.length === 0
          ? (tr ? 'Pil sensörü bulunamadı' : 'No battery sensors found')
          : lowBats.length > 0
            ? (tr ? `${lowBats.length} değiştirilmeli` : `${lowBats.length} to replace`)
            : tr ? 'Piller iyi' : 'Batteries healthy',
      details:
        lowBats
          .slice(0, 2)
          .map((b) => `${b.name} ${b.level !== null ? `%${b.level}` : ''}`)
          .join(' · ') || `${snapshot.batteries.length} ${tr ? 'pil takip ediliyor' : 'tracked'}`,
      faultCount: (unresolvedByModule.get('batteries') ?? []).length,
    },
    {
      module: 'orphans',
      group: 'devices',
      tone: worstToneFromFaults('orphans', orphBase),
      headline:
        activeOrphansCount > 0
          ? tr
            ? `${activeOrphansCount} varlık`
            : `${activeOrphansCount} entities`
          : tr
            ? 'Temiz'
            : 'None',
      details: `${snapshot.orphans.devices} ${tr ? 'cihaz · taranmış' : 'devices · scanned'}`,
      faultCount: (unresolvedByModule.get('orphans') ?? []).length,
    },
  ];

  return areas.map((area) => {
    const available = snapshot.dataAvailability?.[area.module] !== false;
    if (available) return { ...area, dataAvailable: true };
    const moduleFaults = unresolvedByModule.get(area.module) ?? [];
    return {
      ...area,
      dataAvailable: false,
      tone: worstToneFromFaults(area.module, 'info'),
      headline: moduleFaults.length > 0
        ? (tr ? `${moduleFaults.length} açık arıza` : `${moduleFaults.length} active faults`)
        : (tr ? 'Veri yok' : 'No data'),
      details: tr
        ? 'Bu modül için gerçek veri kaynağı henüz bağlı değil'
        : 'No live data source is connected for this module',
    };
  });
}

export interface HealthScoreSummary {
  score: number;
  tone: Tone;
  counts: Record<Tone, number>;
  coveragePercent: number;
}

export function computeHealthScore(areas: ModuleAreaStatus[]): HealthScoreSummary {
  const counts: Record<Tone, number> = { bad: 0, warn: 0, info: 0, good: 0 };
  for (const area of areas) {
    counts[area.tone] += 1;
  }
  const knownAreas = areas.filter((area) => area.dataAvailable !== false);
  const coverage = knownAreas.length / Math.max(1, areas.length);
  const coveragePercent = Math.round(coverage * 100);
  if (knownAreas.length === 0) return { score: 0, tone: 'info', counts, coveragePercent };
  const penalty = knownAreas.reduce((sum, area) => sum + SH_STATUS_WEIGHTS[area.tone], 0);
  const score = Math.max(0, Math.round((100 - penalty) * coverage));
  const tone: Tone = knownAreas.some((area) => area.tone === 'bad')
    ? 'bad'
    : knownAreas.some((area) => area.tone === 'warn')
      ? 'warn'
      : coverage < 1
        ? 'info'
        : score >= 80 ? 'good' : score >= 50 ? 'warn' : 'bad';
  return { score, tone, counts, coveragePercent };
}

export function filterAndSortFaults(
  faults: FaultRecord[],
  query: string,
  severityFilter: 'all' | FaultSeverity,
  statusFilter: 'open' | 'resolved' | 'all'
): FaultRecord[] {
  const normalizedQuery = query.trim().toLowerCase();
  const severityOrder: Record<FaultSeverity, number> = { critical: 0, warning: 1, info: 2 };

  return faults
    .filter((f) => {
      if (statusFilter === 'open' && f.resolved) return false;
      if (statusFilter === 'resolved' && !f.resolved) return false;
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
      if (!normalizedQuery) return true;
      return (
        f.title.toLowerCase().includes(normalizedQuery) ||
        f.integration.toLowerCase().includes(normalizedQuery) ||
        f.rawError.toLowerCase().includes(normalizedQuery) ||
        f.module.toLowerCase().includes(normalizedQuery)
      );
    })
    .sort((a, b) => {
      if (a.resolved !== b.resolved) return a.resolved ? 1 : -1;
      const sevDiff = severityOrder[a.severity] - severityOrder[b.severity];
      if (sevDiff !== 0) return sevDiff;
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
}

export function buildNotificationFromFault(fault: FaultRecord, lang: Language = 'tr'): NotificationItem {
  const hasAi = Boolean(fault.diagnosis);
  const title = fault.diagnosis
    ? `[${fault.diagnosis.severityLabel}] ${fault.diagnosis.shortTitle}`
    : `[${fault.severity.toUpperCase()}] ${fault.title}`;
  const message = fault.diagnosis
    ? `${fault.diagnosis.summary} — ${fault.diagnosis.steps[0] ?? ''}`
    : lang === 'tr'
      ? `${fault.integration} bileşeninde hata tespit edildi (${fault.occurrences}×): ${fault.rawError.slice(0, 140)}`
      : `Fault detected in ${fault.integration} (${fault.occurrences}×): ${fault.rawError.slice(0, 140)}`;

  return {
    id: `notif-${fault.id}-${Date.now()}`,
    faultId: fault.id,
    title,
    message,
    severity: fault.severity,
    module: fault.module,
    createdAt: new Date().toISOString(),
    read: false,
    channels: ['panel'],
    hasAiSolution: hasAi,
  };
}
