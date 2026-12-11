import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const major of fs.readdirSync(path.join(root, 'core'))) {
  const core = walk(path.join('core', major)).filter((f) => !f.includes('/anki/') && !f.endsWith('files.json'));
  const mods = walk('modules').filter((f) => f.endsWith('.js'));
  const list = [...core, ...mods].sort();
  fs.writeFileSync(path.join(root, 'core', major, 'files.json'), JSON.stringify(list, null, 1) + '\n');
  console.log(`core/${major}/files.json: ${list.length}`);
}
