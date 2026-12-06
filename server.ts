import 'dotenv/config';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  parseGitStatusPorcelain,
  sanitizeGitOutput,
  stripRemoteCredentials,
  validateGitBranch,
  validateGithubRepoUrl,
  type GitLastCommit,
} from './src/lib/gitHelpers';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

async function runGit(
  args: string[],
  extraEnv?: Record<string, string>
): Promise<{ stdout: string; stderr: string }> {
  return execFileAsync('git', ['-c', `safe.directory=${__dirname}`, ...args], {
    cwd: __dirname,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      ...extraEnv,
    },
    timeout: 30000,
    maxBuffer: 4 * 1024 * 1024,
  });
}

async function readLastCommit(): Promise<GitLastCommit | null> {
  try {
    const { stdout } = await runGit(['log', '-1', '--format=%H%n%h%n%s%n%cr']);
    const lines = stdout.trim().split('\n');
    if (lines.length < 4) return null;
    return {
      hash: lines[0],
      shortHash: lines[1],
      message: lines[2],
      relativeTime: lines[3],
    };
  } catch {
    return null;
  }
}

async function ensureGitRepoInitialized(defaultBranch = 'main'): Promise<boolean> {
  const safeBranch = validateGitBranch(defaultBranch);
  const gitDir = path.join(__dirname, '.git');
  let freshlyInitialized = false;

  if (!fs.existsSync(gitDir)) {
    try {
      await runGit(['init', '-b', safeBranch]);
    } catch {
      await runGit(['init']);
      await runGit(['symbolic-ref', 'HEAD', `refs/heads/${safeBranch}`]);
    }
    freshlyInitialized = true;
  }

  const nameCheck = await runGit(['config', '--get', 'user.name']).catch(() => null);
  if (!nameCheck?.stdout.trim()) {
    await runGit(['config', 'user.name', 'HA System Hub AI']);
  }

  const emailCheck = await runGit(['config', '--get', 'user.email']).catch(() => null);
  if (!emailCheck?.stdout.trim()) {
    await runGit(['config', 'user.email', 'ha-system-hub@users.noreply.github.com']);
  }

  return freshlyInitialized;
}

async function ensureAddonBundleBuilt(): Promise<void> {
  const addonIndex = path.join(__dirname, 'ha_system_hub', 'app', 'dist', 'index.html');
  const addonServer = path.join(__dirname, 'ha_system_hub', 'app', 'server.mjs');
  const syncScript = path.join(__dirname, 'scripts', 'sync-addon.mjs');
  if ((!fs.existsSync(addonIndex) || !fs.existsSync(addonServer)) && fs.existsSync(syncScript)) {
    await execFileAsync('node', [syncScript], {
      cwd: __dirname,
      timeout: 120000,
      maxBuffer: 8 * 1024 * 1024,
    });
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY ortam değişkeni tanımlı değil.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function validateSafeHaUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Geçersiz Home Assistant URL formatı.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Home Assistant URL yalnızca http veya https olmalıdır.');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('Home Assistant URL kullanıcı bilgisi, sorgu veya fragment içeremez.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === '169.254.169.254' ||
    hostname === 'metadata.google.internal' ||
    hostname === 'metadata.google.internal.' ||
    hostname === '0.0.0.0'
  ) {
    throw new Error('Bu hedef adres güvenlik nedeniyle engellendi.');
  }
  return parsed;
}

const app = express();
// Do not trust client-supplied X-Forwarded-* headers. The add-on runs behind HA Ingress.
app.set('trust proxy', false);
app.use(express.json({ limit: '1mb' }));

app.get(['/health', '/healthz'], (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'ha-system-hub-ai', version: '1.1.0' });
});

function extractGeminiErrorDetails(err: unknown): { code?: number; statusText?: string; rawMessage: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Gemini error');
  let code =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;
  let statusText: string | undefined;
  let parsedMessage = rawMessage;

  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as { error?: { code?: number; status?: string; message?: string } };
      if (obj?.error) {
        if (typeof obj.error.code === 'number') code = obj.error.code;
        if (typeof obj.error.status === 'string') statusText = obj.error.status;
        if (typeof obj.error.message === 'string') parsedMessage = obj.error.message;
      }
    } catch {
      // Keep rawMessage
    }
  }

  return { code, statusText, rawMessage: parsedMessage };
}

function isTransientGeminiError(err: unknown): boolean {
  const { code, statusText, rawMessage } = extractGeminiErrorDetails(err);
  if (code === 429 || code === 500 || code === 502 || code === 503 || code === 504) return true;
  if (statusText === 'UNAVAILABLE' || statusText === 'RESOURCE_EXHAUSTED' || statusText === 'INTERNAL') return true;
  return /high demand|unavailable|overloaded|temporarily|try again|timed? ?out|econnreset|etimedout/i.test(rawMessage);
}

function formatGeminiErrorForUser(err: unknown, language: string): { httpStatus: number; message: string } {
  const tr = language !== 'en';
  const { code, statusText, rawMessage } = extractGeminiErrorDetails(err);

  if (rawMessage.includes('GEMINI_API_KEY')) {
    return {
      httpStatus: 500,
      message: tr
        ? 'GEMINI_API_KEY sunucu ortamında tanımlı değil. Eklenti yapılandırmasını veya AI Studio Gizli Anahtarlarını (Settings > Secrets) kontrol edin.'
        : 'GEMINI_API_KEY is not configured on the server. Check add-on options or Settings > Secrets.',
    };
  }
  if (code === 503 || statusText === 'UNAVAILABLE' || /high demand|unavailable/i.test(rawMessage)) {
    return {
      httpStatus: 503,
      message: tr
        ? 'Gemini AI modelleri şu anda geçici yoğunluk yaşıyor (503). Otomatik yedek denemeler de yanıt alamadı; lütfen birkaç saniye sonra "Tekrar Dene"ye basın.'
        : 'Gemini AI models are experiencing temporary high demand (503). Automatic retries did not receive a response; please retry in a few seconds.',
    };
  }
  if (code === 429 || statusText === 'RESOURCE_EXHAUSTED') {
    return {
      httpStatus: 429,
      message: tr
        ? 'Gemini API istek kotası sınırına ulaşıldı (429). Kısa bir süre bekleyip tekrar deneyin veya Settings > Secrets üzerinden API anahtarınızı kontrol edin.'
        : 'Gemini API quota limit reached (429). Wait briefly or check your API key in Settings > Secrets.',
    };
  }
  if (code === 401 || code === 403 || statusText === 'PERMISSION_DENIED' || statusText === 'API_KEY_INVALID') {
    return {
      httpStatus: 403,
      message: tr
        ? 'Gemini API anahtarı geçersiz veya yetkisiz. Ayarlardan / Settings > Secrets bölümünden API anahtarını doğrulayın.'
        : 'Gemini API key is invalid or unauthorized. Please verify your key in Settings > Secrets.',
    };
  }
  return {
    httpStatus: code && code >= 400 && code < 600 ? code : 422,
    message: rawMessage,
  };
}

