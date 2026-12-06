import type { FaultRecord, NotificationItem, SystemHubSnapshot } from './systemHubEngine';

export const INITIAL_SNAPSHOT: SystemHubSnapshot = {
  haVersion: '2026.11.2',
  osVersion: '14.1',
  uptimeHours: 193,
  thresholds: {
    cpu: [70, 90],
    ram: [70, 90],
    disk: [80, 90],
    temperature: [70, 85],
  },
  resources: {
    cpuPercent: 18,
    ramPercent: 48,
    diskPercent: 52,
    temperatureC: 49,
    load1m: 0.64,
    networkInKbps: 318,
    networkOutKbps: 142,
  },
  containers: [
    { name: 'Home Assistant Core', slug: 'core', state: 'started', version: '2026.11.2', updateAvailable: false, cpuPercent: 11.4, memoryMb: 980 },
    { name: 'Home Assistant Supervisor', slug: 'supervisor', state: 'started', version: '2026.11.0', updateAvailable: false, cpuPercent: 1.9, memoryMb: 190 },
    { name: 'Zigbee2MQTT', slug: '45df7312_zigbee2mqtt', state: 'error', version: '1.42.0', updateAvailable: false, cpuPercent: 0.0, memoryMb: 0 },
    { name: 'Mosquitto broker', slug: 'core_mosquitto', state: 'started', version: '6.4.1', updateAvailable: false, cpuPercent: 1.4, memoryMb: 50 },
    { name: 'ESPHome Device Compiler', slug: '5c53de3b_esphome', state: 'started', version: '2026.11.0', updateAvailable: false, cpuPercent: 2.1, memoryMb: 280 },
    { name: 'MariaDB', slug: 'core_mariadb', state: 'started', version: '2.7.2', updateAvailable: false, cpuPercent: 4.8, memoryMb: 440 },
  ],
  database: {
    engine: 'MariaDB',
    sizeMb: 1822,
    maxSizeMb: 4096,
    keepDays: 10,
    statesPerDay: 41250,
    topWriters: [
      { entityId: 'sensor.shelly_em3_total_power', events24h: 18410 },
      { entityId: 'sensor.living_room_lux_raw', events24h: 11220 },
      { entityId: 'sensor.router_wan_rx_bytes', events24h: 7800 },
    ],
  },
  security: [
    {
      id: 'sec-ip-1',
      category: 'refused_login',
      title: '185.220.101.42',
      detail: 'Internet · ×5 · 2 saat önce',
      severity: 'critical',
      rightLabel: 'Engellendi',
      count: 5,
    },
    {
      id: 'sec-ip-2',
      category: 'refused_login',
      title: '45.155.205.7',
      detail: 'Internet · ×1 · 9 saat önce',
      severity: 'critical',
      rightLabel: '×1',
      count: 1,
    },
    {
      id: 'sec-addon',
      category: 'unprotected_addon',
      title: 'Advanced SSH & Web Terminal',
      detail: 'Eklenti · protection mode kapalı',
      severity: 'critical',
      rightLabel: 'Korunmasız',
    },
    {
      id: 'sec-mfa',
      category: 'no_mfa',
      title: 'Marie',
      detail: '2FA doğrulaması olmayan yönetici hesabı',
      severity: 'warning',
      rightLabel: '2FA Yok',
    },
    {
      id: 'sec-outbound',
      category: 'outbound',
      title: 'collector.example.net',
      detail: 'IPTV · ilk dış bağlantı 2 saat önce',
      severity: 'warning',
      rightLabel: 'Yeni',
    },
    {
      id: 'sec-tokens',
      category: 'unused_token',
      title: '2 kullanılmayan erişim anahtarı',
      detail: 'Old backup script · API test',
      severity: 'warning',
      rightLabel: '90 gün+',
    },
  ],
  securityExtraCount: 2,
  securityRestSummary: 'HTTPS aktif · IP yasaklama açık · 2 yöneticiden 1’i 2FA korumalı',
  logs: {
    errorThreshold: 10,
    groups: [
      {
        domain: 'zigbee2mqtt',
        errors24h: 24,
        warnings24h: 4,
        lastSeen: '2026-12-05T10:14:00Z',
        sampleMessage: 'Error: Failed to connect to the adapter (Error: SRSP - SYS - ping after 6000ms) on /dev/ttyUSB0',
      },
      {
        domain: 'esphome',
        errors24h: 2,
        warnings24h: 1,
        lastSeen: '2026-12-05T09:42:00Z',
        sampleMessage: 'bahce-sulama.local: Connection reset by peer during API noise handshake',
      },
    ],
  },
  watchdog: {
    ignoredCount: 2,
    events: [
      {
        id: 'wd-1',
        integration: 'Zigbee koordinatör',
        domain: 'zha',
        entryId: '01J9ZHA98234',
        kind: 'gave_up',
        attempts: 3,
        maxAttempts: 3,
        durationLabel: '5 saattir ulaşılamıyor',
        relativeTime: '20 dk önce',
        timestamp: '2026-12-05T10:09:00Z',
        details: 'zha · 3 otomatik yeniden yükleme sonrası yanıt vermedi',
      },
      {
        id: 'wd-2',
        integration: 'Hue Bridge',
        domain: 'hue',
        entryId: '01J9HUE22104',
        kind: 'reloaded',
        attempts: 1,
        maxAttempts: 3,
        durationLabel: '40 dk önce kesildi',
        relativeTime: '25 dk önce',
        timestamp: '2026-12-05T10:04:00Z',
        details: 'hue · 1/3 yeniden yükleme denemesi',
      },
      {
        id: 'wd-3',
        integration: 'Sonos',
        domain: 'sonos',
        entryId: '01J9SONOS55',
        kind: 'grace_period',
        attempts: 0,
        maxAttempts: 3,
        durationLabel: '6 dk süredir beklemede',
        relativeTime: 'Az önce',
        timestamp: '2026-12-05T10:12:00Z',
        details: 'sonos · Bekleme süresi (Grace period)',
      },
    ],
    recentReloads: [
      {
        id: 'wd-r1',
        integration: 'Zigbee koordinatör',
        domain: 'zha',
        entryId: '01J9ZHA98234',
        kind: 'gave_up',
        attempts: 3,
        relativeTime: '20 dk önce',
        timestamp: '2026-12-05T10:09:00Z',
        details: 'zha · 3 deneme sonrası vazgeçildi',
      },
      {
        id: 'wd-r2',
        integration: 'Hue Bridge',
        domain: 'hue',
        entryId: '01J9HUE22104',
        kind: 'reloaded',
        attempts: 1,
        relativeTime: '25 dk önce',
        timestamp: '2026-12-05T10:04:00Z',
        details: 'hue · reload 1/3',
      },
      {
        id: 'wd-r3',
        integration: 'Tuya',
        domain: 'tuya',
        entryId: '01J9TUYA1180',
        kind: 'reloaded',
        attempts: 1,
        relativeTime: 'dün',
        timestamp: '2026-12-04T19:15:00Z',
        details: 'tuya · reload 1/3',
      },
    ],
  },
  automations: [
    {
      id: 'auto-1',
      name: 'Garaj kapısı gece kapanış kontrolü',
      consecutiveFailures: 3,
      unavailableEntities: ['cover.garage_door'],
      lastError: 'Service cover.close_cover timed out waiting for ZHA endpoint ack',
      lastTriggered: '12 dk önce',
    },
    {
      id: 'auto-2',
      name: 'Sabah ısıtma ön hazırlık',
      consecutiveFailures: 1,
      unavailableEntities: ['climate.living_room_trv'],
      lastError: 'Attribute target_temperature unavailable on climate.living_room_trv',
      lastTriggered: '2 saat önce',
    },
    {
      id: 'auto-3',
      name: 'Çamaşır makinesi bitince bildirim gönder',
      consecutiveFailures: 2,
      unavailableEntities: ['sensor.washer_power'],
      lastError: 'numeric_state trigger failed: sensor.washer_power state is unknown',
      lastTriggered: '4 saat önce',
    },
  ],
  automationLinkedEntities: [
    { entityId: 'cover.garage_door', automationName: 'Garaj kapısı gece kapanış kontrolü', state: 'unavailable' },
    { entityId: 'sensor.washer_power', automationName: 'Çamaşır makinesi bitince bildirim gönder', state: 'unknown' },
  ],
  updates: {
    checkedAgo: '3 saat önce',
    nextCheckIn: '21 saat',
    marketplaceUpdates: [
      { id: 'mk-1', title: 'auto-entities', current: 'v1.13.0', latest: 'v1.14.1' },
      { id: 'mk-2', title: 'card-mod', current: 'v3.4.4', latest: 'v3.4.5' },
      { id: 'mk-3', title: 'Mushroom', current: 'v4.4.0', latest: 'v4.5.0' },
    ],
    failedChecks: [
      { repo: 'someone/abandoned-card', error: '404 Not Found' },
    ],
  },
  backups: {
    lastSuccessHoursAgo: 3,
    maxAgeHours: 72,
    lastFailed: false,
    nextBackupInHours: 21,
    dailyHistory: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok'],
  },
  purge: {
    lastRunHoursAgo: 6,
    deletedFiles: 24,
    freedMb: 1.76,
    maxAgeDays: 30,
    errorsCount: 0,
  },
  silentDevices: [
    { id: 'sd-1', name: 'Kiler Nem Sensörü', protocol: 'Zigbee2MQTT', unavailableMinutes: null, signalLqi: 18, silent: true, weakSignal: true },
    { id: 'sd-2', name: 'Garaj Hareket Sensörü', protocol: 'ZHA', unavailableMinutes: null, signalLqi: 24, silent: true, weakSignal: true },
    { id: 'sd-3', name: 'Giriş Kapısı Kontak', protocol: 'ZHA', unavailableMinutes: null, signalLqi: 142, silent: false, weakSignal: false },
    { id: 'sd-4', name: 'Salon Termostat', protocol: 'Matter', unavailableMinutes: null, signalLqi: 184, silent: false, weakSignal: false },
  ],
  batteries: [
    { id: 'bat-1', name: 'Ön kapı sensörü', room: 'Giriş', level: 8, batteryType: '1× CR2032', daysRemaining: 3, statusNote: '3 gündür düşük', low: true },
    { id: 'bat-2', name: 'Mutfak su kaçağı', room: 'Mutfak', level: 17, batteryType: '1× CR2450', daysRemaining: 7, statusNote: '8 saattir düşük', low: true },
    { id: 'bat-3', name: 'Duman dedektörü', room: 'Koridor', level: null, batteryType: 'CR123A', statusNote: '39 saattir düşük', low: true },
    { id: 'bat-4', name: 'Hareket sensörü', room: 'Garaj', level: null, batteryType: 'CR2450', statusNote: '36 saattir erişilemiyor', low: false, unavailable: true },
    { id: 'bat-5', name: 'Uzaktan kumanda', room: 'Salon', level: 34, batteryType: '2× AAA', daysRemaining: 23, low: false },
    { id: 'bat-6', name: 'Garaj kapısı', room: 'Garaj', level: 48, batteryType: '1× CR2032', daysRemaining: 64, low: false },
    { id: 'bat-7', name: 'Banyo su kaçağı', room: 'Banyo', level: 55, batteryType: '1× CR2450', daysRemaining: 80, low: false },
    { id: 'bat-8', name: 'Akıllı kilit', room: 'Giriş', level: 64, batteryType: '4× AA', daysRemaining: 95, low: false },
    { id: 'bat-9', name: 'Pencere sensörü', room: 'Yatak odası', level: 71, batteryType: '1× CR2032', daysRemaining: 120, low: false },
    { id: 'bat-10', name: 'Termostat', room: 'Yatak odası', level: 92, batteryType: '2× AA', daysRemaining: 210, low: false },
  ],
  orphans: {
    entities: 6,
    devices: 1,
    removedCount: 3,
    ignoredCount: 2,
    items: [
      { id: 'orp-1', name: 'Old node battery', entityId: 'sensor.old_node_battery', integration: 'Old node', reason: 'integration_removed', durationLabel: '40 gün' },
      { id: 'orp-2', name: 'Pool pump', entityId: 'switch.pool_pump', integration: 'Modbus', reason: 'not_loaded', durationLabel: '12 gün' },
      { id: 'orp-3', name: 'Hallway spot', entityId: 'light.hallway_spot', integration: 'Hue', reason: 'not_provided', durationLabel: '9 gün', usedByCount: 3 },
      { id: 'orp-4', name: 'Hallway spot power', entityId: 'sensor.hallway_spot_power', integration: 'Hue', reason: 'not_provided', durationLabel: '9 gün' },
      { id: 'orp-5', name: 'Garage door', entityId: 'binary_sensor.garage_door', integration: 'ZHA', reason: 'unavailable', durationLabel: '3 gün', usedByCount: 1 },
      { id: 'orp-6', name: 'Weather station UV', entityId: 'sensor.weather_station_uv', integration: 'Weather station', reason: 'unknown', durationLabel: '30 sa' },
    ],
  },
  gitSync: {
    branch: 'main',
    remoteRepo: 'homeassistant-config',
    changedFiles: 4,
    ahead: 1,
    lastError: null,
    lastCommitHash: '3f9c2ab',
    lastCommitMessage: 'feat(corridor): lower the night light threshold to 5 lux',
    lastCommitAgo: '42 dakika önce',
    lastPushAgo: '42 dakika önce',
    lastExportAgo: '6 saat önce',
    exportFilesCount: 3,
    changedFileList: [
      'automations.yaml',
      'scripts.yaml',
      'dashboards_export/lovelace.dashboard_home',
      'packages/lighting.yaml',
    ],
  },
};


