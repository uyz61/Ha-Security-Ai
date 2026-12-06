import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_SNAPSHOT } from './seedData';
import { mapHaTelemetryToSnapshot } from './haTelemetryMapper';

test('mapHaTelemetryToSnapshot correctly maps config version and supervisor host metrics', () => {
  const payload = {
    connected: true,
    source: 'supervisor' as const,
    config: {
      version: '2025.1.0',
      location_name: 'Home Lab',
    },
    supervisor: {
      host: {
        operating_system: 'Home Assistant OS 14.0',
        cpu_percent: 22,
        memory_percent: 54,
        disk_used: 20,
        disk_total: 100,
      },
      addons: {
        addons: [
          {
            name: 'Zigbee2MQTT',
            slug: 'zigbee2mqtt',
            state: 'started',
            version: '1.40.0',
            update_available: false,
            cpu_percent: 4,
          },
        ],
      },
    },
    states: [],
  };

  const { snapshot } = mapHaTelemetryToSnapshot(INITIAL_SNAPSHOT, payload, 'tr');
  assert.equal(snapshot.haVersion, '2025.1.0');
  assert.equal(snapshot.osVersion, 'Home Assistant OS 14.0');
  assert.equal(snapshot.resources.cpuPercent, 22);
  assert.equal(snapshot.resources.ramPercent, 54);
  assert.equal(snapshot.resources.diskPercent, 20);
  assert.equal(snapshot.containers.length, 1);
  assert.equal(snapshot.containers[0].name, 'Zigbee2MQTT');
  assert.equal(snapshot.containers[0].state, 'started');
});

test('mapHaTelemetryToSnapshot extracts battery levels and unavailable silent devices', () => {
  const payload = {
    connected: true,
    config: { version: '2024.11.2' },
    states: [
      {
        entity_id: 'sensor.living_room_temp_battery',
        state: '18',
        attributes: { device_class: 'battery', friendly_name: 'Salon Sensörü Pil' },
      },
      {
        entity_id: 'light.kitchen_strip',
        state: 'unavailable',
        attributes: { friendly_name: 'Mutfak LED Şerit' },
      },
    ],
  };

  const { snapshot } = mapHaTelemetryToSnapshot(INITIAL_SNAPSHOT, payload, 'tr');
  assert.equal(snapshot.batteries.length, 1);
  assert.equal(snapshot.batteries[0].level, 18);
  assert.equal(snapshot.batteries[0].low, true);

  assert.equal(snapshot.silentDevices.length, 1);
  assert.equal(snapshot.silentDevices[0].id, 'light.kitchen_strip');
  assert.equal(snapshot.silentDevices[0].silent, true);
});

test('mapHaTelemetryToSnapshot generates FaultRecord items from HA error logs', () => {
  const payload = {
    connected: true,
    logs: [
      {
        name: 'homeassistant.components.mqtt',
        level: 'CRITICAL',
        message: 'Unable to connect to MQTT broker on 192.168.1.50:1883: connection refused',
        count: 5,
        timestamp: 1733400000,
      },
    ],
  };

  const { newFaults } = mapHaTelemetryToSnapshot(INITIAL_SNAPSHOT, payload, 'tr');
  assert.equal(newFaults.length, 1);
  assert.equal(newFaults[0].module, 'logs');
  assert.equal(newFaults[0].severity, 'critical');
  assert.equal(newFaults[0].occurrences, 5);
  assert.match(newFaults[0].title, /mqtt/i);
});


test('mapHaTelemetryToSnapshot exposes live MariaDB Recorder metrics', () => {
  const payload = {
    connected: true,
    source: 'supervisor' as const,
    config: { version: '2026.12.0' },
    states: [],
    database: {
      connected: true,
      engine: 'MariaDB' as const,
      sizeMb: 256,
      statesPerDay: 12000,
      topWriters: [
        { entityId: 'sensor.power_meter', events24h: 4200 },
        { entityId: 'sensor.temperature', events24h: 1800 },
      ],
    },
  };

  const { snapshot } = mapHaTelemetryToSnapshot(INITIAL_SNAPSHOT, payload, 'tr');
  assert.equal(snapshot.database.engine, 'MariaDB');
  assert.equal(snapshot.database.sizeMb, 256);
  assert.equal(snapshot.database.statesPerDay, 12000);
  assert.equal(snapshot.database.topWriters.length, 2);
  assert.equal(snapshot.database.topWriters[0].entityId, 'sensor.power_meter');
  assert.equal(snapshot.dataAvailability?.database, true);
});

test('mapHaTelemetryToSnapshot keeps MariaDB unavailable and exposes a safe connection error', () => {
  const payload = {
    connected: true,
    states: [],
    database: {
      connected: false,
      engine: 'MariaDB' as const,
      error: 'MariaDB kullanıcı adı veya parolası kabul edilmedi.',
    },
  };

  const { snapshot } = mapHaTelemetryToSnapshot(INITIAL_SNAPSHOT, payload, 'tr');
  assert.equal(snapshot.dataAvailability?.database, false);
  assert.equal(snapshot.database.connectionError, 'MariaDB kullanıcı adı veya parolası kabul edilmedi.');
});

test('mapHaTelemetryToSnapshot maps Supervisor coreStats, microsecond boot timestamp, backups history, and restored orphans', () => {
  const twoHoursAgoIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const fiveHoursAgoMicros = (Date.now() - 5 * 60 * 60 * 1000) * 1000;
  const payload = {
    connected: true,
    source: 'supervisor' as const,
    statesSourceAvailable: true,
    config: { version: '2026.12.0' },
    supervisor: {
      host: {
        operating_system: 'Home Assistant OS 14.2',
        disk_used: 32,
        disk_total: 128,
        boot_timestamp: fiveHoursAgoMicros,
      },
      coreStats: {
        cpu_percent: 14.4,
        memory_usage: 512 * 1024 * 1024,
        memory_limit: 2048 * 1024 * 1024,
        network_rx_kbps: 42.5,
        network_tx_kbps: 12.1,
      },
      backups: {
        backups: [
          { slug: 'bk-1', name: 'Daily', date: twoHoursAgoIso, type: 'full', size: 120 },
        ],
      },
    },
    states: [
      {
        entity_id: 'sensor.legacy_plug',
        state: 'unavailable',
        attributes: { restored: true, friendly_name: 'Legacy Plug' },
      },
    ],
  };

  const { snapshot } = mapHaTelemetryToSnapshot(INITIAL_SNAPSHOT, payload, 'tr');
  assert.equal(snapshot.resources.cpuPercent, 14);
  assert.equal(snapshot.resources.ramPercent, 25);
  assert.equal(snapshot.resources.diskPercent, 25);
  assert.equal(snapshot.resources.networkInKbps, 42.5);
  assert.equal(snapshot.resources.networkOutKbps, 12.1);
  assert.equal(snapshot.uptimeHours, 5);
  assert.equal(snapshot.dataAvailability?.network, true);
  assert.equal(snapshot.dataAvailability?.system, true);
  assert.equal(snapshot.backups.lastSuccessHoursAgo, 2);
  assert.equal(snapshot.backups.dailyHistory?.length, 14);
  assert.equal(snapshot.backups.dailyHistory?.[13], 'ok');
  assert.equal(snapshot.orphans.entities, 1);
  assert.equal(snapshot.orphans.items?.[0].entityId, 'sensor.legacy_plug');
  assert.equal(snapshot.dataAvailability?.orphans, true);
});