const DIAGNOSIS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    shortTitle: {
      type: Type.STRING,
      description: 'Concise notification headline (max 70 chars).',
    },
    severityLabel: {
      type: Type.STRING,
      description: 'Short severity tag in target language (e.g. KRİTİK, UYARI, BİLGİ or CRITICAL, WARNING, INFO).',
    },
    summary: {
      type: Type.STRING,
      description: '1-2 sentence alert notification body explaining what broke.',
    },
    rootCause: {
      type: Type.STRING,
      description: 'Clear technical root cause analysis.',
    },
    impact: {
      type: Type.STRING,
      description: 'Concrete operational impact on automations, devices, or host stability.',
    },
    steps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 to 5 ordered, concrete resolution steps the admin should take.',
    },
    fixCommandOrYaml: {
      type: Type.STRING,
      description: 'Copyable Home Assistant YAML snippet, CLI command, or service call payload to resolve or mitigate the issue.',
    },
    verificationCheck: {
      type: Type.STRING,
      description: 'How to verify inside System Hub or Home Assistant that the fault is resolved.',
    },
    autoFix: {
      type: Type.OBJECT,
      description: 'Optional automated remediation action executable via Home Assistant Core or Supervisor API.',
      properties: {
        supported: {
          type: Type.BOOLEAN,
          description: 'True only when an allowlisted HA Core service or Supervisor action can safely fix or mitigate this fault without physical intervention.',
        },
        kind: {
          type: Type.STRING,
          description: 'One of: ha_service, supervisor_action, none',
        },
        buttonLabel: {
          type: Type.STRING,
          description: 'Concise action button text in target language (e.g. Otomasyonu Yeniden Yükle / Eklentiyi Başlat / Varlığı Güncelle).',
        },
        actionSummary: {
          type: Type.STRING,
          description: 'One short sentence describing what this automated action runs in Home Assistant.',
        },
        domain: {
          type: Type.STRING,
          description: 'Allowed HA domain: homeassistant, automation, script, scene, recorder, system_log, update, persistent_notification, or empty string.',
        },
        service: {
          type: Type.STRING,
          description: 'Allowed HA service inside domain: update_entity, reload_core_config, reload_all, reload_config_entry, check_config, reload, turn_on, trigger, purge, clear, install, dismiss, or empty string.',
        },
        entityId: {
          type: Type.STRING,
          description: 'Target Home Assistant entity_id if applicable, else empty string.',
        },
        entryId: {
          type: Type.STRING,
          description: 'Target config entry_id if applicable for reload_config_entry, else empty string.',
        },
        addonSlug: {
          type: Type.STRING,
          description: 'Supervisor add-on slug if kind is supervisor_action, else empty string.',
        },
        supervisorAction: {
          type: Type.STRING,
          description: 'One of: start_addon, restart_addon, refresh_updates, check_core, or empty string.',
        },
        serviceDataJson: {
          type: Type.STRING,
          description: 'JSON string of safe optional flat parameters such as {"keep_days":7,"repack":false}, or "{}"',
        },
      },
      required: ['supported', 'kind', 'buttonLabel', 'actionSummary'],
    },
  },
  required: ['shortTitle', 'severityLabel', 'summary', 'rootCause', 'impact', 'steps', 'fixCommandOrYaml', 'verificationCheck', 'autoFix'],
};

app.post('/api/ai/diagnose', async (req: Request, res: Response) => {
  const language = req.body?.language === 'en' ? 'en' : 'tr';
  try {
    const { fault, systemContext } = req.body ?? {};
    if (!fault || typeof fault.title !== 'string' || typeof fault.rawError !== 'string') {
      res.status(400).json({ error: 'Geçersiz arıza verisi: title ve rawError zorunludur.' });
      return;
    }

    const ai = getGeminiClient();
    const langLabel = language === 'en' ? 'English' : 'Turkish (Türkçe)';
    const prompt = [
      `You are a senior Home Assistant & System Hub reliability engineer.`,
      `Respond strictly in ${langLabel}.`,
      `Analyze the following fault reported by HA System Hub (juju35/ha-system-hub) and produce an actionable notification, step-by-step resolution guide, and structured autoFix descriptor.`,
      `Rules for autoFix:`,
      `- Only set autoFix.supported=true when an allowlisted HA service (homeassistant.update_entity, homeassistant.reload_config_entry, homeassistant.reload_core_config, homeassistant.reload_all, homeassistant.check_config, automation.reload, automation.turn_on, script.reload, scene.reload, recorder.purge, system_log.clear, update.install) or Supervisor action (start_addon, restart_addon, refresh_updates, check_core) can genuinely help.`,
      `- If physical action (battery replacement, hardware wiring, router reboot, editing YAML secrets) is required, set autoFix.supported=false, kind="none".`,
      ``,
      `Module: ${String(fault.module || 'logs')}`,
      `Integration / Component: ${String(fault.integration || 'homeassistant')}`,
      `Severity: ${String(fault.severity || 'warning')}`,
      `Occurrences (24h): ${Number(fault.occurrences || 1)}`,
      `Fault Title: ${fault.title}`,
      `Raw Log / Error Output:\n${fault.rawError}`,
      systemContext ? `\nSystem Context: ${JSON.stringify(systemContext)}` : '',
    ].join('\n');

    const attempts: Array<{ model: string; thinkingLevel?: ThinkingLevel; delayBeforeMs: number }> = [
      { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayBeforeMs: 0 },
      { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayBeforeMs: 900 },
      { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.LOW, delayBeforeMs: 500 },
      { model: 'gemini-3.1-flash-lite', delayBeforeMs: 900 },
    ];

    let rawText = '';
    let usedModel = 'gemini-4-hydrogen';
    let lastError: unknown;

    for (const attempt of attempts) {
      if (attempt.delayBeforeMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, attempt.delayBeforeMs));
      }
      try {
        const response = await ai.models.generateContent({
          model: attempt.model,
          contents: prompt,
          config: {
            ...(attempt.thinkingLevel ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } } : {}),
            systemInstruction:
              'Provide accurate, practical Home Assistant troubleshooting guidance tailored to Supervisor, Core, Zigbee2MQTT, ZHA, ESPHome, MariaDB/SQLite Recorder, and System Hub modules. Never invent non-existent services.',
            responseMimeType: 'application/json',
            responseSchema: DIAGNOSIS_RESPONSE_SCHEMA,
          },
        });
        const candidateText = (response.text ?? '').trim();
        if (!candidateText) {
          throw new Error('Gemini boş yanıt döndürdü.');
        }
        rawText = candidateText;
        usedModel = attempt.model;
        break;
      } catch (err) {
        lastError = err;
        if (!isTransientGeminiError(err)) {
          throw err;
        }
      }
    }

    if (!rawText) {
      throw lastError ?? new Error('Gemini yanıt üretmedi.');
    }

    const parsed = JSON.parse(rawText);
    res.json({
      diagnosis: {
        ...parsed,
        analyzedAt: new Date().toISOString(),
        model: usedModel,
      },
    });
  } catch (err) {
    const formatted = formatGeminiErrorForUser(err, language);
    res.status(formatted.httpStatus).json({ error: formatted.message });
  }
});

function buildHaEndpoint(baseUrl: string, subPath: string): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const cleanSub = subPath.trim().replace(/^\/+/, '');
  return `${cleanBase}/${cleanSub}`;
}

type CoreTarget = { url: string; token: string; label: string };