/**
 * Runtime baseline: intentionally contains no demo telemetry.
 * Unknown values are kept empty until a live Home Assistant source supplies them.
 */
export function createEmptySnapshot(): SystemHubSnapshot {
  const snapshot = JSON.parse(JSON.stringify(INITIAL_SNAPSHOT)) as SystemHubSnapshot;
  snapshot.haVersion = '—';
  snapshot.osVersion = '—';
  snapshot.uptimeHours = 0;
  snapshot.resources = { cpuPercent: 0, ramPercent: 0, diskPercent: 0, temperatureC: 0, load1m: 0, networkInKbps: 0, networkOutKbps: 0 };
  snapshot.containers = [];
  snapshot.database = { engine: 'Unknown', sizeMb: 0, maxSizeMb: 0, keepDays: 0, statesPerDay: 0, topWriters: [] };
  snapshot.security = [];
  snapshot.securityExtraCount = 0;
  snapshot.securityRestSummary = undefined;
  snapshot.logs = { errorThreshold: 10, groups: [] };
  snapshot.watchdog = { events: [], ignoredCount: 0, recentReloads: [] };
  snapshot.automations = [];
  snapshot.automationLinkedEntities = [];
  snapshot.updates = { marketplaceUpdates: [], failedChecks: [], checkedAgo: '', nextCheckIn: '' };
  snapshot.backups = { lastSuccessHoursAgo: 0, maxAgeHours: 72, lastFailed: false, nextBackupInHours: 0, dailyHistory: [] };
  snapshot.purge = undefined;
  snapshot.silentDevices = [];
  snapshot.batteries = [];
  snapshot.orphans = { entities: 0, devices: 0, removedCount: 0, ignoredCount: 0, items: [] };
  snapshot.gitSync = { branch: '—', changedFiles: 0, ahead: 0, lastError: null, changedFileList: [], exportFilesCount: 0 };
  snapshot.dataAvailability = {
    system: false, temperature: false, network: false, load: false, containers: false, database: false, security: false, logs: false,
    watchdog: false, automations: false, marketplace: false, backups: false,
    purge: false, git_sync: false, silent: false, batteries: false, orphans: false,
  };
  return snapshot;
}

