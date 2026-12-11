import { vocab } from '../../vocab-lib/1/index.js';

export const version = '1.0.0';

export function create(ctx) {
  const { lang } = ctx;
  const { tableModeBase, LVL, TBL, ANS, typeScope, cellByKey, tablePool, cellForms, cellLabel, cellFb, markText, whereForm, pick, shuffle, esc, plain, gap } = vocab(ctx);
  const lc = lang.lc;
  return {
    ...tableModeBase, options: [LVL, TBL, ANS], scopeExtra: typeScope, goals: [{ lvl: '3', tbl: 'all', ans: 'pick' }],
    gen(o, key) {
      const x = key ? cellByKey(key) : pick(tablePool(o)), { t, r, c, f } = x, e = t.ex[`${r}.${c}`];
      const surf = markText(e), own = cellForms(f).map(lc);
      const pool = [];
      t.cells.forEach((row) => row.forEach((g) => {
        if (!g) return;
        const v = pick(cellForms(g));
        if (own.includes(lc(v)) || cellForms(g).some((y) => own.includes(lc(y))) || pool.some((p) => lc(p) === lc(v))) return;
        pool.push(v);
      }));
      const opts = shuffle([lc(surf), ...shuffle(pool).slice(0, 3)]);
      return {
        key: `${t.id}:${r}.${c}`,
        prompt: `<p class="sent greek big2">${gap(e[0])}</p><p class="lbl">${esc(t.title)}: ${esc(cellLabel(t, r, c))}</p><p class="hint">${esc(e[2])}</p>`,
        choices: opts.map((v) => ({ label: lang.capLike(v, surf), ok: v === lc(surf), greek: true, whom: whereForm(t, v) })),
        accept: [surf, ...cellForms(f)], answer: `${surf} — ${cellLabel(t, r, c)}`, greek: t.tr ? t.tr[r][c] : '', html: cellFb(x, e),
        sayAfter: plain(e[0]),
      };
    },
  };
}
