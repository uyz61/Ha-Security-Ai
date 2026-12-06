import { RefreshCw, Wrench } from 'lucide-react';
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

const TONE_ACCENT: Record<Tone, { icon: string; text: string }> = {
  bad: {
    icon: 'border border-red-700/60 bg-red-100/80 text-red-800 dark:border-red-500/50 dark:bg-red-950/60 dark:text-red-300',
    text: 'text-red-800 dark:text-red-300',
  },
  warn: {
    icon: 'border border-amber-700/60 bg-amber-100/80 text-amber-900 dark:border-amber-500/50 dark:bg-amber-950/60 dark:text-amber-300',
    text: 'text-amber-800 dark:text-amber-300',
  },
  info: {
    icon: 'border border-teal-800/50 bg-teal-100/70 text-teal-900 dark:border-teal-500/50 dark:bg-teal-950/60 dark:text-teal-300',
    text: 'text-teal-800 dark:text-teal-300',
  },
  good: {
    icon: 'border border-emerald-800/50 bg-emerald-100/75 text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-950/60 dark:text-emerald-300',
    text: 'text-emerald-800 dark:text-emerald-300',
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
    <section className="retro-panel flex flex-col">
      <div className="flex items-start justify-between gap-3 border-b-2 border-[var(--retro-border)]/25 bg-[var(--retro-well)]/60 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-[3px] ${accent.icon}`}>
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h3 className="font-display truncate text-lg font-bold tracking-tight text-[var(--retro-ink)]">
                {title}
              </h3>
              <span className="text-[var(--retro-muted)]" aria-hidden="true">/</span>
              <span className={`font-mono text-xs font-semibold whitespace-nowrap ${accent.text}`}>
                {statusText}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-[var(--retro-muted)]">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onAiDiagnose && (
            <button
              type="button"
              onClick={onAiDiagnose}
              title={aiLabel || 'AI ile Çöz'}
              className="retro-btn-ai inline-flex h-8 items-center gap-1.5 px-2.5 text-xs font-semibold whitespace-nowrap"
            >
              <Wrench className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{aiLabel || 'AI Çöz'}</span>
            </button>
          )}
          {headerAction}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              aria-label={`Refresh ${title}`}
              title={`Refresh ${title}`}
              className="retro-btn grid h-8 w-8 place-items-center"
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
      ? 'border-red-700/45 bg-red-100/70 text-red-900 dark:border-red-500/45 dark:bg-red-950/35 dark:text-red-200'
      : tone === 'warn'
        ? 'border-amber-700/45 bg-amber-100/70 text-amber-900 dark:border-amber-500/45 dark:bg-amber-950/30 dark:text-amber-200'
        : tone === 'good'
          ? 'border-emerald-700/45 bg-emerald-100/65 text-emerald-900 dark:border-emerald-500/45 dark:bg-emerald-950/30 dark:text-emerald-200'
          : 'border-[var(--retro-border)]/35 bg-[var(--retro-well)] text-[var(--retro-ink)]';

  if (horizontal) {
    return (
      <div className={`flex items-center gap-3 rounded-[3px] border px-3.5 py-2.5 ${boxTone}`}>
        {icon && <div className="shrink-0">{icon}</div>}
        <div className="min-w-0">
          <div className="font-mono text-lg font-bold leading-tight tabular-nums">{value}</div>
          <div className="truncate text-xs opacity-85">{label}</div>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-[3px] border px-3 py-2.5 text-center ${boxTone}`}>
      <div className="font-mono text-lg font-bold leading-tight tabular-nums">{value}</div>
      <div className="mt-0.5 truncate text-xs opacity-85">{label}</div>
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
      ? 'border-red-700/40 bg-red-100/60 dark:border-red-500/40 dark:bg-red-950/30'
      : tone === 'warn'
        ? 'border-amber-700/40 bg-amber-100/60 dark:border-amber-500/40 dark:bg-amber-950/25'
        : tone === 'good'
          ? 'border-emerald-700/40 bg-emerald-100/55 dark:border-emerald-500/40 dark:bg-emerald-950/25'
          : tone === 'info'
            ? 'border-teal-800/35 bg-teal-100/50 dark:border-teal-500/40 dark:bg-teal-950/25'
            : 'border-[var(--retro-border)]/30 bg-[var(--retro-well)]/80';

  const iconBg =
    tone === 'bad'
      ? 'bg-red-200/80 text-red-900 dark:bg-red-900/50 dark:text-red-300'
      : tone === 'warn'
        ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-900/50 dark:text-amber-300'
        : tone === 'good'
          ? 'bg-emerald-200/80 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-300'
          : tone === 'info'
            ? 'bg-teal-200/80 text-teal-900 dark:bg-teal-900/50 dark:text-teal-300'
            : 'bg-[var(--retro-surface)] text-[var(--retro-muted)] border border-[var(--retro-border)]/30';

  const rightColor =
    tone === 'bad'
      ? 'text-red-800 dark:text-red-300'
      : tone === 'warn'
        ? 'text-amber-900 dark:text-amber-300'
        : tone === 'good'
          ? 'text-emerald-800 dark:text-emerald-300'
          : tone === 'info'
            ? 'text-teal-800 dark:text-teal-300'
            : 'text-[var(--retro-ink)]';

  return (
    <div className={`flex items-center justify-between gap-2.5 rounded-[3px] border px-3 py-2.5 ${rowStyles}`}>
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {leading}
        <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-[3px] ${iconBg}`}>
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div
            className={`truncate text-sm font-medium text-[var(--retro-ink)] ${
              monoPrimary ? 'font-mono text-[13px]' : ''
            }`}
          >
            {primary}
          </div>
          {secondary && (
            <div className="truncate text-xs text-[var(--retro-muted)]">{secondary}</div>
          )}
        </div>
      </div>

      {(rightPrimary || rightSecondary || action) && (
        <div className="flex shrink-0 items-center gap-2">
          {(rightPrimary || rightSecondary) && (
            <div className="text-right">
              {rightPrimary && (
                <div className={`font-mono text-xs font-semibold whitespace-nowrap ${rightColor}`}>{rightPrimary}</div>
              )}
              {rightSecondary && (
                <div className="font-mono text-[11px] text-[var(--retro-muted)] whitespace-nowrap">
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
