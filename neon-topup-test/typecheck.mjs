// Windows'ta `npx tsc` (TS7 sarmalayıcı) çöküyor: yerel tsc.exe varsa doğrudan onu kullan.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const exe = path.join(root, 'node_modules', '@typescript', 'typescript-win32-x64', 'lib', 'tsc.exe');
const res = existsSync(exe)
  ? spawnSync(exe, ['--noEmit'], { cwd: root, stdio: 'inherit' })
  : spawnSync('npx', ['tsc', '--noEmit'], { cwd: root, stdio: 'inherit', shell: true });
if (res.error) {
  console.error('typecheck çalıştırılamadı:', res.error.message);
  process.exit(1);
}
process.exit(res.status ?? 1);
