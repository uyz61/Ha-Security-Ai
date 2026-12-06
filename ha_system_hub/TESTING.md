# HA System Hub AI v1.0.3 test checklist

This is a pre-release test build. Install it only in a test Home Assistant instance or keep a backup before replacing an existing installation.

## Build targets
- `amd64`
- `aarch64`

## Installation from this branch
The Home Assistant Add-on Store reads the repository default branch. This test branch is not merged into `main` yet. For a local test, copy the `ha_system_hub` directory from this branch into the Home Assistant local add-ons directory (`/addons/ha_system_hub`), then reload local add-ons in Settings → Add-ons → Add-on Store.

## Test checklist
- Confirm the add-on builds and starts without restart loops.
- Open the panel through Home Assistant Ingress; verify there is no direct host port exposure.
- Confirm live CPU, memory, disk, temperature, network and load metrics appear only when their source is available.
- Confirm unavailable telemetry is shown as unknown/— rather than as healthy sample data.
- Confirm the Project Files/source-code browser is absent from the user interface.
- Confirm Home Assistant update entities are listed with their installed/latest versions.
- Trigger one safe test update and verify the `update.install` service is called; the row must remain pending until HA no longer reports the update.
- Confirm update service failures are shown as errors and never as a successful update.
- Confirm refresh buttons re-fetch live telemetry and do not fabricate a successful operation.
- Check logs, integration recovery, automation errors and failed-login indicators against the actual Core logs.
- Verify no credentials, bearer tokens or raw IP addresses appear in displayed log details.
- Test notifications only after configuring a valid Home Assistant notify service.
- Verify Gemini diagnosis only after configuring the user's own API key.

## Scope notes
- Failed-login detection is a best-effort scan of accessible Core logs, not a complete security audit.
- Integration recovery status is derived from logs; it is not a Supervisor watchdog daemon.
- Automation error detection is best-effort from accessible states and logs, not a full trace-history API integration.
- Validate endpoint behavior on the target Home Assistant/Supervisor version before production use.