export const INITIAL_FAULTS: FaultRecord[] = [
  {
    id: 'fault-z2m-adapter',
    module: 'containers',
    integration: 'Zigbee2MQTT',
    title: 'Zigbee2MQTT USB koordinatör bağlantısı koptu',
    rawError: 'Error: Failed to connect to the adapter (SRSP - SYS - ping after 6000ms) on /dev/ttyUSB0. Container exited with code 1.',
    timestamp: '2026-12-05T10:14:00Z',
    severity: 'critical',
    occurrences: 24,
    resolved: false,
    diagnosis: null,
    notifiedChannels: [],
  },
  {
    id: 'fault-sec-bruteforce',
    module: 'security',
    integration: 'Security Watcher',
    title: '6 reddedilen oturum açma denemesi ve korumalı mod uyarısı',
    rawError: 'Login attempt or request with invalid authentication from 185.220.101.42 (×5) and 45.155.205.7 (×1). Advanced SSH & Web Terminal protection mode is OFF.',
    timestamp: '2026-12-05T10:11:00Z',
    severity: 'critical',
    occurrences: 6,
    resolved: false,
    diagnosis: null,
    notifiedChannels: [],
  },
  {
    id: 'fault-watchdog-zha',
    module: 'watchdog',
    integration: 'ZHA (Zigbee Koordinatör)',
    title: 'Sentinel Watchdog ZHA entegrasyonundan vazgeçti',
    rawError: 'zigpy.exceptions.ControllerException: Failed to probe /dev/ttyUSB0 after 3 consecutive reload attempts. All ZHA entities marked unavailable.',
    timestamp: '2026-12-05T10:09:00Z',
    severity: 'critical',
    occurrences: 3,
    resolved: false,
    diagnosis: null,
    notifiedChannels: [],
  },
  {
    id: 'fault-auto-garage',
    module: 'automations',
    integration: 'Automation Monitor',
    title: 'Garaj kapısı gece kapanış otomasyonu 3 kez başarısız oldu',
    rawError: 'automation.garaj_kapisi_gece_kapanis: Service cover.close_cover timed out because cover.garage_door is unavailable.',
    timestamp: '2026-12-05T09:58:00Z',
    severity: 'warning',
    occurrences: 3,
    resolved: false,
    diagnosis: null,
    notifiedChannels: [],
  },
  {
    id: 'fault-bat-frontdoor',
    module: 'batteries',
    integration: 'Battery Monitor',
    title: 'Ön kapı sensörü kritik düşük pil (%8 · CR2032)',
    rawError: 'sensor.front_door_battery dropped to 8% (CR2032, low for 3 days).',
    timestamp: '2026-12-05T08:00:00Z',
    severity: 'warning',
    occurrences: 2,
    resolved: false,
    diagnosis: null,
    notifiedChannels: [],
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-seed-1',
    faultId: 'fault-z2m-adapter',
    title: '[KRİTİK] Zigbee2MQTT USB koordinatör bağlantısı koptu',
    message: '/dev/ttyUSB0 portu yanıt vermiyor (24 hata). Gemini AI ile kök neden ve çözüm önerisi oluşturabilirsiniz.',
    severity: 'critical',
    module: 'containers',
    createdAt: '2026-12-05T10:14:05Z',
    read: false,
    channels: ['panel'],
    hasAiSolution: false,
  },
  {
    id: 'notif-seed-2',
    faultId: 'fault-sec-bruteforce',
    title: '[KRİTİK] 185.220.101.42 üzerinden 5 reddedilen giriş denemesi',
    message: 'SSH Terminal koruma modu kapalı tespit edildi. Güvenlik önerilerini görüntüleyin.',
    severity: 'critical',
    module: 'security',
    createdAt: '2026-12-05T10:11:10Z',
    read: false,
    channels: ['panel'],
    hasAiSolution: false,
  },
];

