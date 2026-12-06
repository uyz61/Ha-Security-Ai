import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { MODULE_LABELS, UI_COPY } from '../lib/i18n';
import { FAULT_SCENARIO_PRESETS } from '../lib/seedData';
import {
  filterAndSortFaults,
  type FaultRecord,
  type FaultSeverity,
  type Language,
  type ModuleId,
} from '../lib/systemHubEngine';

interface FaultsAndAlertsViewProps {
  lang: Language;
  faults: FaultRecord[];
  selectedFaultId: string | null;
  analyzingFaultId: string | null;
  batchAnalyzing: boolean;
  aiError: string | null;
  onClearAiError?: () => void;
  onSelectFault: (faultId: string) => void;
  onAnalyzeFault: (fault: FaultRecord) => Promise<void>;
  onAnalyzeAllOpen: () => Promise<void>;
  onResendNotification: (fault: FaultRecord) => void;
  onToggleResolved: (faultId: string) => void;
  onCreateFault: (payload: {
    module: ModuleId;
    integration: string;
    severity: FaultSeverity;
    title: string;
    rawError: string;
    autoAnalyze: boolean;
  }) => Promise<void>;
}

const ALL_MODULES: ModuleId[] = [
  'system',
  'containers',
  'database',
  'security',
  'logs',
  'watchdog',
  'automations',
  'marketplace',
  'backups',
  'purge',
  'silent',
  'batteries',
  'git_sync',
  'orphans',
];

