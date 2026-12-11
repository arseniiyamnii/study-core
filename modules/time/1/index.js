import { dirOption } from '../../num-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { style: 'Стиль', spoken: 'разговорное', digital: 'табло 24ч', format: 'Формат: 3:45 или 15:45', bounds: 'Часы 0–24, минуты 0–59', refSpoken: '{t} — разговорное', refDigital: '{t} — табло, объявления' } };

export function create({ util, T, X, t, lang }) {
  const { rnd, pad2, parseTime, checkTime, partsRecord, partsScore } = util;
  const unitsOf = (o) => (o.style === 'digital' ? lang.DIGITAL_UNITS : lang.SPOKEN_UNITS);
  return {
    kind: 'input', inputmode: 'numeric', placeholder: '3:45',
    options: [dirOption(t), { key: 'style', label: T('style'), values: [['spoken', T('spoken')], ['digital', T('digital')]] }],
    goals: [{ dir: 'listen', style: 'spoken' }, { dir: 'read', style: 'spoken' }],
    units: unitsOf,
    size: (o) => unitsOf(o).length,
    record: partsRecord,
    freshScore: partsScore,
    legacyKey(sid, k) {
      const tm = k.match(/^(\d+):(\d\d)$/);
      return tm ? Object.values(lang.timeParts(+tm[1], +tm[2], sid.includes('|digital') ? 'digital' : 'spoken')).flat() : null;
    },
    gen(o) {
      const digital = o.style === 'digital';
      const h = digital ? rnd(5, 23) : rnd(1, 12), m = digital ? rnd(0, 59) : rnd(0, 11) * 5;
      const shown = `${h}:${pad2(m)}`;
      const partHit = (s) => (g) => {
        const p = parseTime(s);
        if (!p) return false;
        return g === 'min' ? p.m === m : digital ? p.h === h : (p.h % 12 || 12) === h;
      };
      return { key: shown, say: digital ? lang.timeDigital(h, m) : lang.timeSpoken(h, m), display: shown, answer: shown, html: lang.timeGloss ? lang.timeGloss(h, m, !digital) : '', check: (s) => checkTime(s, h, m, !digital), parts: lang.timeParts(h, m, o.style), partHit };
    },
    ref: () => ({
      placeholder: '3:45', inputmode: 'numeric',
      convert(s) {
        const p = parseTime(s);
        if (!p) return s.trim() ? { error: T('format') } : null;
        if (p.h > 24 || p.m > 59) return { error: T('bounds') };
        const rows = [];
        const h12 = p.h % 12 || 12;
        rows.push({ label: T('refSpoken', { t: `${h12}:${pad2(p.m)}` }), text: lang.timeSpoken(h12, p.m) });
        if (p.h > 0 && p.h < 24) rows.push({ label: T('refDigital', { t: `${p.h}:${pad2(p.m)}` }), text: lang.timeDigital(p.h, p.m) });
        return { rows };
      },
    }),
    cheat: X.cheat ? () => X.cheat : undefined,
  };
}
