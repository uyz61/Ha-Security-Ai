import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNotificationFromFault,
  computeHealthScore,
  evaluateModuleStatuses,
  evaluateTone,
  filterAndSortFaults,
  type FaultRecord,
  type SystemHubSnapshot,
} from './systemHubEngine';

function createBaseSnapshot(): SystemHubSnapshot {
  return {
    haVersion: '2026.11.2',
    osVersion: '14.1',
    uptimeHours: 142,
    thresholds: {
      cpu: [70, 90],
      ram: [70, 90],
      disk: [80, 90],
      temperature: [70, 85],
    },
    resources: {
      cpuPercent: 28,
      ramPercent: 54,
      diskPercent: 41,
      temperatureC: 52,
      load1m: 0.72,
      networkInKbps: 140,
      networkOutKbps: 65,
    },
    containers: [
      { name: 'Home Assistant Core', slug: 'core', state: 'started', version: '2026.11.2', updateAvailable: false, cpuPercent: 12, memoryMb: 840 },
      { name: 'Mosquitto broker', slug: 'core_mosquitto', state: 'started', version: '6.4.1', updateAvailable: false, cpuPercent: 1.5, memoryMb: 48 },
    ],
    database: {
      engine: 'SQLite',
      sizeMb: 820,
      maxSizeMb: 4096,
      keepDays: 10,
      statesPerDay: 42000,
      topWriters: [{ entityId: 'sensor.grid_power', events24h: 8100 }],
    },
    security: [],
    logs: { errorThreshold: 10, groups: [] },
    watchdog: { events: [] },
    automations: [],
    updates: { marketplaceUpdates: [] },
    backups: { lastSuccessHoursAgo: 12, maxAgeHours: 72, lastFailed: false, nextBackupInHours: 12 },
    silentDevices: [],
    batteries: [],
    orphans: { entities: 0, devices: 0 },
    gitSync: { branch: 'main', changedFiles: 0, ahead: 0, lastError: null },
  };
}

test('evaluateTone classifies values against warn and bad thresholds', () => {
  assert.equal(evaluateTone(50, 70, 90), 'good');
  assert.equal(evaluateTone(70, 70, 90), 'warn');
  assert.equal(evaluateTone(92, 70, 90), 'bad');
});

test('computeHealthScore returns 100 when all modules are healthy', () => {
  const areas = evaluateModuleStatuses(createBaseSnapshot(), [], 'tr');
  const health = computeHealthScore(areas);
  assert.equal(health.score, 100);
  assert.equal(health.tone, 'good');
  assert.equal(health.counts.bad, 0);
});

test('computeHealthScore deducts 15 per bad and 5 per warn module', () => {
  const snapshot = createBaseSnapshot();
  snapshot.resources.cpuPercent = 95; // system -> bad (-15)
  snapshot.backups.lastSuccessHoursAgo = 96; // backups -> warn (-5)
  const areas = evaluateModuleStatuses(snapshot, [], 'en');
  const health = computeHealthScore(areas);
  assert.equal(health.counts.bad, 1);
  assert.equal(health.counts.warn, 1);
  assert.equal(health.score, 80);
  assert.equal(health.tone, 'good');
});

test('unresolved faults escalate their module tone and clear when resolved', () => {
  const snapshot = createBaseSnapshot();
  const fault: FaultRecord = {
    id: 'f-1',
    module: 'logs',
    integration: 'zha',
    title: 'ZHA coordinator frame timeout',
    rawError: 'TimeoutError: Failed to deliver APS frame',
    timestamp: '2026-12-05T09:00:00Z',
    severity: 'critical',
    occurrences: 14,
    resolved: false,
    diagnosis: null,
    notifiedChannels: [],
  };

  const openAreas = evaluateModuleStatuses(snapshot, [fault], 'tr');
  assert.equal(openAreas.find((a) => a.module === 'logs')?.tone, 'bad');

  const resolvedAreas = evaluateModuleStatuses(snapshot, [{ ...fault, resolved: true }], 'tr');
  assert.equal(resolvedAreas.find((a) => a.module === 'logs')?.tone, 'good');
});

