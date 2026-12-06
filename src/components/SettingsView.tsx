import { BellRing, CheckCircle2, CloudDownload, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LiveHaDiagnostics } from '../lib/haTelemetryMapper';
import type { Language } from '../lib/systemHubEngine';

export interface HubSettings {
  autoDiagnoseOnFault: boolean;
  browserNotifications: boolean;
  haUrl: string;
  haToken: string;
  haNotifyService: string;
}

interface SettingsViewProps {
  lang: Language;
  darkMode: boolean;
  settings: HubSettings;
  isHaAddon?: boolean;
  haConnected?: boolean;
  haError?: string | null;
  diagnostics?: LiveHaDiagnostics | null;
  onChangeLang: (lang: Language) => void;
  onToggleDarkMode: () => void;
  onSaveSettings: (next: HubSettings) => void;
  onTestHaNotify: () => Promise<{ ok: boolean; message: string }>;
  onPullHaLogs: () => Promise<{ ok: boolean; message: string }>;
}

export function SettingsView({
  lang,
  darkMode,
  settings,
  isHaAddon = false,
  haConnected = false,
  haError = null,
  diagnostics = null,
  onChangeLang,
  onToggleDarkMode,
  onSaveSettings,
  onTestHaNotify,
  onPullHaLogs,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<HubSettings>(settings);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    onSaveSettings(draft);
    setStatusMsg({
      ok: true,
      text: lang === 'tr' ? 'Ayarlar kaydedildi ve bağlantı yenileniyor.' : 'Settings saved and reconnecting.',
    });
  }

  async function handleTestPush() {
    onSaveSettings(draft);
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await onTestHaNotify();
      setStatusMsg({ ok: res.ok, text: res.message });
    } finally {
      setBusy(false);
    }
  }

  async function handlePullLogs() {
    onSaveSettings(draft);
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await onPullHaLogs();
      setStatusMsg({ ok: res.ok, text: res.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {lang === 'tr' ? 'Sistem & Bildirim Ayarları' : 'System & Notification Settings'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {lang === 'tr'
            ? 'Gemini AI otomatik analiz davranışını, tarayıcı uyarılarını ve canlı Home Assistant bağlantısını yapılandırın.'
            : 'Configure Gemini AI auto-diagnosis behavior, browser alerts, and live Home Assistant integration.'}
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'tr' ? 'Genel & AI Otomasyonu' : 'General & AI Automation'}
          </h2>

          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {lang === 'tr' ? 'Yeni arızalarda otomatik Gemini AI analizi' : 'Auto-diagnose new faults with Gemini AI'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'tr'
                  ? 'Bir arıza algılandığında veya eklendiğinde anında kök neden ve çözüm önerisi üretir.'
                  : 'Automatically generates root cause and resolution steps when a fault occurs.'}
              </p>
            </div>
            <input
              id="toggle-auto-diagnose"
              type="checkbox"
              checked={draft.autoDiagnoseOnFault}
              onChange={(e) => setDraft({ ...draft, autoDiagnoseOnFault: e.target.checked })}
              aria-label={lang === 'tr' ? 'Otomatik Gemini analizi' : 'Auto Gemini diagnosis'}
              className="h-4 w-4 accent-sky-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {lang === 'tr' ? 'Arayüz Dili & Tema' : 'Interface Language & Theme'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'tr' ? 'Gemini AI yanıtları seçilen dilde üretilir.' : 'Gemini AI outputs follow the selected language.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeLang(lang === 'tr' ? 'en' : 'tr')}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {lang === 'tr' ? 'Dil: Türkçe (EN)' : 'Language: English (TR)'}
              </button>
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {darkMode ? (lang === 'tr' ? 'Açık Tema' : 'Light Mode') : lang === 'tr' ? 'Koyu Tema' : 'Dark Mode'}
              </button>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-sky-600" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'tr' ? 'Canlı Home Assistant Bağlantısı & Bildirim Köprüsü' : 'Live Home Assistant Connection & Notification Bridge'}
              </h2>
            </div>
            {haConnected ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-500/30">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>{lang === 'tr' ? 'Canlı Veri Akışı Bağlı' : 'Live Data Stream Connected'}</span>
              </span>
            ) : isHaAddon ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-600/20 dark:bg-sky-950/70 dark:text-sky-300 dark:ring-sky-500/30">
                <span>{lang === 'tr' ? 'Eklenti Dahili Köprüsü' : 'Add-on Internal Bridge'}</span>
              </span>
            ) : null}
          </div>

          {isHaAddon && (
            <div className="rounded-lg bg-sky-50/80 p-3 text-xs text-sky-900 border border-sky-200/80 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-800/60">
              <p className="font-semibold">
                {lang === 'tr' ? 'Home Assistant Eklenti Dahili Köprüsü Etkin' : 'Home Assistant Add-on Internal Bridge Enabled'}
              </p>
              <p className="mt-0.5 text-sky-700 dark:text-sky-300">
                {lang === 'tr'
                  ? 'Eklenti, Home Assistant Core ve Supervisor API ile doğrudan dahili ağ üzerinden bağlanır. URL veya Token girmeniz gerekmez (isteğe bağlı harici instance bağlantısı için doldurabilirsiniz).'
                  : 'The add-on communicates automatically with Home Assistant Core & Supervisor via internal bridge. Specifying URL/Token is optional.'}
              </p>
            </div>
          )}

          {(haError || diagnostics) && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'tr' ? 'Bağlantı Tanılama Özeti' : 'Connection Diagnostics'}
              </div>
              {haError && <p className="mt-1 text-red-700 dark:text-red-400">{haError}</p>}
              {diagnostics && (
                <div className="mt-1.5 grid grid-cols-1 gap-1 font-mono text-[11px] sm:grid-cols-2">
                  <span>Core /api/config: {diagnostics.coreConfigStatus ?? diagnostics.coreConfigError ?? '—'}</span>
                  <span>Core /api/states: {diagnostics.coreStatesStatus ?? diagnostics.coreStatesError ?? '—'}</span>
                  <span>Supervisor /host/info: {diagnostics.supervisorHostStatus ?? diagnostics.supervisorHostError ?? '—'}</span>
                  <span>Supervisor /core/stats: {diagnostics.supervisorCoreStatsStatus ?? '—'}</span>
                  <span>Supervisor /addons: {diagnostics.supervisorAddonsStatus ?? '—'}</span>
                  <span>MariaDB: {diagnostics.mariadbConnected ? 'OK' : (diagnostics.mariadbError || '—')}</span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ha-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Home Assistant URL {isHaAddon ? (lang === 'tr' ? '(İsteğe Bağlı)' : '(Optional)') : ''}
              </label>
              <input
                id="ha-url"
                type="url"
                value={draft.haUrl}
                onChange={(e) => setDraft({ ...draft, haUrl: e.target.value })}
                placeholder={isHaAddon ? 'http://supervisor/core' : 'http://homeassistant.local:8123'}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="ha-notify-service" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {lang === 'tr' ? 'Notify Servisi' : 'Notify Service'}
              </label>
              <input
                id="ha-notify-service"
                type="text"
                value={draft.haNotifyService}
                onChange={(e) => setDraft({ ...draft, haNotifyService: e.target.value })}
                placeholder="notify.mobile_app"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ha-token" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'tr' ? 'Home Assistant Uzun Ömürlü Erişim Jetonu (Long-Lived Token)' : 'Home Assistant Long-Lived Access Token'}{' '}
              {isHaAddon ? (lang === 'tr' ? '(İsteğe Bağlı)' : '(Optional)') : ''}
            </label>
            <input
              id="ha-token"
              type="password"
              value={draft.haToken}
              onChange={(e) => setDraft({ ...draft, haToken: e.target.value })}
              placeholder={isHaAddon ? 'Dahili Supervisor Token otomatik kullanılır' : 'eyJhbGciOi...'}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{lang === 'tr' ? 'Ayarları Kaydet ve Canlı Bağlan' : 'Save & Connect Live'}</span>
            </button>

            <button
              type="button"
              disabled={busy || (!isHaAddon && (!draft.haUrl || !draft.haToken))}
              onClick={handleTestPush}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{lang === 'tr' ? 'HA Test Bildirimi Gönder' : 'Send Test HA Alert'}</span>
            </button>

            <button
              type="button"
              disabled={busy || (!isHaAddon && (!draft.haUrl || !draft.haToken))}
              onClick={handlePullLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              <span>{lang === 'tr' ? 'HA Hata Günlüklerini Çek' : 'Fetch Live HA Logs'}</span>
            </button>
          </div>

          {statusMsg && (
            <p
              role="status"
              className={`text-xs font-medium ${
                statusMsg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
              }`}
            >
              {statusMsg.text}
            </p>
          )}
        </section>
      </form>
    </div>
  );
}
