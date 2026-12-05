import { RefreshCw, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Tone } from '../lib/systemHubEngine';
import { CardMiniScene, type SceneKind } from './HubIllustrations';

interface HubCardProps {
  title: string;
  subtitle: string;
  statusText: string;
  tone: Tone;
  scene: SceneKind;
  icon: ReactNode;
  dark: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  onAiDiagnose?: () => void;
  aiLabel?: string;
  headerAction?: ReactNode;
  children: ReactNode;
}

const TONE_ACCENT: Record<Tone, { icon: string; dot: string; text: string }> = {
  bad: {
    icon: 'text-[#d1383e] dark:text-red-400 ring-red-500/20',
    dot: 'bg-[#e5484d]',
    text: 'text-[#a1272b] dark:text-red-300',
  },
  warn: {
    icon: 'text-[#c98109] dark:text-amber-400 ring-amber-500/25',
    dot: 'bg-[#f5a623]',
    text: 'text-[#8a5500] dark:text-amber-300',
  },
  info: {
    icon: 'text-[#2563eb] dark:text-sky-400 ring-sky-500/25',
    dot: 'bg-[#2f80ed]',
    text: 'text-[#1d4ed8] dark:text-sky-300',
  },
  good: {
    icon: 'text-[#2e7d32] dark:text-emerald-400 ring-emerald-500/25',
    dot: 'bg-[#43a047]',
    text: 'text-[#256b29] dark:text-emerald-300',
  },
};

export function HubCard({
  title,
  subtitle,
  statusText,
  tone,
  scene,
  icon,
  dark,
  onRefresh,
  refreshing,
  onAiDiagnose,
  aiLabel,
  headerAction,
  children,
}: HubCardProps) {
  const accent = TONE_ACCENT[tone];

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      {/* Illustrated 90px Banner */}
      <div className="relative flex h-[90px] items-center bg-gradient-to-r from-[#f4f7fb] via-[#eef2f7] to-[#e4eaf2] px-4 pb-2.5 dark:from-[#222a3a] dark:via-[#1c2230] dark:to-[#161b27]">
        {/* Scene Art Right */}
        <div className="pointer-events-none absolute right-0 bottom-[8px]">
          <CardMiniScene scene={scene} tone={tone} dark={dark} />
        </div>

        {/* Bottom Ground Strip */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[8px] border-t border-[#b5bbc2] bg-[#9aa1a9] dark:border-[#374151] dark:bg-[#2c323b]" />

        {/* Frosted Top-Right Action Buttons */}
        <div className="absolute top-2 right-2.5 z-10 flex items-center gap-1.5">
          {onAiDiagnose && (
            <button
              type="button"
              onClick={onAiDiagnose}
              title={aiLabel || 'Gemini AI'}
              className="inline-flex h-6 items-center gap-1 rounded-full bg-white/70 px-2 text-[11px] font-semibold text-sky-800 ring-1 ring-white/80 backdrop-blur-xs transition-colors hover:bg-white dark:bg-white/12 dark:text-sky-200 dark:ring-white/20 dark:hover:bg-white/20"
            >
              <Sparkles className="h-3 w-3" />
              <span className="hidden sm:inline">{aiLabel || 'Gemini AI'}</span>
            </button>
          )}
          {headerAction}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              aria-label={`Refresh ${title}`}
              className="grid h-6 w-6 place-items-center rounded-full bg-white/65 text-[#33506b] ring-1 ring-white/80 backdrop-blur-xs transition-colors hover:bg-white dark:bg-white/12 dark:text-slate-100 dark:ring-white/20 dark:hover:bg-white/20"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>

        {/* Left Header Content */}
        <div className="relative z-1 flex min-w-0 items-center gap-3 pr-24">
          <div
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/70 ring-1 dark:bg-white/10 ${accent.icon}`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h3 className="text-[15px] font-bold tracking-tight text-[#0d2a45] dark:text-white truncate">
                {title}
              </h3>
              <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${accent.text}`}>
                <span className={`h-2 w-2 rounded-full ${accent.dot}`} />
                <span>{statusText}</span>
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#3b5b78] dark:text-slate-300/85">
              {subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex-1 space-y-2.5 p-3.5">{children}</div>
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
      ? 'bg-[#f6e9e9] text-[#8a2327] dark:bg-red-950/35 dark:text-red-200'
      : tone === 'warn'
        ? 'bg-[#f4ece2] text-[#7a5009] dark:bg-amber-950/30 dark:text-amber-200'
        : tone === 'good'
          ? 'bg-[#e7f1e8] text-[#1f5e23] dark:bg-emerald-950/30 dark:text-emerald-200'
          : 'bg-[#eef0f2] text-slate-800 dark:bg-slate-800/75 dark:text-slate-200';

  if (horizontal) {
    return (
      <div className={`flex items-center gap-3 rounded-xl px-3.5 py-3 ${boxTone}`}>
        {icon && <div className="shrink-0">{icon}</div>}
        <div className="min-w-0">
          <div className="font-mono text-xl font-bold leading-tight tabular-nums">{value}</div>
          <div className="truncate text-xs opacity-80">{label}</div>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-xl px-3 py-2.5 text-center ${boxTone}`}>
      <div className="font-mono text-xl font-bold leading-tight tabular-nums">{value}</div>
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
      ? 'bg-[#f6e9e9] dark:bg-red-950/35'
      : tone === 'warn'
        ? 'bg-[#f5eedc] dark:bg-amber-950/30'
        : tone === 'good'
          ? 'bg-[#e7f1e8] dark:bg-emerald-950/30'
          : tone === 'info'
            ? 'bg-[#eaf2fc] dark:bg-sky-950/30'
            : 'bg-[#f1f3f5] dark:bg-slate-800/65';

  const iconBg =
    tone === 'bad'
      ? 'bg-[#ead2d2] text-[#c9373d] dark:bg-red-900/50 dark:text-red-300'
      : tone === 'warn'
        ? 'bg-[#ecdcb8] text-[#bd7b06] dark:bg-amber-900/50 dark:text-amber-300'
        : tone === 'good'
          ? 'bg-[#cfe3d1] text-[#2e7d32] dark:bg-emerald-900/50 dark:text-emerald-300'
          : tone === 'info'
            ? 'bg-[#d4e4f7] text-[#2563eb] dark:bg-sky-900/50 dark:text-sky-300'
            : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700/70 dark:text-slate-300';

  const rightColor =
    tone === 'bad'
      ? 'text-[#9b2428] dark:text-red-300'
      : tone === 'warn'
        ? 'text-[#875303] dark:text-amber-300'
        : tone === 'good'
          ? 'text-[#256b29] dark:text-emerald-300'
          : tone === 'info'
            ? 'text-[#1d4ed8] dark:text-sky-300'
            : 'text-slate-700 dark:text-slate-300';

  return (
    <div className={`flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 ${rowStyles}`}>
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {leading}
        <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${iconBg}`}>
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div
            className={`truncate text-sm font-semibold text-slate-900 dark:text-slate-100 ${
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
