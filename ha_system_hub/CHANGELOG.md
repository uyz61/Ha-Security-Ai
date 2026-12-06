# Changelog

## 1.1.0
- Redesigned the dashboard in a warm industrial retro hardware console theme (Light & Dark modes) with `Barlow Condensed`, `Public Sans`, and `IBM Plex Mono` typography, crisp 2px borders, and tactile buttons.
- Added 1-click AI Auto-Solve (`POST /api/ai/auto-fix`) paired with structured `diagnosis.autoFix` action descriptors from Gemini AI, executing allowlisted Home Assistant Core services (`homeassistant.*`, `automation.*`, `script.*`, `scene.*`, `recorder.purge`, `system_log.clear`, `update.install`, `persistent_notification.dismiss`) and Supervisor actions (`start_addon`, `restart_addon`, `refresh_updates`, `check_core`), then refreshing live telemetry and recording execution results.
- Physical or manual-only issues clearly fall back to step-by-step manual repair instructions instead of attempting unsafe remote operations.

## 1.0.10
- Added automatic exponential-backoff retry and `gemini-3.1-flash-lite` fallback on `/api/ai/diagnose` when `gemini-4-hydrogen` returns transient `503 UNAVAILABLE` or `429` overload responses, plus clean localized error messages and UI Retry button.
- Fixed false timeout failures on long-running Home Assistant `update.install` calls by verifying reachability via `/api/states/{entity_id}` when the blocking service POST waits past 15s.
- Added explicit `ERR_SSL_PACKET_LENGTH_TOO_LONG` / plain-HTTP-on-HTTPS diagnostic messages and inline port `:8123` URL guidance in Settings.

## 1.0.9
- Added `hassio_role: manager` to `config.yaml` so Home Assistant Supervisor grants access to `/core/stats`, `/supervisor/stats`, `/addons/{slug}/stats`, `/core/logs`, and `/backups`.
- Improved Home Assistant `fetch` error reporting to expose exact underlying causes (DNS `.local`, TLS/SSL, timeout, or HTTP status) and increased `update.install` service timeout to 25s.
- Simplified the dashboard navigation to 4 primary tabs with segmented module filtering, clean flat cards, working refresh handlers on every module, dismissible notices, and live connection testing in Settings.
- Deduplicated log-derived faults deterministically across telemetry polls.

## 1.0.8
- Fixed Home Assistant Supervisor/Core token-URL pairing so stale browser credentials never override the internal `SUPERVISOR_TOKEN` bridge (`401` fix).
- Replaced invalid `host/stats` Supervisor call with real `/core/stats`, `/supervisor/stats`, `/addons/{slug}/stats`, and `/backups` endpoints, plus live network KB/s delta calculation.
- Fixed ESM `mysql2/promise` dynamic import for MariaDB Recorder metrics and stripped ANSI color codes when parsing Supervisor `core/logs`.
- Added 30-second live telemetry polling, transient error preservation, connection diagnostics in Settings, 14-day backup history mapping, and restored-entity orphan detection.

## 1.0.7
- Disabled the external Supervisor watchdog probe that was repeatedly restarting the add-on when its internal-only Ingress port was not published on the host.
- Kept the in-container `/health` endpoint available for diagnostics.


## 1.0.6
- Fixed standalone startup when the optional MariaDB driver is not installed.
- Updated health endpoint version and added MariaDB Recorder diagnostics.
- Added MariaDB integration validation to the release checklist.


## 1.0.5
- Added read-only MariaDB Recorder integration for database size and 24-hour state writers.
- Added add-on configuration for MariaDB host, port, database, username and password.


## 1.0.4
- Read live CPU and memory metrics from the Supervisor `host/stats` endpoint.
- Merge host stats with host information so system resource cards can display real measurements when available.


## 1.0.3
- Removed project source-file browsing from the user interface and add-on runtime image.
- Replaced simulated marketplace update actions with real Home Assistant `update.install` service calls.
- Update status now comes from live Home Assistant update entities; accepted requests remain pending until HA reports completion.
- Removed UI-only success actions and changed refresh controls to re-fetch live telemetry.


## 1.0.2
- Published the tested Home Assistant add-on update on the default branch so Supervisor can detect version 1.0.2.
- Includes the v1.0.1 security hardening, live telemetry availability handling, and log-derived diagnostics.
- Test checklist: see `TESTING.md`.


## 1.0.1
- Hardened Home Assistant API access against browser-supplied URL/redirect abuse and disabled direct host-port exposure.
- Added live telemetry availability handling; unavailable sources are shown as unknown instead of fabricated healthy/demo values.
- Added log-derived security indicators, integration recovery signals, automation error detection, and sensitive-value masking.
- Added AMD64 and AArch64 build validation.


## 1.0.0
- Added official Home Assistant Add-on Repository layout (`repository.yaml`, `.github/workflows/builder.yaml`, `ha_system_hub/config.yaml`, `build.yaml`, `Dockerfile`, `run.sh`, `DOCS.md`).
- Added Ingress relative asset & API path support (`base: './'`, relative `api/*` calls) plus `/health` watchdog endpoint on port `8099`.
- Added 14-module System Hub monitoring dashboard, Gemini AI fault advisor (`gemini-4-hydrogen`), multi-channel notifications, and 1-click GitHub push / clean ZIP archive download.
