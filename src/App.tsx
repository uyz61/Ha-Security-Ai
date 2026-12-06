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
  type AutoFixExecutionResult,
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
  const [solvingFaultId, setSolvingFaultId] = useState<string | null>(null);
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

  async function executeAiAutoFix(
    fault: FaultRecord,
    diagnosis: GeminiDiagnosis
  ): Promise<FaultRecord | null> {
    if (!diagnosis.autoFix?.supported) {
      return fault;
    }
    setSolvingFaultId(fault.id);
    setAiError(null);
    try {
      const { ok, status, data } = await fetchApiJson<{
        ok?: boolean;
        applied?: boolean;
        executedAt?: string;
        actionLabel?: string;
        detail?: string;
        error?: string;
      }>('api/ai/auto-fix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          autoFix: diagnosis.autoFix,
          haUrl: settings.haUrl,
          haToken: settings.haToken,
          language: lang,
        }),
      });

      const applied = Boolean(ok && data.applied);
      const autoFixResult: AutoFixExecutionResult = {
        applied,
        executedAt: data.executedAt || new Date().toISOString(),
        actionLabel: data.actionLabel || diagnosis.autoFix.buttonLabel || 'AI Auto-Fix',
        detail: data.detail || data.error || '',
        error: applied ? undefined : data.error || `HTTP ${status}`,
      };

      const updatedFault: FaultRecord = {
        ...fault,
        diagnosis,
        autoFixResult,
        resolved: applied ? true : fault.resolved,
        resolvedAt: applied ? autoFixResult.executedAt : fault.resolvedAt,
      };
      setFaults((prev) => prev.map((f) => (f.id === fault.id ? updatedFault : f)));

      if (applied) {
        await fetchLiveHaTelemetry();
      } else {
        setAiError(autoFixResult.error || (lang === 'tr' ? 'Otomatik çözüm uygulanamadı.' : 'Auto-fix failed.'));
      }
      return updatedFault;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Auto-fix network error';
      const failedResult: AutoFixExecutionResult = {
        applied: false,
        executedAt: new Date().toISOString(),
        actionLabel: diagnosis.autoFix.buttonLabel || 'AI Auto-Fix',
        detail: msg,
        error: msg,
      };
      setFaults((prev) => prev.map((f) => (f.id === fault.id ? { ...f, autoFixResult: failedResult } : f)));
      setAiError(msg);
      return null;
    } finally {
      setSolvingFaultId(null);
    }
  }

  async function handleAutoSolveFault(fault: FaultRecord): Promise<void> {
    setAiError(null);
    let targetFault: FaultRecord | null = fault;
    if (!targetFault.diagnosis) {
      targetFault = await requestGeminiDiagnosis(targetFault);
      if (!targetFault) return;
    }
    setSelectedFaultId(targetFault.id);
    if (targetFault.diagnosis?.autoFix?.supported) {
      await executeAiAutoFix(targetFault, targetFault.diagnosis);
    } else {
      setActiveNav('alerts');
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
    autoSolve?: boolean;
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

    if (payload.autoSolve) {
      const analyzed = await requestGeminiDiagnosis(created);
      if (analyzed?.diagnosis?.autoFix?.supported) {
        await executeAiAutoFix(analyzed, analyzed.diagnosis);
      }
    } else if (payload.autoAnalyze && settings.autoDiagnoseOnFault) {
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
    <div className="min-h-screen text-[var(--retro-ink)]">
      {/* Retro Hardware Console Top Bar */}
      <header className="border-b-2 border-[var(--retro-border)] bg-[var(--retro-surface)]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Zone 1: Brand + Live Telemetry Status */}
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[3px] border-2 border-[var(--retro-border)] bg-[#D94E1F] text-[#FFFBF2] shadow-[2px_2px_0px_var(--retro-shadow)]">
              <HeartPulse className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-xl font-bold tracking-tight text-[var(--retro-ink)] whitespace-nowrap shrink-0">
                  HA System Hub
                </span>
                {haConnected && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 whitespace-nowrap">
                    <span className="h-2 w-2 rounded-[2px] bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                    <span>{lang === 'tr' ? 'CANLI' : 'LIVE'}</span>
                  </span>
                )}
              </div>
              <p className="truncate font-mono text-[11px] text-[var(--retro-muted)]">
                HA {snapshot.haVersion} · OS {snapshot.osVersion} ·{' '}
                <span className="tabular-nums">{uptimeDays}g {uptimeRemHours}s</span>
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
                  ? 'border-[#D94E1F] font-semibold text-[var(--retro-ink)]'
                  : 'border-transparent font-medium text-[var(--retro-muted)] hover:text-[var(--retro-ink)]'
              }`}
            >
              {lang === 'tr' ? 'Genel Bakış' : 'Overview'}
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('modules')}
              className={`border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeNav === 'modules'
                  ? 'border-[#D94E1F] font-semibold text-[var(--retro-ink)]'
                  : 'border-transparent font-medium text-[var(--retro-muted)] hover:text-[var(--retro-ink)]'
              }`}
            >
              {t.navModules}
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('alerts')}
              className={`inline-flex items-center gap-1.5 border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeNav === 'alerts'
                  ? 'border-[#D94E1F] font-semibold text-[var(--retro-ink)]'
                  : 'border-transparent font-medium text-[var(--retro-muted)] hover:text-[var(--retro-ink)]'
              }`}
            >
              <span>{t.navAlerts}</span>
              {openFaultCount > 0 && (
                <span className="font-mono text-xs font-bold tabular-nums text-[#D94E1F] dark:text-amber-400">
                  ({openFaultCount})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('settings')}
              className={`border-b-2 py-2 transition-colors whitespace-nowrap shrink-0 ${
                activeNav === 'settings'
                  ? 'border-[#D94E1F] font-semibold text-[var(--retro-ink)]'
                  : 'border-transparent font-medium text-[var(--retro-muted)] hover:text-[var(--retro-ink)]'
              }`}
            >
              {t.navSettings}
            </button>
          </nav>

          {/* Zone 3: Tactile Retro Utility Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {runtimeChecked && !isHaAddon && (
              <button
                type="button"
                onClick={() => {
                  setGithubDrawerOpen(true);
                  refreshGitStatus();
                }}
                className="retro-btn-primary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold whitespace-nowrap shrink-0"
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
              className="retro-btn grid h-8 w-8 place-items-center"
            >
              <RefreshCw className={`h-4 w-4 ${refreshingTop ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              aria-label={`${t.notifications} (${unreadCount})`}
              onClick={() => setDrawerOpen(true)}
              className="retro-btn relative grid h-8 w-8 place-items-center"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 grid h-4 min-w-[16px] place-items-center rounded-[2px] border border-[var(--retro-border)] bg-[#D94E1F] px-1 font-mono text-[10px] font-bold text-[#FFFBF2]">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLang((l) => (l === 'tr' ? 'en' : 'tr'))}
              aria-label={lang === 'tr' ? 'Dili İngilizce yap' : 'Switch language to Turkish'}
              className="retro-btn inline-flex h-8 items-center justify-center px-2.5 font-mono text-xs font-bold"
            >
              {lang.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? (lang === 'tr' ? 'Açık temaya geç' : 'Switch to light mode') : lang === 'tr' ? 'Koyu temaya geç' : 'Switch to dark mode'}
              className="retro-btn grid h-8 w-8 place-items-center"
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
            className="retro-panel mb-5 flex flex-wrap items-center justify-between gap-3 border-amber-700 bg-amber-100/80 px-4 py-3 text-sm text-amber-950 dark:border-amber-500 dark:bg-amber-950/45 dark:text-amber-200"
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
              className="retro-btn px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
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
            solvingFaultId={solvingFaultId}
            onSelectFault={(id) => {
              setSelectedFaultId(id);
              setActiveNav('alerts');
            }}
            onAutoSolveFault={handleAutoSolveFault}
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
                autoSolve: true,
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
            solvingFaultId={solvingFaultId}
            batchAnalyzing={batchAnalyzing}
            aiError={aiError}
            onClearAiError={() => setAiError(null)}
            onSelectFault={setSelectedFaultId}
            onAnalyzeFault={async (f) => {
              await requestGeminiDiagnosis(f);
            }}
            onAutoSolveFault={handleAutoSolveFault}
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

      {/* Live Retro Toast Alert */}
      {toastNotification && (
        <div
          role="status"
          className="retro-panel fixed right-5 bottom-5 z-40 w-full max-w-sm p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-bold text-[#116D6E] dark:text-teal-300">
                {lang === 'tr' ? 'YENİ ARIZA BİLDİRİMİ' : 'NEW FAULT ALERT'}
              </p>
              <p className="mt-1 text-sm font-semibold text-[var(--retro-ink)]">
                {toastNotification.title}
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-[var(--retro-muted)]">
                {toastNotification.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToastNotification(null)}
              aria-label={lang === 'tr' ? 'Bildirimi gizle' : 'Dismiss alert'}
              className="retro-btn px-1.5 py-0.5 font-mono text-xs"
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
              className="text-xs font-semibold text-[#D94E1F] hover:underline dark:text-amber-400"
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
