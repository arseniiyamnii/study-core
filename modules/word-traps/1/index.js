import { vocab } from '../../vocab-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { whomSpell: '{el} — {ru}', whom: '«{ru}» — это {el}', ask: 'Что здесь значит выделенное слово?' } };

export function create(ctx) {
  const { T, lang } = ctx;
  const { FW_TRAPS, pick, esc, sayAttr, plain, hl, gap, trBox, exHtml } = vocab(ctx);
  return {
    kind: 'choice',
    size: () => FW_TRAPS.length * 2,
    units: () => FW_TRAPS.flatMap((tp) => [`${tp.id}:a`, `${tp.id}:b`]),
    keyed: true,
    gen(o, key) {
      const [tid, ks] = key ? key.split(':') : [];
      const tp = key ? FW_TRAPS.find((x) => x.id === tid) : pick(FW_TRAPS), side = ks || pick(['a', 'b']), s = tp[side], e = pick(s.ex);
      const both = [tp.a, tp.b];
      const fb = `<div class="fwfb">${exHtml(e)}<p class="fwnote">${esc(tp.rule)}</p></div>`;
      if (tp.kind === 'spell') {
        const first = e[0].trimStart().startsWith('[');
        return {
          key: `${tp.id}:${side}`,
          prompt: `<p class="sent greek big2">${gap(e[0])}</p><p class="hint">${esc(e[2])}</p>`,
          choices: both.map((x, k) => ({ label: first ? lang.capLike(x.el, 'A') : x.el, ok: x === s, greek: true, key: `${tp.id}:${'ab'[k]}`, whom: T('whomSpell', { el: x.el, ru: x.ru }) })),
          answer: `${s.el} — ${s.ru}`, html: fb, sayAfter: plain(e[0]),
        };
      }
      return {
        key: `${tp.id}:${side}`,
        prompt: `<p class="sent greek big2" ${sayAttr(plain(e[0]))}>${hl(e[0])}</p><p class="hint">${T('ask')}</p>${trBox(e[1])}`,
        choices: both.map((x, k) => ({ label: x.ru, ok: x === s, key: `${tp.id}:${'ab'[k]}`, whom: T('whom', { ru: x.ru, el: x.el }) })),
        answer: `${s.el} — ${s.ru}`, html: fb, say: plain(e[0]), sayAfter: plain(e[0]),
      };
    },
    ref: () => ({
      html: FW_TRAPS.map((tp) => `<details class="refsec"><summary class="greek">${esc(tp.a.el)} / ${esc(tp.b.el)}</summary><p class="fwnote">${esc(tp.rule)}</p>
        ${[tp.a, tp.b].map((s) => `<h3><span class="greek">${esc(s.el)}</span> — ${esc(s.ru)}</h3>${s.ex.map((e) => `<div class="exs" ${sayAttr(plain(e[0]))}><span class="greek">${hl(e[0])}</span><br><small>${esc(e[2])}</small></div>`).join('')}`).join('')}</details>`).join(''),
    }),
    cheat: () => FW_TRAPS.map((tp) => `<p><b class="greek">${esc(tp.a.el)} / ${esc(tp.b.el)}</b> — ${esc(tp.rule)}</p>`).join(''),
  };
}
