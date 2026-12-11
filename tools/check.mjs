import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SEMVER = /^\d+\.\d+\.\d+$/;
const readVersion = (src) => (src.match(/export const version = '([^']+)'/) || [])[1];
const units = [];
for (const major of fs.readdirSync(path.join(root, 'core'))) units.push({ dir: `core/${major}`, file: `core/${major}/version.js`, major });
for (const name of fs.readdirSync(path.join(root, 'modules'))) for (const major of fs.readdirSync(path.join(root, 'modules', name))) units.push({ dir: `modules/${name}/${major}`, file: `modules/${name}/${major}/index.js`, major });

const staged = process.argv.includes('--staged');
const changed = staged ? execSync('git diff --cached --name-only', { cwd: root }).toString().split('\n').filter(Boolean) : [];
const errors = [];
for (const u of units) {
  const v = readVersion(fs.readFileSync(path.join(root, u.file), 'utf8'));
  if (!v || !SEMVER.test(v)) { errors.push(`${u.file}: нет version в формате X.Y.Z`); continue; }
  if (v.split('.')[0] !== u.major) errors.push(`${u.file}: version ${v} не совпадает с каталогом мажорной версии ${u.major}`);
  if (!staged) continue;
  const touched = changed.filter((f) => f.startsWith(u.dir + '/') && !f.endsWith('files.json'));
  if (!touched.length) continue;
  let before = null;
  try { before = readVersion(execSync(`git show HEAD:${u.file}`, { cwd: root, stdio: ['pipe', 'pipe', 'ignore'] }).toString()); } catch {}
  if (before && before === v) errors.push(`${u.dir}: изменены файлы (${touched.join(', ')}), но version осталась ${v}. Подними patch, minor или major.`);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`ok: ${units.length} версий`);
