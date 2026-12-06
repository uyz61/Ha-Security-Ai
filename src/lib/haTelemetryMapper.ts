import type {
  BatteryDevice,
  ContainerInfo,
  FaultRecord,
  Language,
  SilentDevice,
  SystemHubSnapshot,
} from './systemHubEngine';

export interface HaEntityState {
  entity_id: string;
  state: string;
  attributes?: Record<string, unknown>;
  last_changed?: string;
  last_updated?: string;
}

export interface HaConfigPayload {
  version?: string;
  os_version?: string;
  location_name?: string;
  time_zone?: string;
  components?: string[];
  state?: string;
  config_dir?: string;
}

export interface SupervisorStatsPayload {
  cpu_percent?: number;
  memory_percent?: number;
  memory_usage?: number;
  memory_limit?: number;
  network_rx?: number;
  network_tx?: number;
  network_rx_kbps?: number;
  network_tx_kbps?: number;
}

export interface SupervisorDataPayload {
  host?: {
    operating_system?: string;
    chassis?: string;
    disk_total?: number;
    disk_used?: number;
    disk_free?: number;
    cpu_percent?: number;
    memory_percent?: number;
    memory_total?: number;
    memory_used?: number;
    memory_usage?: number;
    memory_limit?: number;
    boot_timestamp?: number | string;
    startup_time?: string;
  };
  coreStats?: SupervisorStatsPayload | null;
  supervisorStats?: SupervisorStatsPayload | null;
  core?: {
    version?: string;
    version_latest?: string;
    update_available?: boolean;
    arch?: string;
    ip_address?: string;
    startup_time?: string;
  };
  os?: {
    version?: string;
    version_latest?: string;
    update_available?: boolean;
    board?: string;
  };
  addons?: {
    addons?: Array<{
      name?: string;
      slug?: string;
      state?: string;
      version?: string;
      update_available?: boolean;
      cpu_percent?: number;
      memory_limit?: number;
      memory_usage?: number;
    }>;
  };
  resolution?: {
    unsupported?: string[];
    unhealthy?: string[];
    issues?: Array<{
      type?: string;
      context?: string;
      reference?: string;
      uuid?: string;
    }>;
    suggestions?: Array<{
      type?: string;
      context?: string;
      reference?: string;
      uuid?: string;
    }>;
  };
  backups?: {
    backups?: Array<{
      slug?: string;
      name?: string;
      date?: string;
      type?: string;
      size?: number;
    }>;
  };
}

export interface HaLogEntry {
  domain?: string;
  name?: string;
  level?: string;
  message?: string | string[];
  timestamp?: number;
  count?: number;
  first_occurred?: number;
}

export interface LiveHaDiagnostics {
  mode?: 'supervisor_addon' | 'standalone';
  hasSupervisorToken?: boolean;
  hasServerHaToken?: boolean;
  coreTargets?: string[];
  coreConfigStatus?: number;
  coreConfigError?: string;
  coreStatesStatus?: number;
  coreStatesError?: string;
  supervisorHostStatus?: number;
  supervisorHostError?: string;
  supervisorCoreStatus?: number;
  supervisorCoreStatsStatus?: number;
  supervisorCoreStatsError?: string;
  supervisorAddonsStatus?: number;
  supervisorAddonsError?: string;
  supervisorBackupsStatus?: number;
  supervisorBackupsError?: string;
  mariadbConnected?: boolean;
  mariadbError?: string;
}

export interface LiveHaDataPayload {
  connected: boolean;
  source?: 'supervisor' | 'direct_ha';
  error?: string;
  config?: HaConfigPayload;
  states?: HaEntityState[];
  supervisor?: SupervisorDataPayload;
  logs?: HaLogEntry[];
  logsSourceAvailable?: boolean;
  statesSourceAvailable?: boolean;
  database?: {
    connected: boolean;
    engine: 'MariaDB';
    sizeMb?: number;
    statesPerDay?: number;
    topWriters?: Array<{ entityId: string; events24h: number }>;
    error?: string;
  };
  diagnostics?: LiveHaDiagnostics;
}

function parseNumericSensor(state: HaEntityState | undefined): number | null {
  if (!state || state.state === 'unavailable' || state.state === 'unknown') return null;
  const num = parseFloat(state.state);
  return Number.isFinite(num) ? num : null;
}