export interface FaultScenarioPreset {
  id: string;
  labelTr: string;
  labelEn: string;
  module: FaultRecord['module'];
  integration: string;
  severity: FaultRecord['severity'];
  titleTr: string;
  titleEn: string;
  rawError: string;
}

export const FAULT_SCENARIO_PRESETS: FaultScenarioPreset[] = [
  {
    id: 'cpu-thermal',
    labelTr: 'CPU Aşırı Isınma & Yük Patlaması',
    labelEn: 'CPU Thermal Throttle & Load Spike',
    module: 'system',
    integration: 'System Monitor',
    severity: 'critical',
    titleTr: 'İşlemci sıcaklığı 87°C ve CPU yükü %96 sınırını aştı',
    titleEn: 'CPU temperature 87°C and processor use exceeded 96%',
    rawError: 'systemmonitor: processor_temperature=87.4°C (red threshold 85°C), processor_use=96.2%, load_1m=7.42. Frigate / ESPHome compile processes saturating 4 cores.',
  },
  {
    id: 'security-bruteforce',
    labelTr: 'Yetkisiz Giriş & HTTP Saldırı Denemesi',
    labelEn: 'Repeated Refused Login & IP Ban Alert',
    module: 'security',
    integration: 'Security Watcher',
    severity: 'critical',
    titleTr: 'Dış IP üzerinden 28 başarısız oturum açma denemesi',
    titleEn: '28 refused login attempts from external IP 185.220.101.4',
    rawError: 'Login attempt or request with invalid authentication from 185.220.101.4 (28 times in 10 minutes). http.ip_ban_enabled is false.',
  },
  {
    id: 'backup-corrupt',
    labelTr: 'Otomatik Yedekleme Başarısızlığı',
    labelEn: 'Scheduled Backup Disk Space Failure',
    module: 'backups',
    integration: 'Backup',
    severity: 'warning',
    titleTr: 'Gece yedeklemesi yetersiz disk alanı nedeniyle başarısız oldu',
    titleEn: 'Nightly backup failed due to insufficient space in /backup',
    rawError: 'hassio.backup_full failed: OSError: [Errno 28] No space left on device while archiving /data/mariadb.',
  },
  {
    id: 'silent-matter',
    labelTr: 'Matter / Thread Ağ Kopması',
    labelEn: 'Matter Border Router Unreachable',
    module: 'silent',
    integration: 'Matter',
    severity: 'warning',
    titleTr: '4 Matter cihazı 6 saattir yanıt vermiyor',
    titleEn: '4 Matter devices silent for over 6 hours',
    rawError: 'python-matter-server: CHIP_ERROR_TIMEOUT while commissioning/subscribing nodes on Thread border router fd11:22::1.',
  },
];
