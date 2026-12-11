import { dirOption } from '../../num-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { odd: 'Нужно чётное количество цифр — номер читается парами' } };

export function create({ util, T, X, t, lang }) {
  const { rnd, pick, digits } = util;
  const prefixes = X.prefixes || ['99'];
  return {
    kind: 'input', inputmode: 'numeric', placeholder: '99 12 34 56',
    options: [dirOption(t)],
    goals: [],
    size: () => null,
    gen() {
      const p = pick(prefixes) + Array.from({ length: 6 }, () => rnd(0, 9)).join('');
      const shown = p.match(/\d{2}/g).join(' ');
      return { key: p, say: lang.phone(p), display: shown, answer: shown, check: (s) => digits(s) === p };
    },
    ref: () => ({
      placeholder: '99 12 34 56', inputmode: 'numeric',
      convert(s) {
        const d = digits(s);
        if (!d) return null;
        if (d.length % 2) return { error: T('odd') };
        return { rows: [{ label: d.match(/\d{2}/g).join(' '), text: lang.phone(d) }] };
      },
    }),
    cheat: X.cheat ? () => X.cheat : undefined,
  };
}
