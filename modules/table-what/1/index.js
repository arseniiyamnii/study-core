import { vocab } from '../../vocab-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { whom: '{v} — это {f}', same: 'так же выглядит: {list}' } };

export function create(ctx) {
  const { T, lang } = ctx;
  const { tableModeBase, cellByKey, tablePool, cellForms, cellLabel, cellFb, pick, shuffle, esc, sayAttr, plain, hl } = vocab(ctx);
  const lc = lang.lc;
  return {
    ...tableModeBase,
    gen(o, key) {
      const x = key ? cellByKey(key) : pick(tablePool(o)), { t, r, c, f } = x, e = t.ex[`${r}.${c}`];
      const own = cellForms(f).map(lc);
      const same = [], diff = [], keyOf = {};
      t.cells.forEach((row, rr) => row.forEach((g, cc) => {
        if (!g || (rr === r && cc === c)) return;
        keyOf[cellLabel(t, rr, cc)] = `${t.id}:${rr}.${cc}`;
        (cellForms(g).some((y) => own.includes(lc(y))) ? same : diff).push(cellLabel(t, rr, cc));
      }));
      const right = cellLabel(t, r, c);
      const opts = shuffle([right, ...shuffle(diff).slice(0, 3)]);
      return {
        key: `${t.id}:${r}.${c}`,
        prompt: `<p class="hint">${esc(t.title)}</p><p class="sent greek big2" ${sayAttr(plain(e[0]))}>${hl(e[0])}</p><p class="hint">${esc(e[2])}</p>`,
        say: plain(e[0]),
        choices: opts.map((v) => ({ label: v, ok: v === right, key: v === right ? undefined : keyOf[v], whom: keyOf[v] ? T('whom', { v, f: cellByKey(keyOf[v]).f }) : '' })),
        answer: `${f} — ${right}`, greek: same.length ? T('same', { list: same.join('; ') }) : '', html: cellFb(x, e),
        sayAfter: plain(e[0]),
      };
    },
  };
}
