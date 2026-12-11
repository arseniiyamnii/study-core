import { alphabet } from '../../alphabet-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { whom: '{g} — звук «{sound}», как в {ex}' } };

export function create(ctx) {
  const { util, T, X, lang } = ctx;
  const { pick, shuffle } = util;
  const { DIGRAPHS, digraphCase, digraphTable } = alphabet(ctx);
  return {
    kind: 'choice', listen: true,
    size: () => DIGRAPHS.length,
    gen() {
      const D = pick(DIGRAPHS);
      const [w, ru] = pick(D.words);
      const plain = lang.unaccentLower(w);
      const inWord = (g) => g.split(' / ').some((x) => plain.includes(x));
      const pool = shuffle(DIGRAPHS.filter((o) => o.hear !== D.hear && !inWord(o.g)));
      const others = [];
      for (const o of pool) if (others.length < 3 && !others.some((x) => x.hear === o.hear)) others.push(o);
      return {
        key: D.g,
        say: [D.syl, w],
        sayAfter: [D.syl, w],
        choices: shuffle([D, ...others]).map((o) => ({ label: digraphCase(o.g), ok: o === D, greek: true, key: o.g, whom: T('whom', { g: o.g, sound: o.sound, ex: o.ex }) })),
        answer: `${D.g} — ${D.sound}`,
        greek: `${w} — ${ru}`,
      };
    },
    ref: () => ({ html: digraphTable() }),
    cheat: X.cheat ? () => X.cheat : undefined,
  };
}
