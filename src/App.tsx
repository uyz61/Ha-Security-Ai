import {
  Bell,
  HeartPulse,
  Moon,
  RefreshCw,
  Settings,
  ShieldAlert,
  Sun,
  UploadCloud,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FaultsAndAlertsView } from './components/FaultsAndAlertsView';
import { GitHubPushDrawer } from './components/GitHubPushDrawer';
import { PanelHeaderScene } from './components/HubIllustrations';
import { ModulesView } from './components/ModulesView';
import { NotificationDrawer } from './components/NotificationDrawer';
import { SettingsView, type HubSettings } from './components/SettingsView';
import { StatusOverview } from './components/StatusOverview';
import { GROUP_LABELS, UI_COPY } from './lib/i18n';
import type { GitStatusPayload } from './lib/gitHelpers';
import { mapHaTelemetryToSnapshot, type LiveHaDataPayload, type LiveHaDiagnostics } from './lib/haTelemetryMapper';
import { fetchApiJson } from './lib/safeFetch';
import { createEmptySnapshot, INITIAL_FAULTS, INITIAL_NOTIFICATIONS } from './lib/seedData';
import {
  buildNotificationFromFault,
  computeHealthScore,
  evaluateModuleStatuses,
  MODULE_GROUP_MAP,
  type FaultRecord,
  type FaultSeverity,
  type GeminiDiagnosis,
  type GroupId,
  type Language,
  type ModuleId,
  type NotificationItem,
  type SystemHubSnapshot,
  type Tone,
} from './lib/systemHubEngine';

type NavTab = 'status' | GroupId | 'alerts' | 'settings';

const STORAGE_KEYS = {
  faults: 'ha_system_hub_faults_v1',
  notifications: 'ha_system_hub_notifications_v1',
  settings: 'ha_system_hub_settings_v1',
  lang: 'ha_system_hub_lang_v1',
  theme: 'ha_system_hub_theme_v1',
};

const DEFAULT_SETTINGS: HubSettings = {
  autoDiagnoseOnFault: true,
  browserNotifications: false,
  haUrl: '',
  haToken: '',
  haNotifyService: 'notify.mobile_app',
};

const GROUP_ORDER: GroupId[] = ['system', 'security', 'reliability', 'maintenance', 'devices'];

function toneToDot(tone: Tone): string {
  if (tone === 'bad') return 'bg-[#e5484d]';
  if (tone === 'warn') return 'bg-[#f5a623]';
  if (tone === 'info') return 'bg-[#2f80ed]';
  return 'bg-[#43a047]';
}

function toneToCountChip(tone: Tone): string {
  if (tone === 'bad') return 'bg-[#f4d8d8] text-[#9b2428] dark:bg-red-950/70 dark:text-red-300';
  if (tone === 'warn') return 'bg-[#f5e7c9] text-[#875303] dark:bg-amber-950/70 dark:text-amber-300';
  if (tone === 'info') return 'bg-[#dceafd] text-[#1d4ed8] dark:bg-sky-950/70 dark:text-sky-300';
  return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
}

