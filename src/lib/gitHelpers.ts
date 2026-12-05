export interface GitChangedFile {
  status: string;
  path: string;
  label: 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked';
}

export interface GitLastCommit {
  hash: string;
  shortHash: string;
  message: string;
  relativeTime: string;
}

export interface GitStatusPayload {
  isRepo: boolean;
  branch: string;
  remoteUrl: string;
  webUrl: string;
  hasServerToken: boolean;
  ahead: number;
  lastCommit: GitLastCommit | null;
  changedFiles: GitChangedFile[];
}

const GITHUB_SLUG_RE = /^[A-Za-z0-9_.-]+$/;
const GIT_BRANCH_RE = /^[A-Za-z0-9._/-]{1,64}$/;

export function validateGithubRepoUrl(rawUrl: string): {
  cloneUrl: string;
  webUrl: string;
  owner: string;
  repo: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('GitHub depo URL adresi gereklidir (ör. https://github.com/kullanici/proje).');
  }
  if (/[\s\r\n\0]/.test(trimmed)) {
    throw new Error('GitHub URL içinde boşluk veya geçersiz karakter bulunamaz.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Geçersiz GitHub URL formatı. Örnek: https://github.com/kullanici/proje');
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'github.com') {
    throw new Error('Yalnızca https://github.com/<kullanici>/<depo> adresleri desteklenir.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL içine kullanıcı adı veya token gömmeyin; token alanını ayrı kullanın.');
  }
  if (parsed.search || parsed.hash) {
    throw new Error('GitHub depo URL adresinde sorgu parametresi veya # bulunmamalıdır.');
  }

  const segments = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/');
  if (segments.length !== 2) {
    throw new Error('Depo adresi https://github.com/<kullanici>/<depo> biçiminde olmalıdır.');
  }

  const owner = segments[0];
  const rawRepo = segments[1].replace(/\.git$/i, '');

  if (!GITHUB_SLUG_RE.test(owner) || !GITHUB_SLUG_RE.test(rawRepo) || owner === '.' || owner === '..' || rawRepo === '.' || rawRepo === '..') {
    throw new Error('Geçersiz GitHub kullanıcı veya depo adı.');
  }

  return {
    owner,
    repo: rawRepo,
    webUrl: `https://github.com/${owner}/${rawRepo}`,
    cloneUrl: `https://github.com/${owner}/${rawRepo}.git`,
  };
}

export function validateGitBranch(rawBranch: string): string {
  const trimmed = rawBranch.trim() || 'main';
  if (
    !GIT_BRANCH_RE.test(trimmed) ||
    trimmed.startsWith('-') ||
    trimmed.startsWith('/') ||
    trimmed.endsWith('/') ||
    trimmed.includes('..') ||
    trimmed.includes('//')
  ) {
    throw new Error('Geçersiz Git dalı (branch) adı.');
  }
  return trimmed;
}

export function sanitizeGitOutput(text: string, secretToken?: string): string {
  let out = String(text || '');
  if (secretToken && secretToken.trim().length > 0) {
    out = out.split(secretToken.trim()).join('***');
  }
  out = out.replace(/x-access-token:[^@\s]+@/gi, 'x-access-token:***@');
  out = out.replace(/https:\/\/[^:\s/@]+:[^@\s]+@github\.com/gi, 'https://***@github.com');
  out = out.replace(/\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{10,}\b/g, '***');
  out = out.replace(/\bgithub_pat_[A-Za-z0-9_]{10,}\b/g, '***');
  return out.trim();
}

export function parseGitStatusPorcelain(stdout: string): GitChangedFile[] {
  const lines = stdout
    .split(/\r?\n/)
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.length >= 4);

  return lines.map((line) => {
    const code = line.slice(0, 2);
    let filePath = line.slice(3).trim();
    if (filePath.includes(' -> ')) {
      filePath = filePath.split(' -> ').pop() || filePath;
    }
    if (filePath.startsWith('"') && filePath.endsWith('"')) {
      filePath = filePath.slice(1, -1);
    }

    let label: GitChangedFile['label'] = 'modified';
    if (code === '??') label = 'untracked';
    else if (code.includes('A')) label = 'added';
    else if (code.includes('D')) label = 'deleted';
    else if (code.includes('R')) label = 'renamed';

    return {
      status: code.trim() || 'M',
      path: filePath,
      label,
    };
  });
}

export function stripRemoteCredentials(remoteUrl: string): { remoteUrl: string; webUrl: string } {
  const trimmed = remoteUrl.trim();
  if (!trimmed) return { remoteUrl: '', webUrl: '' };
  try {
    const parsed = new URL(trimmed);
    parsed.username = '';
    parsed.password = '';
    const clean = parsed.toString();
    const web = clean.replace(/\.git$/i, '');
    return { remoteUrl: clean, webUrl: web };
  } catch {
    return { remoteUrl: trimmed, webUrl: '' };
  }
}
