import { vocab } from '../../vocab-lib/1/index.js';

export const version = '1.0.0';

export function create(ctx) {
  const { tableModeBase, LVL, TBL, ANS, typeScope, cellByKey, tablePool, tableHtml, cellForms, cellLabel, cellFb, whereForm, pick, shuffle, esc, plain } = vocab(ctx);
  return {
    ...tableModeBase, options: [LVL, TBL, ANS], scopeExtra: typeScope, goals: [{ lvl: '3', tbl: 'all', ans: 'pick' }],
    gen(o, key) {
      const x = key ? cellByKey(key) : pick(tablePool(o)), { t, r, c, f } = x, e = t.ex[`${r}.${c}`];
      const all = [...new Set(t.cells.flat().filter(Boolean))].filter((v) => v !== f);
      const opts = shuffle([f, ...shuffle(all).slice(0, 3)]);
      return {
        key: `${t.id}:${r}.${c}`,
        prompt: `<p class="hint">${esc(t.title)}</p>${tableHtml(t, { r, c })}`,
        choices: opts.map((v) => ({ label: v, ok: v === f, greek: true, whom: whereForm(t, v) })),
        accept: cellForms(f), answer: `${cellLabel(t, r, c)}: ${f}`, greek: t.tr ? t.tr[r][c] : '', html: cellFb(x, e),
        sayAfter: [cellForms(f)[0], plain(e[0])],
      };
    },
  };
}