function worstTone(tones: Tone[]): Tone {
  if (tones.includes('bad')) return 'bad';
  if (tones.includes('warn')) return 'warn';
  if (tones.includes('info')) return 'info';
  return 'good';
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.lang);
    return saved === 'en' ? 'en' : 'tr';
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem(STORAGE_KEYS.theme) === 'dark');
  const [activeNav, setActiveNav] = useState<NavTab>('status');
  const [snapshot, setSnapshot] = useState<SystemHubSnapshot>(createEmptySnapshot());
  const [refreshingTop, setRefreshingTop] = useState(false);

  const [faults, setFaults] = useState<FaultRecord[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.faults);
      return raw
        ? (JSON.parse(raw) as FaultRecord[]).filter((fault) => !INITIAL_FAULTS.some((seed) => seed.id === fault.id))
        : [];
    } catch {
      return [];
    }
  });

  const [notifications, setNotifications] = useState<NotificationItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.notifications);
      return raw
        ? (JSON.parse(raw) as NotificationItem[]).filter((item) => !item.id.startsWith('notif-seed-'))
        : [];
    } catch {
      return [];
    }
  });

  const [settings, setSettings] = useState<HubSettings>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.settings);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [selectedFaultId, setSelectedFaultId] = useState<string | null>(null);
  const [analyzingFaultId, setAnalyzingFaultId] = useState<string | null>(null);
  const [batchAnalyzing, setBatchAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toastNotification, setToastNotification] = useState<NotificationItem | null>(null);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported'
  );

  const [isHaAddon, setIsHaAddon] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.pathname.includes('/api/hassio_ingress/') ||
      window.location.pathname.includes('/ingress/') ||
      window.location.port === '8099'
    );
  });
  const [runtimeChecked, setRuntimeChecked] = useState(false);
  const [githubDrawerOpen, setGithubDrawerOpen] = useState(false);
  const [gitStatus, setGitStatus] = useState<GitStatusPayload | null>(null);
  const [loadingGitStatus, setLoadingGitStatus] = useState(false);
  const [pushingGit, setPushingGit] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<{ ok: boolean; text: string; webUrl?: string } | null>(null);
  const [haConnected, setHaConnected] = useState<boolean>(false);
  const [haError, setHaError] = useState<string | null>(null);
  const [haDiagnostics, setHaDiagnostics] = useState<LiveHaDiagnostics | null>(null);

  useEffect(() => {
    fetchApiJson<{
      isHaAddon?: boolean;
      defaultLanguage?: Language;
      defaultAutoDiagnose?: boolean;
      defaultNotifyService?: string;
    }>('api/runtime-info')
      .then(({ ok, data }) => {
        if (ok && data) {
          if (typeof data.isHaAddon === 'boolean') {
            setIsHaAddon(data.isHaAddon);
          }
          if (!localStorage.getItem(STORAGE_KEYS.lang) && (data.defaultLanguage === 'en' || data.defaultLanguage === 'tr')) {
            setLang(data.defaultLanguage);
          }
          if (!localStorage.getItem(STORAGE_KEYS.settings)) {
            setSettings((prev) => ({
              ...prev,
              autoDiagnoseOnFault: typeof data.defaultAutoDiagnose === 'boolean' ? data.defaultAutoDiagnose : prev.autoDiagnoseOnFault,
              haNotifyService: data.defaultNotifyService || prev.haNotifyService,
            }));
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        setRuntimeChecked(true);
      });
  }, []);

  const refreshGitStatus = useCallback(async () => {
    setLoadingGitStatus(true);
    try {
      const { ok, data } = await fetchApiJson<GitStatusPayload>('api/git/status');
      if (ok && data) {
        setGitStatus(data);
      }
    } catch {
      // Non-blocking
    } finally {
      setLoadingGitStatus(false);
    }
  }, []);

  async function handlePushGit(options: {
    repoUrl: string;
    branch: string;
    commitMessage: string;
    token: string;
    forcePush: boolean;
  }) {
    setPushingGit(true);
    setPushFeedback(null);
    try {
      const { ok, status, data } = await fetchApiJson<{
        ok?: boolean;
        pushed?: boolean;
        webUrl?: string;
        error?: string;
      }>('api/git/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoUrl: options.repoUrl,
          branch: options.branch,
          commitMessage: options.commitMessage,
          githubToken: options.token,
          forcePush: options.forcePush,
        }),
      });

      if (!ok || !data.ok) {
        setPushFeedback({
          ok: false,
          text:
            data.error ||
            (status === 401 || status === 403
              ? lang === 'tr'
                ? 'Yetkilendirme hatası: Geçerli bir Personal Access Token (repo yetkisiyle) giriniz.'
                : 'Authentication error: Please enter a valid Personal Access Token with repo scope.'
              : lang === 'tr'
                ? 'GitHub yükleme işlemi başarısız oldu.'
                : 'Failed to push to GitHub.'),
        });
        return;
      }

      setPushFeedback({
        ok: true,
        text:
          lang === 'tr'
            ? 'Değişiklikler başarıyla GitHub deposuna gönderildi!'
            : 'Changes pushed to GitHub successfully!',
        webUrl: data.webUrl,
      });
      refreshGitStatus();
    } catch (err) {
      setPushFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Bağlantı hatası oluştu.',
      });
    } finally {
      setPushingGit(false);
    }
  }

  const fetchLiveHaTelemetry = useCallback(async () => {
    try {
      const { ok, status, data } = await fetchApiJson<LiveHaDataPayload>('api/ha/live-telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ haUrl: settings.haUrl, haToken: settings.haToken }),
      });
      if (data?.diagnostics) {
        setHaDiagnostics(data.diagnostics);
      }
      if (ok && data && data.connected) {
        setHaConnected(true);
        setHaError(null);
        setSnapshot((prev) => {
          const { snapshot: nextSnapshot, newFaults } = mapHaTelemetryToSnapshot(prev, data, lang);
          if (newFaults.length > 0) {
            setFaults((curFaults) => {
              const existingIds = new Set(curFaults.map((f) => f.id));
              const fresh = newFaults.filter((f) => !existingIds.has(f.id));
              if (fresh.length > 0) {
                return [...fresh, ...curFaults];
              }
              return curFaults;
            });
          }
          return nextSnapshot;
        });
      } else {
        setHaConnected(false);
        setHaError(data?.error || null);
        if (status === 400 || status === 401 || status === 403) {
          setSnapshot(createEmptySnapshot());
        }
      }
    } catch (err) {
      setHaConnected(false);
      setHaError(err instanceof Error ? err.message : null);
    }
  }, [settings.haUrl, settings.haToken, lang]);

  useEffect(() => {
    void fetchLiveHaTelemetry();
    const timer = window.setInterval(() => {
      void fetchLiveHaTelemetry();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [fetchLiveHaTelemetry]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem(STORAGE_KEYS.theme, darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.lang, lang);
  }, [lang]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.faults, JSON.stringify(faults));
  }, [faults]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.notifications, JSON.stringify(notifications));
  }, [notifications]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  }, [settings]);

  const areas = useMemo(() => evaluateModuleStatuses(snapshot, faults, lang), [snapshot, faults, lang]);
  const health = useMemo(() => computeHealthScore(areas), [areas]);
  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const openFaultCount = useMemo(() => faults.filter((f) => !f.resolved).length, [faults]);

  const groupMeta = useMemo(() => {
    return GROUP_ORDER.map((group) => {
      const groupAreas = areas.filter((a) => a.group === group);
      const nonGood = groupAreas.filter((a) => a.tone !== 'good').length;
      const tone = worstTone(groupAreas.map((a) => a.tone));
      return { group, nonGood, tone };
    });
  }, [areas]);

  const groupTones = useMemo(() => groupMeta.map((g) => g.tone), [groupMeta]);

  function dispatchNotification(fault: FaultRecord) {
    const item = buildNotificationFromFault(fault, lang);
    const channels: NotificationItem['channels'] = ['panel'];

    if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
      try {
        new window.Notification(item.title, { body: item.message });
        channels.push('browser');
      } catch {
        // Ignore browser notification restrictions inside headless iframes
      }
    }

    if (isHaAddon || (settings.haUrl && settings.haToken)) {
      channels.push('ha_notify');
      fetch('api/ha/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          haUrl: settings.haUrl,
          haToken: settings.haToken,
          notifyService: settings.haNotifyService,
          title: item.title,
          message: item.message,
          notificationId: `system_hub_ai_${fault.id}`,
        }),
      }).catch(() => {
        // Best-effort live bridge when add-on or user HA credentials are present
      });
    }

    const enriched: NotificationItem = { ...item, channels };
    setNotifications((prev) => [enriched, ...prev].slice(0, 50));
    setToastNotification(enriched);
    setTimeout(() => {
      setToastNotification((current) => (current?.id === enriched.id ? null : current));
    }, 6000);
  }

  async function requestGeminiDiagnosis(fault: FaultRecord): Promise<FaultRecord | null> {
    setAnalyzingFaultId(fault.id);
    setAiError(null);
    try {
      const { ok, status, data } = await fetchApiJson<{ diagnosis?: GeminiDiagnosis; error?: string }>(
        'api/ai/diagnose',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fault: {
              module: fault.module,
              integration: fault.integration,
              title: fault.title,
              rawError: fault.rawError,
              severity: fault.severity,
              occurrences: fault.occurrences,
            },
            language: lang,
            systemContext: {
              haVersion: snapshot.haVersion,
              resources: snapshot.resources,
            },
          }),
        }
      );
      if (!ok || !data.diagnosis) {
        throw new Error(data.error || `HTTP ${status}`);
      }
      const diagnosis = data.diagnosis;
      const updatedFault: FaultRecord = {
        ...fault,
        diagnosis,
        notifiedChannels: [...new Set([...fault.notifiedChannels, 'panel'])],
      };
      setFaults((prev) => prev.map((f) => (f.id === fault.id ? updatedFault : f)));
      dispatchNotification(updatedFault);
      return updatedFault;
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gemini API hatası');
      return null;
    } finally {
      setAnalyzingFaultId(null);
    }
  }

  async function handleAnalyzeAllOpen() {
    setBatchAnalyzing(true);
    setAiError(null);
    try {
      const targets = faults.filter((f) => !f.resolved && !f.diagnosis);
      for (const f of targets) {
        const res = await requestGeminiDiagnosis(f);
        if (!res) break;
      }
    } finally {
      setBatchAnalyzing(false);
    }
  }

  async function handleCreateFault(payload: {
    module: ModuleId;
    integration: string;
    severity: FaultSeverity;
    title: string;
    rawError: string;
    autoAnalyze: boolean;
  }) {
    const created: FaultRecord = {
      id: `fault-${Date.now()}`,
      module: payload.module,
      integration: payload.integration,
      title: payload.title,
      rawError: payload.rawError,
      timestamp: new Date().toISOString(),
      severity: payload.severity,
      occurrences: 1,
      resolved: false,
      diagnosis: null,
      notifiedChannels: [],
    };
    setFaults((prev) => [created, ...prev]);
    setSelectedFaultId(created.id);
    setActiveNav('alerts');

    if (payload.autoAnalyze && settings.autoDiagnoseOnFault) {
      await requestGeminiDiagnosis(created);
    } else {
      dispatchNotification(created);
    }
  }

  function handleToggleResolved(faultId: string) {
    setFaults((prev) =>
      prev.map((f) =>
        f.id === faultId
          ? {
              ...f,
              resolved: !f.resolved,
              resolvedAt: !f.resolved ? new Date().toISOString() : undefined,
            }
          : f
      )
    );
  }

  async function handleRequestBrowserPush() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await window.Notification.requestPermission();
    setBrowserPermission(perm);
  }

  async function handleTestHaNotify(): Promise<{ ok: boolean; message: string }> {
    try {
      const { ok, data } = await fetchApiJson<{ error?: string }>('api/ha/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          haUrl: settings.haUrl,
          haToken: settings.haToken,
          notifyService: settings.haNotifyService,
          title: 'HA System Hub AI · Test Bildirimi',
          message: 'Gemini AI arıza bildirim köprüsü başarıyla bağlandı.',
        }),
      });
      if (!ok) return { ok: false, message: data.error || 'Bağlantı başarısız' };
      return { ok: true, message: lang === 'tr' ? 'Home Assistant bildirimi gönderildi.' : 'HA notification sent.' };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Network error' };
    }
  }

  async function handlePullHaLogs(): Promise<{ ok: boolean; message: string }> {
    try {
      const { ok, data } = await fetchApiJson<{ logs?: Array<Record<string, unknown>>; error?: string }>(
        'api/ha/fetch-logs',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ haUrl: settings.haUrl, haToken: settings.haToken }),
        }
      );
      if (!ok) return { ok: false, message: data.error || 'Loglar çekilemedi' };
      const logs = Array.isArray(data.logs) ? data.logs : [];
      if (logs.length === 0) {
        return { ok: true, message: lang === 'tr' ? 'Home Assistant günlüğünde aktif hata bulunmadı.' : 'No errors found in HA log.' };
      }
      const latest = logs[0];
      await handleCreateFault({
        module: 'logs',
        integration: String(latest.name || 'homeassistant'),
        severity: String(latest.level || '').toUpperCase() === 'CRITICAL' ? 'critical' : 'warning',
        title: `${latest.name || 'HA'} (${latest.count || 1}×)`,
        rawError: Array.isArray(latest.message) ? latest.message.join('\n') : String(latest.message || ''),
        autoAnalyze: true,
      });
      return {
        ok: true,
        message: lang === 'tr' ? `${logs.length} HA log kaydı alındı ve ilk hata analiz edildi.` : `Pulled ${logs.length} HA logs.`,
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Network error' };
    }
  }

  const t = UI_COPY[lang];
  const issueModulesCount = health.counts.bad + health.counts.warn + health.counts.info;

  const bannerHeadline =
    activeNav === 'status'
      ? lang === 'tr'
        ? `${issueModulesCount} kontrol noktası`
        : `${issueModulesCount} points to check`
      : GROUP_ORDER.includes(activeNav as GroupId)
        ? GROUP_LABELS[lang][activeNav as GroupId]
        : activeNav === 'alerts'
          ? t.navAlerts
          : t.navSettings;

  const uptimeDays = Math.floor(snapshot.uptimeHours / 24);
  const uptimeRemHours = snapshot.uptimeHours % 24;

  const bannerWallTint =
    health.tone === 'bad'
      ? 'bg-gradient-to-r from-[#f7efef] via-[#f4eded] to-[#f2e9e9] dark:from-[#2c252c] dark:via-[#262934] dark:to-[#222733]'
      : health.tone === 'warn'
        ? 'bg-gradient-to-r from-[#f5f1ea] via-[#f2efe8] to-[#eeeae0] dark:from-[#2a2930] dark:via-[#262a35] dark:to-[#212632]'
        : health.tone === 'info'
          ? 'bg-gradient-to-r from-[#edf4fc] via-[#e9f1fb] to-[#e3edf9] dark:from-[#222b3a] dark:via-[#202a39] dark:to-[#1c2635]'
          : 'bg-gradient-to-r from-[#eef1f6] via-[#ebf0f6] to-[#e4eaf2] dark:from-[#262c3a] dark:via-[#222836] dark:to-[#1b212e]';

  const isGroupTab = GROUP_ORDER.includes(activeNav as GroupId);

  return (
    <div className="min-h-screen bg-[#f0f2f5] text-slate-900 dark:bg-[#0f131a] dark:text-slate-100">
      {/* Top Illustrated Architectural Header matching panel-status_b40484b4.png */}
      <header className={`relative overflow-hidden ${bannerWallTint}`}>
        <div className="mx-auto flex min-h-[92px] max-w-[1440px] flex-col gap-2.5 px-4 py-3 sm:h-[92px] sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:py-0 sm:pb-2.5 sm:px-6">
          {/* Left Identity & Status Summary */}
          <div className="relative z-10 flex min-w-0 items-center gap-3 sm:gap-3.5 sm:pr-4">
            <div
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/80 shadow-xs ring-1 dark:bg-white/10 ${
                health.tone === 'bad'
                  ? 'text-[#d1383e] ring-red-500/25 dark:text-red-400'
                  : health.tone === 'warn'
                    ? 'text-[#bd7b06] ring-amber-500/25 dark:text-amber-400'
                    : health.tone === 'info'
                      ? 'text-[#2563eb] ring-sky-500/25 dark:text-sky-300'
                      : 'text-[#2e7d32] ring-emerald-500/25 dark:text-emerald-400'
              }`}
            >
              <HeartPulse className="h-5 w-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-2.5">
                <h1 className="text-base font-bold tracking-tight text-slate-950 dark:text-white sm:text-xl">
                  {bannerHeadline}
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap ${
                    health.counts.bad > 0
                      ? 'bg-[#f4d8d8] text-[#9b2428] dark:bg-red-950/70 dark:text-red-300'
                      : 'bg-[#f5e7c9] text-[#875303] dark:bg-amber-950/70 dark:text-amber-300'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${toneToDot(health.tone)}`} />
                  <span>
                    {health.counts.bad} {t.critical} · {health.counts.warn} {t.warning}
                  </span>
                </span>
              </div>

              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span className="truncate font-medium">
                  Home Assistant {snapshot.haVersion} · OS {snapshot.osVersion} ·{' '}
                  <span className="font-mono tabular-nums">
                    {uptimeDays}d {uptimeRemHours}h
                  </span>
                </span>
                {haConnected ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2 py-0.5 font-sans text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-600/30 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-500/30">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{lang === 'tr' ? 'Canlı HA Bağlı' : 'Live HA Connected'}</span>
                  </span>
                ) : isHaAddon ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100/80 px-2 py-0.5 font-sans text-[11px] font-semibold text-sky-800 ring-1 ring-sky-600/20 dark:bg-sky-950/70 dark:text-sky-300 dark:ring-sky-500/30">
                    <span>{lang === 'tr' ? 'Eklenti Dahili Köprüsü' : 'Add-on Bridge'}</span>
                  </span>
                ) : null}
                <span className="hidden items-center gap-1 sm:inline-flex" aria-hidden="true">
                  {areas.map((a) => (
                    <span key={a.module} className={`h-2 w-2 rounded-full ${toneToDot(a.tone)}`} />
                  ))}
                </span>
              </div>
            </div>
          </div>

          {/* Right Architectural Scene + Frosted Action Buttons */}
          <div className="relative flex w-full items-center justify-end sm:h-full sm:w-auto sm:shrink-0">
            <div className="pointer-events-none hidden items-end self-end md:flex mr-36 lg:mr-44">
              <PanelHeaderScene
                score={health.score}
                tone={health.tone}
                groupTones={groupTones}
                dark={darkMode}
              />
            </div>

            <div className="relative z-10 flex w-full items-center justify-end gap-1.5 sm:w-auto">
              {runtimeChecked && !isHaAddon && (
                <button
                  type="button"
                  onClick={() => {
                    setGithubDrawerOpen(true);
                    refreshGitStatus();
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-slate-900 px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
                  title={lang === 'tr' ? "GitHub'a Yükle / Senkronize Et (Sadece AI Studio)" : "Upload / Sync to GitHub"}
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">GitHub Yükle</span>
                </button>
              )}

              <button
                type="button"
                aria-label={lang === 'tr' ? 'Durumu yenile' : 'Refresh status'}
                onClick={() => {
                  setRefreshingTop(true);
                  fetchLiveHaTelemetry();
                  setTimeout(() => setRefreshingTop(false), 600);
                }}
                className="grid h-8 w-8 place-items-center rounded-full bg-white/80 text-slate-700 shadow-xs ring-1 ring-slate-200/80 backdrop-blur-xs transition-colors hover:bg-white dark:bg-slate-800/80 dark:text-slate-200 dark:ring-slate-700"
              >
                <RefreshCw className={`h-4 w-4 ${refreshingTop ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                aria-label={`${t.notifications} (${unreadCount})`}
                onClick={() => setDrawerOpen(true)}
                className="relative grid h-8 w-8 place-items-center rounded-full bg-white/80 text-slate-700 shadow-xs ring-1 ring-slate-200/80 backdrop-blur-xs transition-colors hover:bg-white dark:bg-slate-800/80 dark:text-slate-200 dark:ring-slate-700"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-[#e5484d] px-1 font-mono text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setLang((l) => (l === 'tr' ? 'en' : 'tr'))}
                aria-label={lang === 'tr' ? 'Dili İngilizce yap' : 'Switch language to Turkish'}
                className="inline-flex h-8 items-center justify-center rounded-full bg-white/80 px-2.5 font-mono text-[11px] font-bold text-slate-700 shadow-xs ring-1 ring-slate-200/80 backdrop-blur-xs transition-colors hover:bg-white dark:bg-slate-800/80 dark:text-slate-200 dark:ring-slate-700"
              >
                {lang.toUpperCase()}
              </button>

              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label={
                  darkMode
                    ? lang === 'tr'
                      ? 'Açık temaya geç'
                      : 'Switch to light mode'
                    : lang === 'tr'
                      ? 'Koyu temaya geç'
                      : 'Switch to dark mode'
                }
                className="grid h-8 w-8 place-items-center rounded-full bg-white/80 text-slate-700 shadow-xs ring-1 ring-slate-200/80 backdrop-blur-xs transition-colors hover:bg-white dark:bg-slate-800/80 dark:text-slate-200 dark:ring-slate-700"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* 10px Parquet Floor Strip */}
        <div className="hub-floor-parquet h-[10px] w-full" />
      </header>

      {/* Horizontal Underlined Navigation Tabs matching panel-status_b40484b4.png */}
      <nav
        aria-label={lang === 'tr' ? 'Ana Menü' : 'Primary Navigation'}
        className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto flex max-w-[1440px] items-center gap-1 overflow-x-auto px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveNav('status')}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-sm transition-colors whitespace-nowrap ${
              activeNav === 'status'
                ? 'border-[#2f80ed] font-semibold text-slate-950 dark:border-sky-400 dark:text-white'
                : 'border-transparent font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <span>{t.navStatus}</span>
          </button>

          {groupMeta.map(({ group, nonGood, tone }) => {
            const active = activeNav === group;
            return (
              <button
                key={group}
                type="button"
                onClick={() => setActiveNav(group)}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-sm transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#2f80ed] font-semibold text-slate-950 dark:border-sky-400 dark:text-white'
                    : 'border-transparent font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <span>{GROUP_LABELS[lang][group]}</span>
                {nonGood > 0 && (
                  <span
                    className={`inline-grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 font-mono text-[11px] font-bold tabular-nums ${toneToCountChip(
                      tone
                    )}`}
                  >
                    {nonGood}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setActiveNav('alerts')}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-sm transition-colors whitespace-nowrap ${
              activeNav === 'alerts'
                ? 'border-[#2f80ed] font-semibold text-slate-950 dark:border-sky-400 dark:text-white'
                : 'border-transparent font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-[#d1383e] dark:text-red-400" />
            <span>{t.navAlerts}</span>
            {openFaultCount > 0 && (
              <span className="inline-grid h-5 min-w-[20px] place-items-center rounded-full bg-[#f4d8d8] px-1.5 font-mono text-[11px] font-bold tabular-nums text-[#9b2428] dark:bg-red-950/70 dark:text-red-300">
                {openFaultCount}
              </span>
            )}
          </button>


          <button
            type="button"
            onClick={() => setActiveNav('settings')}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-3 text-sm transition-colors whitespace-nowrap ${
              activeNav === 'settings'
                ? 'border-[#2f80ed] font-semibold text-slate-950 dark:border-sky-400 dark:text-white'
                : 'border-transparent font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>{t.navSettings}</span>
          </button>
        </div>
      </nav>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6">
        {!haConnected && (
          <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <div>
              <strong>
                {lang === 'tr' ? 'Canlı Home Assistant bağlantısı kurulamadı.' : 'No live Home Assistant connection.'}
              </strong>{' '}
              <span>
                {haError ||
                  (isHaAddon
                    ? (lang === 'tr'
                        ? 'Dahili Supervisor/Core köprüsü yanıt vermedi; ayrıntılar için Ayarlar > Bağlantı Tanılama bölümüne bakın.'
                        : 'Internal Supervisor/Core bridge did not respond; check Settings > Connection Diagnostics.')
                    : (lang === 'tr'
                        ? 'Canlı veri çekmek için Ayarlar bölümünden Home Assistant URL ve Erişim Jetonu giriniz.'
                        : 'Enter your Home Assistant URL and Access Token in Settings to stream live data.'))}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('settings')}
              className="rounded-lg border border-amber-400/70 bg-white/80 px-3 py-1 text-xs font-semibold text-amber-950 hover:bg-white dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-100"
            >
              {t.navSettings}
            </button>
          </div>
        )}
        {activeNav === 'status' && (
          <StatusOverview
            lang={lang}
            health={health}
            areas={areas}
            faults={faults}
            analyzingFaultId={analyzingFaultId}
            onSelectFault={(id) => {
              setSelectedFaultId(id);
              setActiveNav('alerts');
            }}
            onAnalyzeFault={async (fault) => {
              await requestGeminiDiagnosis(fault);
              setSelectedFaultId(fault.id);
              setActiveNav('alerts');
            }}
            onNavigateModule={(mod) => {
              const targetGroup = MODULE_GROUP_MAP[mod];
              setActiveNav(targetGroup);
            }}
            onNavigateAlerts={() => setActiveNav('alerts')}
          />
        )}

        {isGroupTab && (
          <ModulesView
            lang={lang}
            dark={darkMode}
            activeGroup={activeNav as GroupId}
            snapshot={snapshot}
            haUrl={settings.haUrl}
            haToken={settings.haToken}
            onRefreshTelemetry={fetchLiveHaTelemetry}
            onDiagnoseTelemetry={(payload) => {
              handleCreateFault({
                ...payload,
                autoAnalyze: true,
              });
            }}
          />
        )}

        {activeNav === 'alerts' && (
          <FaultsAndAlertsView
            lang={lang}
            faults={faults}
            selectedFaultId={selectedFaultId}
            analyzingFaultId={analyzingFaultId}
            batchAnalyzing={batchAnalyzing}
            aiError={aiError}
            onSelectFault={setSelectedFaultId}
            onAnalyzeFault={async (f) => {
              await requestGeminiDiagnosis(f);
            }}
            onAnalyzeAllOpen={handleAnalyzeAllOpen}
            onResendNotification={dispatchNotification}
            onToggleResolved={handleToggleResolved}
            onCreateFault={handleCreateFault}
          />
        )}


        {activeNav === 'settings' && (
          <SettingsView
            lang={lang}
            darkMode={darkMode}
            settings={settings}
            isHaAddon={isHaAddon}
            haConnected={haConnected}
            haError={haError}
            diagnostics={haDiagnostics}
            onChangeLang={setLang}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onSaveSettings={setSettings}
            onTestHaNotify={handleTestHaNotify}
            onPullHaLogs={handlePullHaLogs}
          />
        )}
      </main>

      {/* Live Toast Alert */}
      {toastNotification && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-40 w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                {lang === 'tr' ? 'Yeni Arıza Bildirimi Gönderildi' : 'New Fault Alert Dispatched'}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {toastNotification.title}
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                {toastNotification.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToastNotification(null)}
              aria-label={lang === 'tr' ? 'Bildirimi gizle' : 'Dismiss alert'}
              className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              ×
            </button>
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setSelectedFaultId(toastNotification.faultId);
                setActiveNav('alerts');
                setToastNotification(null);
              }}
              className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              {t.viewSolution} →
            </button>
          </div>
        </div>
      )}

      <NotificationDrawer
        open={drawerOpen}
        lang={lang}
        notifications={notifications}
        browserPermission={browserPermission}
        onClose={() => setDrawerOpen(false)}
        onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}
        onOpenFault={(faultId, notifId) => {
          setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)));
          setSelectedFaultId(faultId);
          setActiveNav('alerts');
          setDrawerOpen(false);
        }}
        onRequestBrowserPush={handleRequestBrowserPush}
      />

      {!isHaAddon && (
        <GitHubPushDrawer
          open={githubDrawerOpen}
          lang={lang}
          gitStatus={gitStatus}
          loadingStatus={loadingGitStatus}
          pushing={pushingGit}
          pushFeedback={pushFeedback}
          onClose={() => setGithubDrawerOpen(false)}
          onRefreshStatus={refreshGitStatus}
          onPush={handlePushGit}
        />
      )}
    </div>
  );
}
