import { RefreshCw, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Tone } from '../lib/systemHubEngine';
import type { SceneKind } from './HubIllustrations';

interface HubCardProps {
  title: string;
  subtitle: string;
  statusText: string;
  tone: Tone;
  scene?: SceneKind;
  icon: ReactNode;
  dark?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  onAiDiagnose?: () => void;
  aiLabel?: string;
  headerAction?: ReactNode;
  children: ReactNode;
}

const TONE_ACCENT: Record<Tone, { icon: string; dot: string; text: string }> = {
  bad: {
    icon: 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400',
    dot: 'bg-red-500',
    text: 'text-red-700 dark:text-red-300',
  },
  warn: {
    icon: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400',
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-300',
  },
  info: {
    icon: 'bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400',
    dot: 'bg-sky-500',
    text: 'text-sky-700 dark:text-sky-300',
  },
  good: {
    icon: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
    dot: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
};

export function HubCard({
  title,
  subtitle,
  statusText,
  tone,
  icon,
  onRefresh,
  refreshing,
  onAiDiagnose,
  aiLabel,
  headerAction,
  children,
}: HubCardProps) {
  const accent = TONE_ACCENT[tone];

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
        <div className="flex min-w-0 items-center gap-3">
          <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${accent.icon}`}>
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h3 className="truncate text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {title}
              </h3>
              <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${accent.text}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${accent.dot}`} aria-hidden="true" />
                <span>{statusText}</span>
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onAiDiagnose && (
            <button
              type="button"
              onClick={onAiDiagnose}
              title={aiLabel || 'Gemini AI'}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-100 dark:border-sky-800/80 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/60 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{aiLabel || 'Gemini AI'}</span>
            </button>
          )}
          {headerAction}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              aria-label={`Refresh ${title}`}
              title={`Refresh ${title}`}
              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-2.5 p-4">{children}</div>
    </section>
  );
}

interface HubStatBoxProps {
  value: string | number;
  label: string;
  tone?: 'bad' | 'warn' | 'good' | 'neutral';
  icon?: ReactNode;
  horizontal?: boolean;
}

export function HubStatBox({ value, label, tone = 'neutral', icon, horizontal = false }: HubStatBoxProps) {
  const boxTone =
    tone === 'bad'
      ? 'bg-red-50/80 text-red-900 dark:bg-red-950/35 dark:text-red-200'
      : tone === 'warn'
        ? 'bg-amber-50/80 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
        : tone === 'good'
          ? 'bg-emerald-50/80 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
          : 'bg-slate-100/80 text-slate-800 dark:bg-slate-800/70 dark:text-slate-200';

  if (horizontal) {
    return (
      <div className={`flex items-center gap-3 rounded-lg px-3.5 py-2.5 ${boxTone}`}>
        {icon && <div className="shrink-0">{icon}</div>}
        <div className="min-w-0">
          <div className="font-mono text-lg font-semibold leading-tight tabular-nums">{value}</div>
          <div className="truncate text-xs opacity-80">{label}</div>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-lg px-3 py-2.5 text-center ${boxTone}`}>
      <div className="font-mono text-lg font-semibold leading-tight tabular-nums">{value}</div>
      <div className="mt-0.5 truncate text-xs opacity-80">{label}</div>
    </div>
  );
}

interface HubRowProps {
  tone?: 'bad' | 'warn' | 'good' | 'info' | 'neutral';
  icon: ReactNode;
  primary: string;
  secondary?: string;
  rightPrimary?: string;
  rightSecondary?: string;
  monoPrimary?: boolean;
  action?: ReactNode;
  leading?: ReactNode;
}

export function HubRow({
  tone = 'neutral',
  icon,
  primary,
  secondary,
  rightPrimary,
  rightSecondary,
  monoPrimary = false,
  action,
  leading,
}: HubRowProps) {
  const rowStyles =
    tone === 'bad'
      ? 'bg-red-50/80 dark:bg-red-950/35'
      : tone === 'warn'
        ? 'bg-amber-50/80 dark:bg-amber-950/30'
        : tone === 'good'
          ? 'bg-emerald-50/80 dark:bg-emerald-950/30'
          : tone === 'info'
            ? 'bg-sky-50/80 dark:bg-sky-950/30'
            : 'bg-slate-100/75 dark:bg-slate-800/60';

  const iconBg =
    tone === 'bad'
      ? 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300'
      : tone === 'warn'
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
        : tone === 'good'
          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
          : tone === 'info'
            ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300'
            : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700/70 dark:text-slate-300';

  const rightColor =
    tone === 'bad'
      ? 'text-red-800 dark:text-red-300'
      : tone === 'warn'
        ? 'text-amber-800 dark:text-amber-300'
        : tone === 'good'
          ? 'text-emerald-800 dark:text-emerald-300'
          : tone === 'info'
            ? 'text-sky-800 dark:text-sky-300'
            : 'text-slate-700 dark:text-slate-300';

  return (
    <div className={`flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 ${rowStyles}`}>
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {leading}
        <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${iconBg}`}>
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div
            className={`truncate text-sm font-medium text-slate-900 dark:text-slate-100 ${
              monoPrimary ? 'font-mono text-[13px]' : ''
            }`}
          >
            {primary}
          </div>
          {secondary && (
            <div className="truncate text-xs text-slate-600 dark:text-slate-400">{secondary}</div>
          )}
        </div>
      </div>

      {(rightPrimary || rightSecondary || action) && (
        <div className="flex shrink-0 items-center gap-2">
          {(rightPrimary || rightSecondary) && (
            <div className="text-right">
              {rightPrimary && (
                <div className={`text-xs font-semibold whitespace-nowrap ${rightColor}`}>{rightPrimary}</div>
              )}
              {rightSecondary && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {rightSecondary}
                </div>
              )}
            </div>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
