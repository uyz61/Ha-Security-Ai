import { Bell, CheckCheck, Sparkles, X } from 'lucide-react';
import { MODULE_LABELS, UI_COPY } from '../lib/i18n';
import type { Language, NotificationItem } from '../lib/systemHubEngine';

interface NotificationDrawerProps {
  open: boolean;
  lang: Language;
  notifications: NotificationItem[];
  browserPermission: NotificationPermission | 'unsupported';
  onClose: () => void;
  onMarkAllRead: () => void;
  onOpenFault: (faultId: string, notificationId: string) => void;
  onRequestBrowserPush: () => void;
}

export function NotificationDrawer({
  open,
  lang,
  notifications,
  browserPermission,
  onClose,
  onMarkAllRead,
  onOpenFault,
  onRequestBrowserPush,
}: NotificationDrawerProps) {
  if (!open) return null;
  const t = UI_COPY[lang];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]" role="dialog" aria-modal="true" aria-label={t.notifications}>
      <div className="flex h-full w-full max-w-md flex-col border-l-2 border-[var(--retro-border)] bg-[var(--retro-surface)] text-[var(--retro-ink)]">
        <div className="flex items-center justify-between border-b-2 border-[var(--retro-border)]/25 bg-[var(--retro-well)]/60 px-5 py-4">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#D94E1F] dark:text-amber-400" />
            <h2 className="font-display text-lg font-bold text-[var(--retro-ink)]">
              {t.notifications}
            </h2>
          </div>
          <button
            type="button"
            aria-label={lang === 'tr' ? 'Bildirim panelini kapat' : 'Close notifications'}
            onClick={onClose}
            className="retro-btn p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--retro-border)]/20 bg-[var(--retro-well)] px-5 py-2.5">
          {browserPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={onRequestBrowserPush}
              className="text-xs font-semibold text-[#116D6E] hover:underline dark:text-teal-300"
            >
              {browserPermission === 'granted' ? t.browserPushOn : t.browserPushOff}
            </button>
          )}
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--retro-muted)] hover:text-[var(--retro-ink)]"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>{t.markAllRead}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--retro-border)]/20">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--retro-muted)]">
              {t.noNotifications}
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                className={`p-4 transition-colors ${
                  item.read ? 'bg-[var(--retro-surface)]' : 'bg-[#D94E1F]/8 dark:bg-[#D94E1F]/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-xs text-[var(--retro-muted)]">
                  <span>{MODULE_LABELS[lang][item.module]}</span>
                  <span className="tabular-nums">
                    {new Date(item.createdAt).toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-US')}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-[var(--retro-ink)]">
                  {item.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--retro-muted)]">
                  {item.message}
                </p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[var(--retro-muted)]">
                    {item.channels.join(' · ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenFault(item.faultId, item.id)}
                    className="retro-btn-ai inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{t.viewSolution}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
