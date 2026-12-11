import { vocab } from '../../vocab-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { whom: '«{ru}» — это {el} ({tr})', multiHint: 'Отметь все значения этого слова (их {n})', one: 'может быть и одно', many: 'несколько' } };

export function create(ctx) {
  const { T, lang } = ctx;
  const v = vocab(ctx);
  const { BY_ID, wordPool, others, senses, shuffle, pick, esc, sayAttr, plain, hl, trBox, wordFb, wordModeBase, LVL, CAT, MULTI } = v;
  const lc = lang.lc;
  return {
    ...wordModeBase, options: [LVL, CAT, MULTI], sayExOpt: true,
    gen(o, key) {
      const w = key ? BY_ID[key] : pick(wordPool(o)), e = pick(w.ex);
      if (o.multi === 'all') {
        const own = senses(w.ru), ownN = new Set(own.map(lc));
        const extra = [];
        for (const x of others(w, 12, (y) => y.ru, undefined, wordPool(o))) {
          for (const sn of shuffle(senses(x.ru))) {
            if (extra.length + own.length >= 6) break;
            if (ownN.has(lc(sn)) || extra.some((z) => lc(z.label) === lc(sn))) continue;
            extra.push({ label: sn, ok: false, key: x.id, whom: T('whom', { ru: sn, el: x.el, tr: x.tr }) });
          }
        }
        return {
          key: w.id, multi: true,
          prompt: `<span class="mid greek" ${sayAttr(w.el)}>${esc(w.el)}</span><p class="sent greek" ${sayAttr(plain(e[0]))}>${hl(e[0])}</p>${trBox(e[1])}<p class="hint">${T('multiHint', { n: own.length === 1 ? T('one') : T('many') })}</p>`,
          choices: shuffle([...own.map((sn) => ({ label: sn, ok: true })), ...extra]),
          answer: `${w.el} — ${own.join('; ')}`, greek: w.tr, html: wordFb(w, e),
          say: [w.el, plain(e[0])], sayAfter: [w.el, plain(e[0])], exVoice: true,
        };
      }
      const opts = shuffle([w, ...others(w, 3, (x) => x.ru, undefined, wordPool(o))]);
      return {
        key: w.id,
        prompt: `<span class="mid greek" ${sayAttr(w.el)}>${esc(w.el)}</span><p class="sent greek" ${sayAttr(plain(e[0]))}>${hl(e[0])}</p>${trBox(e[1])}`,
        choices: opts.map((x) => ({ label: x.ru, ok: x === w, key: x.id, whom: T('whom', { ru: x.ru, el: x.el, tr: x.tr }) })),
        answer: `${w.el} — ${w.ru}`, greek: w.tr, html: wordFb(w, e),
        say: [w.el, plain(e[0])], sayAfter: [w.el, plain(e[0])], exVoice: true,
      };
    },
  };
}
