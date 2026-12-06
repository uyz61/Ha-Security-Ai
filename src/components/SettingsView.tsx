import { BellRing, CheckCircle2, CloudDownload, RefreshCw, Send } from 'lucide-react';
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
  onSaveAndTest: (next: HubSettings) => Promise<{ ok: boolean; message: string }>;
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
  onSaveAndTest,
  onTestHaNotify,
  onPullHaLogs,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<HubSettings>(settings);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await onSaveAndTest(draft);
      setStatusMsg({ ok: res.ok, text: res.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleTestPush() {
    setBusy(true);
    setStatusMsg(null);
    try {
      await onSaveAndTest(draft);
      const res = await onTestHaNotify();
      setStatusMsg({ ok: res.ok, text: res.message });
    } finally {
      setBusy(false);
    }
  }

  async function handlePullLogs() {
    setBusy(true);
    setStatusMsg(null);
    try {
      await onSaveAndTest(draft);
      const res = await onPullHaLogs();
      setStatusMsg({ ok: res.ok, text: res.message });
    } finally {
      setBusy(false);
    }
  }

  const tr = lang === 'tr';

  return (
    <div className="max-w-3xl space-y-6">
      <div className="border-b-2 border-[var(--retro-border)]/25 pb-4">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--retro-ink)]">
          {tr ? 'Sistem & Bildirim Ayarları' : 'System & Notification Settings'}
        </h1>
        <p className="mt-1 text-sm text-[var(--retro-muted)]">
          {tr
            ? 'Home Assistant bağlantısını, bildirim köprüsünü ve Gemini AI otomatik çözümünü yapılandırın.'
            : 'Configure Home Assistant connection, notification bridge, and Gemini AI auto-diagnosis.'}
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <section className="retro-panel space-y-4 p-5">
          <h2 className="font-display text-lg font-bold text-[var(--retro-ink)]">
            {tr ? 'Genel & AI Otomasyonu' : 'General & AI Automation'}
          </h2>

          <div className="flex items-center justify-between gap-4 border-b border-[var(--retro-border)]/20 pb-3">
            <div>
              <label htmlFor="toggle-auto-diagnose" className="cursor-pointer text-sm font-semibold text-[var(--retro-ink)]">
                {tr ? 'Yeni arızalarda otomatik Gemini AI analizi' : 'Auto-diagnose new faults with Gemini AI'}
              </label>
              <p className="text-xs text-[var(--retro-muted)]">
                {tr
                  ? 'Bir arıza algılandığında veya eklendiğinde anında kök neden ve çözüm önerisi üretir.'
                  : 'Automatically generates root cause and resolution steps when a fault occurs.'}
              </p>
            </div>
            <input
              id="toggle-auto-diagnose"
              type="checkbox"
              checked={draft.autoDiagnoseOnFault}
              onChange={(e) => setDraft({ ...draft, autoDiagnoseOnFault: e.target.checked })}
              aria-label={tr ? 'Otomatik Gemini analizi' : 'Auto Gemini diagnosis'}
              className="h-4 w-4 accent-[#D94E1F]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[var(--retro-ink)]">
                {tr ? 'Arayüz Dili & Tema' : 'Interface Language & Theme'}
              </p>
              <p className="text-xs text-[var(--retro-muted)]">
                {tr ? 'Gemini AI yanıtları seçilen dilde üretilir.' : 'Gemini AI outputs follow the selected language.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeLang(tr ? 'en' : 'tr')}
                className="retro-btn px-3 py-1.5 text-xs font-semibold"
              >
                {tr ? 'Dil: Türkçe (EN)' : 'Language: English (TR)'}
              </button>
              <button
                type="button"
                onClick={onToggleDarkMode}
                className="retro-btn px-3 py-1.5 text-xs font-semibold"
              >
                {darkMode ? (tr ? 'Açık Tema' : 'Light Mode') : tr ? 'Koyu Tema' : 'Dark Mode'}
              </button>
            </div>
          </div>
        </section>

        <section className="retro-panel space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#D94E1F] dark:text-amber-400" />
              <h2 className="font-display text-lg font-bold text-[var(--retro-ink)]">
                {tr ? 'Canlı Home Assistant Bağlantısı' : 'Live Home Assistant Connection'}
              </h2>
            </div>
            <span
              className={`font-mono text-xs font-semibold ${
                haConnected
                  ? 'text-emerald-800 dark:text-emerald-400'
                  : isHaAddon
                    ? 'text-[#116D6E] dark:text-teal-300'
                    : 'text-[var(--retro-muted)]'
              }`}
            >
              {haConnected
                ? tr ? 'CANLI BAĞLI' : 'LIVE CONNECTED'
                : isHaAddon
                  ? tr ? 'EKLENTİ KÖPRÜSÜ' : 'ADD-ON BRIDGE'
                  : tr ? 'BAĞLI DEĞİL' : 'DISCONNECTED'}
            </span>
          </div>

          {isHaAddon && (
            <div className="retro-well border border-[#116D6E]/45 p-3 text-xs text-[var(--retro-ink)]">
              <p className="font-semibold text-[#116D6E] dark:text-teal-300">
                {tr ? 'Home Assistant Eklenti Dahili Köprüsü Etkin' : 'Home Assistant Add-on Internal Bridge Enabled'}
              </p>
              <p className="mt-0.5 text-[var(--retro-muted)]">
                {tr
                  ? 'Eklenti dahili Supervisor/Core köprüsü üzerinden bağlanır. Harici bir adres gerekmedikçe URL ve Token alanlarını boş bırakın.'
                  : 'The add-on connects via the internal Supervisor/Core bridge. Leave URL and Token blank unless targeting an external instance.'}
              </p>
            </div>
          )}

          {(haError || diagnostics) && (
            <div className="retro-well p-3 text-xs text-[var(--retro-ink)]">
              <div className="font-display text-sm font-bold text-[var(--retro-ink)]">
                {tr ? 'Bağlantı Tanılama Özeti' : 'Connection Diagnostics'}
              </div>
              {haError && <p className="mt-1 text-red-700 dark:text-red-400">{haError}</p>}
              {diagnostics && (
                <div className="mt-2 grid grid-cols-1 gap-1.5 font-mono text-[11px] text-[var(--retro-muted)] sm:grid-cols-2">
                  <span>Core /api/config: {diagnostics.coreConfigStatus ?? diagnostics.coreConfigError ?? '—'}</span>
                  <span>Core /api/states: {diagnostics.coreStatesStatus ?? diagnostics.coreStatesError ?? '—'}</span>
                  <span>Supervisor /host/info: {diagnostics.supervisorHostStatus ?? diagnostics.supervisorHostError ?? '—'}</span>
                  <span>Supervisor /core/stats: {diagnostics.supervisorCoreStatsStatus ?? diagnostics.supervisorCoreStatsError ?? '—'}</span>
                  <span>Supervisor /addons: {diagnostics.supervisorAddonsStatus ?? diagnostics.supervisorAddonsError ?? '—'}</span>
                  <span>Supervisor /backups: {diagnostics.supervisorBackupsStatus ?? diagnostics.supervisorBackupsError ?? '—'}</span>
                  <span>MariaDB: {diagnostics.mariadbConnected ? 'OK' : diagnostics.mariadbError || '—'}</span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ha-url" className="block text-xs font-semibold text-[var(--retro-ink)]">
                Home Assistant URL {isHaAddon ? (tr ? '(İsteğe Bağlı)' : '(Optional)') : ''}
              </label>
              <input
                id="ha-url"
                type="url"
                value={draft.haUrl}
                onChange={(e) => setDraft({ ...draft, haUrl: e.target.value })}
                placeholder={isHaAddon ? 'http://supervisor/core' : 'http://192.168.1.x:8123'}
                className="retro-input mt-1 w-full px-3 py-2 font-mono text-xs"
              />
              {/^https:\/\/[^/]+:8123\/?$/i.test(draft.haUrl.trim()) && (
                <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-400">
                  {tr
                    ? 'Uyarı: Home Assistant varsayılan 8123 portunda genellikle HTTPS yerine http:// kullanır. SSL paket hatası alırsanız http:// yapın.'
                    : 'Note: Port 8123 usually serves plain http:// rather than https://. Switch to http:// if you see an SSL packet error.'}
                </p>
              )}
              {isHaAddon && draft.haUrl.trim() !== '' && (
                <p className="mt-1 text-[11px] text-[var(--retro-muted)]">
                  {tr
                    ? 'İpucu: Eklenti içindeyken URL ve Token alanlarını temizleyip kaydetmek en kararlı dahili bağlantıyı sağlar.'
                    : 'Tip: Leaving URL and Token empty inside the add-on uses the most reliable internal Supervisor bridge.'}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="ha-notify-service" className="block text-xs font-semibold text-[var(--retro-ink)]">
                {tr ? 'Notify Servisi' : 'Notify Service'}
              </label>
              <input
                id="ha-notify-service"
                type="text"
                value={draft.haNotifyService}
                onChange={(e) => setDraft({ ...draft, haNotifyService: e.target.value })}
                placeholder="notify.mobile_app"
                className="retro-input mt-1 w-full px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ha-token" className="block text-xs font-semibold text-[var(--retro-ink)]">
              {tr ? 'Home Assistant Uzun Ömürlü Erişim Jetonu (Long-Lived Token)' : 'Home Assistant Long-Lived Access Token'}{' '}
              {isHaAddon ? (tr ? '(İsteğe Bağlı)' : '(Optional)') : ''}
            </label>
            <input
              id="ha-token"
              type="password"
              value={draft.haToken}
              onChange={(e) => setDraft({ ...draft, haToken: e.target.value })}
              placeholder={isHaAddon ? 'Dahili Supervisor Token otomatik kullanılır' : 'eyJhbGciOi...'}
              className="retro-input mt-1 w-full px-3 py-2 font-mono text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="retro-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {busy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{tr ? 'Kaydet ve Bağlantıyı Test Et' : 'Save & Test Connection'}</span>
            </button>

            <button
              type="button"
              disabled={busy || (!isHaAddon && (!draft.haUrl || !draft.haToken))}
              onClick={handleTestPush}
              className="retro-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{tr ? 'Test Bildirimi Gönder' : 'Send Test Alert'}</span>
            </button>

            <button
              type="button"
              disabled={busy || (!isHaAddon && (!draft.haUrl || !draft.haToken))}
              onClick={handlePullLogs}
              className="retro-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              <span>{tr ? 'Günlükleri Çek' : 'Fetch Live Logs'}</span>
            </button>
          </div>

          {statusMsg && (
            <p
              role="status"
              className={`text-xs font-semibold ${
                statusMsg.ok ? 'text-emerald-800 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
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