function getCoreTargets(explicitUrl?: unknown, explicitToken?: unknown): CoreTarget[] {
  const supervisorToken = process.env.SUPERVISOR_TOKEN?.trim() || '';
  const serverHaToken = process.env.HA_TOKEN?.trim() || '';
  const userUrl = typeof explicitUrl === 'string' ? explicitUrl.trim() : '';
  const userToken = typeof explicitToken === 'string' ? explicitToken.trim() : '';

  const targets: CoreTarget[] = [];
  const seen = new Set<string>();

  const pushTarget = (url: string | undefined, token: string, label: string) => {
    const cleanUrl = url?.trim().replace(/\/+$/, '');
    if (!cleanUrl || !token) return;
    const key = `${cleanUrl}::${token}`;
    if (seen.has(key)) return;
    seen.add(key);
    targets.push({ url: cleanUrl, token, label });
  };

  // Never send a server-held credential (SUPERVISOR_TOKEN or HA_TOKEN) to a URL supplied by an HTTP client.
  // Each URL source is strictly paired with its corresponding credential.
  if (supervisorToken) {
    const internalUrl = process.env.HA_INTERNAL_URL?.trim() || 'http://supervisor/core';
    pushTarget(internalUrl, supervisorToken, 'supervisor-internal');
    pushTarget('http://supervisor/core', supervisorToken, 'supervisor-core');
    if (process.env.HA_URL?.trim() && serverHaToken) {
      pushTarget(process.env.HA_URL, serverHaToken, 'addon-configured-ha');
    }
    if (userUrl && userToken && !userUrl.startsWith('http://supervisor')) {
      pushTarget(userUrl, userToken, 'user-supplied');
    }
    return targets;
  }

  if (serverHaToken) {
    pushTarget(process.env.HA_INTERNAL_URL, serverHaToken, 'env-internal');
    pushTarget(process.env.HA_URL, serverHaToken, 'env-ha');
    if (userUrl && userToken) {
      pushTarget(userUrl, userToken, 'user-supplied');
    }
    return targets;
  }

  if (userToken) {
    pushTarget(userUrl, userToken, 'user-supplied');
    pushTarget(process.env.HA_INTERNAL_URL, userToken, 'env-internal');
    pushTarget(process.env.HA_URL, userToken, 'env-ha');
  }

  return targets;
}

function formatFetchError(err: unknown, targetUrl?: string): string {
  if (!(err instanceof Error)) return 'Network error';
  if (err.name === 'TimeoutError' || err.name === 'AbortError') {
    return targetUrl ? `Zaman aşımı (${targetUrl})` : 'İstek zaman aşımına uğradı';
  }
  const cause = (err as Error & { cause?: unknown }).cause as
    | { code?: string; hostname?: string; address?: string; port?: number; message?: string }
    | undefined;
  const code = cause?.code ? String(cause.code) : '';
  const host = cause?.hostname || (targetUrl ? (() => { try { return new URL(targetUrl).host; } catch { return targetUrl; } })() : '');

  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    const isLocal = host.endsWith('.local') || host.includes('.local:');
    return isLocal
      ? `DNS çözümlenemedi (${host}). Docker veya bulut önizlemesinde .local adresi çalışmaz; yerel IP adresini kullanın veya eklentide URL alanını boş bırakın.`
      : `DNS çözümlenemedi (${host || code}).`;
  }
  if (code === 'ECONNREFUSED') {
    return `Bağlantı reddedildi (${host || code}). Home Assistant portu ve adresi kontrol edin.`;
  }
  if (code === 'EHOSTUNREACH' || code === 'ENETUNREACH' || code === 'ETIMEDOUT') {
    return `Ağ hedefine ulaşılamıyor (${host || code}).`;
  }
  if (
    code === 'ERR_SSL_PACKET_LENGTH_TOO_LONG' ||
    code === 'ERR_SSL_WRONG_VERSION_NUMBER' ||
    code === 'EPROTO' ||
    /packet length too long|wrong version number|ssl routines/i.test(`${code} ${cause?.message || ''} ${err.message}`)
  ) {
    return `SSL/TLS uyuşmazlığı (${host || code}): Girilen adres "https://" kullanıyor ancak Home Assistant bu portta şifresiz HTTP sunuyor. Ayarlarda URL'yi "http://..." olarak düzeltin (eklenti içindeyseniz URL alanını boş bırakın).`;
  }
  if (
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'ERR_TLS_CERT_ALTNAME_INVALID' ||
    code === 'CERT_HAS_EXPIRED'
  ) {
    return `SSL/TLS sertifikası doğrulanamadı (${code}). Dahili HTTP adresini kullanın.`;
  }
  if (cause?.message && /redirect/i.test(cause.message)) {
    return `Sunucu yönlendirme döndürdü (${cause.message}). Doğrudan nihai URL'yi girin.`;
  }
  if (code) {
    return `${err.message} (${code}${cause?.message ? `: ${cause.message}` : ''})`;
  }
  if (cause?.message) {
    return `${err.message} (${cause.message})`;
  }
  return err.message;
}

type CoreFetchResult<T> = {
  ok: boolean;
  data: T | null;
  url?: string;
  targetLabel?: string;
  status?: number;
  error?: string;
};

async function fetchCoreEndpoint<T = any>(
  targets: CoreTarget[],
  subPath: string,
  init?: RequestInit,
  timeoutMs = 7000
): Promise<CoreFetchResult<T>> {
  let lastStatus: number | undefined;
  const targetErrors: string[] = [];

  for (const target of targets) {
    try {
      validateSafeHaUrl(target.url);
      const url = buildHaEndpoint(target.url, subPath);
      const res = await fetch(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${target.token}`,
          'Content-Type': 'application/json',
          ...(init?.headers || {}),
        },
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
      lastStatus = res.status;
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as T;
        return { ok: true, data, url, targetLabel: target.label, status: res.status };
      }
      targetErrors.push(`${target.label}: HTTP ${res.status}`);
    } catch (err) {
      targetErrors.push(`${target.label}: ${formatFetchError(err, target.url)}`);
    }
  }
  return { ok: false, data: null, status: lastStatus, error: targetErrors.join(' | ') || 'Bağlantı başarısız' };
}

async function fetchCoreTextEndpoint(targets: CoreTarget[], subPath: string): Promise<string | null> {
  for (const target of targets) {
    try {
      validateSafeHaUrl(target.url);
      const url = buildHaEndpoint(target.url, subPath);
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${target.token}`, Accept: 'text/plain' },
        redirect: 'error',
        signal: AbortSignal.timeout(7000),
      });
      if (response.ok) return await response.text();
    } catch {
      // Try the next Home Assistant target.
    }
  }
  return null;
}

async function fetchSupervisorTextEndpoint(subPath: string): Promise<string | null> {
  const token = process.env.SUPERVISOR_TOKEN?.trim();
  if (!token) return null;
  try {
    const url = buildHaEndpoint('http://supervisor', subPath);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'text/plain' },
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) return await response.text();
  } catch {
    // Supervisor logs are optional and must not break telemetry.
  }
  return null;
}

function parseHomeAssistantLogText(raw: string): Array<Record<string, unknown>> {
  return raw.split(/\r?\n/).filter(Boolean).slice(-1500).map((rawLine) => {
    const line = rawLine.replace(/\x1b\[[0-9;]*m/g, '').trim();
    const match = line.match(/^(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\s+(DEBUG|INFO|WARNING|WARN|ERROR|CRITICAL)\s+(?:\([^)]*\)\s+)?(?:\[([^\]]+)\]\s*)?(.*)$/i);
    if (!match) return { level: 'INFO', domain: 'homeassistant', message: line.slice(0, 2000), timestamp: undefined };
    const timestamp = Date.parse(match[1]);
    return {
      level: match[2].toUpperCase() === 'WARN' ? 'WARNING' : match[2].toUpperCase(),
      domain: match[3] || 'homeassistant',
      message: (match[4] || line).slice(0, 2000),
      timestamp: Number.isFinite(timestamp) ? Math.floor(timestamp / 1000) : undefined,
    };
  });
}

type SupervisorFetchResult<T> = {
  ok: boolean;
  data: T | null;
  status?: number;
  error?: string;
};

async function fetchSupervisorEndpoint<T = any>(
  subPath: string,
  timeoutMs = 5000
): Promise<SupervisorFetchResult<T>> {
  const token = process.env.SUPERVISOR_TOKEN?.trim();
  if (!token) return { ok: false, data: null, error: 'Missing SUPERVISOR_TOKEN' };
  const url = buildHaEndpoint('http://supervisor', subPath);
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      const body = await res.json().catch(() => null);
      return { ok: true, data: (body?.data ?? body) as T, status: res.status };
    }
    return { ok: false, data: null, status: res.status, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, data: null, error: formatFetchError(err, url) };
  }
}

