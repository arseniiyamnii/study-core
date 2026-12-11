import { alphabet } from '../../alphabet-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { whom: '«{sound}» — это {g}', example: 'пример: {word} — {ru}' } };

export function create(ctx) {
  const { util, T, X } = ctx;
  const { pick, choicesFrom } = util;
  const { DIGRAPHS, digraphCase, digraphTable } = alphabet(ctx);
  return {
    kind: 'choice',
    size: () => DIGRAPHS.length,
    gen() {
      const D = pick(DIGRAPHS);
      const [w, ru] = pick(D.words);
      const opts = choicesFrom(D, DIGRAPHS, (x) => x.sound);
      return {
        key: D.g,
        prompt: `<span class="big greek">${digraphCase(D.g)}</span>`,
        choices: opts.map((o) => ({ label: o.sound, ok: o === D, whom: T('whom', { sound: o.sound, g: o.g }) })),
        answer: `${D.g} — ${D.sound}`,
        greek: `${D.note ? `${D.note} · ` : ''}${T('example', { word: w, ru })}`,
        sayAfter: [D.syl, w],
      };
    },
    ref: () => ({ html: digraphTable() }),
    cheat: X.cheat ? () => X.cheat : undefined,
  };
}
