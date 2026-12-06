import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Play,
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
  solvingFaultId: string | null;
  batchAnalyzing: boolean;
  aiError: string | null;
  onClearAiError?: () => void;
  onSelectFault: (faultId: string) => void;
  onAnalyzeFault: (fault: FaultRecord) => Promise<void>;
  onAutoSolveFault: (fault: FaultRecord) => Promise<void>;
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
  solvingFaultId,
  batchAnalyzing,
  aiError,
  onClearAiError,
  onSelectFault,
  onAnalyzeFault,
  onAutoSolveFault,
  onAnalyzeAllOpen,
  onResendNotification,
  onToggleResolved,
  onCreateFault,
}: FaultsAndAlertsViewProps) {
  const t = UI_COPY[lang];
  const tr = lang === 'tr';
  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | FaultSeverity>('all');
  const [statusFilter, setStatusFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
    setNewTitle(tr ? preset.titleTr : preset.titleEn);
    setNewRawError(preset.rawError);
    setFormError(null);
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newRawError.trim()) {
      setFormError(
        tr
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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[var(--retro-border)]/25 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--retro-ink)]">
            {t.navAlerts}
          </h1>
          <p className="mt-1 text-sm text-[var(--retro-muted)]">
            {tr
              ? 'Oluşan arızalar Gemini AI ile analiz edilir, uygun olanlar tek tıklamayla Home Assistant üzerinde otomatik çözülür.'
              : 'Faults are diagnosed by Gemini AI and safe remedies can be executed directly on Home Assistant in one click.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={batchAnalyzing || openUnanalyzedCount === 0}
            onClick={onAnalyzeAllOpen}
            className="retro-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4 text-[#116D6E] dark:text-teal-400" />
            <span>
              {batchAnalyzing
                ? t.analyzing
                : `${t.scanAllOpen} (${openUnanalyzedCount})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="retro-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{t.addFault}</span>
          </button>
        </div>
      </div>

      {/* Real API Error Banner */}
      {aiError && (
        <div
          role="alert"
          className="retro-panel flex flex-wrap items-start justify-between gap-3 border-red-700 bg-red-100/80 px-4 py-3 text-sm text-red-950 dark:border-red-500 dark:bg-red-950/60 dark:text-red-200"
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-400" />
            <div className="min-w-0">
              <p className="font-semibold">
                {tr ? 'Gemini AI analizi tamamlanamadı' : 'Gemini AI diagnosis failed'}
              </p>
              <p className="mt-0.5 break-words text-xs opacity-90">{aiError}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {activeFault && (
              <button
                type="button"
                disabled={analyzingFaultId === activeFault.id || solvingFaultId === activeFault.id}
                onClick={() => onAutoSolveFault(activeFault)}
                className="retro-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{tr ? 'Tekrar Dene' : 'Retry'}</span>
              </button>
            )}
            {onClearAiError && (
              <button
                type="button"
                onClick={onClearAiError}
                aria-label={tr ? 'Hatayı kapat' : 'Dismiss error'}
                className="retro-btn p-1"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fault Injection / Custom Log Submission Form */}
      {showCreateForm && (
        <form onSubmit={handleFormSubmit} className="retro-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--retro-border)]/25 pb-3">
            <h2 className="font-display text-lg font-bold text-[var(--retro-ink)]">
              {t.newFaultTitle}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[var(--retro-muted)] mr-1">{t.presetLabel}:</span>
              {FAULT_SCENARIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="retro-btn px-2.5 py-1 text-xs font-medium whitespace-nowrap"
                >
                  {tr ? preset.labelTr : preset.labelEn}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="fault-module" className="block text-xs font-semibold text-[var(--retro-ink)]">
                {t.customModuleLabel}
              </label>
              <select
                id="fault-module"
                value={newModule}
                onChange={(e) => setNewModule(e.target.value as ModuleId)}
                className="retro-input mt-1 w-full px-3 py-2 text-sm"
              >
                {ALL_MODULES.map((mod) => (
                  <option key={mod} value={mod}>
                    {MODULE_LABELS[lang][mod]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fault-integration" className="block text-xs font-semibold text-[var(--retro-ink)]">
                {t.customIntegrationLabel}
              </label>
              <input
                id="fault-integration"
                type="text"
                value={newIntegration}
                onChange={(e) => setNewIntegration(e.target.value)}
                className="retro-input mt-1 w-full px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="fault-severity" className="block text-xs font-semibold text-[var(--retro-ink)]">
                {t.customSeverityLabel}
              </label>
              <select
                id="fault-severity"
                value={newSeverity}
                onChange={(e) => setNewSeverity(e.target.value as FaultSeverity)}
                className="retro-input mt-1 w-full px-3 py-2 text-sm"
              >
                <option value="critical">{t.critical}</option>
                <option value="warning">{t.warning}</option>
                <option value="info">{t.info}</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fault-title" className="block text-xs font-semibold text-[var(--retro-ink)]">
              {t.customTitleLabel}
            </label>
            <input
              id="fault-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={tr ? 'Örn: ZHA Zigbee koordinatör zaman aşımı' : 'e.g. ZHA Zigbee coordinator timeout'}
              className="retro-input mt-1 w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="fault-raw-error" className="block text-xs font-semibold text-[var(--retro-ink)]">
              {t.customRawErrorLabel}
            </label>
            <textarea
              id="fault-raw-error"
              rows={3}
              value={newRawError}
              onChange={(e) => setNewRawError(e.target.value)}
              placeholder="Logger: homeassistant.components.zha ..."
              className="retro-input mt-1 w-full px-3 py-2 font-mono text-xs"
            />
          </div>

          {formError && (
            <p className="text-xs font-semibold text-red-700 dark:text-red-400">{formError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="retro-btn px-3.5 py-2 text-xs font-semibold"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="retro-btn-ai inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold disabled:opacity-60"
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
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--retro-muted)]" />
          <input
            id="fault-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchFaultsPlaceholder}
            className="retro-input w-full py-2 pl-9 pr-3 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="retro-well flex items-center gap-1 p-1">
            {(['open', 'resolved', 'all'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-[3px] px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-[#D94E1F] text-[#FFFBF2]'
                    : 'text-[var(--retro-muted)] hover:text-[var(--retro-ink)]'
                }`}
              >
                {status === 'open' ? t.filterOpen : status === 'resolved' ? t.filterResolved : t.filterAll}
              </button>
            ))}
          </div>

          <div className="retro-well flex items-center gap-1 p-1">
            {(['all', 'critical', 'warning'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`rounded-[3px] px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  severityFilter === sev
                    ? 'bg-[#26221C] text-[#FBF8F1] dark:bg-[#EFE8D4] dark:text-[#12110E]'
                    : 'text-[var(--retro-muted)] hover:text-[var(--retro-ink)]'
                }`}
              >
                {sev === 'all' ? t.filterAll : sev === 'critical' ? t.critical : t.warning}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Split Pane: Fault List + Gemini AI Auto-Solve Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left List */}
        <div className="retro-panel lg:col-span-5 overflow-hidden">
          <div className="border-b-2 border-[var(--retro-border)]/20 bg-[var(--retro-well)]/70 px-4 py-3 font-mono text-xs font-semibold text-[var(--retro-muted)]">
            {tr ? 'Arıza Kuyruğu' : 'Fault Queue'} ·{' '}
            <span className="tabular-nums text-[var(--retro-ink)]">{visibleFaults.length}</span>
          </div>

          {visibleFaults.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-[var(--retro-muted)]">{t.noFaultsFound}</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSeverityFilter('all');
                  setStatusFilter('all');
                }}
                className="retro-btn mt-3 px-3 py-1.5 text-xs font-semibold"
              >
                {t.resetFilters}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--retro-border)]/20">
              {visibleFaults.map((fault) => {
                const isSelected = activeFault?.id === fault.id;
                return (
                  <button
                    key={fault.id}
                    type="button"
                    onClick={() => onSelectFault(fault.id)}
                    className={`w-full px-4 py-3.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#D94E1F]/12 dark:bg-[#D94E1F]/20'
                        : 'hover:bg-[var(--retro-well)]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-xs">
                      <div className="flex items-center gap-2 text-[var(--retro-muted)]">
                        <span
                          className={`font-semibold ${
                            fault.resolved
                              ? 'text-emerald-800 dark:text-emerald-400'
                              : fault.severity === 'critical'
                                ? 'text-red-800 dark:text-red-400'
                                : 'text-amber-800 dark:text-amber-400'
                          }`}
                        >
                          {fault.resolved
                            ? t.filterResolved
                            : fault.severity === 'critical'
                              ? t.critical
                              : t.warning}
                        </span>
                        <span aria-hidden="true">/</span>
                        <span>{fault.integration}</span>
                      </div>
                      <span className="text-[11px] tabular-nums text-[var(--retro-muted)]">
                        {fault.occurrences}×
                      </span>
                    </div>

                    <p className="mt-1 text-sm font-semibold text-[var(--retro-ink)]">
                      {fault.title}
                    </p>

                    <div className="mt-1.5 flex items-center justify-between text-xs text-[var(--retro-muted)]">
                      <span>{MODULE_LABELS[lang][fault.module]}</span>
                      <span className={fault.autoFixResult?.applied ? 'font-semibold text-emerald-800 dark:text-emerald-400' : fault.diagnosis ? 'font-semibold text-[#116D6E] dark:text-teal-300' : ''}>
                        {fault.autoFixResult?.applied
                          ? tr ? 'AI Tarafından Çözüldü' : 'Auto-Fixed by AI'
                          : fault.diagnosis
                            ? tr ? 'AI Çözümü Hazır' : 'AI Solution Ready'
                            : tr ? 'Analiz Bekliyor' : 'Pending AI'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Inspector */}
        <div className="retro-panel lg:col-span-7 p-5">
          {!activeFault ? (
            <div className="py-16 text-center text-sm text-[var(--retro-muted)]">
              {t.noFaultsFound}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Fault Heading & Actions */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[var(--retro-border)]/20 pb-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[var(--retro-muted)]">
                    {activeFault.severity === 'critical' ? (
                      <AlertCircle className="h-4 w-4 text-red-700 dark:text-red-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                    )}
                    <span className="font-semibold text-[var(--retro-ink)]">
                      {activeFault.integration}
                    </span>
                    <span aria-hidden="true">/</span>
                    <span>{MODULE_LABELS[lang][activeFault.module]}</span>
                    <span aria-hidden="true">/</span>
                    <span className="tabular-nums">
                      {new Date(activeFault.timestamp).toLocaleString(tr ? 'tr-TR' : 'en-US')}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-xl font-bold text-[var(--retro-ink)]">
                    {activeFault.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onResendNotification(activeFault)}
                    className="retro-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    <span>{t.sendNotification}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleResolved(activeFault.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                      activeFault.resolved
                        ? 'retro-btn'
                        : 'retro-btn-primary'
                    }`}
                  >
                    {activeFault.resolved ? <RotateCcw className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    <span>{activeFault.resolved ? t.reopenFault : t.markResolved}</span>
                  </button>
                </div>
              </div>

              {/* Raw Error Log Block */}
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-xs font-semibold text-[var(--retro-muted)]">
                  <Terminal className="h-3.5 w-3.5" />
                  <span>{tr ? 'Ham Hata Günlüğü' : 'Raw Error Log'}</span>
                </div>
                <pre className="retro-well overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[var(--retro-ink)] whitespace-pre-wrap">
                  {activeFault.rawError}
                </pre>
              </div>

              {/* Execution Result Banner */}
              {activeFault.autoFixResult && (
                <div
                  role="status"
                  className={`rounded-[3px] border-2 p-3.5 text-xs ${
                    activeFault.autoFixResult.applied
                      ? 'border-emerald-700 bg-emerald-100/75 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/35 dark:text-emerald-200'
                      : 'border-red-700 bg-red-100/75 text-red-950 dark:border-red-500 dark:bg-red-950/35 dark:text-red-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                    <span>
                      {activeFault.autoFixResult.applied
                        ? tr ? `Otomatik Çözüm Uygulandı: ${activeFault.autoFixResult.actionLabel}` : `Auto-Fix Applied: ${activeFault.autoFixResult.actionLabel}`
                        : tr ? `Otomatik Çözüm Başarısız: ${activeFault.autoFixResult.actionLabel}` : `Auto-Fix Failed: ${activeFault.autoFixResult.actionLabel}`}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums opacity-80">
                      {new Date(activeFault.autoFixResult.executedAt).toLocaleTimeString(tr ? 'tr-TR' : 'en-US')}
                    </span>
                  </div>
                  <p className="mt-1 leading-relaxed">
                    {activeFault.autoFixResult.error || activeFault.autoFixResult.detail}
                  </p>
                </div>
              )}

              {/* Gemini AI Diagnosis & 1-Click Auto-Fix Section */}
              {analyzingFaultId === activeFault.id || solvingFaultId === activeFault.id ? (
                <div className="retro-well space-y-3 border-2 border-[#116D6E] p-5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#116D6E] dark:text-teal-300">
                    <Wrench className="h-4 w-4 animate-spin" />
                    <span>{solvingFaultId === activeFault.id ? t.solvingNow : t.analyzing}</span>
                  </div>
                  <div className="h-3 w-3/4 rounded bg-[var(--retro-border)]/15" />
                  <div className="h-3 w-full rounded bg-[var(--retro-border)]/15" />
                  <div className="h-3 w-2/3 rounded bg-[var(--retro-border)]/15" />
                </div>
              ) : !activeFault.diagnosis ? (
                <div className="retro-well p-5">
                  <p className="text-sm font-semibold text-[var(--retro-ink)]">
                    {t.noDiagnosisYet}
                  </p>
                  <p className="mt-1 text-xs text-[var(--retro-muted)]">
                    {tr
                      ? 'Tek tıklamayla Gemini AI kök nedeni analiz edebilir ve uygunsa Home Assistant üzerinde otomatik çözümü başlatabilir.'
                      : 'Gemini AI can diagnose the root cause and automatically run the safe fix on Home Assistant in one click.'}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onAutoSolveFault(activeFault)}
                      className="retro-btn-ai inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{t.autoSolveNow}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onAnalyzeFault(activeFault)}
                      className="retro-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{t.analyzeWithAi}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-5 border-t-2 border-[var(--retro-border)]/20 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-display text-lg font-bold text-[var(--retro-ink)]">
                      <Wrench className="h-4 w-4 text-[#116D6E] dark:text-teal-400" />
                      <span>{activeFault.diagnosis.shortTitle}</span>
                    </div>
                    <span className="font-mono text-xs text-[var(--retro-muted)]">
                      {activeFault.diagnosis.model} · {activeFault.diagnosis.severityLabel} ·{' '}
                      <span className="tabular-nums">
                        {new Date(activeFault.diagnosis.analyzedAt).toLocaleTimeString(tr ? 'tr-TR' : 'en-US')}
                      </span>
                    </span>
                  </div>

                  {/* 1-Click Auto-Fix Action Bar */}
                  {activeFault.diagnosis.autoFix && (
                    <div className="retro-well flex flex-wrap items-center justify-between gap-3 border-2 border-[#116D6E]/60 p-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#116D6E] dark:text-teal-300">
                          {activeFault.diagnosis.autoFix.supported
                            ? tr ? 'AI Otomatik Çözüm Hazır' : 'AI Auto-Fix Ready'
                            : tr ? 'Manuel Müdahale Gerektiriyor' : 'Manual Intervention Required'}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--retro-ink)]">
                          {activeFault.diagnosis.autoFix.actionSummary}
                        </p>
                      </div>
                      {activeFault.diagnosis.autoFix.supported && (
                        <button
                          type="button"
                          disabled={solvingFaultId === activeFault.id}
                          onClick={() => onAutoSolveFault(activeFault)}
                          className="retro-btn-ai inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>{activeFault.diagnosis.autoFix.buttonLabel || t.applyAiFix}</span>
                        </button>
                      )}
                    </div>
                  )}

                  <p className="text-sm leading-relaxed text-[var(--retro-ink)]">
                    {activeFault.diagnosis.summary}
                  </p>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="retro-well p-3.5">
                      <h3 className="font-display text-sm font-bold text-[var(--retro-ink)]">
                        {t.rootCause}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--retro-muted)]">
                        {activeFault.diagnosis.rootCause}
                      </p>
                    </div>
                    <div className="retro-well p-3.5">
                      <h3 className="font-display text-sm font-bold text-[var(--retro-ink)]">
                        {t.operationalImpact}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--retro-muted)]">
                        {activeFault.diagnosis.impact}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-sm font-bold text-[var(--retro-ink)]">
                      {t.resolutionSteps}
                    </h3>
                    <ol className="mt-2 space-y-2">
                      {activeFault.diagnosis.steps.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-[var(--retro-ink)]">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] border border-[var(--retro-border)]/40 bg-[var(--retro-well)] font-mono text-xs font-bold text-[var(--retro-ink)]">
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
                        <h3 className="font-display text-sm font-bold text-[var(--retro-ink)]">
                          {t.yamlOrCommand}
                        </h3>
                        <button
                          type="button"
                          onClick={() => copyText(activeFault.id, activeFault.diagnosis!.fixCommandOrYaml)}
                          className="retro-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                        >
                          {copiedId === activeFault.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-700" />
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
                      <pre className="overflow-x-auto rounded-[3px] border-2 border-[var(--retro-border)] bg-[#191713] p-3.5 font-mono text-xs leading-relaxed text-[#EFE8D4]">
                        {activeFault.diagnosis.fixCommandOrYaml}
                      </pre>
                    </div>
                  )}

                  <div className="rounded-[3px] border border-emerald-700/50 bg-emerald-100/60 p-3.5 dark:border-emerald-500/45 dark:bg-emerald-950/25">
                    <h3 className="font-display text-sm font-bold text-emerald-950 dark:text-emerald-300">
                      {t.verification}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">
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
