import { vocab } from '../../vocab-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { whom: '{el} ({tr}) — это «{ru}»' } };

export function create(ctx) {
  const { T } = ctx;
  const { BY_ID, CAT_NAME, wordPool, others, synEls, shuffle, pick, esc, plain, wordFb, wordModeBase, LVL, CAT, ANS, typeScope } = vocab(ctx);
  return {
    ...wordModeBase, options: [LVL, CAT, ANS], scopeExtra: typeScope, goals: [{ lvl: '3', cat: 'all', ans: 'pick' }], sayExOpt: true,
    gen(o, key) {
      const w = key ? BY_ID[key] : pick(wordPool(o)), e = pick(w.ex);
      const opts = shuffle([w, ...others(w, 3, (x) => x.el, (x) => x.ru !== w.ru, wordPool(o))]);
      return {
        key: w.id,
        prompt: `<span class="mid">${esc(w.ru)}</span><p class="hint">${CAT_NAME[w.cat] || ''} · «${esc(e[2])}»</p>`,
        choices: opts.map((x) => ({ label: x.el, ok: x === w, greek: true, key: x.id, whom: T('whom', { el: x.el, tr: x.tr, ru: x.ru }) })),
        answer: `${w.el} — ${w.ru}`, accept: synEls(w), greek: w.tr, html: wordFb(w, e),
        sayAfter: [w.el, plain(e[0])], exVoice: true,
      };
    },
  };
}