let prevCoreNetSample: { rx: number; tx: number; at: number } | null = null;

app.post('/api/ha/notify', async (req: Request, res: Response) => {
  try {
    const { haUrl, haToken, notifyService, title, message, notificationId } = req.body ?? {};
    const targets = getCoreTargets(haUrl, haToken);
    const effectiveNotifyService =
      typeof notifyService === 'string' && notifyService.trim()
        ? notifyService.trim()
        : process.env.HA_NOTIFY_SERVICE?.trim() || '';

    if (targets.length === 0 || !title || !message) {
      res.status(400).json({ error: 'Home Assistant bağlantı bilgileri (URL ve Token) ile title ve message zorunludur.' });
      return;
    }

    const payload = JSON.stringify({
      title: String(title),
      message: String(message),
      notification_id: String(notificationId || `system_hub_ai_${Date.now()}`),
    });

    const persistentRes = await fetchCoreEndpoint(
      targets,
      'api/services/persistent_notification/create',
      { method: 'POST', body: payload }
    );

    if (!persistentRes.ok) {
      res.status(422).json({ error: `Home Assistant bildirim servisine ulaşılamadı (durum: ${persistentRes.status || persistentRes.error || 'hata'}).` });
      return;
    }

    if (effectiveNotifyService && effectiveNotifyService.startsWith('notify.')) {
      const serviceName = effectiveNotifyService.slice('notify.'.length).replace(/[^a-zA-Z0-9_]/g, '');
      if (serviceName) {
        await fetchCoreEndpoint(
          targets,
          `api/services/notify/${serviceName}`,
          { method: 'POST', body: JSON.stringify({ title: String(title), message: String(message) }) }
        );
      }
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Home Assistant bağlantısı başarısız.' });
  }
});

app.post('/api/ha/fetch-logs', async (req: Request, res: Response) => {
  try {
    const { haUrl, haToken } = req.body ?? {};
    const targets = getCoreTargets(haUrl, haToken);
    const hasSupervisor = Boolean(process.env.SUPERVISOR_TOKEN?.trim());

    if (targets.length === 0 && !hasSupervisor) {
      res.status(400).json({ error: 'Home Assistant bağlantı bilgileri bulunamadı.' });
      return;
    }

    const logRes = targets.length > 0
      ? await fetchCoreEndpoint<any[]>(targets, 'api/error/all')
      : { ok: false, data: null };

    if (logRes.ok && Array.isArray(logRes.data)) {
      res.json({ logs: logRes.data });
      return;
    }

    const rawText =
      (hasSupervisor ? await fetchSupervisorTextEndpoint('core/logs') : null) ||
      (targets.length > 0 ? await fetchCoreTextEndpoint(targets, 'api/error_log') : null);

    if (rawText === null && !logRes.ok) {
      res.status(422).json({ error: `Home Assistant günlükleri çekilemedi (${logRes.error || 'erişim hatası'}).` });
      return;
    }

    const parsed = rawText
      ? parseHomeAssistantLogText(rawText).filter((entry) => {
          const lvl = String(entry.level || '').toUpperCase();
          return lvl === 'ERROR' || lvl === 'CRITICAL' || lvl === 'WARNING';
        })
      : [];
    res.json({ logs: parsed });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Home Assistant günlükleri çekilemedi.' });
  }
});

type MariaDbTelemetry = {
  connected: boolean;
  engine: 'MariaDB';
  sizeMb?: number;
  statesPerDay?: number;
  topWriters?: Array<{ entityId: string; events24h: number }>;
  error?: string;
};

async function fetchMariaDbTelemetry(): Promise<MariaDbTelemetry> {
  const host = process.env.MARIADB_HOST?.trim() || 'core-mariadb';
  const port = Number(process.env.MARIADB_PORT || 3306);
  const database = process.env.MARIADB_DATABASE?.trim() || 'homeassistant';
  const user = process.env.MARIADB_USERNAME?.trim() || 'homeassistant';
  const password = process.env.MARIADB_PASSWORD || '';

  if (!password) {
    return { connected: false, engine: 'MariaDB', error: 'MariaDB parolası eklenti yapılandırmasında girilmemiş.' };
  }
  if (!/^[a-zA-Z0-9_.-]{1,128}$/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535 ||
      !/^[a-zA-Z0-9_$-]{1,64}$/.test(database) || !/^[a-zA-Z0-9_$-]{1,64}$/.test(user)) {
    return { connected: false, engine: 'MariaDB', error: 'MariaDB bağlantı ayarları geçersiz.' };
  }

  let connection: any;
  try {
    const mysqlMod = await import('mysql2/promise');
    const mysql = (mysqlMod as any).default ?? mysqlMod;
    connection = await mysql.createConnection({
      host, port, user, password, database,
      connectTimeout: 5000,
      enableKeepAlive: true,
    });
    const [sizeRows] = await connection.query(
      'SELECT COALESCE(SUM(data_length + index_length), 0) AS size_bytes FROM information_schema.tables WHERE table_schema = DATABASE()'
    );
    const sizeMb = Math.round(Number(sizeRows?.[0]?.size_bytes || 0) / (1024 * 1024));
    let statesPerDay = 0;
    let topWriters: Array<{ entityId: string; events24h: number }> = [];
    try {
      const [writerRows] = await connection.query(
        'SELECT sm.entity_id, COUNT(*) AS events24h FROM states s INNER JOIN states_meta sm ON sm.metadata_id = s.metadata_id WHERE s.last_updated_ts >= UNIX_TIMESTAMP(NOW() - INTERVAL 1 DAY) GROUP BY sm.entity_id ORDER BY events24h DESC LIMIT 10'
      );
      const [dailyRows] = await connection.query(
        'SELECT COUNT(*) AS total FROM states WHERE last_updated_ts >= UNIX_TIMESTAMP(NOW() - INTERVAL 1 DAY)'
      );
      topWriters = writerRows.map((row: any) => ({
        entityId: String(row.entity_id),
        events24h: Number(row.events24h || 0),
      }));
      statesPerDay = Number(dailyRows?.[0]?.total || 0);
    } catch {
      // Older Recorder schemas may not expose the current states_meta layout.
    }
    return { connected: true, engine: 'MariaDB', sizeMb, statesPerDay, topWriters };
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : '';
    const safeMessage = code === 'ECONNREFUSED'
      ? 'MariaDB bağlantısı reddedildi. Eklenti ağını, host ve portu kontrol edin.'
      : code === 'ER_ACCESS_DENIED_ERROR'
        ? 'MariaDB kullanıcı adı veya parolası kabul edilmedi.'
        : code === 'ER_BAD_DB_ERROR'
          ? 'Belirtilen MariaDB veritabanı bulunamadı.'
          : 'MariaDB bağlantısı kurulamadı. Host, port ve kullanıcı izinlerini kontrol edin.';
    return { connected: false, engine: 'MariaDB', error: safeMessage };
  } finally {
    await connection?.end().catch(() => undefined);
  }
}

const handleLiveTelemetry = async (req: Request, res: Response) => {
  try {
    const { haUrl, haToken } = req.body ?? {};
    const targets = getCoreTargets(haUrl, haToken);
    const hasSupervisor = Boolean(process.env.SUPERVISOR_TOKEN?.trim());

    if (targets.length === 0 && !hasSupervisor) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: 'Home Assistant bağlantı bilgileri bulunamadı. Ayarlar bölümünden HA URL ve Jeton giriniz.',
        diagnostics: {
          mode: 'standalone',
          hasSupervisorToken: false,
          hasServerHaToken: Boolean(process.env.HA_TOKEN?.trim()),
          coreTargetsCount: 0,
        },
      });
      return;
    }

    const emptyCore: CoreFetchResult<any> = { ok: false, data: null };
    const emptySup: SupervisorFetchResult<Record<string, unknown>> = { ok: false, data: null };

    const [
      configRes,
      statesRes,
      logsRes,
      coreLogText,
      hostInfoRes,
      coreStatsRes,
      supStatsRes,
      coreInfoRes,
      osInfoRes,
      addonsRes,
      resolutionRes,
      backupsPrimaryRes,
    ] = await Promise.all([
      targets.length > 0 ? fetchCoreEndpoint<Record<string, unknown>>(targets, 'api/config') : Promise.resolve(emptyCore),
      targets.length > 0 ? fetchCoreEndpoint<any[]>(targets, 'api/states') : Promise.resolve(emptyCore),
      targets.length > 0 ? fetchCoreEndpoint<any[]>(targets, 'api/error/all') : Promise.resolve(emptyCore),
      hasSupervisor ? fetchSupervisorTextEndpoint('core/logs') : Promise.resolve(null),
      hasSupervisor ? fetchSupervisorEndpoint<Record<string, unknown>>('host/info') : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint<Record<string, unknown>>('core/stats') : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint<Record<string, unknown>>('supervisor/stats') : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint<Record<string, unknown>>('core/info') : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint<Record<string, unknown>>('os/info') : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint<Record<string, unknown>>('addons') : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint<Record<string, unknown>>('resolution/info') : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint<Record<string, unknown>>('backups') : Promise.resolve(emptySup),
    ]);

    const backupsRes = backupsPrimaryRes.ok || !hasSupervisor
      ? backupsPrimaryRes
      : await fetchSupervisorEndpoint<Record<string, unknown>>('backups/info');

    // Enrich running add-ons with live container CPU/RAM metrics via /addons/{slug}/stats
    let enrichedAddonsData = addonsRes.data;
    const rawAddonList = Array.isArray((addonsRes.data as any)?.addons) ? (addonsRes.data as any).addons : null;
    if (hasSupervisor && rawAddonList && rawAddonList.length > 0) {
      const startedSlugs = rawAddonList
        .filter((a: any) => String(a?.state || '').toLowerCase() === 'started' && typeof a?.slug === 'string')
        .slice(0, 25)
        .map((a: any) => String(a.slug));

      const statsEntries = await Promise.all(
        startedSlugs.map(async (slug: string) => {
          const st = await fetchSupervisorEndpoint<Record<string, unknown>>(`addons/${encodeURIComponent(slug)}/stats`, 2500);
          return [slug, st.ok ? st.data : null] as const;
        })
      );
      const statsBySlug = new Map(statsEntries);
      enrichedAddonsData = {
        ...(addonsRes.data || {}),
        addons: rawAddonList.map((addon: any) => {
          const st = statsBySlug.get(String(addon?.slug || ''));
          return st ? { ...addon, ...st } : addon;
        }),
      };
    }

    // Derive real-time KB/s throughput from cumulative Supervisor core/stats bytes across polls
    let coreStatsEnriched = coreStatsRes.data ? { ...coreStatsRes.data } : null;
    if (coreStatsEnriched && typeof coreStatsEnriched.network_rx === 'number' && typeof coreStatsEnriched.network_tx === 'number') {
      const now = Date.now();
      const rx = Number(coreStatsEnriched.network_rx);
      const tx = Number(coreStatsEnriched.network_tx);
      if (prevCoreNetSample && now > prevCoreNetSample.at && now - prevCoreNetSample.at < 300000 && rx >= prevCoreNetSample.rx && tx >= prevCoreNetSample.tx) {
        const elapsedSec = Math.max(1, (now - prevCoreNetSample.at) / 1000);
        coreStatsEnriched.network_rx_kbps = Number((((rx - prevCoreNetSample.rx) / 1024) / elapsedSec).toFixed(1));
        coreStatsEnriched.network_tx_kbps = Number((((tx - prevCoreNetSample.tx) / 1024) / elapsedSec).toFixed(1));
      }
      prevCoreNetSample = { rx, tx, at: now };
    }

    let rawCoreLogText: string | null = coreLogText;
    if (!Array.isArray(logsRes.data) && (!rawCoreLogText || !rawCoreLogText.trim()) && targets.length > 0) {
      rawCoreLogText = await fetchCoreTextEndpoint(targets, 'api/error_log');
    }
    const structuredLogs = Array.isArray(logsRes.data) ? logsRes.data : [];
    const textLogs = rawCoreLogText ? parseHomeAssistantLogText(rawCoreLogText) : [];
    const logs = [...structuredLogs, ...textLogs].slice(-1500);
    const logsSourceAvailable = logsRes.ok || rawCoreLogText !== null;

    const hasSupervisorData = Boolean(hostInfoRes.ok || coreStatsRes.ok || supStatsRes.ok || coreInfoRes.ok || osInfoRes.ok || addonsRes.ok);
    const isConnected = Boolean(configRes.ok || statesRes.ok || hasSupervisorData);
    const databaseTelemetry = await fetchMariaDbTelemetry();

    res.json({
      ok: true,
      connected: isConnected,
      source: hasSupervisorData ? 'supervisor' : 'direct_ha',
      config: configRes.data || {},
      states: Array.isArray(statesRes.data) ? statesRes.data : [],
      supervisor: {
        host: hostInfoRes.data || null,
        coreStats: coreStatsEnriched,
        supervisorStats: supStatsRes.data || null,
        core: coreInfoRes.data || null,
        os: osInfoRes.data || null,
        addons: enrichedAddonsData,
        resolution: resolutionRes.data || null,
        backups: backupsRes.data || null,
      },
      logs,
      logsSourceAvailable,
      statesSourceAvailable: statesRes.ok,
      database: databaseTelemetry,
      diagnostics: {
        mode: hasSupervisor ? 'supervisor_addon' : 'standalone',
        hasSupervisorToken: hasSupervisor,
        hasServerHaToken: Boolean(process.env.HA_TOKEN?.trim()),
        coreTargets: targets.map((t) => t.label),
        coreConfigStatus: configRes.status,
        coreConfigError: configRes.error,
        coreStatesStatus: statesRes.status,
        coreStatesError: statesRes.error,
        supervisorHostStatus: hostInfoRes.status,
        supervisorHostError: hostInfoRes.error,
        supervisorCoreStatus: coreInfoRes.status,
        supervisorCoreStatsStatus: coreStatsRes.status,
        supervisorCoreStatsError: coreStatsRes.error,
        supervisorAddonsStatus: addonsRes.status,
        supervisorAddonsError: addonsRes.error,
        supervisorBackupsStatus: backupsRes.status,
        supervisorBackupsError: backupsRes.error,
        mariadbConnected: databaseTelemetry.connected,
        mariadbError: databaseTelemetry.error,
      },
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      connected: false,
      error: err instanceof Error ? err.message : 'Home Assistant canlı verileri çekilemedi.',
    });
  }
};

