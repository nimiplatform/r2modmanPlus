import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const populator = path.join(repoRoot, 'test', 'folder-structure-testing', 'populator.mjs');
const depopulator = path.join(repoRoot, 'test', 'folder-structure-testing', 'depopulator.mjs');
const vitestBin = path.join(repoRoot, 'node_modules', 'vitest', 'vitest.mjs');

execFileSync(process.execPath, [populator], { cwd: repoRoot, stdio: 'inherit' });
try {
  execFileSync(
    process.execPath,
    [vitestBin, 'run', '--no-file-parallelism', ...process.argv.slice(2)],
    { cwd: repoRoot, stdio: 'inherit' },
  );
} finally {
  try {
    execFileSync(process.execPath, [depopulator], {
      cwd: path.join(repoRoot, 'test', 'folder-structure-testing'),
      stdio: 'inherit',
    });
  } catch {
    // Best-effort cleanup of generated folder-structure fixtures.
  }
}