test('filterAndSortFaults orders open critical faults before warnings and filters by query', () => {
  const faults: FaultRecord[] = [
    {
      id: '1',
      module: 'batteries',
      integration: 'aqara',
      title: 'Low battery on hallway sensor',
      rawError: 'Battery at 8%',
      timestamp: '2026-12-05T08:00:00Z',
      severity: 'warning',
      occurrences: 1,
      resolved: false,
      diagnosis: null,
      notifiedChannels: [],
    },
    {
      id: '2',
      module: 'containers',
      integration: 'zigbee2mqtt',
      title: 'Zigbee2MQTT container exited',
      rawError: 'Error: Adapter disconnected at /dev/ttyACM0',
      timestamp: '2026-12-05T07:00:00Z',
      severity: 'critical',
      occurrences: 3,
      resolved: false,
      diagnosis: null,
      notifiedChannels: [],
    },
  ];

  const sorted = filterAndSortFaults(faults, '', 'all', 'open');
  assert.equal(sorted[0].id, '2');

  const filtered = filterAndSortFaults(faults, 'ttyacm0', 'all', 'open');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, '2');
});

test('buildNotificationFromFault includes Gemini summary when diagnosis is attached', () => {
  const fault: FaultRecord = {
    id: 'f-ai',
    module: 'watchdog',
    integration: 'tuya',
    title: 'Tuya cloud integration gave up',
    rawError: 'ClientConnectorError: Cannot connect to openapi.tuyaeu.com',
    timestamp: '2026-12-05T09:30:00Z',
    severity: 'critical',
    occurrences: 5,
    resolved: false,
    diagnosis: {
      shortTitle: 'Tuya Bağlantı Hatası',
      severityLabel: 'KRİTİK',
      summary: 'Tuya bulut API zaman aşımına uğradı.',
      rootCause: 'DNS çözümleme gecikmesi veya süresi dolmuş API token.',
      impact: '12 akıllı priz çevrimdışı.',
      steps: ['DNS sunucusunu 1.1.1.1 olarak doğrulayın', 'Tuya entegrasyonunu yeniden başlatın'],
      fixCommandOrYaml: 'service: system_hub.watchdog_reset',
      verificationCheck: 'Tüm priz varlıklarının available durumuna döndüğünü kontrol edin.',
      analyzedAt: '2026-12-05T09:31:00Z',
      model: 'gemini-4-hydrogen',
    },
    notifiedChannels: ['panel'],
  };

  const notif = buildNotificationFromFault(fault, 'tr');
  assert.equal(notif.hasAiSolution, true);
  assert.match(notif.title, /Tuya Bağlantı Hatası/);
  assert.match(notif.message, /Tuya bulut API zaman aşımına uğradı/);
});

test('evaluateModuleStatuses reflects purge errors and active orphan items', () => {
  const snapshot = createBaseSnapshot();
  snapshot.purge = {
    lastRunHoursAgo: 4,
    deletedFiles: 12,
    freedMb: 1.2,
    maxAgeDays: 30,
    errorsCount: 1,
  };
  snapshot.orphans = {
    entities: 2,
    devices: 0,
    items: [
      { id: '1', name: 'A', entityId: 'sensor.a', integration: 'ZHA', reason: 'unavailable', durationLabel: '2 d', removed: true },
      { id: '2', name: 'B', entityId: 'sensor.b', integration: 'ZHA', reason: 'unknown', durationLabel: '1 d' },
    ],
  };
  const areas = evaluateModuleStatuses(snapshot, [], 'tr');
  assert.equal(areas.find((a) => a.module === 'purge')?.tone, 'warn');
  assert.equal(areas.find((a) => a.module === 'orphans')?.tone, 'info');
  assert.equal(areas.find((a) => a.module === 'orphans')?.headline, '1 varlık');
});