app.post('/api/ha/live-telemetry', handleLiveTelemetry);
app.get('/api/ha/live-telemetry', handleLiveTelemetry);

app.post('/api/ha/update/install', async (req: Request, res: Response) => {
  try {
    const entityId = typeof req.body?.entityId === 'string' ? req.body.entityId.trim() : '';
    if (!/^update\.[a-zA-Z0-9_]+$/.test(entityId)) {
      res.status(400).json({ ok: false, error: 'Geçersiz Home Assistant update entity_id.' });
      return;
    }

    const targets = getCoreTargets(req.body?.haUrl, req.body?.haToken);
    if (targets.length === 0) {
      res.status(400).json({ ok: false, error: 'Home Assistant bağlantısı bulunamadı. Ayarlar bölümünden URL ve Token girin.' });
      return;
    }

    const targetErrors: string[] = [];
    for (const target of targets) {
      try {
        validateSafeHaUrl(target.url);
        const url = buildHaEndpoint(target.url, 'api/services/update/install');
        const updateRes = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${target.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ entity_id: entityId }),
          redirect: 'error',
          signal: AbortSignal.timeout(15000),
        });
        if (updateRes.ok) {
          res.json({
            ok: true,
            accepted: true,
            entityId,
            message: 'Güncelleme isteği Home Assistant tarafından kabul edildi.',
          });
          return;
        }
        targetErrors.push(`${target.label}: HTTP ${updateRes.status}`);
      } catch (err) {
        if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          // Home Assistant's POST /api/services/update/install blocks until download+install completes.
          // Verify reachability via GET /api/states/{entityId} before treating a 15s wait as a failure.
          try {
            const probeUrl = buildHaEndpoint(target.url, `api/states/${encodeURIComponent(entityId)}`);
            const probeRes = await fetch(probeUrl, {
              headers: {
                Authorization: `Bearer ${target.token}`,
                'Content-Type': 'application/json',
              },
              redirect: 'error',
              signal: AbortSignal.timeout(4000),
            });
            if (probeRes.ok) {
              const stateObj = (await probeRes.json().catch(() => null)) as {
                state?: string;
                attributes?: { in_progress?: boolean };
              } | null;
              res.json({
                ok: true,
                accepted: true,
                inProgress: Boolean(stateObj?.attributes?.in_progress) || stateObj?.state === 'off',
                entityId,
                message: 'Güncelleme komutu Home Assistant\'a iletildi; kurulum arka planda devam ediyor.',
              });
              return;
            }
          } catch {
            // Fall through to report original timeout if the probe also failed.
          }
        }
        targetErrors.push(`${target.label}: ${formatFetchError(err, target.url)}`);
      }
    }

    res.status(502).json({
      ok: false,
      error: `Home Assistant güncelleme servisi çağrılamadı (${targetErrors.join(' | ') || 'bağlantı hatası'}).`,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: formatFetchError(err) });
  }
});

