import { dirOption } from '../../num-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { format: 'Формат: день.месяц, например 5.3', none: 'Такой даты нет' } };

export function create({ util, T, X, t, lang }) {
  const { rnd, pad2, parseDate, checkDate, partsRecord, partsScore, DAYS_IN_MONTH } = util;
  return {
    kind: 'input', inputmode: 'decimal', placeholder: '5.3',
    options: [dirOption(t)],
    goals: [{ dir: 'listen' }, { dir: 'read' }],
    units: () => lang.DATE_UNITS,
    size: () => lang.DATE_UNITS.length,
    record: partsRecord,
    freshScore: partsScore,
    legacyKey(sid, k) {
      const d = k.match(/^(\d+)\.(\d\d)$/);
      return d ? [...lang.dayUnits(+d[1]), `M${+d[2]}`] : null;
    },
    gen() {
      const m = rnd(1, 12);
      const d = rnd(1, DAYS_IN_MONTH[m - 1]);
      const shown = `${d}.${pad2(m)}`;
      const partHit = (s) => (g) => { const p = parseDate(s); return !!p && (g === 'day' ? p.d === d : p.m === m); };
      return { key: shown, say: lang.date(d, m), display: `${d} ${lang.MONTHS_RU_GEN[m - 1]}`, answer: shown, check: (s) => checkDate(s, d, m), parts: { day: lang.dayUnits(d), month: [`M${m}`] }, partHit };
    },
    ref: () => ({
      placeholder: '5.3', inputmode: 'decimal',
      convert(s) {
        const p = parseDate(s);
        if (!p) return s.trim() ? { error: T('format') } : null;
        if (p.m < 1 || p.m > 12 || p.d < 1 || p.d > (p.m === 2 ? 29 : DAYS_IN_MONTH[p.m - 1])) return { error: T('none') };
        return { rows: [{ label: `${p.d} ${lang.MONTHS_RU_GEN[p.m - 1]}`, text: lang.date(p.d, p.m) }] };
      },
    }),
    cheat: () => `${X.cheat || ''}<table>${lang.MONTHS.map((mo, i) => `<tr><td>${lang.MONTHS_RU[i]}</td><td class="greek">${mo}</td><td class="greek">${lang.MONTHS_GEN[i]}</td></tr>`).join('')}</table>`,
  };
}
