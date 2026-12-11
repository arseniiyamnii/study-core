import { alphabet } from '../../alphabet-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { whom: '{letter} — это {name} ({ru})' } };

export function create(ctx) {
  const { util, T, X } = ctx;
  const { pick, choicesFrom } = util;
  const { LETTERS, oneCase, letterTable } = alphabet(ctx);
  return {
    kind: 'choice', listen: true,
    size: () => LETTERS.length,
    gen() {
      const L = pick(LETTERS);
      const opts = choicesFrom(L, LETTERS, (x) => x.up);
      return {
        key: L.up,
        say: L.name,
        choices: opts.map((o) => ({ label: oneCase(o), ok: o === L, greek: true, key: o.up, whom: T('whom', { letter: `${o.up} ${o.lo}`, name: o.name, ru: o.ru }) })),
        answer: `${L.up} ${L.lo}`,
        greek: `${L.name} (${L.ru})`,
      };
    },
    ref: () => ({ html: letterTable() }),
    cheat: X.cheat ? () => X.cheat : undefined,
  };
}
