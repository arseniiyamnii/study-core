import { vocab } from '../../vocab-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { whom: '{el} ({tr}) — это «{ru}»' } };

export function create(ctx) {
  const { T, lang } = ctx;
  const { BY_ID, wordPool, others, synEls, shuffle, pick, plain, gap, ruHid, wordFb, wordModeBase, LVL, CAT, ANS, typeScope } = vocab(ctx);
  return {
    ...wordModeBase, options: [LVL, CAT, ANS], scopeExtra: typeScope, goals: [{ lvl: '3', cat: 'all', ans: 'pick' }],
    gen(o, key) {
      const w = key ? BY_ID[key] : pick(wordPool(o)), e = pick(w.ex);
      const first = e[0].trimStart().startsWith('[');
      const opts = shuffle([w, ...others(w, 3, (x) => lang.lc(x.el), undefined, wordPool(o))]);
      return {
        key: w.id,
        prompt: `<p class="sent greek big2">${gap(e[0])}</p>${ruHid(e[2])}`,
        choices: opts.map((x) => ({ label: first ? lang.capLike(x.el, 'A') : x.el, ok: x === w, greek: true, key: x.id, whom: T('whom', { el: x.el, tr: x.tr, ru: x.ru }) })),
        answer: `${w.el} — ${w.ru}`, accept: synEls(w), greek: w.tr, html: wordFb(w, e),
        sayAfter: plain(e[0]),
      };
    },
  };
}
