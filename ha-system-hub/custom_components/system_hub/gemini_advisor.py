"""Gemini AI Fault & Error Advisor for System Hub.

Monitors Home Assistant System Log error events, Watchdog failures, Security alerts,
and container/device faults. Uses Gemini AI to diagnose the root cause, generate
step-by-step resolution paths, and dispatch actionable notifications via Home
Assistant's notify services and persistent notifications.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
import json
import logging
from typing import Any

from homeassistant.components import persistent_notification
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .notify import async_send_notify

_LOGGER = logging.getLogger(__name__)

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen"
DIAGNOSE_COOLDOWN = timedelta(minutes=15)
SERVICE_GEMINI_DIAGNOSE = "gemini_diagnose"


class GeminiFaultAdvisor:
    """Listens for system faults, diagnoses them with Gemini AI, and dispatches alerts."""

    def __init__(self, hass: HomeAssistant, options: dict[str, Any]) -> None:
        self.hass = hass
        self._api_key: str = str(options.get("api_key") or "").strip()
        self._model: str = str(options.get("model") or DEFAULT_GEMINI_MODEL)
        self._notify_services: list[str] = list(options.get("notify_services") or [])
        self._language: str = str(options.get("language") or "tr")
        self._auto_notify: bool = bool(options.get("auto_notify", True))
        self._last_seen: dict[str, Any] = {}
        self._history: list[dict[str, Any]] = []
        self._unsub_log: Any = None
        self._lock = asyncio.Lock()

    async def async_start(self) -> None:
        """Subscribe to Home Assistant system_log_event faults."""

        @callback
        def _on_system_log(event: Event) -> None:
            level = str(event.data.get("level") or "").upper()
            if level not in ("ERROR", "CRITICAL"):
                return
            logger_name = str(event.data.get("name") or "homeassistant")
            message_list = event.data.get("message") or []
            message = " ".join(str(m) for m in message_list) if isinstance(message_list, list) else str(message_list)
            fingerprint = f"{logger_name}:{message[:120]}"
            now = dt_util.utcnow()
            last = self._last_seen.get(fingerprint)
            if last and (now - last) < DIAGNOSE_COOLDOWN:
                return
            self._last_seen[fingerprint] = now
            self.hass.async_create_task(
                self.async_analyze_and_notify(
                    module="logs",
                    title=f"{logger_name} ({level})",
                    details=message,
                    severity="critical" if level == "CRITICAL" else "warning",
                    notify=self._auto_notify,
                )
            )

        self._unsub_log = self.hass.bus.async_listen("system_log_event", _on_system_log)

    async def async_stop(self) -> None:
        """Unsubscribe listeners."""
        if self._unsub_log is not None:
            self._unsub_log()
            self._unsub_log = None

    async def async_analyze_and_notify(
        self,
        module: str,
        title: str,
        details: str,
        severity: str = "warning",
        notify: bool = True,
    ) -> dict[str, Any]:
        """Call Gemini AI to diagnose a fault, suggest a resolution path, and send notifications."""
        async with self._lock:
            diagnosis = await self._async_call_gemini(module=module, title=title, details=details, severity=severity)
            record = {
                "timestamp": dt_util.utcnow().isoformat(),
                "module": module,
                "title": title,
                "severity": severity,
                "diagnosis": diagnosis,
            }
            self._history.insert(0, record)
            self._history = self._history[:50]

            if notify:
                notif_title = f"[System Hub · {diagnosis.get('severity_label', severity.upper())}] {diagnosis.get('short_title', title)}"
                steps_text = "\n".join(f"{idx + 1}. {step}" for idx, step in enumerate(diagnosis.get("steps", [])))
                notif_message = (
                    f"{diagnosis.get('summary', '')}\n\n"
                    f"Kök Neden / Root Cause: {diagnosis.get('root_cause', '-')}\n\n"
                    f"Çözüm Adımları / Resolution Steps:\n{steps_text}"
                )
                persistent_notification.async_create(
                    self.hass,
                    notif_message,
                    title=notif_title,
                    notification_id=f"{DOMAIN}_ai_{abs(hash(title)) % 100000}",
                )
                if self._notify_services:
                    await async_send_notify(self.hass, self._notify_services, notif_title, notif_message)

            return record

    async def _async_call_gemini(self, module: str, title: str, details: str, severity: str) -> dict[str, Any]:
        """Request structured JSON diagnosis from Gemini API."""
        if not self._api_key:
            return {
                "short_title": title,
                "severity_label": severity.upper(),
                "summary": "Gemini API anahtarı yapılandırılmadı; hata System Hub kaydına alındı.",
                "root_cause": details[:280],
                "steps": [
                    "System Hub ayarlarından Gemini API anahtarını doğrulayın.",
                    f"'{module}' modülü günlüklerini ve ilgili entegrasyonu kontrol edin.",
                ],
                "yaml_or_command": "",
            }

        prompt = (
            f"Analyze this Home Assistant System Hub fault and respond in language '{self._language}'.\n"
            f"Module: {module}\nSeverity: {severity}\nTitle: {title}\nDetails/Logs:\n{details}\n\n"
            "Return strict JSON with keys: short_title, severity_label, summary, root_cause, steps (array of 3-5 concrete actions), yaml_or_command."
        )
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json"},
        }
        url = f"{GEMINI_API_BASE}/{self._model}:generateContent"
        session = async_get_clientsession(self.hass)
        try:
            async with session.post(
                url,
                headers={"Content-Type": "application/json", "x-goog-api-key": self._api_key},
                json=payload,
                timeout=25,
            ) as resp:
                if resp.status != 200:
                    err_body = await resp.text()
                    raise RuntimeError(f"Gemini HTTP {resp.status}: {err_body[:200]}")
                data = await resp.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                return json.loads(text)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("Gemini diagnosis failed for %s: %s", title, err)
            return {
                "short_title": title,
                "severity_label": severity.upper(),
                "summary": f"Otomatik AI analizi tamamlanamadı ({err}).",
                "root_cause": details[:280],
                "steps": [
                    "İlgili entegrasyonu System Hub Watchdog üzerinden yeniden yükleyin.",
                    "Home Assistant System Log detaylarını inceleyin.",
                ],
                "yaml_or_command": "",
            }
