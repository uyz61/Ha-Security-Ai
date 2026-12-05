import { Check, ClipboardCopy, ExternalLink, FileCode2, FolderGit2, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchApiJson } from '../lib/safeFetch';
import type { Language } from '../lib/systemHubEngine';

interface RepoFileMeta {
  path: string;
  size: number;
  group: string;
}

interface RepoFilesViewProps {
  lang: Language;
}

export function RepoFilesView({ lang }: RepoFilesViewProps) {
  const [files, setFiles] = useState<RepoFileMeta[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('custom_components/system_hub/gemini_advisor.py');
  const [fileContent, setFileContent] = useState<string>('');
  const [loadingTree, setLoadingTree] = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | 'custom_components' | 'panel' | 'docs'>('all');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadTree() {
      setLoadingTree(true);
      try {
        const { ok, data } = await fetchApiJson<{ files?: RepoFileMeta[]; error?: string }>('api/repo/tree');
        if (!ok) throw new Error(data.error || 'Failed to load repository tree');
        if (!active) return;
        setFiles(data.files || []);
        setError(null);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Error loading files');
      } finally {
        if (active) setLoadingTree(false);
      }
    }
    loadTree();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    let active = true;
    async function loadFile() {
      setLoadingFile(true);
      try {
        const { ok, data } = await fetchApiJson<{ content?: string; error?: string }>(
          `api/repo/file?path=${encodeURIComponent(selectedPath)}`
        );
        if (!ok) throw new Error(data.error || 'Failed to read file');
        if (active) setFileContent(data.content || '');
      } catch (err) {
        if (active) setFileContent(err instanceof Error ? err.message : 'Error reading file');
      } finally {
        if (active) setLoadingFile(false);
      }
    }
    loadFile();
    return () => {
      active = false;
    };
  }, [selectedPath]);

  const filtered = files.filter((f) => {
    if (groupFilter !== 'all' && f.group !== groupFilter) return false;
    if (search.trim() && !f.path.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(fileContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {lang === 'tr' ? 'Çekilen Proje Dosyaları (ha-system-hub)' : 'Pulled Repository Files (ha-system-hub)'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {lang === 'tr'
              ? 'juju35/ha-system-hub deposundan çekilen dosyalar ve entegrasyona eklenen Gemini AI modülü (gemini_advisor.py).'
              : 'Source files pulled from juju35/ha-system-hub with the integrated Gemini AI module (gemini_advisor.py).'}
          </p>
        </div>

        <a
          href="https://juju35.github.io/homeassistant-projects/projects/ha-system-hub/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <FolderGit2 className="h-4 w-4" />
          <span>ha-system-hub Docs</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <label htmlFor="repo-search" className="sr-only">
            {lang === 'tr' ? 'Dosya ara' : 'Search files'}
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="repo-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'tr' ? 'Dosya yolu ara (örn: gemini_advisor.py)...' : 'Search file path...'}
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              ['all', lang === 'tr' ? 'Tümü' : 'All'],
              ['custom_components', 'custom_components'],
              ['panel', 'system-hub-panel'],
              ['docs', 'README / HACS'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setGroupFilter(key)}
              className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
                groupFilter === key
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {lang === 'tr' ? 'Dosya Ağacı' : 'File Tree'} · <span className="font-mono tabular-nums">{filtered.length}</span>
          </div>
          <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {loadingTree ? (
              <div className="p-4 text-xs text-slate-500">{lang === 'tr' ? 'Yükleniyor...' : 'Loading...'}</div>
            ) : (
              filtered.map((file) => {
                const isSelected = file.path === selectedPath;
                const isGemini = file.path.endsWith('gemini_advisor.py');
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-sky-50 text-sky-900 dark:bg-sky-950/40 dark:text-sky-200'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileCode2 className={`h-3.5 w-3.5 shrink-0 ${isGemini ? 'text-sky-600' : 'text-slate-400'}`} />
                      <span className="truncate font-mono">{file.path}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                      {(file.size / 1024).toFixed(1)} KB
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <span className="truncate font-mono text-xs font-medium text-slate-800 dark:text-slate-200">
              {selectedPath}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
              <span>{copied ? (lang === 'tr' ? 'Kopyalandı' : 'Copied') : lang === 'tr' ? 'Kopyala' : 'Copy'}</span>
            </button>
          </div>
          <pre className="max-h-[540px] overflow-auto bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
            {loadingFile ? '// Loading...' : fileContent}
          </pre>
        </div>
      </div>
    </div>
  );
}
