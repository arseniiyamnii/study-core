import { alphabet } from '../../alphabet-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { whom: '«{sound}» — это {letters}', whomTrap: '«{sound}» — ни одна буква отдельно так не читается, это ловушка по виду' } };

export function create(ctx) {
  const { util, T, X } = ctx;
  const { pick, shuffle, choicesFrom } = util;
  const { LETTERS, oneCase, letterTable } = alphabet(ctx);
  return {
    kind: 'choice',
    size: () => LETTERS.length,
    gen() {
      const L = pick(LETTERS);
      const traps = (L.trap || []).filter(() => Math.random() < 0.8);
      const others = choicesFrom(L, LETTERS, (x) => x.sound).filter((o) => o !== L).map((o) => o.sound);
      const labels = [L.sound, ...traps, ...others].filter((v, i, a) => a.indexOf(v) === i).slice(0, 4);
      return {
        key: L.up,
        prompt: `<span class="big greek">${oneCase(L)}</span>`,
        choices: shuffle(labels).map((l) => ({ label: l, ok: l === L.sound, whom: LETTERS.some((x) => x.sound === l) ? T('whom', { sound: l, letters: LETTERS.filter((x) => x.sound === l).map((x) => `${x.up} ${x.lo}`).join(', ') }) : T('whomTrap', { sound: l }) })),
        answer: `${L.up} ${L.lo} — ${L.sound}`,
        greek: `${L.name} (${L.ru})${L.note ? ` · ${L.note}` : ''}`,
        sayAfter: L.name,
      };
    },
    ref: () => ({ html: letterTable() }),
    cheat: X.cheat ? () => X.cheat : undefined,
  };
}
