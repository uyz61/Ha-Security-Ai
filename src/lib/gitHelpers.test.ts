import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGitStatusPorcelain,
  sanitizeGitOutput,
  stripRemoteCredentials,
  validateGitBranch,
  validateGithubRepoUrl,
} from './gitHelpers';

test('validateGithubRepoUrl accepts valid GitHub HTTPS URLs and normalizes clone/web URLs', () => {
  const a = validateGithubRepoUrl('https://github.com/octocat/ha-system-hub-ai');
  assert.equal(a.cloneUrl, 'https://github.com/octocat/ha-system-hub-ai.git');
  assert.equal(a.webUrl, 'https://github.com/octocat/ha-system-hub-ai');
  assert.equal(a.owner, 'octocat');
  assert.equal(a.repo, 'ha-system-hub-ai');

  const b = validateGithubRepoUrl('  https://github.com/octocat/repo.git/  ');
  assert.equal(b.cloneUrl, 'https://github.com/octocat/repo.git');
});

test('validateGithubRepoUrl rejects non-github hosts, http scheme, embedded creds, and extra paths', () => {
  assert.throws(() => validateGithubRepoUrl('http://github.com/octocat/repo'));
  assert.throws(() => validateGithubRepoUrl('https://evil.com/octocat/repo'));
  assert.throws(() => validateGithubRepoUrl('https://token@github.com/octocat/repo'));
  assert.throws(() => validateGithubRepoUrl('https://github.com/octocat/repo/issues'));
  assert.throws(() => validateGithubRepoUrl('https://github.com/octocat/repo;rm -rf'));
});

test('validateGitBranch accepts safe branch names and rejects flags/traversal', () => {
  assert.equal(validateGitBranch('main'), 'main');
  assert.equal(validateGitBranch('feat/github-push'), 'feat/github-push');
  assert.throws(() => validateGitBranch('--force'));
  assert.throws(() => validateGitBranch('main..other'));
  assert.throws(() => validateGitBranch('main;whoami'));
});

test('sanitizeGitOutput strips tokens and URL credentials', () => {
  const token = ['ghp', 'SecretTokenValue1234567890'].join('_');
  const raw = `fatal: Authentication failed for 'https://x-access-token:${token}@github.com/user/repo.git/'`;
  const cleaned = sanitizeGitOutput(raw, token);
  assert.equal(cleaned.includes(token), false);
  assert.equal(cleaned.includes('***'), true);
});

test('parseGitStatusPorcelain parses modified, added, deleted, renamed, and untracked entries', () => {
  const sample = [
    ' M src/App.tsx',
    'A  README.md',
    '?? src/components/GitHubPushDrawer.tsx',
    'R  old.ts -> new.ts',
    ' D removed.txt',
  ].join('\n');
  const parsed = parseGitStatusPorcelain(sample);
  assert.equal(parsed.length, 5);
  assert.deepEqual(parsed[0], { status: 'M', path: 'src/App.tsx', label: 'modified' });
  assert.deepEqual(parsed[1], { status: 'A', path: 'README.md', label: 'added' });
  assert.deepEqual(parsed[2], { status: '??', path: 'src/components/GitHubPushDrawer.tsx', label: 'untracked' });
  assert.deepEqual(parsed[3], { status: 'R', path: 'new.ts', label: 'renamed' });
  assert.deepEqual(parsed[4], { status: 'D', path: 'removed.txt', label: 'deleted' });
});

test('stripRemoteCredentials removes embedded basic auth from URL', () => {
  const stripped = stripRemoteCredentials('https://user:secret@github.com/a/b.git');
  assert.equal(stripped.remoteUrl, 'https://github.com/a/b.git');
  assert.equal(stripped.webUrl, 'https://github.com/a/b');
});