function parseEpochMs(value: unknown): number | null {
  if (typeof value === 'string' && value.trim()) {
    const asNum = Number(value);
    if (Number.isFinite(asNum)) {
      return parseEpochMs(asNum);
    }
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    if (value > 1e14) return Math.floor(value / 1000); // microseconds
    if (value > 1e11) return value; // milliseconds
    return value * 1000; // seconds
  }
  return null;
}

function sanitizeLogMessage(value: string): string {
  return value
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP]')
    .replace(/Bearer\s+[^\s,;]+/gi, 'Bearer [REDACTED]')
    .replace(/(token|api[_ -]?key|access[_ -]?token|refresh[_ -]?token)(\s*[=:]\s*)[^\s,;]+/gi, '$1$2[REDACTED]')
    .slice(0, 2000);
}

function stableFaultHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function findStateByPatterns(states: HaEntityState[], patterns: RegExp[]): HaEntityState | undefined {
  for (const pat of patterns) {
    const found = states.find((s) => pat.test(s.entity_id));
    if (found) return found;
  }
  return undefined;
}

export function mapHaTelemetryToSnapshot(
  base: SystemHubSnapshot,
  payload: LiveHaDataPayload,
  lang: Language
): {
  snapshot: SystemHubSnapshot;
  newFaults: FaultRecord[];
} {
  const states = Array.isArray(payload.states) ? payload.states : [];
  const config = payload.config || {};
  const sup = payload.supervisor;

  const next: SystemHubSnapshot = JSON.parse(JSON.stringify(base));
  const newFaults: FaultRecord[] = [];

  next.haVersion = '—';
  next.osVersion = '—';
  next.uptimeHours = 0;
  next.resources = { cpuPercent: 0, ramPercent: 0, diskPercent: 0, temperatureC: 0, load1m: 0, networkInKbps: 0, networkOutKbps: 0 };
  next.database = { engine: 'Unknown', sizeMb: 0, maxSizeMb: 0, keepDays: 0, statesPerDay: 0, topWriters: [] };
  next.purge = undefined;
  next.gitSync = { branch: '—', changedFiles: 0, ahead: 0, lastError: null, changedFileList: [], exportFilesCount: 0 };
  next.updates = { marketplaceUpdates: [], failedChecks: [], checkedAgo: '', nextCheckIn: '' };

  // Clear source-derived collections before mapping this response so missing/empty
  // sources cannot leave stale values from a previous successful poll.
  next.containers = [];
  next.batteries = [];
  next.silentDevices = [];
  next.orphans = { entities: 0, devices: 0, removedCount: 0, ignoredCount: 0, items: [] };
  next.backups = { lastSuccessHoursAgo: 0, maxAgeHours: 72, lastFailed: false, nextBackupInHours: 0, dailyHistory: [] };
  next.security = [];
  next.securityExtraCount = 0;
  next.securityRestSummary = undefined;
  next.watchdog.events = [];
  next.watchdog.ignoredCount = 0;
  next.watchdog.recentReloads = [];
  next.logs.groups = [];
  next.automations = [];
  next.automationLinkedEntities = [];

  // 1. Versioning
  if (config.version) {
    next.haVersion = String(config.version);
  } else if (sup?.core?.version) {
    next.haVersion = String(sup.core.version);
  }

  if (sup?.host?.operating_system) {
    next.osVersion = String(sup.host.operating_system);
  } else if (sup?.os?.version) {
    next.osVersion = `HA OS ${sup.os.version}`;
  } else if (config.os_version) {
    next.osVersion = String(config.os_version);
  }

  // 2. Hardware Resources (Host -> System Monitor sensors -> Supervisor Core container stats fallback)
  let cpuMeasured = false;
  let ramMeasured = false;
  let diskMeasured = false;
  let networkMeasured = false;

  const cpuSensor = findStateByPatterns(states, [
    /^sensor\.(processor_use|cpu_percent|system_monitor_processor_use|ha_system_hub_cpu)$/i,
    /processor_use/i,
    /cpu_percent/i,
  ]);
  const cpuSensorVal = parseNumericSensor(cpuSensor);
  if (typeof sup?.host?.cpu_percent === 'number' && Number.isFinite(sup.host.cpu_percent)) {
    next.resources.cpuPercent = Math.min(100, Math.max(0, Math.round(sup.host.cpu_percent)));
    cpuMeasured = true;
  } else if (cpuSensorVal !== null) {
    next.resources.cpuPercent = Math.min(100, Math.max(0, Math.round(cpuSensorVal)));
    cpuMeasured = true;
  } else if (typeof sup?.coreStats?.cpu_percent === 'number' && Number.isFinite(sup.coreStats.cpu_percent)) {
    next.resources.cpuPercent = Math.min(100, Math.max(0, Math.round(sup.coreStats.cpu_percent)));
    cpuMeasured = true;
  }

  const ramSensor = findStateByPatterns(states, [
    /^sensor\.(memory_use_percent|ram_percent|system_monitor_memory_use_percent|ha_system_hub_ram)$/i,
    /memory_use_percent/i,
  ]);
  const ramSensorVal = parseNumericSensor(ramSensor);
  if (typeof sup?.host?.memory_percent === 'number' && Number.isFinite(sup.host.memory_percent)) {
    next.resources.ramPercent = Math.min(100, Math.max(0, Math.round(sup.host.memory_percent)));
    ramMeasured = true;
  } else if (typeof sup?.host?.memory_usage === 'number' && typeof sup?.host?.memory_limit === 'number' && sup.host.memory_limit > 0) {
    next.resources.ramPercent = Math.min(100, Math.max(0, Math.round((sup.host.memory_usage / sup.host.memory_limit) * 100)));
    ramMeasured = true;
  } else if (sup?.host?.memory_used && sup?.host?.memory_total) {
    next.resources.ramPercent = Math.min(100, Math.max(0, Math.round((sup.host.memory_used / sup.host.memory_total) * 100)));
    ramMeasured = true;
  } else if (ramSensorVal !== null) {
    next.resources.ramPercent = Math.min(100, Math.max(0, Math.round(ramSensorVal)));
    ramMeasured = true;
  } else if (typeof sup?.coreStats?.memory_percent === 'number' && Number.isFinite(sup.coreStats.memory_percent)) {
    next.resources.ramPercent = Math.min(100, Math.max(0, Math.round(sup.coreStats.memory_percent)));
    ramMeasured = true;
  } else if (typeof sup?.coreStats?.memory_usage === 'number' && typeof sup?.coreStats?.memory_limit === 'number' && sup.coreStats.memory_limit > 0) {
    next.resources.ramPercent = Math.min(100, Math.max(0, Math.round((sup.coreStats.memory_usage / sup.coreStats.memory_limit) * 100)));
    ramMeasured = true;
  }

  const diskSensor = findStateByPatterns(states, [
    /^sensor\.(disk_use_percent|system_monitor_disk_use_percent|ha_system_hub_disk)$/i,
    /disk_use_percent/i,
  ]);
  const diskSensorVal = parseNumericSensor(diskSensor);
  if (sup?.host?.disk_used !== undefined && sup?.host?.disk_total && sup.host.disk_total > 0) {
    next.resources.diskPercent = Math.min(100, Math.max(0, Math.round((sup.host.disk_used / sup.host.disk_total) * 100)));
    diskMeasured = true;
  } else if (diskSensorVal !== null) {
    next.resources.diskPercent = Math.min(100, Math.max(0, Math.round(diskSensorVal)));
    diskMeasured = true;
  }

  const tempSensor = findStateByPatterns(states, [
    /^sensor\.(processor_temperature|cpu_temperature|system_monitor_processor_temperature)$/i,
    /processor_temp/i,
  ]);
  const tempVal = parseNumericSensor(tempSensor);
  if (tempVal !== null) {
    next.resources.temperatureC = Math.round(tempVal);
  }

  const loadSensor = findStateByPatterns(states, [
    /^sensor\.(load_1m|system_monitor_load_1m)$/i,
    /load_1m/i,
  ]);
  const loadVal = parseNumericSensor(loadSensor);
  if (loadVal !== null) {
    next.resources.load1m = Number(loadVal.toFixed(2));
  }

  const netInSensor = findStateByPatterns(states, [/network_throughput_in/i, /network_in/i]);
  const netOutSensor = findStateByPatterns(states, [/network_throughput_out/i, /network_out/i]);
  const netInVal = parseNumericSensor(netInSensor);
  const netOutVal = parseNumericSensor(netOutSensor);
  if (typeof sup?.coreStats?.network_rx_kbps === 'number' && typeof sup?.coreStats?.network_tx_kbps === 'number') {
    next.resources.networkInKbps = sup.coreStats.network_rx_kbps;
    next.resources.networkOutKbps = sup.coreStats.network_tx_kbps;
    networkMeasured = true;
  } else if (netInVal !== null || netOutVal !== null) {
    next.resources.networkInKbps = Math.max(0, Math.round(netInVal ?? 0));
    next.resources.networkOutKbps = Math.max(0, Math.round(netOutVal ?? 0));
    networkMeasured = true;
  }

  // 3. Uptime
  const uptimeSensor = findStateByPatterns(states, [
    /^sensor\.(last_boot|uptime|system_monitor_last_boot)$/i,
  ]);
  if (uptimeSensor && uptimeSensor.state && uptimeSensor.state !== 'unavailable' && uptimeSensor.state !== 'unknown') {
    const parsedDate = Date.parse(uptimeSensor.state);
    if (!isNaN(parsedDate)) {
      const hours = Math.max(1, Math.round((Date.now() - parsedDate) / (1000 * 60 * 60)));
      next.uptimeHours = hours;
    } else {
      const rawNum = parseFloat(uptimeSensor.state);
      if (!isNaN(rawNum)) {
        const uom = String(uptimeSensor.attributes?.unit_of_measurement || '').toLowerCase();
        next.uptimeHours = uom.includes('d') ? Math.round(rawNum * 24) : Math.round(rawNum);
      }
    }
  } else {
    const bootMs =
      parseEpochMs(sup?.host?.boot_timestamp) ??
      parseEpochMs(sup?.host?.startup_time) ??
      parseEpochMs(sup?.core?.startup_time);
    if (bootMs !== null) {
      next.uptimeHours = Math.max(1, Math.round((Date.now() - bootMs) / (1000 * 60 * 60)));
    }
  }

  // 4. Containers / Add-ons from Supervisor
  if (Array.isArray(sup?.addons?.addons) && sup.addons.addons.length > 0) {
    const realContainers: ContainerInfo[] = sup.addons.addons.map((a) => {
      const stateStr = String(a.state || '').toLowerCase();
      const mappedState: ContainerInfo['state'] =
        stateStr === 'started' || stateStr === 'stopped' || stateStr === 'error' ? stateStr : 'unknown';
      const memMb = typeof a.memory_usage === 'number' ? Math.round(a.memory_usage / (1024 * 1024)) : null;
      return {
        name: String(a.name || a.slug || 'Addon'),
        slug: String(a.slug || 'addon'),
        state: mappedState,
        version: String(a.version || '—'),
        updateAvailable: typeof a.update_available === 'boolean' ? a.update_available : undefined,
        cpuPercent: typeof a.cpu_percent === 'number' ? Number(a.cpu_percent.toFixed(1)) : null,
        memoryMb: memMb,
      };
    });
    next.containers = realContainers;
  }

  // 5. Database Size (via MariaDB or Recorder sensors)
  const dbSensor = findStateByPatterns(states, [
    /^sensor\.(home_assistant_v2_db_size|recorder_database_size|ha_system_hub_database_size)$/i,
    /db_size/i,
    /database_size/i,
  ]);
  const dbVal = parseNumericSensor(dbSensor);
  if (payload.database?.connected) {
    next.database.engine = 'MariaDB';
    next.database.sizeMb = Number(payload.database.sizeMb || 0);
    next.database.statesPerDay = Number(payload.database.statesPerDay || 0);
    next.database.topWriters = payload.database.topWriters || [];
    next.database.connectionError = undefined;
  } else if (dbVal !== null) {
    next.database.engine = 'SQLite';
    const uom = String(dbSensor?.attributes?.unit_of_measurement || '').toUpperCase();
    if (uom.includes('GB') || uom.includes('GIB')) {
      next.database.sizeMb = Math.round(dbVal * 1024);
    } else {
      next.database.sizeMb = Math.round(dbVal);
    }
  } else {
    next.database.connectionError = payload.database?.error;
  }

  // 6. Real Batteries from HA States
  const batteryStates = states.filter((s) => {
    const dc = String(s.attributes?.device_class || '').toLowerCase();
    const uom = String(s.attributes?.unit_of_measurement || '');
    return (
      dc === 'battery' ||
      (uom === '%' && s.entity_id.toLowerCase().includes('battery')) ||
      typeof s.attributes?.battery_level === 'number'
    );
  });

  if (batteryStates.length > 0) {
    const realBatteries: BatteryDevice[] = batteryStates.map((s) => {
      const rawNum = parseFloat(s.state);
      const isUnavailable = s.state === 'unavailable' || s.state === 'unknown';
      const level = !isUnavailable && !isNaN(rawNum)
        ? Math.min(100, Math.max(0, Math.round(rawNum)))
        : typeof s.attributes?.battery_level === 'number'
          ? s.attributes.battery_level
          : null;
      const isLow = level !== null && level < 20;

      return {
        id: s.entity_id,
        name: String(s.attributes?.friendly_name || s.entity_id),
        room: typeof s.attributes?.area_name === 'string' ? s.attributes.area_name : undefined,
        level,
        batteryType: String(s.attributes?.battery_type || (lang === 'tr' ? 'Pil türü bilinmiyor' : 'Battery type unknown')),
        statusNote: isUnavailable
          ? lang === 'tr' ? 'Erişilemiyor' : 'Unavailable'
          : isLow
            ? lang === 'tr' ? 'Kritik Düşük' : 'Critically Low'
            : undefined,
        low: isLow,
        unavailable: isUnavailable,
      };
    });

    realBatteries.sort((a, b) => {
      if (a.unavailable && !b.unavailable) return -1;
      if (!a.unavailable && b.unavailable) return 1;
      return (a.level ?? 999) - (b.level ?? 999);
    });

    next.batteries = realBatteries.slice(0, 30);
  }

  // 7. Silent / Offline Devices (Unavailable Entities)
  const silentDomains = ['light', 'switch', 'sensor', 'binary_sensor', 'climate', 'lock', 'cover', 'camera', 'fan'];
  const unavailableEntities = states.filter((s) => {
    const domain = s.entity_id.split('.')[0];
    if (!silentDomains.includes(domain)) return false;
    if (s.entity_id.includes('battery')) return false;
    if (s.attributes?.restored === true) return false;
    return s.state === 'unavailable' || s.state === 'unknown';
  });

  if (unavailableEntities.length > 0) {
    const realSilent: SilentDevice[] = unavailableEntities.slice(0, 25).map((s) => {
      let protocol: SilentDevice['protocol'] = 'Unknown';
      const entLower = s.entity_id.toLowerCase();
      if (entLower.includes('zigbee') || entLower.includes('z2m')) protocol = 'Zigbee2MQTT';
      else if (entLower.includes('esphome')) protocol = 'ESPHome';
      else if (entLower.includes('matter')) protocol = 'Matter';
      else if (entLower.includes('ble') || entLower.includes('bluetooth')) protocol = 'Bluetooth';

      const changedAt = s.last_changed ? Date.parse(s.last_changed) : Number.NaN;
      const unavailableMinutes = Number.isFinite(changedAt)
        ? Math.max(0, Math.floor((Date.now() - changedAt) / 60000))
        : null;
      const signalLqi = typeof s.attributes?.linkquality === 'number' ? s.attributes.linkquality : undefined;
      return {
        id: s.entity_id,
        name: String(s.attributes?.friendly_name || s.entity_id),
        protocol,
        unavailableMinutes,
        signalLqi,
        silent: true,
        weakSignal: signalLqi !== undefined && signalLqi < 80,
      };
    });
    next.silentDevices = realSilent;
  }

  // 7b. Restored / Orphan Entities derived from Home Assistant state machine (attributes.restored === true)
  const restoredEntities = states.filter((s) => s.attributes?.restored === true && (s.state === 'unavailable' || s.state === 'unknown'));
  if (restoredEntities.length > 0) {
    next.orphans = {
      entities: restoredEntities.length,
      devices: 0,
      removedCount: 0,
      ignoredCount: 0,
      items: restoredEntities.slice(0, 30).map((s) => {
        const changedAt = s.last_changed ? Date.parse(s.last_changed) : Number.NaN;
        const daysAgo = Number.isFinite(changedAt) ? Math.max(0, Math.floor((Date.now() - changedAt) / 86400000)) : null;
        return {
          id: s.entity_id,
          name: String(s.attributes?.friendly_name || s.entity_id),
          entityId: s.entity_id,
          integration: s.entity_id.split('.')[0] || 'homeassistant',
          reason: 'integration_removed' as const,
          durationLabel: daysAgo === null ? '—' : (lang === 'tr' ? `${daysAgo} gün` : `${daysAgo}d`),
        };
      }),
    };
  }

  // 8. Updates from Home Assistant Entities
  next.updates.marketplaceUpdates = [];
  next.updates.coreUpdate = undefined;
  const updateEntities = states.filter((s) => s.entity_id.startsWith('update.'));
  if (updateEntities.length > 0) {
    const availableUpdates = updateEntities.filter(
      (s) => s.state === 'on' || Boolean(s.attributes?.in_progress) || Boolean(s.attributes?.update_percentage)
    );
    if (availableUpdates.length > 0) {
      next.updates.marketplaceUpdates = availableUpdates.map((u) => ({
        id: u.entity_id,
        title: String(u.attributes?.title || u.attributes?.friendly_name || u.entity_id),
        current: String(u.attributes?.installed_version || '-'),
        latest: String(u.attributes?.latest_version || 'Yeni'),
        updating: Boolean(u.attributes?.in_progress),
      }));
    }
    const coreUpdateEnt = updateEntities.find((s) => s.entity_id === 'update.home_assistant_core_update');
    if (coreUpdateEnt && coreUpdateEnt.state === 'on') {
      next.updates.coreUpdate = String(coreUpdateEnt.attributes?.latest_version || 'Mevcut');
    }
  }

  // 9. Backups from Supervisor (real 14-day history)
  const backupList = Array.isArray(sup?.backups?.backups) ? sup.backups.backups : null;
  if (backupList && backupList.length > 0) {
    const sorted = [...backupList].sort((a, b) => {
      const da = a.date ? Date.parse(a.date) : 0;
      const db = b.date ? Date.parse(b.date) : 0;
      return db - da;
    });
    const latest = sorted[0];
    if (latest && latest.date) {
      const parsedLatest = Date.parse(latest.date);
      if (Number.isFinite(parsedLatest)) {
        const hoursAgo = Math.max(0, Math.round((Date.now() - parsedLatest) / (1000 * 60 * 60)));
        next.backups.lastSuccessHoursAgo = hoursAgo;
        next.backups.lastFailed = false;
        next.backups.nextBackupInHours = Math.max(0, 24 - (hoursAgo % 24));
      }
    }
    const backupDays = new Set<string>();
    for (const b of backupList) {
      if (!b.date) continue;
      const ms = Date.parse(b.date);
      if (Number.isFinite(ms)) {
        backupDays.add(new Date(ms).toISOString().slice(0, 10));
      }
    }
    const history: ('ok' | 'bad' | 'skip')[] = [];
    const now = Date.now();
    for (let d = 13; d >= 0; d--) {
      const key = new Date(now - d * 86400000).toISOString().slice(0, 10);
      history.push(backupDays.has(key) ? 'ok' : 'skip');
    }
    next.backups.dailyHistory = history;
  } else if (backupList && backupList.length === 0) {
    next.backups.lastSuccessHoursAgo = 999;
    next.backups.lastFailed = false;
    next.backups.dailyHistory = [];
  }

  // 10. Real Faults from Home Assistant Logs
  if (Array.isArray(payload.logs) && payload.logs.length > 0) {
    const activeErrors = payload.logs.filter((l) => {
      const lvl = String(l.level || '').toUpperCase();
      return lvl === 'ERROR' || lvl === 'CRITICAL' || lvl === 'WARNING';
    });

    for (let i = 0; i < Math.min(activeErrors.length, 8); i++) {
      const err = activeErrors[i];
      const domain = String(err.domain || err.name || 'homeassistant');
      const rawMsg = sanitizeLogMessage(Array.isArray(err.message) ? err.message.join('\n') : String(err.message || ''));
      const firstLine = rawMsg.split('\n')[0].slice(0, 70);
      const isCritical = String(err.level || '').toUpperCase() === 'CRITICAL';
      const faultId = `ha_log_${stableFaultHash(`${domain}::${firstLine}`)}`;

      newFaults.push({
        id: faultId,
        module: 'logs',
        integration: domain,
        title: `${domain}: ${firstLine}`,
        rawError: rawMsg || `${domain} log hatası oluştu.`,
        timestamp: err.timestamp ? new Date(err.timestamp * 1000).toISOString() : new Date().toISOString(),
        severity: isCritical ? 'critical' : 'warning',
        occurrences: Number(err.count || 1),
        resolved: false,
        diagnosis: null,
        notifiedChannels: [],
      });
    }
  }

  // 11. Real Faults from Supervisor Resolution Issues
  if (Array.isArray(sup?.resolution?.issues) && sup.resolution.issues.length > 0) {
    sup.resolution.issues.forEach((issue, idx) => {
      const issueType = String(issue.type || 'system_issue');
      newFaults.push({
        id: `sup_issue_${issue.uuid || idx}`,
        module: 'system',
        integration: 'supervisor',
        title: `Supervisor: ${issueType.replace(/_/g, ' ')}`,
        rawError: `Context: ${issue.context || 'core'}, Reference: ${issue.reference || 'general'}`,
        timestamp: new Date().toISOString(),
        severity: 'critical',
        occurrences: 1,
        resolved: false,
        diagnosis: null,
        notifiedChannels: [],
      });
    });
  }

  // 12. Security signals from actual Home Assistant Core logs.
  const logEntries = Array.isArray(payload.logs) ? payload.logs : [];
  const toLogText = (entry: HaLogEntry) =>
    (Array.isArray(entry.message) ? entry.message.join(' ') : String(entry.message || '')).slice(0, 2000);
  const scrubAddress = (value: string) => value.replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP]');
  const loginFailurePattern = /login attempt|failed authentication|authentication failed|invalid authentication|invalid auth|login failed|banned.*(?:ip|address)|too many (?:login|authentication) attempts/i;
  const failedLogins = logEntries.filter((entry) => loginFailurePattern.test(toLogText(entry)));
  const failedLoginCount = failedLogins.reduce((sum, entry) => sum + Math.max(1, Number(entry.count || 1)), 0);
  if (payload.logsSourceAvailable) {
    next.security = failedLogins.length > 0
      ? [{
          id: 'ha-log-failed-login',
          category: 'refused_login',
          title: lang === 'tr' ? 'Başarısız oturum açma girişimleri' : 'Failed login attempts',
          detail: lang === 'tr'
            ? `${failedLoginCount} eşleşme bulundu. Son kayıt: ${scrubAddress(toLogText(failedLogins[failedLogins.length - 1]))}`
            : `${failedLoginCount} matching log entries. Latest: ${scrubAddress(toLogText(failedLogins[failedLogins.length - 1]))}`,
          severity: failedLoginCount >= 5 ? 'critical' : 'warning',
          rightLabel: String(failedLoginCount),
          count: failedLoginCount,
        }]
      : [];
    next.securityRestSummary = lang === 'tr'
      ? 'Yalnızca erişilebilen Core günlüklerinde başarısız giriş izleri tarandı; bu tam güvenlik denetimi değildir.'
      : 'Only failed-login indicators in accessible Core logs were checked; this is not a full security audit.';
  }

  // 13. Log-derived integration recovery signals
  const recoveryPattern = /failed to set up|setup failed|unable to set up|retrying setup|platform .* not ready|config entry .* failed|giving up.*setup/i;
  const recoveryLogs = logEntries.filter((entry) => recoveryPattern.test(toLogText(entry)));
  const recoveryGroups = new Map<string, HaLogEntry[]>();
  for (const entry of recoveryLogs) {
    const key = String(entry.domain || entry.name || 'homeassistant');
    recoveryGroups.set(key, [...(recoveryGroups.get(key) || []), entry]);
  }
  if (payload.logsSourceAvailable) {
    next.watchdog.events = Array.from(recoveryGroups.entries()).slice(0, 12).map(([domain, entries], index) => {
      const latest = entries[entries.length - 1];
      const raw = toLogText(latest);
      const timestamp = typeof latest.timestamp === 'number'
        ? new Date(latest.timestamp * 1000).toISOString()
        : new Date().toISOString();
      const gaveUp = /giving up|gave up|abandon/i.test(raw);
      return {
        id: `ha-log-recovery-${domain}-${index}`,
        integration: domain.split('.').pop() || domain,
        domain,
        entryId: domain,
        kind: gaveUp ? 'gave_up' as const : 'reload_failed' as const,
        attempts: entries.length,
        timestamp,
        details: scrubAddress(raw),
      };
    });
    next.watchdog.recentReloads = next.watchdog.events.slice(0, 5);
    next.watchdog.ignoredCount = 0;
  }

  // 14. Automation inventory and explicit failures from entity state / Core logs.
  const automationStates = states.filter((state) => state.entity_id.startsWith('automation.'));
  const unavailableAutomations = automationStates.filter((state) => state.state === 'unavailable' || state.state === 'unknown');
  next.automationLinkedEntities = unavailableAutomations.map((state) => ({
    entityId: state.entity_id,
    automationName: String(state.attributes?.friendly_name || state.entity_id),
    state: state.state,
  }));
  const automationFailureLogs = logEntries.filter((entry) =>
    /automation(?:\.[a-z0-9_]+|\b)/i.test(`${entry.domain || ''} ${toLogText(entry)}`) &&
    /error|failed|exception|traceback|not found|unable to/i.test(toLogText(entry))
  );
  const issueMap = new Map<string, { entries: HaLogEntry[]; name: string }>();
  for (const entry of automationFailureLogs) {
    const raw = toLogText(entry);
    const entityId = raw.match(/automation\.[a-z0-9_]+/i)?.[0]?.toLowerCase() || String(entry.domain || 'automation');
    const state = automationStates.find((item) => item.entity_id === entityId);
    const name = String(state?.attributes?.friendly_name || entityId);
    const existing = issueMap.get(entityId) || { entries: [], name };
    existing.entries.push(entry);
    issueMap.set(entityId, existing);
  }
  for (const state of unavailableAutomations) {
    const existing = issueMap.get(state.entity_id) || {
      entries: [],
      name: String(state.attributes?.friendly_name || state.entity_id),
    };
    issueMap.set(state.entity_id, existing);
  }
  next.automations = Array.from(issueMap.entries()).slice(0, 30).map(([id, group]) => {
    const latest = group.entries[group.entries.length - 1];
    const raw = latest ? toLogText(latest) : (lang === 'tr' ? 'Otomasyon varlığı kullanılamıyor.' : 'Automation entity is unavailable.');
    return {
      id,
      name: group.name,
      consecutiveFailures: Math.max(1, group.entries.length),
      unavailableEntities: unavailableAutomations.some((state) => state.entity_id === id) ? [id] : [],
      lastError: scrubAddress(raw),
      lastTriggered: automationStates.find((state) => state.entity_id === id)?.attributes?.last_triggered
        ? String(automationStates.find((state) => state.entity_id === id)?.attributes?.last_triggered)
        : undefined,
    };
  });

  // 15. Aggregate real log groups for the reliability screen.
  const logGroups = new Map<string, { errors: number; warnings: number; lastSeen: number; sample: string }>();
  const oneDayAgo = Math.floor(Date.now() / 1000) - 24 * 60 * 60;
  for (const entry of logEntries) {
    const level = String(entry.level || '').toUpperCase();
    if (level !== 'ERROR' && level !== 'CRITICAL' && level !== 'WARNING' && level !== 'WARN') continue;
    if (typeof entry.timestamp === 'number' && entry.timestamp < oneDayAgo) continue;
    const domain = String(entry.domain || entry.name || 'homeassistant');
    const current = logGroups.get(domain) || { errors: 0, warnings: 0, lastSeen: 0, sample: '' };
    if (level === 'ERROR' || level === 'CRITICAL') current.errors += Math.max(1, Number(entry.count || 1));
    else current.warnings += Math.max(1, Number(entry.count || 1));
    current.lastSeen = Math.max(current.lastSeen, Number(entry.timestamp || 0));
    if (!current.sample) current.sample = scrubAddress(toLogText(entry));
    logGroups.set(domain, current);
  }
  if (payload.logsSourceAvailable) {
    next.logs.groups = Array.from(logGroups.entries()).map(([domain, group]) => ({
      domain,
      errors24h: group.errors,
      warnings24h: group.warnings,
      lastSeen: group.lastSeen ? new Date(group.lastSeen * 1000).toISOString() : new Date().toISOString(),
      sampleMessage: group.sample,
    })).sort((a, b) => (b.errors24h + b.warnings24h) - (a.errors24h + a.warnings24h)).slice(0, 30);
  }

  next.dataAvailability = {
    temperature: tempVal !== null,
    network: networkMeasured,
    load: loadVal !== null,
    cpu: cpuMeasured,
    ram: ramMeasured,
    disk: diskMeasured,
    system: cpuMeasured || ramMeasured || diskMeasured,
    containers: Array.isArray(sup?.addons?.addons) && sup.addons.addons.length > 0,
    database: payload.database?.connected === true || dbVal !== null,
    security: payload.logsSourceAvailable === true,
    logs: payload.logsSourceAvailable === true,
    watchdog: payload.logsSourceAvailable === true,
    automations: payload.statesSourceAvailable === true,
    marketplace: payload.statesSourceAvailable === true,
    backups: backupList !== null,
    purge: false,
    git_sync: false,
    silent: payload.statesSourceAvailable === true,
    batteries: payload.statesSourceAvailable === true,
    orphans: payload.statesSourceAvailable === true,
  };

  return { snapshot: next, newFaults };
}
