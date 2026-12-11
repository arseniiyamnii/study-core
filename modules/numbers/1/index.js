import { dirOption, numUnits, numUnitKeys, snapStep } from '../../num-lib/1/index.js';

export const version = '1.0.0';
export const strings = {
  ru: {
    write: 'Писать ✍️', range: 'Диапазон', custom: 'свой', from: 'от', to: 'до', step: 'кратно', ok: 'OK', empty: 'в диапазоне нет таких чисел',
    placeholder: 'число', progress: 'цифра в разряде — 3 раза подряд', stepAnswer: '{n} (или {k} × {step})', max: 'Максимум 999 999 999', form: '{n}',
  },
};

export function create({ util, T, X, t, lang }) {
  const { rnd, digits, fmtInt } = util;
  const $ = (s) => document.querySelector(s);
  const forms = (n) => (lang.numForms ? lang.numForms(n) : [lang.num(n)]);
  return {
    kind: 'input', inputmode: 'numeric', placeholder: T('placeholder'),
    options: [dirOption(t, [['write', T('write')]]), { key: 'range', label: T('range'), values: [['9', '0–9'], ['10-20', '10–20'], ['100', '0–100'], ['1000', '100–999'], ['1e4', '1 000–9 999'], ['1e6', X.range1e6 || 'до 1 млн'], ['1e7', X.range1e7 || 'до 10 млн'], ['custom', T('custom')]] }],
    defaults: { from: 0, to: 50, step: 1 },
    scopeOpts: ['dir'],
    need: 3,
    goals: [{ dir: 'listen', range: '1e7', step: 1 }, { dir: 'read', range: '1e7', step: 1 }],
    units: (o) => numUnits(o),
    size: (o) => numUnits(o).length,
    record(sc, q, given, ok, cheated) {
      const got = ok ? String(q.key) : q.norm ? q.norm(given || '') : digits(given || '');
      const want = String(q.key);
      numUnitKeys(q.key).forEach((k, p) => {
        const hit = !cheated && given !== null && got[got.length - 1 - p] === want[want.length - 1 - p];
        sc[k] = hit ? (sc[k] || 0) + 1 : 0;
      });
    },
    freshScore: (q, sc) => numUnitKeys(q.key).reduce((a, k) => a + Math.min(sc[k] || 0, 3) - 3, 0) / 3,
    progressHint: T('progress'),
    extra: (o) => `<form class="range" id="rangeForm">
        ${o.range === 'custom' ? `<label>${T('from')} <input id="rFrom" inputmode="numeric" autocomplete="off" value="${o.from}"></label>
        <label>${T('to')} <input id="rTo" inputmode="numeric" autocomplete="off" value="${o.to}"></label>` : ''}
        <label>${T('step')} <input id="rStep" class="step" inputmode="numeric" autocomplete="off" value="${o.step}"></label>
        <button>${T('ok')}</button>${numUnits(o).length ? '' : `<span class="err">${T('empty')}</span>`}</form>`,
    readExtra(o) {
      const st = $('#rStep');
      let changed = false;
      if (st) {
        const step = Math.max(1, Math.min(+digits(st.value || '1') || 1, 100000000));
        st.value = step;
        if (step !== o.step) { o.step = step; changed = true; }
      }
      const a = $('#rFrom'), b = $('#rTo');
      if (!a || !b) return changed;
      let from = Math.min(+digits(a.value || '0'), 999999999), to = Math.min(+digits(b.value || '0'), 999999999);
      if (from > to) [from, to] = [to, from];
      a.value = from;
      b.value = to;
      if (from === o.from && to === o.to) return changed;
      o.from = from;
      o.to = to;
      return true;
    },
    keyed: true,
    gen(o, key) {
      let n;
      if (key !== undefined) n = key;
      else if (o.range === 'custom') n = rnd(o.from, o.to);
      else if (o.range === '9') n = rnd(0, 9);
      else if (o.range === '10-20') n = rnd(10, 20);
      else if (o.range === '100') n = rnd(0, 100);
      else if (o.range === '1000') n = rnd(100, 999);
      else if (o.range === '1e4') n = rnd(1000, 9999);
      else if (o.range === '1e7') n = Math.random() < 0.15 ? rnd(0, 99999) : rnd(0, 9999999);
      else n = Math.random() < 0.5 ? rnd(10, 999) * 1000 : rnd(1000, 999999);
      if (key === undefined && o.step > 1) n = snapStep(n, o);
      const step = o.step > 1 ? o.step : 1;
      const norm = (s) => { const d = digits(s); return d && step > 1 && d.length < String(n).length ? String(+d * step) : d; };
      return { key: n, step, norm, words: forms(n), say: lang.num(n), display: fmtInt(n), answer: step > 1 && n ? T('stepAnswer', { n: fmtInt(n), k: fmtInt(n / step), step: fmtInt(step) }) : fmtInt(n), check: (s) => !!digits(s) && (digits(s) === String(n) || norm(s) === String(n)) };
    },
    ref: () => ({
      placeholder: '147', inputmode: 'numeric',
      convert(s) {
        const d = digits(s);
        if (!d) return null;
        const n = +d;
        if (n >= 1e9) return { error: T('max') };
        return { rows: lang.numRows ? lang.numRows(n, fmtInt(n)) : [{ label: fmtInt(n), text: lang.num(n) }] };
      },
    }),
    cheat: () => `<table>${(X.cheatNumbers || []).map((n) => `<tr><td>${fmtInt(n)}</td><td class="greek">${lang.num(n)}</td></tr>`).join('')}</table>${X.cheat || ''}`,
  };
}