export function FaultsAndAlertsView({
  lang,
  faults,
  selectedFaultId,
  analyzingFaultId,
  batchAnalyzing,
  aiError,
  onClearAiError,
  onSelectFault,
  onAnalyzeFault,
  onAnalyzeAllOpen,
  onResendNotification,
  onToggleResolved,
  onCreateFault,
}: FaultsAndAlertsViewProps) {
  const t = UI_COPY[lang];
  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | FaultSeverity>('all');
  const [statusFilter, setStatusFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New fault form state
  const [newModule, setNewModule] = useState<ModuleId>('logs');
  const [newIntegration, setNewIntegration] = useState('Home Assistant Core');
  const [newSeverity, setNewSeverity] = useState<FaultSeverity>('critical');
  const [newTitle, setNewTitle] = useState('');
  const [newRawError, setNewRawError] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const visibleFaults = filterAndSortFaults(faults, query, severityFilter, statusFilter);
  const activeFault =
    visibleFaults.find((f) => f.id === selectedFaultId) ??
    faults.find((f) => f.id === selectedFaultId) ??
    visibleFaults[0] ??
    null;

  const openUnanalyzedCount = faults.filter((f) => !f.resolved && !f.diagnosis).length;

  function applyPreset(presetId: string) {
    const preset = FAULT_SCENARIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setNewModule(preset.module);
    setNewIntegration(preset.integration);
    setNewSeverity(preset.severity);
    setNewTitle(lang === 'tr' ? preset.titleTr : preset.titleEn);
    setNewRawError(preset.rawError);
    setFormError(null);
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newRawError.trim()) {
      setFormError(
        lang === 'tr'
          ? 'Lütfen arıza başlığını ve hata günlüğünü eksiksiz doldurun.'
          : 'Please enter both a fault title and error log output.'
      );
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      await onCreateFault({
        module: newModule,
        integration: newIntegration.trim() || 'System Hub',
        severity: newSeverity,
        title: newTitle.trim(),
        rawError: newRawError.trim(),
        autoAnalyze: true,
      });
      setNewTitle('');
      setNewRawError('');
      setShowCreateForm(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {t.navAlerts}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {lang === 'tr'
              ? 'Oluşan arızalar Gemini AI ile analiz edilir, bildirim gönderilir ve adım adım çözüm önerilir.'
              : 'Faults are diagnosed by Gemini AI, dispatched as notifications, and paired with step-by-step fixes.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={batchAnalyzing || openUnanalyzedCount === 0}
            onClick={onAnalyzeAllOpen}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <span>
              {batchAnalyzing
                ? t.analyzing
                : `${t.scanAllOpen} (${openUnanalyzedCount})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{t.addFault}</span>
          </button>
        </div>
      </div>

      {/* Real API Error Banner (never masked) */}
      {aiError && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            <div className="min-w-0">
              <p className="font-semibold">
                {lang === 'tr' ? 'Gemini AI analizi tamamlanamadı' : 'Gemini AI diagnosis failed'}
              </p>
              <p className="mt-0.5 break-words text-xs opacity-90">{aiError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {activeFault && !activeFault.diagnosis && (
              <button
                type="button"
                disabled={analyzingFaultId === activeFault.id}
                onClick={() => onAnalyzeFault(activeFault)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-800 hover:bg-red-100/60 disabled:opacity-50 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{lang === 'tr' ? 'Tekrar Dene' : 'Retry'}</span>
              </button>
            )}
            {onClearAiError && (
              <button
                type="button"
                onClick={onClearAiError}
                aria-label={lang === 'tr' ? 'Hatayı kapat' : 'Dismiss error'}
                className="rounded p-1 text-red-700 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fault Injection / Custom Log Submission Form */}
      {showCreateForm && (
        <form
          onSubmit={handleFormSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.newFaultTitle}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">{t.presetLabel}:</span>
              {FAULT_SCENARIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-600 whitespace-nowrap"
                >
                  {lang === 'tr' ? preset.labelTr : preset.labelEn}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="fault-module" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.customModuleLabel}
              </label>
              <select
                id="fault-module"
                value={newModule}
                onChange={(e) => setNewModule(e.target.value as ModuleId)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {ALL_MODULES.map((mod) => (
                  <option key={mod} value={mod}>
                    {MODULE_LABELS[lang][mod]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fault-integration" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.customIntegrationLabel}
              </label>
              <input
                id="fault-integration"
                type="text"
                value={newIntegration}
                onChange={(e) => setNewIntegration(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="fault-severity" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.customSeverityLabel}
              </label>
              <select
                id="fault-severity"
                value={newSeverity}
                onChange={(e) => setNewSeverity(e.target.value as FaultSeverity)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="critical">{t.critical}</option>
                <option value="warning">{t.warning}</option>
                <option value="info">{t.info}</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fault-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.customTitleLabel}
            </label>
            <input
              id="fault-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={lang === 'tr' ? 'Örn: ZHA Zigbee koordinatör zaman aşımı' : 'e.g. ZHA Zigbee coordinator timeout'}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="fault-raw-error" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.customRawErrorLabel}
            </label>
            <textarea
              id="fault-raw-error"
              rows={3}
              value={newRawError}
              onChange={(e) => setNewRawError(e.target.value)}
              placeholder="Logger: homeassistant.components.zha ..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {formError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{formError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{submitting ? t.analyzing : t.submitAndAnalyze}</span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <label htmlFor="fault-search" className="sr-only">
            {t.searchFaultsPlaceholder}
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="fault-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchFaultsPlaceholder}
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
            {(['open', 'resolved', 'all'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {status === 'open' ? t.filterOpen : status === 'resolved' ? t.filterResolved : t.filterAll}
              </button>
            ))}
          </div>

          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
            {(['all', 'critical', 'warning'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  severityFilter === sev
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {sev === 'all' ? t.filterAll : sev === 'critical' ? t.critical : t.warning}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Split Pane: Fault List + Gemini AI Resolution Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left List */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {lang === 'tr' ? 'Arıza Kuyruğu' : 'Fault Queue'} ·{' '}
            <span className="font-mono tabular-nums">{visibleFaults.length}</span>
          </div>

          {visibleFaults.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">{t.noFaultsFound}</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSeverityFilter('all');
                  setStatusFilter('all');
                }}
                className="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                {t.resetFilters}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {visibleFaults.map((fault) => {
                const isSelected = activeFault?.id === fault.id;
                return (
                  <button
                    key={fault.id}
                    type="button"
                    onClick={() => onSelectFault(fault.id)}
                    className={`w-full px-4 py-3.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-sky-50/70 dark:bg-sky-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                        <span
                          className={`font-semibold ${
                            fault.resolved
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : fault.severity === 'critical'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {fault.resolved
                            ? t.filterResolved
                            : fault.severity === 'critical'
                              ? t.critical
                              : t.warning}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{fault.integration}</span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {fault.occurrences}×
                      </span>
                    </div>

                    <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {fault.title}
                    </p>

                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>{MODULE_LABELS[lang][fault.module]}</span>
                      <span className={fault.diagnosis ? 'text-sky-700 font-medium dark:text-sky-400' : ''}>
                        {fault.diagnosis
                          ? lang === 'tr'
                            ? 'AI Çözümü Hazır'
                            : 'AI Solution Ready'
                          : lang === 'tr'
                            ? 'Analiz Bekliyor'
                            : 'Pending AI'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Inspector */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {!activeFault ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.noFaultsFound}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Fault Heading & Actions */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    {activeFault.severity === 'critical' ? (
                      <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    )}
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {activeFault.integration}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{MODULE_LABELS[lang][activeFault.module]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(activeFault.timestamp).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US')}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {activeFault.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onResendNotification(activeFault)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    <span>{t.sendNotification}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleResolved(activeFault.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      activeFault.resolved
                        ? 'border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {activeFault.resolved ? <RotateCcw className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    <span>{activeFault.resolved ? t.reopenFault : t.markResolved}</span>
                  </button>
                </div>
              </div>

              {/* Raw Error Log Block */}
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <Terminal className="h-3.5 w-3.5" />
                  <span>{lang === 'tr' ? 'Ham Hata Günlüğü' : 'Raw Error Log'}</span>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                  {activeFault.rawError}
                </pre>
              </div>

              {/* Gemini AI Section */}
              {analyzingFaultId === activeFault.id ? (
                <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50/40 p-5 dark:border-sky-900 dark:bg-sky-950/20">
                  <div className="flex items-center gap-2 text-sm font-medium text-sky-700 dark:text-sky-300">
                    <Sparkles className="h-4 w-4" />
                    <span>{t.analyzing}</span>
                  </div>
                  <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-full rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
              ) : !activeFault.diagnosis ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.noDiagnosisYet}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {t.noDiagnosisHint}
                  </p>
                  <button
                    type="button"
                    onClick={() => onAnalyzeFault(activeFault)}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-700"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>{t.analyzeWithAi}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-5 border-t border-slate-200 pt-5 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <Wrench className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                      <span>{activeFault.diagnosis.shortTitle}</span>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Gemini AI · {activeFault.diagnosis.severityLabel} ·{' '}
                      <span className="font-mono tabular-nums">
                        {new Date(activeFault.diagnosis.analyzedAt).toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-US')}
                      </span>
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {activeFault.diagnosis.summary}
                  </p>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.rootCause}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {activeFault.diagnosis.rootCause}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t.operationalImpact}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {activeFault.diagnosis.impact}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {t.resolutionSteps}
                    </h3>
                    <ol className="mt-2 space-y-2">
                      {activeFault.diagnosis.steps.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-sky-50 font-mono text-xs font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                            {idx + 1}
                          </span>
                          <span className="leading-relaxed">{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {activeFault.diagnosis.fixCommandOrYaml && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {t.yamlOrCommand}
                        </h3>
                        <button
                          type="button"
                          onClick={() => copyText(activeFault.id, activeFault.diagnosis!.fixCommandOrYaml)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {copiedId === activeFault.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-600" />
                              <span>{t.copied}</span>
                            </>
                          ) : (
                            <>
                              <ClipboardCopy className="h-3 w-3" />
                              <span>{t.copySnippet}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 dark:border-slate-800">
                        {activeFault.diagnosis.fixCommandOrYaml}
                      </pre>
                    </div>
                  )}

                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5 dark:border-emerald-900 dark:bg-emerald-950/30">
                    <h3 className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                      {t.verification}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-emerald-800 dark:text-emerald-200">
                      {activeFault.diagnosis.verificationCheck}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
