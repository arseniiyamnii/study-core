export const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const shuffle = (arr) => arr.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const digits = (s) => s.replace(/\D/g, '');
export const fmtInt = (n) => n.toLocaleString('ru-RU').replace(/ /g, ' ');
export const pad2 = (n) => String(n).padStart(2, '0');
export const sayAttr = (x) => `data-say="${esc(JSON.stringify(x))}"`;
export const plain = (s) => s.replace(/[[\]]/g, '');
export const hl = (s) => esc(s).replace(/\[([^\]]+)\]/g, '<b class="hl">$1</b>');
export const gap = (s) => esc(s).replace(/\[[^\]]+\]/g, '<span class="gap">？</span>');
export const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function choicesFrom(correct, pool, keyFn, n = 4) {
  const key = keyFn(correct);
  const others = shuffle(pool.filter((x) => keyFn(x) !== key));
  const uniq = [];
  for (const o of others) {
    if (!uniq.some((u) => keyFn(u) === keyFn(o))) uniq.push(o);
    if (uniq.length === n - 1) break;
  }
  return shuffle([correct, ...uniq]);
}

export function parsePrice(s) {
  let t = s.replace(/[\s€]/g, '');
  t = t.replace(/[.,](?=\d{3}(\D|$))/g, '');
  const m = t.match(/^(\d*)(?:[.,](\d{1,2}))?$/);
  if (!m || (!m[1] && !m[2])) return null;
  return { e: +(m[1] || 0), c: m[2] ? +(m[2].length === 1 ? m[2] + '0' : m[2]) : 0 };
}
export function parseTime(s) {
  const t = s.trim();
  const mm = t.match(/^(\d{1,2})\D+(\d{1,2})$/) || t.match(/^(\d{1,2})(\d{2})$/) || t.match(/^(\d{1,2})$/);
  if (!mm) return null;
  return { h: +mm[1], m: mm[2] === undefined ? 0 : +mm[2] };
}
export function parseDate(s) {
  const mm = s.trim().match(/^(\d{1,2})\D+(\d{1,2})/);
  return mm ? { d: +mm[1], m: +mm[2] } : null;
}
export const checkPrice = (s, e, c) => { const p = parsePrice(s); return !!p && p.e === e && p.c === c; };
export const checkTime = (s, h, m, twelve) => {
  const p = parseTime(s);
  if (!p || p.m !== m) return false;
  return twelve ? p.h % 12 === h % 12 : p.h === h;
};
export const checkDate = (s, d, m) => { const p = parseDate(s); return !!p && p.d === d && p.m === m; };

export function partsRecord(sc, q, given, ok) {
  const hit = ok ? () => true : given === null ? () => false : q.partHit(given);
  for (const [group, keys] of Object.entries(q.parts)) {
    const g = hit(group);
    for (const k of keys) sc[k] = g ? (sc[k] || 0) + 1 : 0;
  }
}
export const partsScore = (q, sc) => Object.values(q.parts).flat().reduce((a, k) => a + Math.min(sc[k] || 0, 2) - 2, 0) / 2;

export const fill = (tpl, vars = {}) => String(tpl ?? '').replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
