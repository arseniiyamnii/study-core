export const version = '1.0.0';

const STRINGS = {
  ru: {
    ans: 'Ответ', pick: 'выбор', type: 'ввод ✍️', multi: 'Значения', one: 'одно', all: 'все значения',
    lvl: 'Уровень', l1: 'база', l2: 'база+', l3: 'всё', cat: 'Тема', catAll: 'все', tbl: 'Таблица', tblAll: 'все',
    translation: 'Перевод', more: 'Подробнее.', examples: 'Примеры', homo: 'Пишется так же, но значит другое', traps: 'Не путать', syn: 'Похожие по смыслу',
    discSec: '«ладно, конечно, точно»', isForm: '{v} — это {where}',
  },
};

const cache = new WeakMap();

export function vocab(ctx) {
  if (cache.has(ctx.data)) return cache.get(ctx.data);
  const { data, util, lang, scoped } = ctx;
  const V = scoped('vocab', STRINGS);
  const { pick, shuffle, esc, sayAttr, plain, hl, gap } = util;
  const { lc } = lang;
  const W = data.words, TB = data.tables, TR = data.traps, DS = data.disc;
  const FW_WORDS = W.words, FW_MEM = W.mem || {}, CATS = W.cats;
  const FW_TABLES = TB.tables, MORE = TB.more || {}, FW_TRAPS = TR.traps;
  const CAT_NAME = Object.fromEntries(CATS);
  const BY_ID = Object.fromEntries(FW_WORDS.map((w) => [w.id, w]));
  const SYN = {};
  for (const w of FW_WORDS) for (const s of w.syn || []) {
    if (!BY_ID[s]) continue;
    (SYN[w.id] ||= new Set()).add(s);
    (SYN[s] ||= new Set()).add(w.id);
  }
  const clash = (a, b) => a.id === b.id || a.el === b.el || SYN[a.id]?.has(b.id);
  const ANS = { key: 'ans', label: V('ans'), values: [['pick', V('pick')], ['type', V('type')]] };
  const typeScope = (o) => (o.ans === 'type' ? 'type' : '');
  const synEls = (w) => [w.el, ...[...(SYN[w.id] || [])].map((id) => BY_ID[id]?.el).filter(Boolean)];
  const MULTI = { key: 'multi', label: V('multi'), values: [['one', V('one')], ['all', V('all')]] };
  const senses = (ru) => ru.split(';').map((x) => x.trim()).filter(Boolean);
  const LVL = { key: 'lvl', label: V('lvl'), values: [['1', V('l1')], ['2', V('l2')], ['3', V('l3')]] };
  const OKW = new Set(DS.ids);
  const CAT = { key: 'cat', label: V('cat'), multi: true, values: [['all', V('catAll')], ...CATS.filter(([c]) => FW_WORDS.some((w) => w.cat === c)), ['ok', V('discSec')]] };
  const TBL = { key: 'tbl', label: V('tbl'), values: [['all', V('tblAll')], ...FW_TABLES.map((t) => [t.id, t.short || t.title])] };

  function wordPool(o) {
    const sel = o.cat === 'sel' ? o.catSel || [] : null;
    const inCat = FW_WORDS.filter((w) => !sel || sel.includes(w.cat) || (sel.includes('ok') && OKW.has(w.id)));
    const byLvl = inCat.filter((w) => w.lvl <= +o.lvl);
    return byLvl.length ? byLvl : inCat;
  }
  function others(w, n, keyFn, extra = () => true, pool = FW_WORDS) {
    const inPool = new Set(pool);
    const same = shuffle(pool.filter((x) => x.cat === w.cat));
    const rest = shuffle(pool.filter((x) => x.cat !== w.cat));
    const outside = shuffle(FW_WORDS.filter((x) => !inPool.has(x)));
    const out = [];
    const keys = new Set([keyFn(w)]);
    for (const x of [...same, ...rest, ...outside]) {
      if (out.length >= n) break;
      const k = keyFn(x);
      if (keys.has(k) || clash(w, x) || !extra(x)) continue;
      keys.add(k);
      out.push(x);
    }
    return out;
  }
  const ruHid = (ru) => `<details class="ruhid"><summary>${V('translation')}</summary><p class="hint">${esc(ru)}</p></details>`;
  const trBox = (tr) => `<div class="tro">${esc(tr)}</div>`;
  const exHtml = (e, withRu = true) => `<div class="exl" ${sayAttr(plain(e[0]))}><span class="greek">${hl(e[0])}</span> 🔊<br><small>${esc(e[1])}</small>${withRu ? `<br><span>${esc(e[2])}</span>` : ''}</div>`;
  const noteHtml = (w) => (w.note ? `<p class="fwnote">${esc(w.note)}</p>` : '');
  const memHtml = (w, short) => {
    const m = FW_MEM[w.id];
    if (!m) return '';
    return `${!short && m.more ? `<p class="fwmore"><b>${V('more')}</b> ${esc(m.more)}</p>` : ''}${m.mem ? `<p class="fwmem">💡 ${esc(m.mem)}</p>` : ''}`;
  };
  const wordFb = (w, e) => `<div class="fwfb">${exHtml(e)}${w.ex.filter((x) => x !== e).slice(0, 1).map((x) => exHtml(x)).join('')}${noteHtml(w)}${memHtml(w, true)}</div>`;
  function wordRows(list) {
    return `<table class="ref fwref">${list.map((w) => `
    <tr><td class="greek" ${sayAttr(w.el)}><b>${esc(w.el)}</b><br><small>${esc(w.tr)}</small></td>
    <td>${esc(w.ru)}${w.note ? `<br><small>${esc(w.note)}</small>` : ''}${memHtml(w)}
      ${w.ex.map((e) => `<div class="exs" ${sayAttr(plain(e[0]))}><span class="greek">${hl(e[0])}</span><br><small>${esc(e[2])}</small></div>`).join('')}</td></tr>`).join('')}</table>`;
  }

  const DISC_BY = Object.fromEntries(DS.items.map((s) => [s.id, s]));
  const dBase = (w) => lc(w).replace(/[;!]/g, '');
  const dTr = (w) => DS.words[dBase(w)]?.[0] || '';
  const dRu = (w) => DS.words[dBase(w)]?.[1] || '';
  function discMap() {
    return `<table class="ref disc">${DS.funcs.map(([, title, ru, els]) => `<tr><td><b>${esc(ru)}</b><br><small>${esc(title)}</small></td><td>${els.map((e) => `<span class="greek" ${sayAttr(e)}>${esc(e)}</span> <small>${esc(dTr(e))}</small>`).join('<br>')}</td></tr>`).join('')}</table>
${DS.mapNote || ''}`;
  }

  function wordsRef(o, full) {
    const pool = new Set(o && !full ? wordPool(o) : FW_WORDS);
    const one = pool.size < FW_WORDS.length && pool.size <= 40;
    const okSel = o && o.cat === 'sel' && (o.catSel || []).includes('ok');
    const okSec = (full || okSel) ? `<details class="refsec" ${okSel ? 'open' : ''}><summary>${V('discSec')} <small>· ${FW_WORDS.filter((w) => OKW.has(w.id) && pool.has(w)).length}</small></summary>${discMap()}${wordRows(FW_WORDS.filter((w) => OKW.has(w.id) && pool.has(w)))}</details>` : '';
    const secs = CATS.map(([c, name]) => {
      const list = FW_WORDS.filter((w) => w.cat === c && pool.has(w) && !(okSel && !full && OKW.has(w.id))).sort((a, b) => a.lvl - b.lvl);
      if (!list.length) return '';
      return `<details class="refsec" ${one || (o && o.cat === 'sel' && (o.catSel || []).includes(c)) ? 'open' : ''}><summary>${name} <small>· ${list.length}</small></summary>${wordRows(list)}</details>`;
    }).join('');
    return okSec + secs;
  }
  function wordCheat(q) {
    const w = q && BY_ID[q.key];
    if (!w) return '';
    const mini = (x) => `<div class="rel" ${sayAttr(x.el)}><b class="greek">${esc(x.el)}</b> <small>${esc(x.tr)}</small> — ${esc(x.ru)}${x.note ? `<br><small>${esc(x.note)}</small>` : ''}<div class="exs"><span class="greek">${hl(x.ex[0][0])}</span><br><small>${esc(x.ex[0][2])}</small></div></div>`;
    const homo = FW_WORDS.filter((x) => x.id !== w.id && lc(x.el) === lc(w.el));
    const syn = [...(SYN[w.id] || [])].map((id) => BY_ID[id]).filter((x) => x && !homo.includes(x));
    const traps = FW_TRAPS.filter((tp) => [tp.a.el, tp.b.el].some((e) => lc(e) === lc(w.el)));
    return `<div class="wcheat">
    <div class="whead" ${sayAttr(w.el)}><span class="mid greek">${esc(w.el)}</span> 🔊<br><small>${esc(w.tr)}</small></div>
    <p><b>${esc(w.ru)}</b> <small class="muted">· ${esc(CAT_NAME[w.cat] || '')}</small></p>
    ${w.note ? `<p class="fwnote">${esc(w.note)}</p>` : ''}
    ${memHtml(w)}
    <h3>${V('examples')}</h3>${w.ex.map((e) => exHtml(e)).join('')}
    ${homo.length ? `<h3>${V('homo')}</h3>${homo.map(mini).join('')}` : ''}
    ${traps.length ? `<h3>${V('traps')}</h3>${traps.map((tp) => `<p class="fwnote"><b class="greek">${esc(tp.a.el)}</b> — ${esc(tp.a.ru)}; <b class="greek">${esc(tp.b.el)}</b> — ${esc(tp.b.ru)}.<br>${esc(tp.rule)}</p>`).join('')}` : ''}
    ${syn.length ? `<h3>${V('syn')}</h3>${syn.map(mini).join('')}` : ''}
  </div>`;
  }
  const wordModeBase = {
    keyed: true,
    kind: 'choice',
    options: [LVL, CAT],
    scopeOpts: [],
    goals: [{ lvl: '3', cat: 'all' }],
    units: (o) => wordPool(o).map((w) => w.id),
    unitGroup: (k) => BY_ID[k]?.cat,
    size: (o) => wordPool(o).length,
    ref: (o, full) => ({ html: wordsRef(o, full), partial: !!o && wordPool(o).length < FW_WORDS.length, count: o ? wordPool(o).length : FW_WORDS.length, total: FW_WORDS.length }),
    cheat: (o, q) => wordCheat(q),
  };

  const cellForms = (f) => (f.includes('(') ? [f.replace(/\(.*?\)/g, ''), f.replace(/[()]/g, '')] : [f]);
  const cellLabel = (t, r, c) => `${t.rows[r]} · ${t.cols[c]}`;
  const markText = (e) => (e[0].match(/\[([^\]]+)\]/) || [])[1] || '';
  function cellByKey(key) {
    const [tid, rc] = key.split(':'), [r, c] = rc.split('.').map(Number);
    const t = FW_TABLES.find((x) => x.id === tid);
    return { t, r, c, f: t.cells[r][c] };
  }
  function tablePool(o) {
    const ts = o.tbl === 'all' ? FW_TABLES.filter((t) => t.lvl <= +o.lvl) : FW_TABLES.filter((t) => t.id === o.tbl);
    const cells = [];
    for (const t of ts.length ? ts : FW_TABLES) t.cells.forEach((row, r) => row.forEach((f, c) => { if (f && t.ex[`${r}.${c}`]) cells.push({ t, r, c, f }); }));
    return cells;
  }
  function tableHtml(t, blank) {
    return `<table class="ref para"><tr><td></td>${t.cols.map((c) => `<td class="ph">${esc(c)}</td>`).join('')}</tr>${t.rows.map((rw, r) => `
    <tr><td class="ph">${esc(rw)}</td>${t.cols.map((_, c) => {
      const f = t.cells[r][c];
      if (blank && blank.r === r && blank.c === c) return `<td class="blank">?</td>`;
      return f ? `<td class="greek" ${blank ? '' : sayAttr(cellForms(f)[0])}>${esc(f)}${!blank && t.tr ? `<br><small>${esc(t.tr[r][c])}</small>` : ''}</td>` : '<td>—</td>';
    }).join('')}</tr>`).join('')}</table>`;
  }
  function tableRef(t, open) {
    const ex = Object.entries(t.ex).sort(([a], [b]) => (a < b ? -1 : 1));
    return `<details class="refsec" ${open ? 'open' : ''}><summary>${esc(t.title)}</summary>
    ${tableHtml(t)}${t.note ? `<p class="fwnote">${esc(t.note)}</p>` : ''}<div class="more">${MORE[t.id] || ''}</div>
    <div class="exlist">${ex.map(([k, e]) => { const [r, c] = k.split('.').map(Number); return `<div class="exs" ${sayAttr(plain(e[0]))}><small>${esc(cellLabel(t, r, c))}</small><br><span class="greek">${hl(e[0])}</span><br><small>${esc(e[2])}</small></div>`; }).join('')}</div></details>`;
  }
  function tableCheat(q) {
    const t = q && FW_TABLES.find((x) => x.id === String(q.key).split(':')[0]);
    if (!t) return '';
    return `<h3>${esc(t.title)}</h3>${tableHtml(t)}${t.note ? `<p class="fwnote">${esc(t.note)}</p>` : ''}<div class="more">${MORE[t.id] || ''}</div>`;
  }
  const tableModeBase = {
    keyed: true,
    kind: 'choice',
    options: [LVL, TBL],
    scopeOpts: [],
    goals: [{ lvl: '3', tbl: 'all' }],
    units: (o) => tablePool(o).map((x) => `${x.t.id}:${x.r}.${x.c}`),
    size: (o) => tablePool(o).length,
    ref: (o) => ({ html: FW_TABLES.map((t) => tableRef(t, o && (o.tbl === t.id || (o.tbl === 'all' && t.lvl === 1)))).join('') }),
    cheat: (o, q) => tableCheat(q),
  };
  const cellFb = (x, e) => `<div class="fwfb">${exHtml(e)}${x.t.note ? `<p class="fwnote">${esc(x.t.note)}</p>` : ''}</div>`;
  const whereForm = (t, v) => {
    const out = [];
    t.cells.forEach((row, rr) => row.forEach((g, cc) => { if (g && cellForms(g).some((y) => lc(y) === lc(v))) out.push(cellLabel(t, rr, cc)); }));
    return out.length ? V('isForm', { v, where: out.join('; ') }) : '';
  };

  const api = {
    V, FW_WORDS, FW_TABLES, FW_TRAPS, FW_MEM, CATS, CAT_NAME, BY_ID, SYN, DS, DISC_BY, OKW,
    ANS, MULTI, LVL, CAT, TBL, typeScope, synEls, senses, wordPool, others, ruHid, trBox, exHtml, wordFb, wordRows, wordsRef, wordCheat, wordModeBase,
    cellForms, cellLabel, markText, cellByKey, tablePool, tableHtml, tableRef, tableCheat, tableModeBase, cellFb, whereForm,
    discMap, dBase, dTr, dRu, pick, shuffle, esc, sayAttr, plain, hl, gap,
  };
  cache.set(data, api);
  return api;
}
