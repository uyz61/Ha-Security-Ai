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
    boot_timestamp?: number;
  };
  core?: {
    version?: string;
    version_latest?: string;
    update_available?: boolean;
    arch?: string;
    ip_address?: string;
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

export interface LiveHaDataPayload {
  connected: boolean;
  source?: 'supervisor' | 'direct_ha';
  config?: HaConfigPayload;
  states?: HaEntityState[];
  supervisor?: SupervisorDataPayload;
  logs?: HaLogEntry[];
}

function parseNumericSensor(state: HaEntityState | undefined): number | null {
  if (!state || state.state === 'unavailable' || state.state === 'unknown') return null;
  const num = parseFloat(state.state);
  return Number.isFinite(num) ? num : null;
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

  // 2. Hardware Resources (Supervisor takes precedence, fallback to HA sensor entities)
  if (typeof sup?.host?.cpu_percent === 'number' && Number.isFinite(sup.host.cpu_percent)) {
    next.resources.cpuPercent = Math.min(100, Math.max(0, Math.round(sup.host.cpu_percent)));
  } else {
    const cpuSensor = findStateByPatterns(states, [
      /^sensor\.(processor_use|cpu_percent|system_monitor_processor_use|ha_system_hub_cpu)$/i,
      /processor_use/i,
      /cpu_percent/i,
    ]);
    const cpuVal = parseNumericSensor(cpuSensor);
    if (cpuVal !== null) {
      next.resources.cpuPercent = Math.min(100, Math.max(0, Math.round(cpuVal)));
    }
  }

  if (typeof sup?.host?.memory_percent === 'number' && Number.isFinite(sup.host.memory_percent)) {
    next.resources.ramPercent = Math.min(100, Math.max(0, Math.round(sup.host.memory_percent)));
  } else if (sup?.host?.memory_used && sup?.host?.memory_total) {
    next.resources.ramPercent = Math.min(
      100,
      Math.max(0, Math.round((sup.host.memory_used / sup.host.memory_total) * 100))
    );
  } else {
    const ramSensor = findStateByPatterns(states, [
      /^sensor\.(memory_use_percent|ram_percent|system_monitor_memory_use_percent|ha_system_hub_ram)$/i,
      /memory_use_percent/i,
    ]);
    const ramVal = parseNumericSensor(ramSensor);
    if (ramVal !== null) {
      next.resources.ramPercent = Math.min(100, Math.max(0, Math.round(ramVal)));
    }
  }

  if (sup?.host?.disk_used !== undefined && sup?.host?.disk_total && sup.host.disk_total > 0) {
    next.resources.diskPercent = Math.min(
      100,
      Math.max(0, Math.round((sup.host.disk_used / sup.host.disk_total) * 100))
    );
  } else {
    const diskSensor = findStateByPatterns(states, [
      /^sensor\.(disk_use_percent|system_monitor_disk_use_percent|ha_system_hub_disk)$/i,
      /disk_use_percent/i,
    ]);
    const diskVal = parseNumericSensor(diskSensor);
    if (diskVal !== null) {
      next.resources.diskPercent = Math.min(100, Math.max(0, Math.round(diskVal)));
    }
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
        // If state is in days, convert to hours; if in hours, keep
        const uom = String(uptimeSensor.attributes?.unit_of_measurement || '').toLowerCase();
        next.uptimeHours = uom.includes('d') ? Math.round(rawNum * 24) : Math.round(rawNum);
      }
    }
  } else if (sup?.host?.boot_timestamp) {
    const hours = Math.max(1, Math.round((Date.now() - sup.host.boot_timestamp * 1000) / (1000 * 60 * 60)));
    next.uptimeHours = hours;
  }

  // 4. Containers / Add-ons from Supervisor
  if (Array.isArray(sup?.addons?.addons) && sup.addons.addons.length > 0) {
    const realContainers: ContainerInfo[] = sup.addons.addons.map((a) => {
      const stateStr = String(a.state || '').toLowerCase();
      const mappedState: ContainerInfo['state'] =
        stateStr === 'started' ? 'started' : stateStr === 'stopped' ? 'stopped' : 'error';
      const memMb = a.memory_usage ? Math.round(a.memory_usage / (1024 * 1024)) : 0;
      return {
        name: String(a.name || a.slug || 'Addon'),
        slug: String(a.slug || 'addon'),
        state: mappedState,
        version: String(a.version || '1.0.0'),
        updateAvailable: Boolean(a.update_available),
        cpuPercent: typeof a.cpu_percent === 'number' ? Math.round(a.cpu_percent) : 0,
        memoryMb: memMb,
      };
    });
    next.containers = realContainers;
  }

  // 5. Database Size (via sensors)
  const dbSensor = findStateByPatterns(states, [
    /^sensor\.(home_assistant_v2_db_size|recorder_database_size|ha_system_hub_database_size)$/i,
    /db_size/i,
    /database_size/i,
  ]);
  const dbVal = parseNumericSensor(dbSensor);
  if (dbVal !== null) {
    const uom = String(dbSensor?.attributes?.unit_of_measurement || '').toUpperCase();
    if (uom.includes('GB') || uom.includes('GIB')) {
      next.database.sizeMb = Math.round(dbVal * 1024);
    } else {
      next.database.sizeMb = Math.round(dbVal);
    }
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
        room: typeof s.attributes?.area_id === 'string' ? s.attributes.area_id : undefined,
        level,
        batteryType: String(s.attributes?.battery_type || 'CR2032'),
        daysRemaining: level !== null ? Math.round(level * 3.5) : undefined,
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
    if (s.entity_id.includes('battery')) return false; // avoid duplicate with batteries
    return s.state === 'unavailable' || s.state === 'unknown';
  });

  if (unavailableEntities.length > 0) {
    const realSilent: SilentDevice[] = unavailableEntities.slice(0, 25).map((s) => {
      let protocol: SilentDevice['protocol'] = 'ZHA';
      const entLower = s.entity_id.toLowerCase();
      if (entLower.includes('zigbee') || entLower.includes('z2m')) protocol = 'Zigbee2MQTT';
      else if (entLower.includes('esphome')) protocol = 'ESPHome';
      else if (entLower.includes('matter')) protocol = 'Matter';
      else if (entLower.includes('ble') || entLower.includes('bluetooth')) protocol = 'Bluetooth';

      return {
        id: s.entity_id,
        name: String(s.attributes?.friendly_name || s.entity_id),
        protocol,
        lastSeenMinutesAgo: 180,
        signalLqi: typeof s.attributes?.linkquality === 'number' ? s.attributes.linkquality : undefined,
        silent: true,
        weakSignal: false,
      };
    });
    next.silentDevices = realSilent;
    next.orphans = {
      entities: unavailableEntities.length,
      devices: realSilent.length,
      items: unavailableEntities.slice(0, 15).map((s) => ({
        id: s.entity_id,
        name: String(s.attributes?.friendly_name || s.entity_id),
        entityId: s.entity_id,
        integration: s.entity_id.split('.')[0],
        reason: 'unavailable',
        durationLabel: lang === 'tr' ? '> 24 saat' : '> 24 hours',
      })),
    };
  }

  // 8. Updates from Home Assistant Entities
  const updateEntities = states.filter((s) => s.entity_id.startsWith('update.'));
  if (updateEntities.length > 0) {
    const availableUpdates = updateEntities.filter((s) => s.state === 'on' || s.attributes?.update_percentage);
    if (availableUpdates.length > 0) {
      next.updates.marketplaceUpdates = availableUpdates.map((u) => ({
        id: u.entity_id,
        title: String(u.attributes?.title || u.attributes?.friendly_name || u.entity_id),
        current: String(u.attributes?.installed_version || '-'),
        latest: String(u.attributes?.latest_version || 'Yeni'),
      }));
    }
    const coreUpdateEnt = updateEntities.find((s) => s.entity_id === 'update.home_assistant_core_update');
    if (coreUpdateEnt && coreUpdateEnt.state === 'on') {
      next.updates.coreUpdate = String(coreUpdateEnt.attributes?.latest_version || 'Mevcut');
    }
  }

  // 9. Backups from Supervisor
  if (Array.isArray(sup?.backups?.backups) && sup.backups.backups.length > 0) {
    const sorted = [...sup.backups.backups].sort((a, b) => {
      const da = a.date ? Date.parse(a.date) : 0;
      const db = b.date ? Date.parse(b.date) : 0;
      return db - da;
    });
    const latest = sorted[0];
    if (latest && latest.date) {
      const hoursAgo = Math.max(0, Math.round((Date.now() - Date.parse(latest.date)) / (1000 * 60 * 60)));
      next.backups.lastSuccessHoursAgo = hoursAgo;
      next.backups.lastFailed = false;
    }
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
      const rawMsg = Array.isArray(err.message) ? err.message.join('\n') : String(err.message || '');
      const isCritical = String(err.level || '').toUpperCase() === 'CRITICAL';
      const faultId = `ha_log_${err.timestamp || Date.now()}_${i}`;

      newFaults.push({
        id: faultId,
        module: 'logs',
        integration: domain,
        title: `${domain}: ${rawMsg.split('\n')[0].slice(0, 70)}`,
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

  next.dataAvailability = {
    temperature: parseNumericSensor(findStateByPatterns(states, [/processor_temperature/i, /cpu_temperature/i])) !== null,
    network: false,
    load: parseNumericSensor(findStateByPatterns(states, [/load_1m/i])) !== null,
    system: Boolean(
      (typeof sup?.host?.cpu_percent === 'number' || parseNumericSensor(findStateByPatterns(states, [/processor_use/i, /cpu_percent/i])) !== null) &&
      (typeof sup?.host?.memory_percent === 'number' || (typeof sup?.host?.memory_used === 'number' && typeof sup?.host?.memory_total === 'number' && sup.host.memory_total > 0) || parseNumericSensor(findStateByPatterns(states, [/memory_use_percent/i])) !== null) &&
      ((typeof sup?.host?.disk_used === 'number' && typeof sup?.host?.disk_total === 'number' && sup.host.disk_total > 0) || parseNumericSensor(findStateByPatterns(states, [/disk_use_percent/i])) !== null)
    ),
    containers: Array.isArray(sup?.addons?.addons) && sup.addons.addons.length > 0,
    database: parseNumericSensor(findStateByPatterns(states, [/db_size/i, /database_size/i])) !== null,
    security: false,
    logs: Array.isArray(payload.logs),
    watchdog: false,
    automations: false,
    marketplace: states.some((state) => state.entity_id.startsWith('update.')),
    backups: Array.isArray(sup?.backups?.backups) && sup.backups.backups.length > 0,
    purge: false,
    git_sync: false,
    silent: Array.isArray(payload.states),
    batteries: Array.isArray(payload.states),
    orphans: false,
  };

  return { snapshot: next, newFaults };
}