const ALLOWED_HA_SERVICES: Record<string, Set<string>> = {
  homeassistant: new Set(['update_entity', 'reload_core_config', 'reload_all', 'reload_config_entry', 'check_config']),
  automation: new Set(['reload', 'turn_on', 'trigger']),
  script: new Set(['reload', 'turn_on']),
  scene: new Set(['reload']),
  recorder: new Set(['purge']),
  system_log: new Set(['clear']),
  update: new Set(['install']),
  persistent_notification: new Set(['dismiss']),
};

app.post('/api/ai/auto-fix', async (req: Request, res: Response) => {
  const language = req.body?.language === 'en' ? 'en' : 'tr';
  const tr = language !== 'en';
  try {
    const { autoFix, haUrl, haToken } = req.body ?? {};
    if (!autoFix || autoFix.supported !== true || autoFix.kind === 'none') {
      res.status(400).json({
        ok: false,
        applied: false,
        error: tr
          ? 'Bu sorun fiziksel veya manuel müdahale gerektiriyor; otomatik uzak işlem desteklenmiyor.'
          : 'This issue requires manual or physical intervention and cannot be auto-applied remotely.',
      });
      return;
    }

    if (autoFix.kind === 'supervisor_action') {
      const supToken = process.env.SUPERVISOR_TOKEN?.trim();
      if (!supToken) {
        res.status(400).json({
          ok: false,
          applied: false,
          error: tr
            ? 'Supervisor işlemi yalnızca Home Assistant eklentisi içinde (SUPERVISOR_TOKEN ile) çalıştırılabilir.'
            : 'Supervisor actions require running inside the Home Assistant add-on with SUPERVISOR_TOKEN.',
        });
        return;
      }

      const action = String(autoFix.supervisorAction || '').trim();
      const slug = String(autoFix.addonSlug || '').trim();
      let subPath = '';
      if ((action === 'start_addon' || action === 'restart_addon') && /^[a-zA-Z0-9_-]{1,64}$/.test(slug)) {
        subPath = action === 'start_addon' ? `addons/${encodeURIComponent(slug)}/start` : `addons/${encodeURIComponent(slug)}/restart`;
      } else if (action === 'refresh_updates') {
        subPath = 'refresh_updates';
      } else if (action === 'check_core') {
        subPath = 'core/check';
      } else {
        res.status(400).json({
          ok: false,
          applied: false,
          error: tr ? 'Desteklenmeyen Supervisor otomatik çözüm işlemi.' : 'Unsupported Supervisor auto-fix action.',
        });
        return;
      }

      const url = buildHaEndpoint('http://supervisor', subPath);
      const supRes = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${supToken}`,
          'Content-Type': 'application/json',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(25000),
      });

      if (!supRes.ok) {
        const errBody = await supRes.text().catch(() => '');
        res.status(502).json({
          ok: false,
          applied: false,
          error: tr
            ? `Supervisor işlemi başarısız oldu (HTTP ${supRes.status}${errBody ? `: ${errBody.slice(0, 140)}` : ''}).`
            : `Supervisor action failed (HTTP ${supRes.status}).`,
        });
        return;
      }

      res.json({
        ok: true,
        applied: true,
        executedAt: new Date().toISOString(),
        actionLabel: String(autoFix.buttonLabel || action),
        detail: tr
          ? `Supervisor işlemi çalıştırıldı: ${subPath}`
          : `Executed Supervisor action: ${subPath}`,
      });
      return;
    }

    if (autoFix.kind !== 'ha_service') {
      res.status(400).json({
        ok: false,
        applied: false,
        error: tr ? 'Geçersiz otomatik çözüm türü.' : 'Invalid auto-fix action kind.',
      });
      return;
    }

    const domain = String(autoFix.domain || '').trim().toLowerCase();
    const service = String(autoFix.service || '').trim().toLowerCase();
    if (!ALLOWED_HA_SERVICES[domain]?.has(service)) {
      res.status(400).json({
        ok: false,
        applied: false,
        error: tr
          ? `Güvenlik politikası gereği "${domain}.${service}" servisi otomatik çalıştırma listesinde değil.`
          : `Service "${domain}.${service}" is not in the safe auto-fix allowlist.`,
      });
      return;
    }

    const targets = getCoreTargets(haUrl, haToken);
    if (targets.length === 0) {
      res.status(400).json({
        ok: false,
        applied: false,
        error: tr
          ? 'Home Assistant bağlantısı bulunamadı. Ayarlar bölümünden URL ve Token girin.'
          : 'Home Assistant connection unavailable. Configure URL and Token in Settings.',
      });
      return;
    }

    const payload: Record<string, unknown> = {};
    const entityId = typeof autoFix.entityId === 'string' ? autoFix.entityId.trim() : '';
    const entryId = typeof autoFix.entryId === 'string' ? autoFix.entryId.trim() : '';
    if (entityId && /^[a-z_]+\.[a-zA-Z0-9_]+$/.test(entityId)) {
      payload.entity_id = entityId;
    }
    if (entryId && domain === 'homeassistant' && service === 'reload_config_entry' && /^[a-zA-Z0-9_-]{4,64}$/.test(entryId)) {
      payload.entry_id = entryId;
    }
    if (domain === 'recorder' && service === 'purge') {
      let keepDays = 7;
      let repack = false;
      if (typeof autoFix.serviceDataJson === 'string' && autoFix.serviceDataJson.trim()) {
        try {
          const parsedData = JSON.parse(autoFix.serviceDataJson) as { keep_days?: unknown; repack?: unknown };
          if (typeof parsedData.keep_days === 'number' && Number.isFinite(parsedData.keep_days)) {
            keepDays = Math.max(1, Math.min(365, Math.round(parsedData.keep_days)));
          }
          if (typeof parsedData.repack === 'boolean') {
            repack = parsedData.repack;
          }
        } catch {
          // Use safe defaults
        }
      }
      payload.keep_days = keepDays;
      payload.repack = repack;
    }
    if (domain === 'update' && service === 'install' && (!payload.entity_id || !/^update\.[a-zA-Z0-9_]+$/.test(String(payload.entity_id)))) {
      res.status(400).json({
        ok: false,
        applied: false,
        error: tr ? 'update.install için geçerli bir update.* entity_id gerekir.' : 'Valid update.* entity_id required for update.install.',
      });
      return;
    }

    const targetErrors: string[] = [];
    for (const target of targets) {
      try {
        validateSafeHaUrl(target.url);
        const url = buildHaEndpoint(target.url, `api/services/${domain}/${service}`);
        const svcRes = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${target.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          redirect: 'error',
          signal: AbortSignal.timeout(15000),
        });
        if (svcRes.ok) {
          res.json({
            ok: true,
            applied: true,
            executedAt: new Date().toISOString(),
            actionLabel: String(autoFix.buttonLabel || `${domain}.${service}`),
            detail: tr
              ? `Home Assistant servisi başarıyla çalıştırıldı: ${domain}.${service}${payload.entity_id ? ` (${String(payload.entity_id)})` : ''}`
              : `Executed Home Assistant service: ${domain}.${service}${payload.entity_id ? ` (${String(payload.entity_id)})` : ''}`,
          });
          return;
        }
        targetErrors.push(`${target.label}: HTTP ${svcRes.status}`);
      } catch (err) {
        if (domain === 'update' && service === 'install' && payload.entity_id && err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          try {
            const probeUrl = buildHaEndpoint(target.url, `api/states/${encodeURIComponent(String(payload.entity_id))}`);
            const probeRes = await fetch(probeUrl, {
              headers: { Authorization: `Bearer ${target.token}`, 'Content-Type': 'application/json' },
              redirect: 'error',
              signal: AbortSignal.timeout(4000),
            });
            if (probeRes.ok) {
              res.json({
                ok: true,
                applied: true,
                executedAt: new Date().toISOString(),
                actionLabel: String(autoFix.buttonLabel || `${domain}.${service}`),
                detail: tr
                  ? `Güncelleme başlatıldı ve arka planda devam ediyor: ${String(payload.entity_id)}`
                  : `Update initiated and running in background: ${String(payload.entity_id)}`,
              });
              return;
            }
          } catch {
            // Fall through to report timeout
          }
        }
        targetErrors.push(`${target.label}: ${formatFetchError(err, target.url)}`);
      }
    }

    res.status(502).json({
      ok: false,
      applied: false,
      error: tr
        ? `Home Assistant otomatik çözüm servisi (${domain}.${service}) çağrılamadı (${targetErrors.join(' | ') || 'bağlantı hatası'}).`
        : `Failed to execute ${domain}.${service} (${targetErrors.join(' | ') || 'connection error'}).`,
    });
  } catch (err) {
    res.status(500).json({ ok: false, applied: false, error: formatFetchError(err) });
  }
});

app.get('/api/runtime-info', (req: Request, res: Response) => {
  const isHaAddon = Boolean(
    process.env.SUPERVISOR_TOKEN ||
    String(process.env.PORT) === '8099' ||
    req.headers['x-ingress-path'] ||
    process.env.HA_INTERNAL_URL
  );
  res.json({
    isHaAddon,
    hasServerToken: Boolean(process.env.GITHUB_TOKEN?.trim()),
    defaultLanguage: process.env.HUB_LANGUAGE === 'en' ? 'en' : 'tr',
    defaultAutoDiagnose: process.env.HUB_AUTO_DIAGNOSE !== 'false',
    defaultNotifyService: process.env.HA_NOTIFY_SERVICE?.trim() || 'notify.mobile_app',
    version: '1.1.0',
  });
});

app.post('/api/git/token', (req: Request, res: Response) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token) {
    res.status(400).json({ error: 'Geçersiz token formatı.' });
    return;
  }
  process.env.GITHUB_TOKEN = token;
  try {
    const envPath = path.join(__dirname, '.env');
    let envContent = '';
    if (fs.existsSync(envPath)) {
      envContent = fs.readFileSync(envPath, 'utf8');
      if (envContent.includes('GITHUB_TOKEN=')) {
        envContent = envContent.replace(/GITHUB_TOKEN=.*(\r?\n|$)/, `GITHUB_TOKEN="${token}"$1`);
      } else {
        envContent += `\nGITHUB_TOKEN="${token}"\n`;
      }
    } else {
      envContent = `GITHUB_TOKEN="${token}"\n`;
    }
    fs.writeFileSync(envPath, envContent, 'utf8');
    res.json({ ok: true, saved: true, hasServerToken: true });
  } catch {
    res.json({ ok: true, saved: false, hasServerToken: true });
  }
});

app.get('/api/git/status', async (_req: Request, res: Response) => {
  try {
    await ensureGitRepoInitialized('main');
    try {
      await runGit(['remote', 'get-url', 'origin']);
    } catch {
      await runGit(['remote', 'add', 'origin', 'https://github.com/uyz61/Ha-Security-Ai.git']).catch(() => undefined);
    }

    const [statusOut, branchOut] = await Promise.all([
      runGit(['status', '--porcelain=v1']),
      runGit(['branch', '--show-current']).catch(() => ({ stdout: 'main', stderr: '' })),
    ]);

    let rawRemote = '';
    try {
      const rem = await runGit(['remote', 'get-url', 'origin']);
      rawRemote = rem.stdout.trim();
    } catch {
      rawRemote = '';
    }
    const { remoteUrl, webUrl } = stripRemoteCredentials(rawRemote);

    let ahead = 0;
    try {
      const aheadOut = await runGit(['rev-list', '--count', '@{u}..HEAD']);
      ahead = Number.parseInt(aheadOut.stdout.trim(), 10) || 0;
    } catch {
      ahead = 0;
    }

    const lastCommit = await readLastCommit();
    const changedFiles = parseGitStatusPorcelain(statusOut.stdout);

    res.json({
      isRepo: true,
      branch: branchOut.stdout.trim() || 'main',
      remoteUrl,
      webUrl,
      hasServerToken: Boolean(process.env.GITHUB_TOKEN?.trim()),
      ahead,
      lastCommit,
      changedFiles,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? sanitizeGitOutput(err.message) : 'Git durumu okunamadı.',
    });
  }
});

app.get('/api/git/archive', async (_req: Request, res: Response) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ha-hub-archive-'));
  const tmpIndex = path.join(tmpDir, 'index');
  const outZip = path.join(tmpDir, 'ha-system-hub-ai-github.zip');
  try {
    await ensureGitRepoInitialized('main');
    await ensureAddonBundleBuilt();
    await runGit(['read-tree', 'HEAD'], { GIT_INDEX_FILE: tmpIndex }).catch(() => undefined);
    await runGit(['add', '-A'], { GIT_INDEX_FILE: tmpIndex });
    await runGit(['add', '-f', 'ha_system_hub/app/dist', 'ha_system_hub/app/server.mjs'], { GIT_INDEX_FILE: tmpIndex }).catch(() => undefined);
    const { stdout: treeOut } = await runGit(['write-tree'], { GIT_INDEX_FILE: tmpIndex });
    const treeHash = treeOut.trim();
    if (!/^[a-f0-9]{40}$/i.test(treeHash)) {
      throw new Error('Arşiv ağacı oluşturulamadı.');
    }
    await runGit(['archive', '--format=zip', `--output=${outZip}`, treeHash]);
    const buffer = fs.readFileSync(outZip);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="ha-system-hub-ai-github.zip"');
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  } catch (err) {
    const msg = err instanceof Error ? sanitizeGitOutput(err.message) : 'GitHub ZIP arşivi oluşturulamadı.';
    res.status(422).json({ error: msg });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

app.post('/api/git/remote', async (req: Request, res: Response) => {
  try {
    const { repoUrl } = req.body ?? {};
    const validated = validateGithubRepoUrl(typeof repoUrl === 'string' ? repoUrl : '');
    await ensureGitRepoInitialized('main');

    try {
      await runGit(['remote', 'get-url', 'origin']);
      await runGit(['remote', 'set-url', 'origin', validated.cloneUrl]);
    } catch {
      await runGit(['remote', 'add', 'origin', validated.cloneUrl]);
    }

    res.json({
      ok: true,
      remoteUrl: validated.cloneUrl,
      webUrl: validated.webUrl,
    });
  } catch (err) {
    const msg = err instanceof Error ? sanitizeGitOutput(err.message) : 'Uzak depo ayarlanamadı.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/git/push', async (req: Request, res: Response) => {
  const rawToken =
    typeof req.body?.githubToken === 'string' && req.body.githubToken.trim()
      ? req.body.githubToken.trim()
      : process.env.GITHUB_TOKEN?.trim() || '';

  let askpassDir: string | null = null;
  try {
    const { repoUrl, branch, commitMessage, authorName, authorEmail, forcePush } = req.body ?? {};
    const targetBranch = validateGitBranch(typeof branch === 'string' ? branch : 'main');
    await ensureGitRepoInitialized(targetBranch);

    let targetUrlInput = typeof repoUrl === 'string' ? repoUrl.trim() : '';
    if (!targetUrlInput) {
      try {
        const currentRemote = await runGit(['remote', 'get-url', 'origin']);
        targetUrlInput = currentRemote.stdout.trim();
      } catch {
        targetUrlInput = '';
      }
    }

    const validatedRepo = validateGithubRepoUrl(targetUrlInput);

    if (!rawToken) {
      res.status(400).json({
        error: 'GitHub Personal Access Token gereklidir (veya sunucuda GITHUB_TOKEN ortam değişkenini tanımlayın).',
      });
      return;
    }

    try {
      await runGit(['remote', 'get-url', 'origin']);
      await runGit(['remote', 'set-url', 'origin', validatedRepo.cloneUrl]);
    } catch {
      await runGit(['remote', 'add', 'origin', validatedRepo.cloneUrl]);
    }

    const cleanName = typeof authorName === 'string' ? authorName.trim().slice(0, 80) : '';
    const cleanEmail = typeof authorEmail === 'string' ? authorEmail.trim().slice(0, 120) : '';
    if (cleanName) {
      await runGit(['config', 'user.name', cleanName]);
    }
    if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      await runGit(['config', 'user.email', cleanEmail]);
    }

    await ensureAddonBundleBuilt();

    askpassDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ha-hub-askpass-'));
    const askpassPath = path.join(askpassDir, 'askpass.sh');
    fs.writeFileSync(
      askpassPath,
      '#!/bin/sh\ncase "$1" in\n  *Username*|*username*) printf \'%s\\n\' \'x-access-token\' ;;\n  *) printf \'%s\\n\' "$GIT_ASKPASS_TOKEN" ;;\nesac\n',
      { mode: 0o700 }
    );

    let hasHead = false;
    try {
      await runGit(['rev-parse', '--verify', 'HEAD']);
      hasHead = true;
    } catch {
      hasHead = false;
    }

    if (!hasHead && !forcePush) {
      try {
        await runGit(['fetch', 'origin', targetBranch], {
          GIT_ASKPASS: askpassPath,
          GIT_ASKPASS_TOKEN: rawToken,
        });
        await runGit(['reset', '--mixed', 'FETCH_HEAD']);
        hasHead = true;
      } catch (fetchErr) {
        const fetchMsg =
          fetchErr instanceof Error && 'stderr' in fetchErr && typeof (fetchErr as { stderr?: unknown }).stderr === 'string'
            ? `${fetchErr.message}\n${(fetchErr as { stderr: string }).stderr}`
            : fetchErr instanceof Error
              ? fetchErr.message
              : '';
        if (!/couldn't find remote ref/i.test(fetchMsg)) {
          throw fetchErr;
        }
      }
    }

    await runGit(['add', '-A']);
    await runGit(['add', '-f', 'ha_system_hub/app/dist', 'ha_system_hub/app/server.mjs']).catch(() => undefined);
    const pendingStatus = await runGit(['status', '--porcelain=v1']);
    const hasChangesToCommit = pendingStatus.stdout.trim().length > 0;

    let committed = false;
    if (hasChangesToCommit || !hasHead) {
      const cleanMessage =
        typeof commitMessage === 'string' && commitMessage.trim()
          ? commitMessage.trim().slice(0, 200)
          : `chore: update HA System Hub (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`;
      await runGit(['commit', '--allow-empty', '-m', cleanMessage]);
      committed = true;
    }

    const pushArgs = ['push', '-u', ...(forcePush ? ['--force'] : []), 'origin', `HEAD:${targetBranch}`];
    await runGit(pushArgs, {
      GIT_ASKPASS: askpassPath,
      GIT_ASKPASS_TOKEN: rawToken,
    });

    const [lastCommit, postStatus] = await Promise.all([
      readLastCommit(),
      runGit(['status', '--porcelain=v1']),
    ]);

    res.json({
      ok: true,
      committed,
      pushed: true,
      branch: targetBranch,
      remoteUrl: validatedRepo.cloneUrl,
      webUrl: validatedRepo.webUrl,
      lastCommit,
      changedFiles: parseGitStatusPorcelain(postStatus.stdout),
    });
  } catch (err) {
    const rawMsg =
      err instanceof Error && 'stderr' in err && typeof (err as { stderr?: unknown }).stderr === 'string'
        ? `${err.message}\n${(err as { stderr: string }).stderr}`
        : err instanceof Error
          ? err.message
          : 'GitHub yükleme işlemi başarısız oldu.';
    let safeMsg = sanitizeGitOutput(rawMsg, rawToken);
    if (/Authentication failed|Invalid username or token|403/i.test(safeMsg)) {
      safeMsg += ' (Token geçersiz veya repo / Contents: Read and write yetkisi eksik olabilir.)';
    } else if (/Repository not found/i.test(safeMsg)) {
      safeMsg += ' (GitHub deposu bulunamadı veya token bu depoya erişemiyor.)';
    } else if (/fetch first|non-fast-forward|rejected/i.test(safeMsg)) {
      safeMsg += ' (Uzak depoda başlangıç dosyaları/commitler var; "Force Push" seçeneğini işaretleyip tekrar deneyebilirsiniz.)';
    }
    const isValidation =
      safeMsg.includes('GitHub') && (safeMsg.includes('URL') || safeMsg.includes('gereklidir') || safeMsg.includes('Geçersiz'));
    res.status(isValidation ? 400 : 422).json({ error: safeMsg || 'GitHub push başarısız oldu.' });
  } finally {
    if (askpassDir) {
      fs.rmSync(askpassDir, { recursive: true, force: true });
    }
  }
});

async function startServer(): Promise<void> {
  // Ensure unmatched or errored /api/* requests always respond with JSON rather than falling through to HTML.
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint bulunamadı.' });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message = err instanceof Error ? err.message : 'Sunucu tarafında beklenmeyen hata oluştu.';
    res.status(status).json({ error: message });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HA System Hub AI server listening on http://localhost:${PORT}`);
  });
}

startServer();
