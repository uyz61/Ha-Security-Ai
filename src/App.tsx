import {
  Bell,
  HeartPulse,
  Moon,
  RefreshCw,
  Sun,
  UploadCloud,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FaultsAndAlertsView } from './components/FaultsAndAlertsView';
import { GitHubPushDrawer } from './components/GitHubPushDrawer';
import { ModulesView } from './components/ModulesView';
import { NotificationDrawer } from './components/NotificationDrawer';
import { SettingsView, type HubSettings } from './components/SettingsView';
import { StatusOverview } from './components/StatusOverview';
import { UI_COPY } from './lib/i18n';
import type { GitStatusPayload } from './lib/gitHelpers';
import { mapHaTelemetryToSnapshot, type LiveHaDataPayload, type LiveHaDiagnostics } from './lib/haTelemetryMapper';
import { fetchApiJson } from './lib/safeFetch';
import { createEmptySnapshot, INITIAL_FAULTS } from './lib/seedData';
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
} from './lib/systemHubEngine';

type NavTab = 'status' | 'modules' | 'alerts' | 'settings';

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

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.lang);
    return saved === 'en' ? 'en' : 'tr';
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem(STORAGE_KEYS.theme) === 'dark');
  const [activeNav, setActiveNav] = useState<NavTab>('status');
  const [activeModuleGroup, setActiveModuleGroup] = useState<GroupId | 'all'>('all');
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

  const fetchLiveHaTelemetry = useCallback(
    async (overrideSettings?: HubSettings): Promise<{ connected: boolean; error?: string }> => {
      const activeSettings = overrideSettings ?? settings;
      try {
        const { ok, status, data } = await fetchApiJson<LiveHaDataPayload>('api/ha/live-telemetry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ haUrl: activeSettings.haUrl, haToken: activeSettings.haToken }),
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
          return { connected: true };
        }
        const fallbackDiagErr =
          data?.diagnostics?.coreConfigError ||
          data?.diagnostics?.coreStatesError ||
          data?.diagnostics?.supervisorHostError;
        const message = data?.error || fallbackDiagErr || undefined;
        setHaConnected(false);
        setHaError(message || null);
        if (status === 400 || status === 401 || status === 403) {
          setSnapshot(createEmptySnapshot());
        }
        return { connected: false, error: message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : undefined;
        setHaConnected(false);
        setHaError(msg || null);
        return { connected: false, error: msg };
      }
    },
    [settings.haUrl, settings.haToken, lang]
  );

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

  async function handleSaveAndTestSettings(next: HubSettings): Promise<{ ok: boolean; message: string }> {
    setSettings(next);
    const result = await fetchLiveHaTelemetry(next);
    if (result.connected) {
      return {
        ok: true,
        message: lang === 'tr' ? 'Ayarlar kaydedildi ve Home Assistant canlı bağlantısı doğrulandı.' : 'Settings saved and Home Assistant live connection verified.',
      };
    }
    return {
      ok: false,
      message:
        result.error ||
        (lang === 'tr'
          ? 'Ayarlar kaydedildi ancak Home Assistant bağlantısı kurulamadı. Tanılama özetini kontrol edin.'
          : 'Settings saved, but could not connect to Home Assistant. Check diagnostics.'),
    };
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
      const reversed = [...logs].reverse();
      const latest =
        reversed.find((entry) => {
          const lvl = String(entry.level || '').toUpperCase();
          return lvl === 'CRITICAL' || lvl === 'ERROR';
        }) || reversed[0];
      await handleCreateFault({
        module: 'logs',
        integration: String(latest.domain || latest.name || 'homeassistant'),
        severity: String(latest.level || '').toUpperCase() === 'CRITICAL' ? 'critical' : 'warning',
        title: `${latest.domain || latest.name || 'HA'} (${latest.count || 1}×)`,
        rawError: Array.isArray(latest.message) ? latest.message.join('\n') : String(latest.message || ''),
        autoAnalyze: true,
      });
      return {
        ok: true,
        message: lang === 'tr' ? `${logs.length} HA log kaydı alındı ve en güncel hata analiz edildi.` : `Pulled ${logs.length} HA logs and analyzed latest error.`,
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Network error' };
    }
  }

  const t = UI_COPY[lang];
  const uptimeDays = Math.floor(snapshot.uptimeHours / 24);
  const uptimeRemHours = snapshot.uptimeHours % 24;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Zone 1: Brand + Live Telemetry Status */}
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <HeartPulse className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0">
                  HA System Hub
                </span>
                {haConnected && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                    <span>{lang === 'tr' ? 'Canlı' : 'Live'}</span>
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                HA {snapshot.haVersion} · OS {snapshot.osVersion} ·{' '}
                <span className="font-mono tabular-nums">{uptimeDays}g {uptimeRemHours}s</span>
              </p>
            </div>
          </div>

          {/* Zone 2: Clean 4-Item Primary Navigation */}
          <nav
            aria-label={lang === 'tr' ? 'Ana Menü' : 'Primary Navigation'}
            className="flex items-center gap-6 overflow-x-auto text-sm"
          >
            <button
              type="button"
              onClick={() => setActiveNav('status')}
              className={`border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeNav === 'status'
                  ? 'border-sky-600 font-semibold text-slate-950 dark:border-sky-400 dark:text-white'
                  : 'border-transparent font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {lang === 'tr' ? 'Genel Bakış' : 'Overview'}
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('modules')}
              className={`border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeNav === 'modules'
                  ? 'border-sky-600 font-semibold text-slate-950 dark:border-sky-400 dark:text-white'
                  : 'border-transparent font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {t.navModules}
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('alerts')}
              className={`inline-flex items-center gap-1.5 border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeNav === 'alerts'
                  ? 'border-sky-600 font-semibold text-slate-950 dark:border-sky-400 dark:text-white'
                  : 'border-transparent font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <span>{t.navAlerts}</span>
              {openFaultCount > 0 && (
                <span className="font-mono text-xs font-semibold tabular-nums text-red-600 dark:text-red-400">
                  ({openFaultCount})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('settings')}
              className={`border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeNav === 'settings'
                  ? 'border-sky-600 font-semibold text-slate-950 dark:border-sky-400 dark:text-white'
                  : 'border-transparent font-medium text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {t.navSettings}
            </button>
          </nav>

          {/* Zone 3: Compact Utility Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {runtimeChecked && !isHaAddon && (
              <button
                type="button"
                onClick={() => {
                  setGithubDrawerOpen(true);
                  refreshGitStatus();
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 whitespace-nowrap shrink-0"
                title={lang === 'tr' ? "GitHub'a Yükle (Yalnızca AI Studio)" : 'Push to GitHub'}
              >
                <UploadCloud className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">GitHub Yükle</span>
              </button>
            )}

            <button
              type="button"
              aria-label={lang === 'tr' ? 'Verileri yenile' : 'Refresh data'}
              onClick={async () => {
                setRefreshingTop(true);
                await fetchLiveHaTelemetry();
                setRefreshingTop(false);
              }}
              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <RefreshCw className={`h-4 w-4 ${refreshingTop ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              aria-label={`${t.notifications} (${unreadCount})`}
              onClick={() => setDrawerOpen(true)}
              className="relative grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 grid h-4 min-w-[16px] place-items-center rounded-full bg-red-600 px-1 font-mono text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLang((l) => (l === 'tr' ? 'en' : 'tr'))}
              aria-label={lang === 'tr' ? 'Dili İngilizce yap' : 'Switch language to Turkish'}
              className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {lang.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? (lang === 'tr' ? 'Açık temaya geç' : 'Switch to light mode') : lang === 'tr' ? 'Koyu temaya geç' : 'Switch to dark mode'}
              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6">
        {!haConnected && (
          <div
            role="status"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <div className="min-w-0 flex-1">
              <strong>
                {lang === 'tr' ? 'Canlı Home Assistant bağlantısı kurulamadı.' : 'No live Home Assistant connection.'}
              </strong>{' '}
              <span className="text-xs sm:text-sm">
                {haError ||
                  (isHaAddon
                    ? lang === 'tr'
                      ? 'Dahili Supervisor/Core köprüsü yanıt vermedi; ayrıntılar için Ayarlar bölümünü kontrol edin.'
                      : 'Internal Supervisor/Core bridge did not respond; check Settings diagnostics.'
                    : lang === 'tr'
                      ? 'Canlı veri çekmek için Ayarlar bölümünden Home Assistant URL ve Erişim Jetonu giriniz.'
                      : 'Enter your Home Assistant URL and Access Token in Settings to stream live data.')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('settings')}
              className="rounded-lg border border-amber-400/70 bg-white px-3 py-1.5 text-xs font-medium text-amber-950 hover:bg-amber-100/50 dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-100 whitespace-nowrap"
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
              setActiveModuleGroup(MODULE_GROUP_MAP[mod]);
              setActiveNav('modules');
            }}
            onNavigateAlerts={() => setActiveNav('alerts')}
          />
        )}

        {activeNav === 'modules' && (
          <ModulesView
            lang={lang}
            dark={darkMode}
            activeGroup={activeModuleGroup}
            onSelectGroup={setActiveModuleGroup}
            snapshot={snapshot}
            haUrl={settings.haUrl}
            haToken={settings.haToken}
            onRefreshTelemetry={() => fetchLiveHaTelemetry()}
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
            onClearAiError={() => setAiError(null)}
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
            onSaveAndTest={handleSaveAndTestSettings}
            onTestHaNotify={handleTestHaNotify}
            onPullHaLogs={handlePullHaLogs}
          />
        )}
      </main>

      {/* Live Toast Alert */}
      {toastNotification && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-40 w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-700 dark:bg-slate-900"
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
