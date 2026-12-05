# Changelog

## 1.0.0
- Added official Home Assistant Add-on Repository layout (`repository.yaml`, `.github/workflows/builder.yaml`, `ha_system_hub/config.yaml`, `build.yaml`, `Dockerfile`, `run.sh`, `DOCS.md`).
- Added Ingress relative asset & API path support (`base: './'`, relative `api/*` calls) plus `/health` watchdog endpoint on port `8099`.
- Added 14-module System Hub monitoring dashboard, Gemini AI fault advisor (`gemini-4-hydrogen`), multi-channel notifications, and 1-click GitHub push / clean ZIP archive download.
