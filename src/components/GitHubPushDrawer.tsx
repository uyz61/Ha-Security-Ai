import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  FileDiff,
  GitBranch,
  GitCommit,
  KeyRound,
  RefreshCw,
  Save,
  UploadCloud,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GitStatusPayload } from '../lib/gitHelpers';
import { fetchApiJson } from '../lib/safeFetch';
import type { Language } from '../lib/systemHubEngine';

interface GitHubPushDrawerProps {
  open: boolean;
  lang: Language;
  gitStatus: GitStatusPayload | null;
  loadingStatus: boolean;
  pushing: boolean;
  pushFeedback: { ok: boolean; text: string; webUrl?: string } | null;
  onClose: () => void;
  onRefreshStatus: () => void;
  onPush: (options: {
    repoUrl: string;
    branch: string;
    commitMessage: string;
    token: string;
    forcePush: boolean;
  }) => Promise<void>;
}

const STORAGE_KEY_TOKEN = 'ha_system_hub_github_token_v1';
const STORAGE_KEY_REPO = 'ha_system_hub_github_repo_v1';
const STORAGE_KEY_BRANCH = 'ha_system_hub_github_branch_v1';

export function GitHubPushDrawer({
  open,
  lang,
  gitStatus,
  loadingStatus,
  pushing,
  pushFeedback,
  onClose,
  onRefreshStatus,
  onPush,
}: GitHubPushDrawerProps) {
  const [repoUrl, setRepoUrl] = useState(() => {
    return localStorage.getItem(STORAGE_KEY_REPO) || 'https://github.com/uyz61/Ha-Security-Ai.git';
  });
  const [branch, setBranch] = useState(() => {
    return localStorage.getItem(STORAGE_KEY_BRANCH) || 'main';
  });
  const [token, setToken] = useState(() => {
    return localStorage.getItem(STORAGE_KEY_TOKEN) || '';
  });
  const [rememberToken, setRememberToken] = useState(true);
  const [commitMessage, setCommitMessage] = useState('');
  const [forcePush, setForcePush] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [savingToken, setSavingToken] = useState(false);
  const [savedTokenMsg, setSavedTokenMsg] = useState<string | null>(null);

  useEffect(() => {
    if (gitStatus?.remoteUrl && !localStorage.getItem(STORAGE_KEY_REPO)) {
      setRepoUrl(gitStatus.remoteUrl);
    }
    if (gitStatus?.branch && !localStorage.getItem(STORAGE_KEY_BRANCH)) {
      setBranch(gitStatus.branch);
    }
  }, [gitStatus]);

  if (!open) return null;
  const tr = lang === 'tr';

  const effectiveRepoUrl = repoUrl.trim() || gitStatus?.remoteUrl || '';
  const effectiveBranch = branch.trim() || gitStatus?.branch || 'main';
  const changedCount = gitStatus?.changedFiles.length ?? 0;
  const hasServerToken = Boolean(gitStatus?.hasServerToken);
  const canPush = Boolean(effectiveRepoUrl) && (Boolean(token.trim()) || hasServerToken) && !pushing;

  async function handleSaveTokenPermanently() {
    if (!token.trim()) return;
    setSavingToken(true);
    setSavedTokenMsg(null);
    try {
      localStorage.setItem(STORAGE_KEY_TOKEN, token.trim());
      const { ok } = await fetchApiJson<{ ok: boolean }>('api/git/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim() }),
      });
      setSavedTokenMsg(
        ok
          ? tr
            ? 'Token başarıyla kaydedildi; artık tekrar sorulmayacak.'
            : 'Token saved permanently; you will not be asked again.'
          : tr
            ? 'Token tarayıcıya kaydedildi.'
            : 'Token saved in browser.'
      );
      onRefreshStatus();
      setTimeout(() => setSavedTokenMsg(null), 3500);
    } catch {
      localStorage.setItem(STORAGE_KEY_TOKEN, token.trim());
      setSavedTokenMsg(tr ? 'Token tarayıcıya kaydedildi.' : 'Token saved in browser.');
      setTimeout(() => setSavedTokenMsg(null), 3500);
    } finally {
      setSavingToken(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (rememberToken && token.trim()) {
      localStorage.setItem(STORAGE_KEY_TOKEN, token.trim());
      localStorage.setItem(STORAGE_KEY_REPO, effectiveRepoUrl);
      localStorage.setItem(STORAGE_KEY_BRANCH, effectiveBranch);
      fetchApiJson('api/git/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim() }),
      }).catch(() => undefined);
    }

    await onPush({
      repoUrl: effectiveRepoUrl,
      branch: effectiveBranch,
      commitMessage,
      token: token.trim(),
      forcePush,
    });
    setCommitMessage('');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={tr ? "GitHub'a Tek Tıkla Yükle" : 'One-Click Push to GitHub'}
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l-2 border-[var(--retro-border)] bg-[var(--retro-surface)] text-[var(--retro-ink)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[var(--retro-border)]/25 bg-[var(--retro-well)]/60 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-8 w-8 place-items-center rounded-[3px] border border-[var(--retro-border)] bg-[#D94E1F] text-[#FFFBF2]">
              <UploadCloud className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--retro-ink)]">
                {tr ? "GitHub'a Tek Tıkla Yükle" : 'One-Click GitHub Push'}
              </h2>
              <p className="text-xs text-[var(--retro-muted)]">
                {tr
                  ? 'Çalışma alanındaki güncellemeleri tek tıkla GitHub deponuza gönderin.'
                  : 'Commit and push workspace changes directly to your GitHub repository.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefreshStatus}
              aria-label={tr ? 'Git durumunu yenile' : 'Refresh git status'}
              className="retro-btn p-1.5"
            >
              <RefreshCw className={`h-4 w-4 ${loadingStatus ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr ? 'GitHub panelini kapat' : 'Close GitHub panel'}
              className="retro-btn p-1.5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Live Workspace Git Status */}
          <section className="retro-well space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--retro-ink)]">
                <GitBranch className="h-3.5 w-3.5 text-[#116D6E] dark:text-teal-300" />
                <span className="font-mono">{gitStatus?.branch || effectiveBranch}</span>
                {gitStatus?.ahead ? (
                  <span className="font-mono text-[11px] font-bold text-[#116D6E] dark:text-teal-300">
                    +{gitStatus.ahead} ahead
                  </span>
                ) : null}
              </div>

              <span
                className={`font-mono text-[11px] font-bold ${
                  changedCount > 0
                    ? 'text-amber-800 dark:text-amber-300'
                    : 'text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {changedCount > 0
                  ? tr
                    ? `${changedCount} bekleyen değişiklik`
                    : `${changedCount} pending changes`
                  : tr
                    ? 'Çalışma ağacı temiz'
                    : 'Working tree clean'}
              </span>
            </div>

            {gitStatus?.lastCommit && (
              <div className="rounded-[3px] border border-[var(--retro-border)]/30 bg-[var(--retro-surface)] p-3">
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--retro-muted)]">
                  <span>{tr ? 'Son Commit' : 'Latest Commit'}</span>
                  <span>{gitStatus.lastCommit.relativeTime}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-[var(--retro-ink)]">
                  {gitStatus.lastCommit.message}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[var(--retro-muted)]">
                  {gitStatus.lastCommit.shortHash}
                </p>
              </div>
            )}

            {changedCount > 0 && gitStatus && (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--retro-muted)]">
                  <FileDiff className="h-3.5 w-3.5" />
                  <span>{tr ? 'Gönderilecek Değişiklikler' : 'Files to Commit & Push'}</span>
                </div>
                <div className="max-h-36 overflow-y-auto rounded-[3px] border border-[var(--retro-border)]/30 bg-[var(--retro-surface)] divide-y divide-[var(--retro-border)]/15">
                  {gitStatus.changedFiles.map((file) => (
                    <div
                      key={`${file.status}-${file.path}`}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                    >
                      <span className="truncate font-mono text-[var(--retro-ink)]">
                        {file.path}
                      </span>
                      <span
                        className={`shrink-0 font-mono text-[10px] font-bold ${
                          file.label === 'untracked' || file.label === 'added'
                            ? 'text-emerald-800 dark:text-emerald-300'
                            : file.label === 'deleted'
                              ? 'text-red-800 dark:text-red-300'
                              : 'text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {file.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="github-repo-url"
                  className="block text-xs font-semibold text-[var(--retro-ink)]"
                >
                  {tr ? 'GitHub Depo Adresi (HTTPS URL)' : 'GitHub Repository URL (HTTPS)'}
                </label>
                {effectiveRepoUrl && (
                  <a
                    href={effectiveRepoUrl.replace(/\.git$/i, '')}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D94E1F] hover:underline dark:text-amber-400"
                  >
                    <span>{tr ? "GitHub'da Aç" : 'Open Repo'}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <input
                id="github-repo-url"
                type="url"
                required
                value={repoUrl}
                onChange={(e) => {
                  setRepoUrl(e.target.value);
                  localStorage.setItem(STORAGE_KEY_REPO, e.target.value);
                }}
                placeholder="https://github.com/uyz61/Ha-Security-Ai.git"
                className="retro-input mt-1 w-full px-3 py-2 font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="github-branch"
                  className="block text-xs font-semibold text-[var(--retro-ink)]"
                >
                  {tr ? 'Hedef Dal (Branch)' : 'Target Branch'}
                </label>
                <input
                  id="github-branch"
                  type="text"
                  value={branch}
                  onChange={(e) => {
                    setBranch(e.target.value);
                    localStorage.setItem(STORAGE_KEY_BRANCH, e.target.value);
                  }}
                  placeholder="main"
                  className="retro-input mt-1 w-full px-3 py-2 font-mono text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="github-commit-message"
                  className="block text-xs font-semibold text-[var(--retro-ink)]"
                >
                  {tr ? 'Commit Mesajı (İsteğe bağlı)' : 'Commit Message (Optional)'}
                </label>
                <input
                  id="github-commit-message"
                  type="text"
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  placeholder={tr ? 'chore: sistem güncellemeleri yüklendi' : 'chore: update HA System Hub'}
                  className="retro-input mt-1 w-full px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Token Section */}
            <div className="retro-well space-y-2.5 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="github-pat-token"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--retro-ink)]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[var(--retro-muted)]" />
                  <span>
                    {tr ? 'GitHub Personal Access Token (PAT)' : 'GitHub Personal Access Token'}
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  {hasServerToken && (
                    <span className="font-mono text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                      {tr ? 'SUNUCU TOKEN AKTİF' : 'SERVER TOKEN ACTIVE'}
                    </span>
                  )}
                  <a
                    href="https://github.com/settings/tokens/new?scopes=repo&description=HA-System-Hub-AI"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D94E1F] hover:underline dark:text-amber-400"
                  >
                    <span>{tr ? 'Token Oluştur (repo)' : 'Create Token'}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <input
                    id="github-pat-token"
                    type={showToken ? 'text' : 'password'}
                    autoComplete="off"
                    value={token}
                    onChange={(e) => {
                      setToken(e.target.value);
                      if (rememberToken) {
                        localStorage.setItem(STORAGE_KEY_TOKEN, e.target.value.trim());
                      }
                    }}
                    placeholder={
                      hasServerToken
                        ? tr
                          ? 'Boş bırakılırsa sunucu GITHUB_TOKEN kullanılır'
                          : 'Optional when server GITHUB_TOKEN is set'
                        : 'ghp_... veya github_pat_...'
                    }
                    className="retro-input w-full py-2 pl-3 pr-9 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((s) => !s)}
                    aria-label={showToken ? (tr ? 'Tokeni gizle' : 'Hide token') : tr ? 'Tokeni göster' : 'Show token'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--retro-muted)] hover:text-[var(--retro-ink)]"
                  >
                    {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!token.trim() || savingToken}
                  onClick={handleSaveTokenPermanently}
                  className="retro-btn inline-flex shrink-0 items-center gap-1.5 px-3 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5 text-[#116D6E] dark:text-teal-300" />
                  <span>{savingToken ? '...' : tr ? 'Kalıcı Kaydet' : 'Save'}</span>
                </button>
              </div>

              {savedTokenMsg && (
                <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                  {savedTokenMsg}
                </p>
              )}

              <div className="flex items-center gap-2 pt-0.5">
                <input
                  id="remember-token-checkbox"
                  type="checkbox"
                  checked={rememberToken}
                  onChange={(e) => setRememberToken(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#D94E1F]"
                />
                <label
                  htmlFor="remember-token-checkbox"
                  className="cursor-pointer text-[11px] font-medium text-[var(--retro-muted)]"
                >
                  {tr
                    ? 'Tokeni bu tarayıcıda hatırla (Her defasında sormasın)'
                    : 'Remember token in browser (do not ask again)'}
                </label>
              </div>

              <p className="text-[11px] leading-relaxed text-[var(--retro-muted)]">
                {tr
                  ? 'GitHub için şifreniz değil, "repo" (Contents: Read and write) yetkili Personal Access Token (ghp_...) gerekir.'
                  : 'GitHub requires a Personal Access Token (ghp_...) with "repo" scope, not your account password.'}
              </p>
            </div>

            {pushFeedback && (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-[3px] border-2 p-3 text-xs ${
                  pushFeedback.ok
                    ? 'border-emerald-700 bg-emerald-100/75 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'border-red-700 bg-red-100/75 text-red-950 dark:border-red-500 dark:bg-red-950/40 dark:text-red-200'
                }`}
              >
                {pushFeedback.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-400" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-semibold break-words">{pushFeedback.text}</p>
                  {pushFeedback.webUrl && (
                    <a
                      href={pushFeedback.webUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline"
                    >
                      <span>{pushFeedback.webUrl}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            )}

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--retro-muted)]">
              <input
                type="checkbox"
                checked={forcePush}
                onChange={(e) => setForcePush(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#D94E1F]"
              />
              <span>
                {tr
                  ? 'Uzak depodaki başlangıç commitlerinin üzerine yaz (Force Push)'
                  : 'Overwrite remote initial commits (Force Push)'}
              </span>
            </label>

            <button
              type="submit"
              disabled={!canPush}
              className="retro-btn-primary flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pushing ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <GitCommit className="h-4 w-4" />
              )}
              <span>
                {pushing
                  ? tr
                    ? "GitHub'a Yükleniyor..."
                    : 'Pushing to GitHub...'
                  : tr
                    ? `Tek Tıkla GitHub'a Yükle (${effectiveBranch})`
                    : `One-Click Push to GitHub (${effectiveBranch})`}
              </span>
            </button>
          </form>

          {/* Clean Add-on ZIP Package Download */}
          <section className="retro-well space-y-2.5 p-4">
            <div className="flex items-start gap-2.5">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-[3px] border border-emerald-700/50 bg-emerald-100/80 text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-950/50 dark:text-emerald-300">
                <FileArchive className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm font-bold text-[var(--retro-ink)]">
                  {tr
                    ? 'Home Assistant Eklenti Deposu Paketi (.zip)'
                    : 'Home Assistant Add-on Repository Archive (.zip)'}
                </h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--retro-muted)]">
                  {tr
                    ? 'Temiz eklenti arşivini indirir (repository.yaml, ha_system_hub/, builder.yaml). Token kullanmadan GitHub web arayüzünden yükleyebilirsiniz.'
                    : 'Downloads clean archive (repository.yaml, ha_system_hub/, builder.yaml) ready for manual upload.'}
                </p>
              </div>
            </div>

            <a
              href="api/git/archive"
              download="ha-system-hub-ai-github.zip"
              className="retro-btn flex w-full items-center justify-center gap-2 px-4 py-2 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>
                {tr ? 'GitHub Yükleme Paketi İndir (.zip)' : 'Download Clean GitHub ZIP'}
              </span>
            </a>
          </section>
        </div>
      </div>
    </div>
  );
}
