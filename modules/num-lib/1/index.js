export const version = '1.0.0';

export const dirOption = (t, extra = []) => ({ key: 'dir', label: t('opt.dir'), values: [['listen', t('opt.dir.listen')], ['read', t('opt.dir.read')], ['speak', t('opt.dir.speak')], ...extra] });

export const RANGES = { 9: [0, 9], '10-20': [10, 20], 100: [0, 100], 1000: [100, 999], '1e4': [1000, 9999], '1e6': [1000, 999999], '1e7': [0, 9999999] };
export const numBounds = (o) => (o.range === 'custom' ? [o.from, o.to] : RANGES[o.range] || [0, 9]);
export const numUnitKeys = (n) => [...String(n)].reverse().map((d, p) => `p${p}d${d}`);
export function digitUnits(lo, hi) {
  const out = [];
  for (let p = 0, P = 1; P <= Math.max(hi, 1); p++, P *= 10) {
    const M = P * 10;
    const lo2 = Math.max(lo, p ? P : 0);
    if (lo2 > hi) continue;
    for (let d = 0; d < 10; d++) {
      let base = Math.floor(lo2 / M) * M + d * P;
      if (base + P - 1 < lo2) base += M;
      const n = Math.max(base, lo2);
      if (n <= hi && Math.floor(n / P) % 10 === d && (p === 0 || n >= P)) out.push(`p${p}d${d}`);
    }
  }
  return out;
}
const unitCache = {};
export function numUnits(o) {
  const [lo, hi] = numBounds(o), step = o.step || 1;
  if (step === 1) return digitUnits(lo, hi);
  const id = `${lo}-${hi}-${step}`;
  if (unitCache[id]) return unitCache[id];
  const k0 = Math.ceil(lo / step), k1 = Math.floor(hi / step), cnt = k1 - k0 + 1;
  const set = new Set();
  if (cnt > 0) {
    const stride = Math.max(1, Math.floor(cnt / 50000));
    for (let k = k0; k <= k1; k += stride) for (const u of numUnitKeys(k * step)) set.add(u);
    for (const u of numUnitKeys(k1 * step)) set.add(u);
  }
  return (unitCache[id] = [...set]);
}
export function snapStep(n, o) {
  const [lo, hi] = numBounds(o), step = o.step;
  const k0 = Math.ceil(lo / step), k1 = Math.floor(hi / step);
  if (k1 < k0) return k0 * step;
  return Math.min(k1, Math.max(k0, Math.round(n / step))) * step;
}
