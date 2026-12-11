import { vocab } from '../../vocab-lib/1/index.js';

export const version = '1.0.0';
export const strings = { ru: { whom: '{w} ({tr}) — {ru}', also: 'Тоже подойдёт: ', mapHead: 'Карта: какое слово когда' } };

export function create(ctx) {
  const { T, lang } = ctx;
  const { DS, DISC_BY, dBase, dTr, dRu, discMap, pick, shuffle, esc, sayAttr, plain, hl, gap } = vocab(ctx);
  const DISC = DS.items;
  const ansOf = (s) => (s.r.match(/\[([^\]]+)\]/) || [])[1];
  const like = (w, s) => (s[0] === s[0].toLocaleUpperCase(lang.locale) && s[0] !== lang.lc(s[0]) ? lang.cap(w) : w);
  const dialog = (s, open) => `${s.a ? `<p class="dl"><span class="who">—</span> <span class="greek" ${sayAttr(s.a)}>${esc(s.a)}</span><br><small>${esc(s.a_ru)}</small></p>` : ''}
    <p class="dl"><span class="who">${s.a ? '—' : ''}</span> <span class="greek big2" ${open ? sayAttr(plain(s.r)) : ''}>${open ? hl(s.r) : gap(s.r)}</span>${open ? `<br><small>${esc(s.r_ru)}</small>` : ''}</p>`;
  return {
    kind: 'choice',
    keyed: true,
    options: [],
    scopeOpts: [],
    size: () => DISC.length,
    units: () => DISC.map((s) => s.id),
    unitGroup: (k) => DISC_BY[k]?.f,
    gen(o, key) {
      const s = key ? DISC_BY[key] : pick(DISC);
      const ans = ansOf(s);
      const ok = new Set([dBase(ans), ...s.acc.map(dBase)]);
      const bad = shuffle(s.bad.filter((b) => !ok.has(dBase(b)))).slice(0, 3);
      const choices = shuffle([ans, ...bad]).map((w) => {
        const label = like(dBase(w) === dBase(ans) ? ans : w, ans);
        return { label, ok: dBase(w) === dBase(ans), greek: true, whom: T('whom', { w: dBase(w), tr: dTr(w), ru: dRu(w) }) };
      });
      const also = s.acc.filter((x) => dBase(x) !== dBase(ans));
      return {
        key: s.id,
        prompt: `<p class="lbl">${esc(s.ctx)}</p>${dialog(s, false)}<p class="hint">${esc(s.r_ru)}</p>`,
        choices,
        answer: `${dBase(ans)} — ${dRu(ans)}`, greek: dTr(ans),
        html: `<div class="fwfb">${dialog(s, true)}<p class="fwnote">${esc(s.why)}</p>${also.length ? `<p class="fwnote">${T('also')}<span class="greek">${also.map(esc).join(', ')}</span></p>` : ''}</div>`,
        say: s.a || undefined,
        sayAfter: s.a ? [s.a, plain(s.r)] : plain(s.r),
      };
    },
    ref: () => ({
      html: `<details class="refsec" open><summary>${T('mapHead')}</summary>${discMap()}</details>${DS.funcs.map(([fid, title, ru, els]) => {
        const list = DISC.filter((s) => s.f === fid);
        if (!list.length) return '';
        return `<details class="refsec"><summary>${esc(ru)} <small>· ${esc(els.join(', '))}</small></summary><p class="fwnote">${esc(title)}</p>${list.map((s) => `<div class="exs" ${sayAttr(plain(s.r))}>${s.a ? `<span class="greek">${esc(s.a)}</span><br>` : ''}<span class="greek">${hl(s.r)}</span><br><small>${esc(s.r_ru)}</small></div>`).join('')}</details>`;
      }).join('')}`,
    }),
    cheat: () => discMap(),
  };
}
