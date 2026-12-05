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
