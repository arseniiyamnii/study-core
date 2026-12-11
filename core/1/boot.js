import { setCourse } from './ctx.js';
import { satisfies, major, splitRef } from './semver.js';
import { version as coreVersion } from './version.js';
import * as util from './util.js';
import { rt } from './ctx.js';
import { setStrings, scoped, t } from './i18n.js';

const MODULES = new URL('../../modules/', import.meta.url);
export const moduleUrl = (name, range) => new URL(`${name}/${major(range.replace(/^[\^~>=]+/, '') || '1')}/index.js`, MODULES).href;

async function json(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

export async function loadCourse(courseUrl) {
  const base = new URL(courseUrl, location.href);
  const cfg = await json(base.href);
  const rel = (p) => new URL(p, base).href;
  const problems = [];
  if (cfg.core && !satisfies(coreVersion, cfg.core)) problems.push({ what: 'core', need: cfg.core, have: coreVersion });
  const [lang, strings, ...dataList] = await Promise.all([
    import(rel(cfg.lang)),
    cfg.strings ? json(rel(cfg.strings)).catch(() => ({})) : {},
    ...Object.values(cfg.data || {}).map((p) => json(rel(p))),
  ]);
  if (cfg.langApi && !satisfies(lang.api || '0.0.0', cfg.langApi)) problems.push({ what: 'lang', need: cfg.langApi, have: lang.api });
  setStrings(strings, cfg.uiLang);
  const data = Object.fromEntries(Object.keys(cfg.data || {}).map((k, i) => [k, dataList[i]]));
  const refs = [...new Set((cfg.exercises || []).map((ex) => ex.module))];
  const mods = {};
  await Promise.all(refs.map(async (ref) => {
    const { name, range } = splitRef(ref);
    try {
      const m = await import(moduleUrl(name, range));
      if (!satisfies(m.version, range)) problems.push({ what: name, need: range, have: m.version });
      mods[ref] = m;
    } catch (e) {
      problems.push({ what: name, need: range, error: String(e.message || e) });
    }
  }));
  const texts = data.texts || {};
  const ctx = { data, lang, util, rt, rel, t, scoped };
  const modes = [];
  for (const ex of cfg.exercises || []) {
    const m = mods[ex.module];
    if (!m) continue;
    const name = splitRef(ex.module).name;
    const T = scoped(name, m.strings || {});
    const mode = m.create({ ...ctx, ex, T, X: { ...(texts[ex.id] || {}), ...(ex.texts || {}) } });
    Object.assign(mode, { id: ex.id, group: ex.group, title: ex.title, sub: ex.sub, module: ex.module, moduleVersion: m.version });
    if (ex.goals) mode.goals = ex.goals;
    if (ex.weight) mode.weight = ex.weight;
    if (ex.needs) mode.needs = ex.needs;
    modes.push(mode);
  }
  return { ...cfg, url: base.href, rel, lang, strings, data, modes, problems, coreVersion };
}

export async function boot(courseUrl) {
  const course = await loadCourse(courseUrl);
  setCourse(course);
  await import('./app.js');
  return course;
}
