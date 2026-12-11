export const version = '1.0.0';
export const strings = { ru: { what: 'Что', days: 'дни недели', months: 'месяцы', whom: '{ru} — это {word}', daysHead: 'Дни недели', monthsHead: 'Месяцы' } };

export function create({ util, T, X, lang }) {
  const { rnd, sayAttr } = util;
  return {
    kind: 'choice', listen: true,
    options: [{ key: 'what', label: T('what'), values: [['days', T('days')], ['months', T('months')]] }],
    goals: [{ what: 'days' }, { what: 'months' }],
    size: (o) => (o.what === 'months' ? 12 : 7),
    gen(o) {
      const isDays = o.what !== 'months';
      const gr = isDays ? lang.DAYS : lang.MONTHS, ru = isDays ? lang.DAYS_RU : lang.MONTHS_RU;
      const i = rnd(0, gr.length - 1);
      return {
        key: i,
        say: gr[i],
        choices: ru.map((r, j) => ({ label: r, ok: j === i, key: j, whom: T('whom', { ru: r, word: gr[j] }) })),
        grid: isDays ? 'g7' : 'g12',
        answer: ru[i], greek: gr[i],
      };
    },
    ref: () => ({
      html: `<h3>${T('daysHead')}</h3><table class="ref">${lang.DAYS.map((d, i) => `<tr ${sayAttr(d)}><td class="greek">${d}</td><td>${lang.DAYS_RU[i]}</td></tr>`).join('')}</table>
        <h3>${T('monthsHead')}</h3><table class="ref">${lang.MONTHS.map((m, i) => `<tr ${sayAttr(m)}><td class="greek">${m}<br><small>${lang.MONTHS_GEN[i]}</small></td><td>${lang.MONTHS_RU[i]}</td></tr>`).join('')}</table>`,
    }),
    cheat: X.cheat ? () => X.cheat : undefined,
  };
}
