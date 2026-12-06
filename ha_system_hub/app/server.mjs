// server.ts
import "dotenv/config";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import express from "express";

// src/lib/gitHelpers.ts
var GITHUB_SLUG_RE = /^[A-Za-z0-9_.-]+$/;
var GIT_BRANCH_RE = /^[A-Za-z0-9._/-]{1,64}$/;
function validateGithubRepoUrl(rawUrl) {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("GitHub depo URL adresi gereklidir (\xF6r. https://github.com/kullanici/proje).");
  }
  if (/[\s\r\n\0]/.test(trimmed)) {
    throw new Error("GitHub URL i\xE7inde bo\u015Fluk veya ge\xE7ersiz karakter bulunamaz.");
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Ge\xE7ersiz GitHub URL format\u0131. \xD6rnek: https://github.com/kullanici/proje");
  }
  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== "github.com") {
    throw new Error("Yaln\u0131zca https://github.com/<kullanici>/<depo> adresleri desteklenir.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("URL i\xE7ine kullan\u0131c\u0131 ad\u0131 veya token g\xF6mmeyin; token alan\u0131n\u0131 ayr\u0131 kullan\u0131n.");
  }
  if (parsed.search || parsed.hash) {
    throw new Error("GitHub depo URL adresinde sorgu parametresi veya # bulunmamal\u0131d\u0131r.");
  }
  const segments = parsed.pathname.replace(/^\/+|\/+$/g, "").split("/");
  if (segments.length !== 2) {
    throw new Error("Depo adresi https://github.com/<kullanici>/<depo> bi\xE7iminde olmal\u0131d\u0131r.");
  }
  const owner = segments[0];
  const rawRepo = segments[1].replace(/\.git$/i, "");
  if (!GITHUB_SLUG_RE.test(owner) || !GITHUB_SLUG_RE.test(rawRepo) || owner === "." || owner === ".." || rawRepo === "." || rawRepo === "..") {
    throw new Error("Ge\xE7ersiz GitHub kullan\u0131c\u0131 veya depo ad\u0131.");
  }
  return {
    owner,
    repo: rawRepo,
    webUrl: `https://github.com/${owner}/${rawRepo}`,
    cloneUrl: `https://github.com/${owner}/${rawRepo}.git`
  };
}
function validateGitBranch(rawBranch) {
  const trimmed = rawBranch.trim() || "main";
  if (!GIT_BRANCH_RE.test(trimmed) || trimmed.startsWith("-") || trimmed.startsWith("/") || trimmed.endsWith("/") || trimmed.includes("..") || trimmed.includes("//")) {
    throw new Error("Ge\xE7ersiz Git dal\u0131 (branch) ad\u0131.");
  }
  return trimmed;
}
function sanitizeGitOutput(text, secretToken) {
  let out = String(text || "");
  if (secretToken && secretToken.trim().length > 0) {
    out = out.split(secretToken.trim()).join("***");
  }
  out = out.replace(/x-access-token:[^@\s]+@/gi, "x-access-token:***@");
  out = out.replace(/https:\/\/[^:\s/@]+:[^@\s]+@github\.com/gi, "https://***@github.com");
  out = out.replace(/\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{10,}\b/g, "***");
  out = out.replace(/\bgithub_pat_[A-Za-z0-9_]{10,}\b/g, "***");
  return out.trim();
}
function parseGitStatusPorcelain(stdout) {
  const lines = stdout.split(/\r?\n/).map((line) => line.replace(/\r$/, "")).filter((line) => line.length >= 4);
  return lines.map((line) => {
    const code = line.slice(0, 2);
    let filePath = line.slice(3).trim();
    if (filePath.includes(" -> ")) {
      filePath = filePath.split(" -> ").pop() || filePath;
    }
    if (filePath.startsWith('"') && filePath.endsWith('"')) {
      filePath = filePath.slice(1, -1);
    }
    let label = "modified";
    if (code === "??") label = "untracked";
    else if (code.includes("A")) label = "added";
    else if (code.includes("D")) label = "deleted";
    else if (code.includes("R")) label = "renamed";
    return {
      status: code.trim() || "M",
      path: filePath,
      label
    };
  });
}
function stripRemoteCredentials(remoteUrl) {
  const trimmed = remoteUrl.trim();
  if (!trimmed) return { remoteUrl: "", webUrl: "" };
  try {
    const parsed = new URL(trimmed);
    parsed.username = "";
    parsed.password = "";
    const clean = parsed.toString();
    const web = clean.replace(/\.git$/i, "");
    return { remoteUrl: clean, webUrl: web };
  } catch {
    return { remoteUrl: trimmed, webUrl: "" };
  }
}

