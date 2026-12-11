import { alphabet } from '../../alphabet-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { hintCaps: 'Как на вывеске: заглавными буквами', hint: 'Прочитай вслух, потом проверь' } };

export function create(ctx) {
  const { util, T, X, lang } = ctx;
  const { pick, sayAttr } = util;
  const { WORDS } = alphabet(ctx);
  return {
    kind: 'card',
    size: () => WORDS.length,
    gen() {
      const [w, tr, ru] = pick(WORDS);
      const caps = Math.random() < 0.4;
      const shown = caps ? lang.unaccentUpper(w) : w;
      return {
        key: w,
        prompt: `<span class="mid greek">${shown}</span>`,
        hint: caps ? T('hintCaps') : T('hint'),
        answer: tr, greek: caps ? `${w} — ${ru}` : ru, sayAfter: w,
      };
    },
    ref: () => ({ html: `<table class="ref">${WORDS.map(([w, tr, ru]) => `<tr ${sayAttr(w)}><td class="greek">${w}</td><td>${tr}</td><td>${ru}</td></tr>`).join('')}</table>` }),
    cheat: X.cheat ? () => X.cheat : undefined,
  };
}
