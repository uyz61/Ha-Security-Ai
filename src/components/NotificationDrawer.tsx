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
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]" role="dialog" aria-modal="true" aria-label={t.notifications}>
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.notifications}
            </h2>
          </div>
          <button
            type="button"
            aria-label={lang === 'tr' ? 'Bildirim panelini kapat' : 'Close notifications'}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-950">
          {browserPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={onRequestBrowserPush}
              className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-400"
            >
              {browserPermission === 'granted' ? t.browserPushOn : t.browserPushOff}
            </button>
          )}
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>{t.markAllRead}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.noNotifications}
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                className={`p-4 transition-colors ${
                  item.read ? 'bg-white dark:bg-slate-900' : 'bg-sky-50/50 dark:bg-sky-950/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{MODULE_LABELS[lang][item.module]}</span>
                  <span className="font-mono tabular-nums">
                    {new Date(item.createdAt).toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-US')}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.message}
                </p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {item.channels.join(' · ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenFault(item.faultId, item.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-700"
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
