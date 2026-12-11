import { dirOption } from '../../num-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { tier: 'Цены', small: 'мелочь', shop: 'магазин', rent: 'аренда', mix: 'всё', full: 'полностью', short: 'коротко, как в магазине', format: 'Формат: 14,70 или 1200', tooBig: 'Слишком большая сумма' } };

export function create({ util, T, X, t, lang }) {
  const { rnd, pick, fmtInt, pad2, parsePrice, checkPrice } = util;
  const cur = X.currency || '€';
  return {
    kind: 'input', inputmode: 'decimal', placeholder: '14,70',
    options: [dirOption(t), { key: 'tier', label: T('tier'), values: [['small', T('small')], ['shop', T('shop')], ['rent', T('rent')], ['mix', T('mix')]] }],
    goals: [],
    size: (o) => (o.tier === 'rent' ? 55 : null),
    gen(o) {
      const tier = o.tier === 'mix' ? pick(['small', 'shop', 'rent']) : o.tier;
      let e, c;
      if (tier === 'small') { e = rnd(0, 9); c = Math.random() < 0.8 ? rnd(0, 19) * 5 : rnd(1, 99); if (!e && !c) c = 50; }
      else if (tier === 'shop') { e = rnd(1, 99); c = pick([0, 0, 50, 99, 49, 95, rnd(1, 19) * 5]); }
      else { e = rnd(6, 60) * 50; c = 0; }
      const style = tier !== 'rent' && e && c && Math.random() < 0.4 ? 'short' : 'full';
      const shown = c ? `${fmtInt(e)},${pad2(c)} ${cur}` : `${fmtInt(e)} ${cur}`;
      return { key: `${e},${c}`, say: lang.price(e, c, style), display: shown, answer: shown, check: (s) => checkPrice(s, e, c) };
    },
    ref: () => ({
      placeholder: '14,70', inputmode: 'decimal',
      convert(s) {
        const p = parsePrice(s);
        if (!p) return s.trim() ? { error: T('format') } : null;
        if (p.e >= 1e9) return { error: T('tooBig') };
        const rows = [{ label: T('full'), text: lang.price(p.e, p.c) }];
        if (p.e && p.c) rows.push({ label: T('short'), text: lang.price(p.e, p.c, 'short') });
        return { rows };
      },
    }),
    cheat: X.cheat ? () => X.cheat : undefined,
  };
}
