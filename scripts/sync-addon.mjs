import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const ADDON_APP = path.join(ROOT, 'ha_system_hub', 'app');

export async function syncAddonBundle({ skipVite = false } = {}) {
  if (!skipVite) {
    execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });
  }

  fs.mkdirSync(ADDON_APP, { recursive: true });

  await build({
    entryPoints: [path.join(ROOT, 'server.ts')],
    outfile: path.join(ADDON_APP, 'server.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    packages: 'external',
    logLevel: 'silent',
  });

  const srcDist = path.join(ROOT, 'dist');
  const destDist = path.join(ADDON_APP, 'dist');
  if (fs.existsSync(srcDist)) {
    fs.rmSync(destDist, { recursive: true, force: true });
    fs.cpSync(srcDist, destDist, { recursive: true });
  }

  // Copy minimal ha-system-hub files so RepoFilesView works inside the HA Add-on container
  const destRepo = path.join(ADDON_APP, 'ha-system-hub');
  fs.rmSync(destRepo, { recursive: true, force: true });
  fs.mkdirSync(destRepo, { recursive: true });

  const copyIfExists = (rel, filterFn) => {
    const src = path.join(ROOT, 'ha-system-hub', rel);
    const dest = path.join(destRepo, rel);
    if (!fs.existsSync(src)) return;
    fs.cpSync(src, dest, {
      recursive: true,
      filter: filterFn ? (s) => filterFn(s) : undefined,
    });
  };

  copyIfExists('README.md');
  copyIfExists('hacs.json');
  copyIfExists('src/system-hub-panel');
  copyIfExists(
    'custom_components/system_hub',
    (srcPath) => !srcPath.includes(`${path.sep}translations`) && !srcPath.includes('__pycache__')
  );

  try {
    execSync('git add -f ha_system_hub/app/dist ha_system_hub/app/server.mjs', { cwd: ROOT, stdio: 'inherit' });
  } catch {
    // Non-fatal if git is not initialized or fails
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  syncAddonBundle()
    .then(() => {
      console.log('HA System Hub AI add-on bundle synced and force-added to git.');
    })
    .catch((err) => {
      console.error('Failed to sync add-on bundle:', err);
      process.exit(1);
    });
}