// server.ts
var execFileAsync = promisify(execFile);
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
async function runGit(args, extraEnv) {
  return execFileAsync("git", ["-c", `safe.directory=${__dirname}`, ...args], {
    cwd: __dirname,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      ...extraEnv
    },
    timeout: 3e4,
    maxBuffer: 4 * 1024 * 1024
  });
}
async function readLastCommit() {
  try {
    const { stdout } = await runGit(["log", "-1", "--format=%H%n%h%n%s%n%cr"]);
    const lines = stdout.trim().split("\n");
    if (lines.length < 4) return null;
    return {
      hash: lines[0],
      shortHash: lines[1],
      message: lines[2],
      relativeTime: lines[3]
    };
  } catch {
    return null;
  }
}
async function ensureGitRepoInitialized(defaultBranch = "main") {
  const safeBranch = validateGitBranch(defaultBranch);
  const gitDir = path.join(__dirname, ".git");
  let freshlyInitialized = false;
  if (!fs.existsSync(gitDir)) {
    try {
      await runGit(["init", "-b", safeBranch]);
    } catch {
      await runGit(["init"]);
      await runGit(["symbolic-ref", "HEAD", `refs/heads/${safeBranch}`]);
    }
    freshlyInitialized = true;
  }
  const nameCheck = await runGit(["config", "--get", "user.name"]).catch(() => null);
  if (!nameCheck?.stdout.trim()) {
    await runGit(["config", "user.name", "HA System Hub AI"]);
  }
  const emailCheck = await runGit(["config", "--get", "user.email"]).catch(() => null);
  if (!emailCheck?.stdout.trim()) {
    await runGit(["config", "user.email", "ha-system-hub@users.noreply.github.com"]);
  }
  return freshlyInitialized;
}
async function ensureAddonBundleBuilt() {
  const addonIndex = path.join(__dirname, "ha_system_hub", "app", "dist", "index.html");
  const addonServer = path.join(__dirname, "ha_system_hub", "app", "server.mjs");
  const syncScript = path.join(__dirname, "scripts", "sync-addon.mjs");
  if ((!fs.existsSync(addonIndex) || !fs.existsSync(addonServer)) && fs.existsSync(syncScript)) {
    await execFileAsync("node", [syncScript], {
      cwd: __dirname,
      timeout: 12e4,
      maxBuffer: 8 * 1024 * 1024
    });
  }
}
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY ortam de\u011Fi\u015Fkeni tan\u0131ml\u0131 de\u011Fil.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function validateSafeHaUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Ge\xE7ersiz Home Assistant URL format\u0131.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Home Assistant URL yaln\u0131zca http veya https olmal\u0131d\u0131r.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Home Assistant URL kullan\u0131c\u0131 bilgisi, sorgu veya fragment i\xE7eremez.");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === "169.254.169.254" || hostname === "metadata.google.internal" || hostname === "metadata.google.internal." || hostname === "0.0.0.0") {
    throw new Error("Bu hedef adres g\xFCvenlik nedeniyle engellendi.");
  }
  return parsed;
}
var app = express();
app.set("trust proxy", false);
app.use(express.json({ limit: "1mb" }));
app.get(["/health", "/healthz"], (_req, res) => {
  res.json({ ok: true, service: "ha-system-hub-ai", version: "1.1.0" });
});
function extractGeminiErrorDetails(err) {
  const rawMessage = err instanceof Error ? err.message : String(err || "Gemini error");
  let code = err && typeof err === "object" && "status" in err && typeof err.status === "number" ? err.status : void 0;
  let statusText;
  let parsedMessage = rawMessage;
  const trimmed = rawMessage.trim();
  if (trimmed.startsWith("{")) {
    try {
      const obj = JSON.parse(trimmed);
      if (obj?.error) {
        if (typeof obj.error.code === "number") code = obj.error.code;
        if (typeof obj.error.status === "string") statusText = obj.error.status;
        if (typeof obj.error.message === "string") parsedMessage = obj.error.message;
      }
    } catch {
    }
  }
  return { code, statusText, rawMessage: parsedMessage };
}
function isTransientGeminiError(err) {
  const { code, statusText, rawMessage } = extractGeminiErrorDetails(err);
  if (code === 429 || code === 500 || code === 502 || code === 503 || code === 504) return true;
  if (statusText === "UNAVAILABLE" || statusText === "RESOURCE_EXHAUSTED" || statusText === "INTERNAL") return true;
  return /high demand|unavailable|overloaded|temporarily|try again|timed? ?out|econnreset|etimedout/i.test(rawMessage);
}
function formatGeminiErrorForUser(err, language) {
  const tr = language !== "en";
  const { code, statusText, rawMessage } = extractGeminiErrorDetails(err);
  if (rawMessage.includes("GEMINI_API_KEY")) {
    return {
      httpStatus: 500,
      message: tr ? "GEMINI_API_KEY sunucu ortam\u0131nda tan\u0131ml\u0131 de\u011Fil. Eklenti yap\u0131land\u0131rmas\u0131n\u0131 veya AI Studio Gizli Anahtarlar\u0131n\u0131 (Settings > Secrets) kontrol edin." : "GEMINI_API_KEY is not configured on the server. Check add-on options or Settings > Secrets."
    };
  }
  if (code === 503 || statusText === "UNAVAILABLE" || /high demand|unavailable/i.test(rawMessage)) {
    return {
      httpStatus: 503,
      message: tr ? 'Gemini AI modelleri \u015Fu anda ge\xE7ici yo\u011Funluk ya\u015F\u0131yor (503). Otomatik yedek denemeler de yan\u0131t alamad\u0131; l\xFCtfen birka\xE7 saniye sonra "Tekrar Dene"ye bas\u0131n.' : "Gemini AI models are experiencing temporary high demand (503). Automatic retries did not receive a response; please retry in a few seconds."
    };
  }
  if (code === 429 || statusText === "RESOURCE_EXHAUSTED") {
    return {
      httpStatus: 429,
      message: tr ? "Gemini API istek kotas\u0131 s\u0131n\u0131r\u0131na ula\u015F\u0131ld\u0131 (429). K\u0131sa bir s\xFCre bekleyip tekrar deneyin veya Settings > Secrets \xFCzerinden API anahtar\u0131n\u0131z\u0131 kontrol edin." : "Gemini API quota limit reached (429). Wait briefly or check your API key in Settings > Secrets."
    };
  }
  if (code === 401 || code === 403 || statusText === "PERMISSION_DENIED" || statusText === "API_KEY_INVALID") {
    return {
      httpStatus: 403,
      message: tr ? "Gemini API anahtar\u0131 ge\xE7ersiz veya yetkisiz. Ayarlardan / Settings > Secrets b\xF6l\xFCm\xFCnden API anahtar\u0131n\u0131 do\u011Frulay\u0131n." : "Gemini API key is invalid or unauthorized. Please verify your key in Settings > Secrets."
    };
  }
  return {
    httpStatus: code && code >= 400 && code < 600 ? code : 422,
    message: rawMessage
  };
}
var DIAGNOSIS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    shortTitle: {
      type: Type.STRING,
      description: "Concise notification headline (max 70 chars)."
    },
    severityLabel: {
      type: Type.STRING,
      description: "Short severity tag in target language (e.g. KR\u0130T\u0130K, UYARI, B\u0130LG\u0130 or CRITICAL, WARNING, INFO)."
    },
    summary: {
      type: Type.STRING,
      description: "1-2 sentence alert notification body explaining what broke."
    },
    rootCause: {
      type: Type.STRING,
      description: "Clear technical root cause analysis."
    },
    impact: {
      type: Type.STRING,
      description: "Concrete operational impact on automations, devices, or host stability."
    },
    steps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "3 to 5 ordered, concrete resolution steps the admin should take."
    },
    fixCommandOrYaml: {
      type: Type.STRING,
      description: "Copyable Home Assistant YAML snippet, CLI command, or service call payload to resolve or mitigate the issue."
    },
    verificationCheck: {
      type: Type.STRING,
      description: "How to verify inside System Hub or Home Assistant that the fault is resolved."
    },
    autoFix: {
      type: Type.OBJECT,
      description: "Optional automated remediation action executable via Home Assistant Core or Supervisor API.",
      properties: {
        supported: {
          type: Type.BOOLEAN,
          description: "True only when an allowlisted HA Core service or Supervisor action can safely fix or mitigate this fault without physical intervention."
        },
        kind: {
          type: Type.STRING,
          description: "One of: ha_service, supervisor_action, none"
        },
        buttonLabel: {
          type: Type.STRING,
          description: "Concise action button text in target language (e.g. Otomasyonu Yeniden Y\xFCkle / Eklentiyi Ba\u015Flat / Varl\u0131\u011F\u0131 G\xFCncelle)."
        },
        actionSummary: {
          type: Type.STRING,
          description: "One short sentence describing what this automated action runs in Home Assistant."
        },
        domain: {
          type: Type.STRING,
          description: "Allowed HA domain: homeassistant, automation, script, scene, recorder, system_log, update, persistent_notification, or empty string."
        },
        service: {
          type: Type.STRING,
          description: "Allowed HA service inside domain: update_entity, reload_core_config, reload_all, reload_config_entry, check_config, reload, turn_on, trigger, purge, clear, install, dismiss, or empty string."
        },
        entityId: {
          type: Type.STRING,
          description: "Target Home Assistant entity_id if applicable, else empty string."
        },
        entryId: {
          type: Type.STRING,
          description: "Target config entry_id if applicable for reload_config_entry, else empty string."
        },
        addonSlug: {
          type: Type.STRING,
          description: "Supervisor add-on slug if kind is supervisor_action, else empty string."
        },
        supervisorAction: {
          type: Type.STRING,
          description: "One of: start_addon, restart_addon, refresh_updates, check_core, or empty string."
        },
        serviceDataJson: {
          type: Type.STRING,
          description: 'JSON string of safe optional flat parameters such as {"keep_days":7,"repack":false}, or "{}"'
        }
      },
      required: ["supported", "kind", "buttonLabel", "actionSummary"]
    }
  },
  required: ["shortTitle", "severityLabel", "summary", "rootCause", "impact", "steps", "fixCommandOrYaml", "verificationCheck", "autoFix"]
};
app.post("/api/ai/diagnose", async (req, res) => {
  const language = req.body?.language === "en" ? "en" : "tr";
  try {
    const { fault, systemContext } = req.body ?? {};
    if (!fault || typeof fault.title !== "string" || typeof fault.rawError !== "string") {
      res.status(400).json({ error: "Ge\xE7ersiz ar\u0131za verisi: title ve rawError zorunludur." });
      return;
    }
    const ai = getGeminiClient();
    const langLabel = language === "en" ? "English" : "Turkish (T\xFCrk\xE7e)";
    const prompt = [
      `You are a senior Home Assistant & System Hub reliability engineer.`,
      `Respond strictly in ${langLabel}.`,
      `Analyze the following fault reported by HA System Hub (juju35/ha-system-hub) and produce an actionable notification, step-by-step resolution guide, and structured autoFix descriptor.`,
      `Rules for autoFix:`,
      `- Only set autoFix.supported=true when an allowlisted HA service (homeassistant.update_entity, homeassistant.reload_config_entry, homeassistant.reload_core_config, homeassistant.reload_all, homeassistant.check_config, automation.reload, automation.turn_on, script.reload, scene.reload, recorder.purge, system_log.clear, update.install) or Supervisor action (start_addon, restart_addon, refresh_updates, check_core) can genuinely help.`,
      `- If physical action (battery replacement, hardware wiring, router reboot, editing YAML secrets) is required, set autoFix.supported=false, kind="none".`,
      ``,
      `Module: ${String(fault.module || "logs")}`,
      `Integration / Component: ${String(fault.integration || "homeassistant")}`,
      `Severity: ${String(fault.severity || "warning")}`,
      `Occurrences (24h): ${Number(fault.occurrences || 1)}`,
      `Fault Title: ${fault.title}`,
      `Raw Log / Error Output:
${fault.rawError}`,
      systemContext ? `
System Context: ${JSON.stringify(systemContext)}` : ""
    ].join("\n");
    const attempts = [
      { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW, delayBeforeMs: 0 },
      { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW, delayBeforeMs: 900 },
      { model: "gemini-3.1-flash-lite", thinkingLevel: ThinkingLevel.LOW, delayBeforeMs: 500 },
      { model: "gemini-3.1-flash-lite", delayBeforeMs: 900 }
    ];
    let rawText = "";
    let usedModel = "gemini-4-hydrogen";
    let lastError;
    for (const attempt of attempts) {
      if (attempt.delayBeforeMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, attempt.delayBeforeMs));
      }
      try {
        const response = await ai.models.generateContent({
          model: attempt.model,
          contents: prompt,
          config: {
            ...attempt.thinkingLevel ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } } : {},
            systemInstruction: "Provide accurate, practical Home Assistant troubleshooting guidance tailored to Supervisor, Core, Zigbee2MQTT, ZHA, ESPHome, MariaDB/SQLite Recorder, and System Hub modules. Never invent non-existent services.",
            responseMimeType: "application/json",
            responseSchema: DIAGNOSIS_RESPONSE_SCHEMA
          }
        });
        const candidateText = (response.text ?? "").trim();
        if (!candidateText) {
          throw new Error("Gemini bo\u015F yan\u0131t d\xF6nd\xFCrd\xFC.");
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
      throw lastError ?? new Error("Gemini yan\u0131t \xFCretmedi.");
    }
    const parsed = JSON.parse(rawText);
    res.json({
      diagnosis: {
        ...parsed,
        analyzedAt: (/* @__PURE__ */ new Date()).toISOString(),
        model: usedModel
      }
    });
  } catch (err) {
    const formatted = formatGeminiErrorForUser(err, language);
    res.status(formatted.httpStatus).json({ error: formatted.message });
  }
});
function buildHaEndpoint(baseUrl, subPath) {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  const cleanSub = subPath.trim().replace(/^\/+/, "");
  return `${cleanBase}/${cleanSub}`;
}
function getCoreTargets(explicitUrl, explicitToken) {
  const supervisorToken = process.env.SUPERVISOR_TOKEN?.trim() || "";
  const serverHaToken = process.env.HA_TOKEN?.trim() || "";
  const userUrl = typeof explicitUrl === "string" ? explicitUrl.trim() : "";
  const userToken = typeof explicitToken === "string" ? explicitToken.trim() : "";
  const targets = [];
  const seen = /* @__PURE__ */ new Set();
  const pushTarget = (url, token, label) => {
    const cleanUrl = url?.trim().replace(/\/+$/, "");
    if (!cleanUrl || !token) return;
    const key = `${cleanUrl}::${token}`;
    if (seen.has(key)) return;
    seen.add(key);
    targets.push({ url: cleanUrl, token, label });
  };
  if (supervisorToken) {
    const internalUrl = process.env.HA_INTERNAL_URL?.trim() || "http://supervisor/core";
    pushTarget(internalUrl, supervisorToken, "supervisor-internal");
    pushTarget("http://supervisor/core", supervisorToken, "supervisor-core");
    if (process.env.HA_URL?.trim() && serverHaToken) {
      pushTarget(process.env.HA_URL, serverHaToken, "addon-configured-ha");
    }
    if (userUrl && userToken && !userUrl.startsWith("http://supervisor")) {
      pushTarget(userUrl, userToken, "user-supplied");
    }
    return targets;
  }
  if (serverHaToken) {
    pushTarget(process.env.HA_INTERNAL_URL, serverHaToken, "env-internal");
    pushTarget(process.env.HA_URL, serverHaToken, "env-ha");
    if (userUrl && userToken) {
      pushTarget(userUrl, userToken, "user-supplied");
    }
    return targets;
  }
  if (userToken) {
    pushTarget(userUrl, userToken, "user-supplied");
    pushTarget(process.env.HA_INTERNAL_URL, userToken, "env-internal");
    pushTarget(process.env.HA_URL, userToken, "env-ha");
  }
  return targets;
}
function formatFetchError(err, targetUrl) {
  if (!(err instanceof Error)) return "Network error";
  if (err.name === "TimeoutError" || err.name === "AbortError") {
    return targetUrl ? `Zaman a\u015F\u0131m\u0131 (${targetUrl})` : "\u0130stek zaman a\u015F\u0131m\u0131na u\u011Frad\u0131";
  }
  const cause = err.cause;
  const code = cause?.code ? String(cause.code) : "";
  const host = cause?.hostname || (targetUrl ? (() => {
    try {
      return new URL(targetUrl).host;
    } catch {
      return targetUrl;
    }
  })() : "");
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    const isLocal = host.endsWith(".local") || host.includes(".local:");
    return isLocal ? `DNS \xE7\xF6z\xFCmlenemedi (${host}). Docker veya bulut \xF6nizlemesinde .local adresi \xE7al\u0131\u015Fmaz; yerel IP adresini kullan\u0131n veya eklentide URL alan\u0131n\u0131 bo\u015F b\u0131rak\u0131n.` : `DNS \xE7\xF6z\xFCmlenemedi (${host || code}).`;
  }
  if (code === "ECONNREFUSED") {
    return `Ba\u011Flant\u0131 reddedildi (${host || code}). Home Assistant portu ve adresi kontrol edin.`;
  }
  if (code === "EHOSTUNREACH" || code === "ENETUNREACH" || code === "ETIMEDOUT") {
    return `A\u011F hedefine ula\u015F\u0131lam\u0131yor (${host || code}).`;
  }
  if (code === "ERR_SSL_PACKET_LENGTH_TOO_LONG" || code === "ERR_SSL_WRONG_VERSION_NUMBER" || code === "EPROTO" || /packet length too long|wrong version number|ssl routines/i.test(`${code} ${cause?.message || ""} ${err.message}`)) {
    return `SSL/TLS uyu\u015Fmazl\u0131\u011F\u0131 (${host || code}): Girilen adres "https://" kullan\u0131yor ancak Home Assistant bu portta \u015Fifresiz HTTP sunuyor. Ayarlarda URL'yi "http://..." olarak d\xFCzeltin (eklenti i\xE7indeyseniz URL alan\u0131n\u0131 bo\u015F b\u0131rak\u0131n).`;
  }
  if (code === "DEPTH_ZERO_SELF_SIGNED_CERT" || code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" || code === "ERR_TLS_CERT_ALTNAME_INVALID" || code === "CERT_HAS_EXPIRED") {
    return `SSL/TLS sertifikas\u0131 do\u011Frulanamad\u0131 (${code}). Dahili HTTP adresini kullan\u0131n.`;
  }
  if (cause?.message && /redirect/i.test(cause.message)) {
    return `Sunucu y\xF6nlendirme d\xF6nd\xFCrd\xFC (${cause.message}). Do\u011Frudan nihai URL'yi girin.`;
  }
  if (code) {
    return `${err.message} (${code}${cause?.message ? `: ${cause.message}` : ""})`;
  }
  if (cause?.message) {
    return `${err.message} (${cause.message})`;
  }
  return err.message;
}
async function fetchCoreEndpoint(targets, subPath, init, timeoutMs = 7e3) {
  let lastStatus;
  const targetErrors = [];
  for (const target of targets) {
    try {
      validateSafeHaUrl(target.url);
      const url = buildHaEndpoint(target.url, subPath);
      const res = await fetch(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${target.token}`,
          "Content-Type": "application/json",
          ...init?.headers || {}
        },
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs)
      });
      lastStatus = res.status;
      if (res.ok) {
        const data = await res.json().catch(() => null);
        return { ok: true, data, url, targetLabel: target.label, status: res.status };
      }
      targetErrors.push(`${target.label}: HTTP ${res.status}`);
    } catch (err) {
      targetErrors.push(`${target.label}: ${formatFetchError(err, target.url)}`);
    }
  }
  return { ok: false, data: null, status: lastStatus, error: targetErrors.join(" | ") || "Ba\u011Flant\u0131 ba\u015Far\u0131s\u0131z" };
}
async function fetchCoreTextEndpoint(targets, subPath) {
  for (const target of targets) {
    try {
      validateSafeHaUrl(target.url);
      const url = buildHaEndpoint(target.url, subPath);
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${target.token}`, Accept: "text/plain" },
        redirect: "error",
        signal: AbortSignal.timeout(7e3)
      });
      if (response.ok) return await response.text();
    } catch {
    }
  }
  return null;
}
async function fetchSupervisorTextEndpoint(subPath) {
  const token = process.env.SUPERVISOR_TOKEN?.trim();
  if (!token) return null;
  try {
    const url = buildHaEndpoint("http://supervisor", subPath);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "text/plain" },
      redirect: "error",
      signal: AbortSignal.timeout(6e3)
    });
    if (response.ok) return await response.text();
  } catch {
  }
  return null;
}
function parseHomeAssistantLogText(raw) {
  return raw.split(/\r?\n/).filter(Boolean).slice(-1500).map((rawLine) => {
    const line = rawLine.replace(/\x1b\[[0-9;]*m/g, "").trim();
    const match = line.match(/^(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\s+(DEBUG|INFO|WARNING|WARN|ERROR|CRITICAL)\s+(?:\([^)]*\)\s+)?(?:\[([^\]]+)\]\s*)?(.*)$/i);
    if (!match) return { level: "INFO", domain: "homeassistant", message: line.slice(0, 2e3), timestamp: void 0 };
    const timestamp = Date.parse(match[1]);
    return {
      level: match[2].toUpperCase() === "WARN" ? "WARNING" : match[2].toUpperCase(),
      domain: match[3] || "homeassistant",
      message: (match[4] || line).slice(0, 2e3),
      timestamp: Number.isFinite(timestamp) ? Math.floor(timestamp / 1e3) : void 0
    };
  });
}
async function fetchSupervisorEndpoint(subPath, timeoutMs = 5e3) {
  const token = process.env.SUPERVISOR_TOKEN?.trim();
  if (!token) return { ok: false, data: null, error: "Missing SUPERVISOR_TOKEN" };
  const url = buildHaEndpoint("http://supervisor", subPath);
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (res.ok) {
      const body = await res.json().catch(() => null);
      return { ok: true, data: body?.data ?? body, status: res.status };
    }
    return { ok: false, data: null, status: res.status, error: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, data: null, error: formatFetchError(err, url) };
  }
}
var prevCoreNetSample = null;
app.post("/api/ha/notify", async (req, res) => {
  try {
    const { haUrl, haToken, notifyService, title, message, notificationId } = req.body ?? {};
    const targets = getCoreTargets(haUrl, haToken);
    const effectiveNotifyService = typeof notifyService === "string" && notifyService.trim() ? notifyService.trim() : process.env.HA_NOTIFY_SERVICE?.trim() || "";
    if (targets.length === 0 || !title || !message) {
      res.status(400).json({ error: "Home Assistant ba\u011Flant\u0131 bilgileri (URL ve Token) ile title ve message zorunludur." });
      return;
    }
    const payload = JSON.stringify({
      title: String(title),
      message: String(message),
      notification_id: String(notificationId || `system_hub_ai_${Date.now()}`)
    });
    const persistentRes = await fetchCoreEndpoint(
      targets,
      "api/services/persistent_notification/create",
      { method: "POST", body: payload }
    );
    if (!persistentRes.ok) {
      res.status(422).json({ error: `Home Assistant bildirim servisine ula\u015F\u0131lamad\u0131 (durum: ${persistentRes.status || persistentRes.error || "hata"}).` });
      return;
    }
    if (effectiveNotifyService && effectiveNotifyService.startsWith("notify.")) {
      const serviceName = effectiveNotifyService.slice("notify.".length).replace(/[^a-zA-Z0-9_]/g, "");
      if (serviceName) {
        await fetchCoreEndpoint(
          targets,
          `api/services/notify/${serviceName}`,
          { method: "POST", body: JSON.stringify({ title: String(title), message: String(message) }) }
        );
      }
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Home Assistant ba\u011Flant\u0131s\u0131 ba\u015Far\u0131s\u0131z." });
  }
});
app.post("/api/ha/fetch-logs", async (req, res) => {
  try {
    const { haUrl, haToken } = req.body ?? {};
    const targets = getCoreTargets(haUrl, haToken);
    const hasSupervisor = Boolean(process.env.SUPERVISOR_TOKEN?.trim());
    if (targets.length === 0 && !hasSupervisor) {
      res.status(400).json({ error: "Home Assistant ba\u011Flant\u0131 bilgileri bulunamad\u0131." });
      return;
    }
    const logRes = targets.length > 0 ? await fetchCoreEndpoint(targets, "api/error/all") : { ok: false, data: null };
    if (logRes.ok && Array.isArray(logRes.data)) {
      res.json({ logs: logRes.data });
      return;
    }
    const rawText = (hasSupervisor ? await fetchSupervisorTextEndpoint("core/logs") : null) || (targets.length > 0 ? await fetchCoreTextEndpoint(targets, "api/error_log") : null);
    if (rawText === null && !logRes.ok) {
      res.status(422).json({ error: `Home Assistant g\xFCnl\xFCkleri \xE7ekilemedi (${logRes.error || "eri\u015Fim hatas\u0131"}).` });
      return;
    }
    const parsed = rawText ? parseHomeAssistantLogText(rawText).filter((entry) => {
      const lvl = String(entry.level || "").toUpperCase();
      return lvl === "ERROR" || lvl === "CRITICAL" || lvl === "WARNING";
    }) : [];
    res.json({ logs: parsed });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Home Assistant g\xFCnl\xFCkleri \xE7ekilemedi." });
  }
});
async function fetchMariaDbTelemetry() {
  const host = process.env.MARIADB_HOST?.trim() || "core-mariadb";
  const port = Number(process.env.MARIADB_PORT || 3306);
  const database = process.env.MARIADB_DATABASE?.trim() || "homeassistant";
  const user = process.env.MARIADB_USERNAME?.trim() || "homeassistant";
  const password = process.env.MARIADB_PASSWORD || "";
  if (!password) {
    return { connected: false, engine: "MariaDB", error: "MariaDB parolas\u0131 eklenti yap\u0131land\u0131rmas\u0131nda girilmemi\u015F." };
  }
  if (!/^[a-zA-Z0-9_.-]{1,128}$/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535 || !/^[a-zA-Z0-9_$-]{1,64}$/.test(database) || !/^[a-zA-Z0-9_$-]{1,64}$/.test(user)) {
    return { connected: false, engine: "MariaDB", error: "MariaDB ba\u011Flant\u0131 ayarlar\u0131 ge\xE7ersiz." };
  }
  let connection;
  try {
    const mysqlMod = await import("mysql2/promise");
    const mysql = mysqlMod.default ?? mysqlMod;
    connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      database,
      connectTimeout: 5e3,
      enableKeepAlive: true
    });
    const [sizeRows] = await connection.query(
      "SELECT COALESCE(SUM(data_length + index_length), 0) AS size_bytes FROM information_schema.tables WHERE table_schema = DATABASE()"
    );
    const sizeMb = Math.round(Number(sizeRows?.[0]?.size_bytes || 0) / (1024 * 1024));
    let statesPerDay = 0;
    let topWriters = [];
    try {
      const [writerRows] = await connection.query(
        "SELECT sm.entity_id, COUNT(*) AS events24h FROM states s INNER JOIN states_meta sm ON sm.metadata_id = s.metadata_id WHERE s.last_updated_ts >= UNIX_TIMESTAMP(NOW() - INTERVAL 1 DAY) GROUP BY sm.entity_id ORDER BY events24h DESC LIMIT 10"
      );
      const [dailyRows] = await connection.query(
        "SELECT COUNT(*) AS total FROM states WHERE last_updated_ts >= UNIX_TIMESTAMP(NOW() - INTERVAL 1 DAY)"
      );
      topWriters = writerRows.map((row) => ({
        entityId: String(row.entity_id),
        events24h: Number(row.events24h || 0)
      }));
      statesPerDay = Number(dailyRows?.[0]?.total || 0);
    } catch {
    }
    return { connected: true, engine: "MariaDB", sizeMb, statesPerDay, topWriters };
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    const safeMessage = code === "ECONNREFUSED" ? "MariaDB ba\u011Flant\u0131s\u0131 reddedildi. Eklenti a\u011F\u0131n\u0131, host ve portu kontrol edin." : code === "ER_ACCESS_DENIED_ERROR" ? "MariaDB kullan\u0131c\u0131 ad\u0131 veya parolas\u0131 kabul edilmedi." : code === "ER_BAD_DB_ERROR" ? "Belirtilen MariaDB veritaban\u0131 bulunamad\u0131." : "MariaDB ba\u011Flant\u0131s\u0131 kurulamad\u0131. Host, port ve kullan\u0131c\u0131 izinlerini kontrol edin.";
    return { connected: false, engine: "MariaDB", error: safeMessage };
  } finally {
    await connection?.end().catch(() => void 0);
  }
}
var handleLiveTelemetry = async (req, res) => {
  try {
    const { haUrl, haToken } = req.body ?? {};
    const targets = getCoreTargets(haUrl, haToken);
    const hasSupervisor = Boolean(process.env.SUPERVISOR_TOKEN?.trim());
    if (targets.length === 0 && !hasSupervisor) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: "Home Assistant ba\u011Flant\u0131 bilgileri bulunamad\u0131. Ayarlar b\xF6l\xFCm\xFCnden HA URL ve Jeton giriniz.",
        diagnostics: {
          mode: "standalone",
          hasSupervisorToken: false,
          hasServerHaToken: Boolean(process.env.HA_TOKEN?.trim()),
          coreTargetsCount: 0
        }
      });
      return;
    }
    const emptyCore = { ok: false, data: null };
    const emptySup = { ok: false, data: null };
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
      backupsPrimaryRes
    ] = await Promise.all([
      targets.length > 0 ? fetchCoreEndpoint(targets, "api/config") : Promise.resolve(emptyCore),
      targets.length > 0 ? fetchCoreEndpoint(targets, "api/states") : Promise.resolve(emptyCore),
      targets.length > 0 ? fetchCoreEndpoint(targets, "api/error/all") : Promise.resolve(emptyCore),
      hasSupervisor ? fetchSupervisorTextEndpoint("core/logs") : Promise.resolve(null),
      hasSupervisor ? fetchSupervisorEndpoint("host/info") : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint("core/stats") : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint("supervisor/stats") : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint("core/info") : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint("os/info") : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint("addons") : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint("resolution/info") : Promise.resolve(emptySup),
      hasSupervisor ? fetchSupervisorEndpoint("backups") : Promise.resolve(emptySup)
    ]);
    const backupsRes = backupsPrimaryRes.ok || !hasSupervisor ? backupsPrimaryRes : await fetchSupervisorEndpoint("backups/info");
    let enrichedAddonsData = addonsRes.data;
    const rawAddonList = Array.isArray(addonsRes.data?.addons) ? addonsRes.data.addons : null;
    if (hasSupervisor && rawAddonList && rawAddonList.length > 0) {
      const startedSlugs = rawAddonList.filter((a) => String(a?.state || "").toLowerCase() === "started" && typeof a?.slug === "string").slice(0, 25).map((a) => String(a.slug));
      const statsEntries = await Promise.all(
        startedSlugs.map(async (slug) => {
          const st = await fetchSupervisorEndpoint(`addons/${encodeURIComponent(slug)}/stats`, 2500);
          return [slug, st.ok ? st.data : null];
        })
      );
      const statsBySlug = new Map(statsEntries);
      enrichedAddonsData = {
        ...addonsRes.data || {},
        addons: rawAddonList.map((addon) => {
          const st = statsBySlug.get(String(addon?.slug || ""));
          return st ? { ...addon, ...st } : addon;
        })
      };
    }
    let coreStatsEnriched = coreStatsRes.data ? { ...coreStatsRes.data } : null;
    if (coreStatsEnriched && typeof coreStatsEnriched.network_rx === "number" && typeof coreStatsEnriched.network_tx === "number") {
      const now = Date.now();
      const rx = Number(coreStatsEnriched.network_rx);
      const tx = Number(coreStatsEnriched.network_tx);
      if (prevCoreNetSample && now > prevCoreNetSample.at && now - prevCoreNetSample.at < 3e5 && rx >= prevCoreNetSample.rx && tx >= prevCoreNetSample.tx) {
        const elapsedSec = Math.max(1, (now - prevCoreNetSample.at) / 1e3);
        coreStatsEnriched.network_rx_kbps = Number(((rx - prevCoreNetSample.rx) / 1024 / elapsedSec).toFixed(1));
        coreStatsEnriched.network_tx_kbps = Number(((tx - prevCoreNetSample.tx) / 1024 / elapsedSec).toFixed(1));
      }
      prevCoreNetSample = { rx, tx, at: now };
    }
    let rawCoreLogText = coreLogText;
    if (!Array.isArray(logsRes.data) && (!rawCoreLogText || !rawCoreLogText.trim()) && targets.length > 0) {
      rawCoreLogText = await fetchCoreTextEndpoint(targets, "api/error_log");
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
      source: hasSupervisorData ? "supervisor" : "direct_ha",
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
        backups: backupsRes.data || null
      },
      logs,
      logsSourceAvailable,
      statesSourceAvailable: statesRes.ok,
      database: databaseTelemetry,
      diagnostics: {
        mode: hasSupervisor ? "supervisor_addon" : "standalone",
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
        mariadbError: databaseTelemetry.error
      }
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      connected: false,
      error: err instanceof Error ? err.message : "Home Assistant canl\u0131 verileri \xE7ekilemedi."
    });
  }
};
app.post("/api/ha/live-telemetry", handleLiveTelemetry);
app.get("/api/ha/live-telemetry", handleLiveTelemetry);
app.post("/api/ha/update/install", async (req, res) => {
  try {
    const entityId = typeof req.body?.entityId === "string" ? req.body.entityId.trim() : "";
    if (!/^update\.[a-zA-Z0-9_]+$/.test(entityId)) {
      res.status(400).json({ ok: false, error: "Ge\xE7ersiz Home Assistant update entity_id." });
      return;
    }
    const targets = getCoreTargets(req.body?.haUrl, req.body?.haToken);
    if (targets.length === 0) {
      res.status(400).json({ ok: false, error: "Home Assistant ba\u011Flant\u0131s\u0131 bulunamad\u0131. Ayarlar b\xF6l\xFCm\xFCnden URL ve Token girin." });
      return;
    }
    const targetErrors = [];
    for (const target of targets) {
      try {
        validateSafeHaUrl(target.url);
        const url = buildHaEndpoint(target.url, "api/services/update/install");
        const updateRes = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${target.token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ entity_id: entityId }),
          redirect: "error",
          signal: AbortSignal.timeout(15e3)
        });
        if (updateRes.ok) {
          res.json({
            ok: true,
            accepted: true,
            entityId,
            message: "G\xFCncelleme iste\u011Fi Home Assistant taraf\u0131ndan kabul edildi."
          });
          return;
        }
        targetErrors.push(`${target.label}: HTTP ${updateRes.status}`);
      } catch (err) {
        if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
          try {
            const probeUrl = buildHaEndpoint(target.url, `api/states/${encodeURIComponent(entityId)}`);
            const probeRes = await fetch(probeUrl, {
              headers: {
                Authorization: `Bearer ${target.token}`,
                "Content-Type": "application/json"
              },
              redirect: "error",
              signal: AbortSignal.timeout(4e3)
            });
            if (probeRes.ok) {
              const stateObj = await probeRes.json().catch(() => null);
              res.json({
                ok: true,
                accepted: true,
                inProgress: Boolean(stateObj?.attributes?.in_progress) || stateObj?.state === "off",
                entityId,
                message: "G\xFCncelleme komutu Home Assistant'a iletildi; kurulum arka planda devam ediyor."
              });
              return;
            }
          } catch {
          }
        }
        targetErrors.push(`${target.label}: ${formatFetchError(err, target.url)}`);
      }
    }
    res.status(502).json({
      ok: false,
      error: `Home Assistant g\xFCncelleme servisi \xE7a\u011Fr\u0131lamad\u0131 (${targetErrors.join(" | ") || "ba\u011Flant\u0131 hatas\u0131"}).`
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: formatFetchError(err) });
  }
});
var ALLOWED_HA_SERVICES = {
  homeassistant: /* @__PURE__ */ new Set(["update_entity", "reload_core_config", "reload_all", "reload_config_entry", "check_config"]),
  automation: /* @__PURE__ */ new Set(["reload", "turn_on", "trigger"]),
  script: /* @__PURE__ */ new Set(["reload", "turn_on"]),
  scene: /* @__PURE__ */ new Set(["reload"]),
  recorder: /* @__PURE__ */ new Set(["purge"]),
  system_log: /* @__PURE__ */ new Set(["clear"]),
  update: /* @__PURE__ */ new Set(["install"]),
  persistent_notification: /* @__PURE__ */ new Set(["dismiss"])
};
app.post("/api/ai/auto-fix", async (req, res) => {
  const language = req.body?.language === "en" ? "en" : "tr";
  const tr = language !== "en";
  try {
    const { autoFix, haUrl, haToken } = req.body ?? {};
    if (!autoFix || autoFix.supported !== true || autoFix.kind === "none") {
      res.status(400).json({
        ok: false,
        applied: false,
        error: tr ? "Bu sorun fiziksel veya manuel m\xFCdahale gerektiriyor; otomatik uzak i\u015Flem desteklenmiyor." : "This issue requires manual or physical intervention and cannot be auto-applied remotely."
      });
      return;
    }
    if (autoFix.kind === "supervisor_action") {
      const supToken = process.env.SUPERVISOR_TOKEN?.trim();
      if (!supToken) {
        res.status(400).json({
          ok: false,
          applied: false,
          error: tr ? "Supervisor i\u015Flemi yaln\u0131zca Home Assistant eklentisi i\xE7inde (SUPERVISOR_TOKEN ile) \xE7al\u0131\u015Ft\u0131r\u0131labilir." : "Supervisor actions require running inside the Home Assistant add-on with SUPERVISOR_TOKEN."
        });
        return;
      }
      const action = String(autoFix.supervisorAction || "").trim();
      const slug = String(autoFix.addonSlug || "").trim();
      let subPath = "";
      if ((action === "start_addon" || action === "restart_addon") && /^[a-zA-Z0-9_-]{1,64}$/.test(slug)) {
        subPath = action === "start_addon" ? `addons/${encodeURIComponent(slug)}/start` : `addons/${encodeURIComponent(slug)}/restart`;
      } else if (action === "refresh_updates") {
        subPath = "refresh_updates";
      } else if (action === "check_core") {
        subPath = "core/check";
      } else {
        res.status(400).json({
          ok: false,
          applied: false,
          error: tr ? "Desteklenmeyen Supervisor otomatik \xE7\xF6z\xFCm i\u015Flemi." : "Unsupported Supervisor auto-fix action."
        });
        return;
      }
      const url = buildHaEndpoint("http://supervisor", subPath);
      const supRes = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${supToken}`,
          "Content-Type": "application/json"
        },
        redirect: "error",
        signal: AbortSignal.timeout(25e3)
      });
      if (!supRes.ok) {
        const errBody = await supRes.text().catch(() => "");
        res.status(502).json({
          ok: false,
          applied: false,
          error: tr ? `Supervisor i\u015Flemi ba\u015Far\u0131s\u0131z oldu (HTTP ${supRes.status}${errBody ? `: ${errBody.slice(0, 140)}` : ""}).` : `Supervisor action failed (HTTP ${supRes.status}).`
        });
        return;
      }
      res.json({
        ok: true,
        applied: true,
        executedAt: (/* @__PURE__ */ new Date()).toISOString(),
        actionLabel: String(autoFix.buttonLabel || action),
        detail: tr ? `Supervisor i\u015Flemi \xE7al\u0131\u015Ft\u0131r\u0131ld\u0131: ${subPath}` : `Executed Supervisor action: ${subPath}`
      });
      return;
    }
    if (autoFix.kind !== "ha_service") {
      res.status(400).json({
        ok: false,
        applied: false,
        error: tr ? "Ge\xE7ersiz otomatik \xE7\xF6z\xFCm t\xFCr\xFC." : "Invalid auto-fix action kind."
      });
      return;
    }
    const domain = String(autoFix.domain || "").trim().toLowerCase();
    const service = String(autoFix.service || "").trim().toLowerCase();
    if (!ALLOWED_HA_SERVICES[domain]?.has(service)) {
      res.status(400).json({
        ok: false,
        applied: false,
        error: tr ? `G\xFCvenlik politikas\u0131 gere\u011Fi "${domain}.${service}" servisi otomatik \xE7al\u0131\u015Ft\u0131rma listesinde de\u011Fil.` : `Service "${domain}.${service}" is not in the safe auto-fix allowlist.`
      });
      return;
    }
    const targets = getCoreTargets(haUrl, haToken);
    if (targets.length === 0) {
      res.status(400).json({
        ok: false,
        applied: false,
        error: tr ? "Home Assistant ba\u011Flant\u0131s\u0131 bulunamad\u0131. Ayarlar b\xF6l\xFCm\xFCnden URL ve Token girin." : "Home Assistant connection unavailable. Configure URL and Token in Settings."
      });
      return;
    }
    const payload = {};
    const entityId = typeof autoFix.entityId === "string" ? autoFix.entityId.trim() : "";
    const entryId = typeof autoFix.entryId === "string" ? autoFix.entryId.trim() : "";
    if (entityId && /^[a-z_]+\.[a-zA-Z0-9_]+$/.test(entityId)) {
      payload.entity_id = entityId;
    }
    if (entryId && domain === "homeassistant" && service === "reload_config_entry" && /^[a-zA-Z0-9_-]{4,64}$/.test(entryId)) {
      payload.entry_id = entryId;
    }
    if (domain === "recorder" && service === "purge") {
      let keepDays = 7;
      let repack = false;
      if (typeof autoFix.serviceDataJson === "string" && autoFix.serviceDataJson.trim()) {
        try {
          const parsedData = JSON.parse(autoFix.serviceDataJson);
          if (typeof parsedData.keep_days === "number" && Number.isFinite(parsedData.keep_days)) {
            keepDays = Math.max(1, Math.min(365, Math.round(parsedData.keep_days)));
          }
          if (typeof parsedData.repack === "boolean") {
            repack = parsedData.repack;
          }
        } catch {
        }
      }
      payload.keep_days = keepDays;
      payload.repack = repack;
    }
    if (domain === "update" && service === "install" && (!payload.entity_id || !/^update\.[a-zA-Z0-9_]+$/.test(String(payload.entity_id)))) {
      res.status(400).json({
        ok: false,
        applied: false,
        error: tr ? "update.install i\xE7in ge\xE7erli bir update.* entity_id gerekir." : "Valid update.* entity_id required for update.install."
      });
      return;
    }
    const targetErrors = [];
    for (const target of targets) {
      try {
        validateSafeHaUrl(target.url);
        const url = buildHaEndpoint(target.url, `api/services/${domain}/${service}`);
        const svcRes = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${target.token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload),
          redirect: "error",
          signal: AbortSignal.timeout(15e3)
        });
        if (svcRes.ok) {
          res.json({
            ok: true,
            applied: true,
            executedAt: (/* @__PURE__ */ new Date()).toISOString(),
            actionLabel: String(autoFix.buttonLabel || `${domain}.${service}`),
            detail: tr ? `Home Assistant servisi ba\u015Far\u0131yla \xE7al\u0131\u015Ft\u0131r\u0131ld\u0131: ${domain}.${service}${payload.entity_id ? ` (${String(payload.entity_id)})` : ""}` : `Executed Home Assistant service: ${domain}.${service}${payload.entity_id ? ` (${String(payload.entity_id)})` : ""}`
          });
          return;
        }
        targetErrors.push(`${target.label}: HTTP ${svcRes.status}`);
      } catch (err) {
        if (domain === "update" && service === "install" && payload.entity_id && err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
          try {
            const probeUrl = buildHaEndpoint(target.url, `api/states/${encodeURIComponent(String(payload.entity_id))}`);
            const probeRes = await fetch(probeUrl, {
              headers: { Authorization: `Bearer ${target.token}`, "Content-Type": "application/json" },
              redirect: "error",
              signal: AbortSignal.timeout(4e3)
            });
            if (probeRes.ok) {
              res.json({
                ok: true,
                applied: true,
                executedAt: (/* @__PURE__ */ new Date()).toISOString(),
                actionLabel: String(autoFix.buttonLabel || `${domain}.${service}`),
                detail: tr ? `G\xFCncelleme ba\u015Flat\u0131ld\u0131 ve arka planda devam ediyor: ${String(payload.entity_id)}` : `Update initiated and running in background: ${String(payload.entity_id)}`
              });
              return;
            }
          } catch {
          }
        }
        targetErrors.push(`${target.label}: ${formatFetchError(err, target.url)}`);
      }
    }
    res.status(502).json({
      ok: false,
      applied: false,
      error: tr ? `Home Assistant otomatik \xE7\xF6z\xFCm servisi (${domain}.${service}) \xE7a\u011Fr\u0131lamad\u0131 (${targetErrors.join(" | ") || "ba\u011Flant\u0131 hatas\u0131"}).` : `Failed to execute ${domain}.${service} (${targetErrors.join(" | ") || "connection error"}).`
    });
  } catch (err) {
    res.status(500).json({ ok: false, applied: false, error: formatFetchError(err) });
  }
});
app.get("/api/runtime-info", (req, res) => {
  const isHaAddon = Boolean(
    process.env.SUPERVISOR_TOKEN || String(process.env.PORT) === "8099" || req.headers["x-ingress-path"] || process.env.HA_INTERNAL_URL
  );
  res.json({
    isHaAddon,
    hasServerToken: Boolean(process.env.GITHUB_TOKEN?.trim()),
    defaultLanguage: process.env.HUB_LANGUAGE === "en" ? "en" : "tr",
    defaultAutoDiagnose: process.env.HUB_AUTO_DIAGNOSE !== "false",
    defaultNotifyService: process.env.HA_NOTIFY_SERVICE?.trim() || "notify.mobile_app",
    version: "1.1.0"
  });
});
app.post("/api/git/token", (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  if (!token) {
    res.status(400).json({ error: "Ge\xE7ersiz token format\u0131." });
    return;
  }
  process.env.GITHUB_TOKEN = token;
  try {
    const envPath = path.join(__dirname, ".env");
    let envContent = "";
    if (fs.existsSync(envPath)) {
      envContent = fs.readFileSync(envPath, "utf8");
      if (envContent.includes("GITHUB_TOKEN=")) {
        envContent = envContent.replace(/GITHUB_TOKEN=.*(\r?\n|$)/, `GITHUB_TOKEN="${token}"$1`);
      } else {
        envContent += `
GITHUB_TOKEN="${token}"
`;
      }
    } else {
      envContent = `GITHUB_TOKEN="${token}"
`;
    }
    fs.writeFileSync(envPath, envContent, "utf8");
    res.json({ ok: true, saved: true, hasServerToken: true });
  } catch {
    res.json({ ok: true, saved: false, hasServerToken: true });
  }
});
app.get("/api/git/status", async (_req, res) => {
  try {
    await ensureGitRepoInitialized("main");
    try {
      await runGit(["remote", "get-url", "origin"]);
    } catch {
      await runGit(["remote", "add", "origin", "https://github.com/uyz61/Ha-Security-Ai.git"]).catch(() => void 0);
    }
    const [statusOut, branchOut] = await Promise.all([
      runGit(["status", "--porcelain=v1"]),
      runGit(["branch", "--show-current"]).catch(() => ({ stdout: "main", stderr: "" }))
    ]);
    let rawRemote = "";
    try {
      const rem = await runGit(["remote", "get-url", "origin"]);
      rawRemote = rem.stdout.trim();
    } catch {
      rawRemote = "";
    }
    const { remoteUrl, webUrl } = stripRemoteCredentials(rawRemote);
    let ahead = 0;
    try {
      const aheadOut = await runGit(["rev-list", "--count", "@{u}..HEAD"]);
      ahead = Number.parseInt(aheadOut.stdout.trim(), 10) || 0;
    } catch {
      ahead = 0;
    }
    const lastCommit = await readLastCommit();
    const changedFiles = parseGitStatusPorcelain(statusOut.stdout);
    res.json({
      isRepo: true,
      branch: branchOut.stdout.trim() || "main",
      remoteUrl,
      webUrl,
      hasServerToken: Boolean(process.env.GITHUB_TOKEN?.trim()),
      ahead,
      lastCommit,
      changedFiles
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? sanitizeGitOutput(err.message) : "Git durumu okunamad\u0131."
    });
  }
});
app.get("/api/git/archive", async (_req, res) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ha-hub-archive-"));
  const tmpIndex = path.join(tmpDir, "index");
  const outZip = path.join(tmpDir, "ha-system-hub-ai-github.zip");
  try {
    await ensureGitRepoInitialized("main");
    await ensureAddonBundleBuilt();
    await runGit(["read-tree", "HEAD"], { GIT_INDEX_FILE: tmpIndex }).catch(() => void 0);
    await runGit(["add", "-A"], { GIT_INDEX_FILE: tmpIndex });
    await runGit(["add", "-f", "ha_system_hub/app/dist", "ha_system_hub/app/server.mjs"], { GIT_INDEX_FILE: tmpIndex }).catch(() => void 0);
    const { stdout: treeOut } = await runGit(["write-tree"], { GIT_INDEX_FILE: tmpIndex });
    const treeHash = treeOut.trim();
    if (!/^[a-f0-9]{40}$/i.test(treeHash)) {
      throw new Error("Ar\u015Fiv a\u011Fac\u0131 olu\u015Fturulamad\u0131.");
    }
    await runGit(["archive", "--format=zip", `--output=${outZip}`, treeHash]);
    const buffer = fs.readFileSync(outZip);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="ha-system-hub-ai-github.zip"');
    res.setHeader("Content-Length", String(buffer.length));
    res.send(buffer);
  } catch (err) {
    const msg = err instanceof Error ? sanitizeGitOutput(err.message) : "GitHub ZIP ar\u015Fivi olu\u015Fturulamad\u0131.";
    res.status(422).json({ error: msg });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
app.post("/api/git/remote", async (req, res) => {
  try {
    const { repoUrl } = req.body ?? {};
    const validated = validateGithubRepoUrl(typeof repoUrl === "string" ? repoUrl : "");
    await ensureGitRepoInitialized("main");
    try {
      await runGit(["remote", "get-url", "origin"]);
      await runGit(["remote", "set-url", "origin", validated.cloneUrl]);
    } catch {
      await runGit(["remote", "add", "origin", validated.cloneUrl]);
    }
    res.json({
      ok: true,
      remoteUrl: validated.cloneUrl,
      webUrl: validated.webUrl
    });
  } catch (err) {
    const msg = err instanceof Error ? sanitizeGitOutput(err.message) : "Uzak depo ayarlanamad\u0131.";
    res.status(400).json({ error: msg });
  }
});
app.post("/api/git/push", async (req, res) => {
  const rawToken = typeof req.body?.githubToken === "string" && req.body.githubToken.trim() ? req.body.githubToken.trim() : process.env.GITHUB_TOKEN?.trim() || "";
  let askpassDir = null;
  try {
    const { repoUrl, branch, commitMessage, authorName, authorEmail, forcePush } = req.body ?? {};
    const targetBranch = validateGitBranch(typeof branch === "string" ? branch : "main");
    await ensureGitRepoInitialized(targetBranch);
    let targetUrlInput = typeof repoUrl === "string" ? repoUrl.trim() : "";
    if (!targetUrlInput) {
      try {
        const currentRemote = await runGit(["remote", "get-url", "origin"]);
        targetUrlInput = currentRemote.stdout.trim();
      } catch {
        targetUrlInput = "";
      }
    }
    const validatedRepo = validateGithubRepoUrl(targetUrlInput);
    if (!rawToken) {
      res.status(400).json({
        error: "GitHub Personal Access Token gereklidir (veya sunucuda GITHUB_TOKEN ortam de\u011Fi\u015Fkenini tan\u0131mlay\u0131n)."
      });
      return;
    }
    try {
      await runGit(["remote", "get-url", "origin"]);
      await runGit(["remote", "set-url", "origin", validatedRepo.cloneUrl]);
    } catch {
      await runGit(["remote", "add", "origin", validatedRepo.cloneUrl]);
    }
    const cleanName = typeof authorName === "string" ? authorName.trim().slice(0, 80) : "";
    const cleanEmail = typeof authorEmail === "string" ? authorEmail.trim().slice(0, 120) : "";
    if (cleanName) {
      await runGit(["config", "user.name", cleanName]);
    }
    if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      await runGit(["config", "user.email", cleanEmail]);
    }
    await ensureAddonBundleBuilt();
    askpassDir = fs.mkdtempSync(path.join(os.tmpdir(), "ha-hub-askpass-"));
    const askpassPath = path.join(askpassDir, "askpass.sh");
    fs.writeFileSync(
      askpassPath,
      `#!/bin/sh
case "$1" in
  *Username*|*username*) printf '%s\\n' 'x-access-token' ;;
  *) printf '%s\\n' "$GIT_ASKPASS_TOKEN" ;;
esac
`,
      { mode: 448 }
    );
    let hasHead = false;
    try {
      await runGit(["rev-parse", "--verify", "HEAD"]);
      hasHead = true;
    } catch {
      hasHead = false;
    }
    if (!hasHead && !forcePush) {
      try {
        await runGit(["fetch", "origin", targetBranch], {
          GIT_ASKPASS: askpassPath,
          GIT_ASKPASS_TOKEN: rawToken
        });
        await runGit(["reset", "--mixed", "FETCH_HEAD"]);
        hasHead = true;
      } catch (fetchErr) {
        const fetchMsg = fetchErr instanceof Error && "stderr" in fetchErr && typeof fetchErr.stderr === "string" ? `${fetchErr.message}
${fetchErr.stderr}` : fetchErr instanceof Error ? fetchErr.message : "";
        if (!/couldn't find remote ref/i.test(fetchMsg)) {
          throw fetchErr;
        }
      }
    }
    await runGit(["add", "-A"]);
    await runGit(["add", "-f", "ha_system_hub/app/dist", "ha_system_hub/app/server.mjs"]).catch(() => void 0);
    const pendingStatus = await runGit(["status", "--porcelain=v1"]);
    const hasChangesToCommit = pendingStatus.stdout.trim().length > 0;
    let committed = false;
    if (hasChangesToCommit || !hasHead) {
      const cleanMessage = typeof commitMessage === "string" && commitMessage.trim() ? commitMessage.trim().slice(0, 200) : `chore: update HA System Hub (${(/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace("T", " ")})`;
      await runGit(["commit", "--allow-empty", "-m", cleanMessage]);
      committed = true;
    }
    const pushArgs = ["push", "-u", ...forcePush ? ["--force"] : [], "origin", `HEAD:${targetBranch}`];
    await runGit(pushArgs, {
      GIT_ASKPASS: askpassPath,
      GIT_ASKPASS_TOKEN: rawToken
    });
    const [lastCommit, postStatus] = await Promise.all([
      readLastCommit(),
      runGit(["status", "--porcelain=v1"])
    ]);
    res.json({
      ok: true,
      committed,
      pushed: true,
      branch: targetBranch,
      remoteUrl: validatedRepo.cloneUrl,
      webUrl: validatedRepo.webUrl,
      lastCommit,
      changedFiles: parseGitStatusPorcelain(postStatus.stdout)
    });
  } catch (err) {
    const rawMsg = err instanceof Error && "stderr" in err && typeof err.stderr === "string" ? `${err.message}
${err.stderr}` : err instanceof Error ? err.message : "GitHub y\xFCkleme i\u015Flemi ba\u015Far\u0131s\u0131z oldu.";
    let safeMsg = sanitizeGitOutput(rawMsg, rawToken);
    if (/Authentication failed|Invalid username or token|403/i.test(safeMsg)) {
      safeMsg += " (Token ge\xE7ersiz veya repo / Contents: Read and write yetkisi eksik olabilir.)";
    } else if (/Repository not found/i.test(safeMsg)) {
      safeMsg += " (GitHub deposu bulunamad\u0131 veya token bu depoya eri\u015Femiyor.)";
    } else if (/fetch first|non-fast-forward|rejected/i.test(safeMsg)) {
      safeMsg += ' (Uzak depoda ba\u015Flang\u0131\xE7 dosyalar\u0131/commitler var; "Force Push" se\xE7ene\u011Fini i\u015Faretleyip tekrar deneyebilirsiniz.)';
    }
    const isValidation = safeMsg.includes("GitHub") && (safeMsg.includes("URL") || safeMsg.includes("gereklidir") || safeMsg.includes("Ge\xE7ersiz"));
    res.status(isValidation ? 400 : 422).json({ error: safeMsg || "GitHub push ba\u015Far\u0131s\u0131z oldu." });
  } finally {
    if (askpassDir) {
      fs.rmSync(askpassDir, { recursive: true, force: true });
    }
  }
});
async function startServer() {
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint bulunamad\u0131." });
  });
  app.use("/api", (err, _req, res, _next) => {
    const status = err && typeof err === "object" && "status" in err && typeof err.status === "number" ? err.status : 500;
    const message = err instanceof Error ? err.message : "Sunucu taraf\u0131nda beklenmeyen hata olu\u015Ftu.";
    res.status(status).json({ error: message });
  });
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`HA System Hub AI server listening on http://localhost:${PORT}`);
  });
}
startServer();
