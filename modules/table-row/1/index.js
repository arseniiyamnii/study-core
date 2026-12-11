import { vocab } from '../../vocab-lib/1/index.js';

export const version = '1.0.0';
export const strings = {
  ru: {
    show: 'Остальные клетки', hide: 'скрыты', shown: 'видны', pickBtn: '📋 Таблицы: {list}', all: 'все',
    pickHead: 'Какие таблицы учить', base: 'база', allBtn: 'все', none: 'снять', baseHead: 'База', moreHead: 'Дальше', done: 'Готово',
    row: 'строка', col: 'столбец', forms: '{n} формы', formsMany: '{n} форм', accent: 'ударение',
    accentNote: 'В клетках с пометкой «ударение» форма засчитана, но ударение пропущено или стоит не там.',
  },
};

export function create(ctx) {
  const { T, lang } = ctx;
  const { FW_TABLES, cellForms, tableRef, tableCheat, exHtml, pick, esc } = vocab(ctx);
  const lc = lang.lc;
  const lineCells = (t, kind, i) => (kind === 'r' ? t.cols.map((_, c) => ({ r: i, c })) : t.rows.map((_, r) => ({ r, c: i }))).filter((x) => t.cells[x.r][x.c]);
  const typeTables = (o) => {
    const ids = Array.isArray(o.tbls) && o.tbls.length ? o.tbls : FW_TABLES.filter((t) => t.lvl === 1).map((t) => t.id);
    return FW_TABLES.filter((t) => ids.includes(t.id));
  };
  function typeLines(o) {
    const out = [];
    for (const t of typeTables(o)) {
      t.rows.forEach((_, i) => { if (lineCells(t, 'r', i).length >= 2) out.push({ t, kind: 'r', i }); });
      t.cols.forEach((_, i) => { if (lineCells(t, 'c', i).length >= 2) out.push({ t, kind: 'c', i }); });
    }
    return out;
  }
  const lineKey = (l) => `${l.t.id}:${l.kind}${l.i}`;
  function typeTable(t, line, show, marks) {
    const cells = lineCells(t, line.kind, line.i);
    const idx = (r, c) => cells.findIndex((x) => x.r === r && x.c === c);
    const hc = (c) => (line.kind === 'c' && line.i === c ? 'ph hlh' : 'ph');
    const hr = (r) => (line.kind === 'r' && line.i === r ? 'ph hlh' : 'ph');
    return `<table class="ref para typ"><tr><td></td>${t.cols.map((c, ci) => `<td class="${hc(ci)}">${esc(c)}</td>`).join('')}</tr>${t.rows.map((rw, r) => `
    <tr><td class="${hr(r)}">${esc(rw)}</td>${t.cols.map((_, c) => {
      const f = t.cells[r][c], k = idx(r, c);
      if (!f) return '<td>—</td>';
      if (k < 0) return `<td class="greek ${show ? '' : 'dim'}">${show ? esc(f) : '·'}</td>`;
      if (!marks) return `<td class="blank">${k + 1}</td>`;
      const m = marks[k];
      return `<td class="greek ${m.ok ? 'okc' : 'badc'}">${esc(f)}${m.ok && !m.acc ? `<br><small>${T('accent')}</small>` : ''}${!m.ok ? `<br><small><s>${esc(m.given || '—')}</s></small>` : ''}</td>`;
    }).join('')}</tr>`).join('')}</table>`;
  }
  return {
    kind: 'type',
    options: [{ key: 'show', label: T('show'), values: [['hide', T('hide')], ['show', T('shown')]] }],
    scopeOpts: [],
    keyed: true,
    goals: [{ tbls: FW_TABLES.map((t) => t.id) }],
    units: (o) => typeLines(o).map(lineKey),
    size: (o) => typeLines(o).length,
    extra: (o) => {
      const ts = typeTables(o);
      return `<button class="pickbtn" id="pickTbl">${T('pickBtn', { list: ts.length === FW_TABLES.length ? T('all') : ts.map((t) => esc(t.short || t.title)).join(', ') })}</button>`;
    },
    bindExtra(box, o, apply) {
      box.querySelector('#pickTbl').onclick = () => {
        const sel = new Set(typeTables(o).map((t) => t.id));
        const m = document.createElement('div');
        m.className = 'modal';
        const group = (lvl) => FW_TABLES.filter((t) => (lvl === 1 ? t.lvl === 1 : t.lvl > 1)).map((t) => `<label class="row"><input type="checkbox" value="${t.id}" ${sel.has(t.id) ? 'checked' : ''}> ${esc(t.title)}</label>`).join('');
        m.innerHTML = `<div class="mbox"><h3>${T('pickHead')}</h3>
        <div class="mbtns"><button data-q="1">${T('base')}</button><button data-q="all">${T('allBtn')}</button><button data-q="none">${T('none')}</button></div>
        <h4>${T('baseHead')}</h4>${group(1)}<h4>${T('moreHead')}</h4>${group(2)}
        <button class="wide" data-q="ok">${T('done')}</button></div>`;
        document.body.appendChild(m);
        const boxes = [...m.querySelectorAll('input')];
        m.addEventListener('click', (e) => {
          if (e.target === m) return m.remove();
          const q = e.target.dataset?.q;
          if (!q) return;
          if (q === 'ok') {
            const ids = boxes.filter((b) => b.checked).map((b) => b.value);
            o.tbls = ids.length ? ids : FW_TABLES.filter((t) => t.lvl === 1).map((t) => t.id);
            m.remove();
            apply();
          } else boxes.forEach((b) => { b.checked = q === 'all' || (q === '1' && FW_TABLES.find((t) => t.id === b.value).lvl === 1); });
        });
      };
    },
    gen(o, key) {
      let l;
      if (key) {
        const [tid, ki] = key.split(':');
        l = { t: FW_TABLES.find((t) => t.id === tid), kind: ki[0], i: +ki.slice(1) };
      } else l = pick(typeLines(o));
      const { t, kind, i } = l;
      const cells = lineCells(t, kind, i);
      const forms = cells.map((x) => t.cells[x.r][x.c]);
      const head = kind === 'r' ? t.rows[i] : t.cols[i];
      const q = {
        key: lineKey(l),
        prompt: `<p class="hint">${esc(t.title)}</p><p class="lbl">${kind === 'r' ? T('row') : T('col')}: ${esc(head)} · ${forms.length < 5 ? T('forms', { n: forms.length }) : T('formsMany', { n: forms.length })}</p>${typeTable(t, l, o.show === 'show')}`,
        answer: forms.join(', '),
        sayAfter: forms.map((f) => cellForms(f)[0]).join(', '),
        marks: null,
        grade(s) {
          const given = s.split(/[\s,;.]+/).filter(Boolean);
          q.marks = forms.map((f, k) => {
            const g = given[k] || '';
            const vars = cellForms(f);
            const ok = vars.some((v) => lang.typeNorm(v) === lang.typeNorm(g));
            const acc = vars.some((v) => lc(v) === lc(g));
            return { ok, acc, given: g };
          });
          return q.marks.every((m) => m.ok);
        },
        html: () => {
          const ex = cells.map((x) => t.ex[`${x.r}.${x.c}`]).filter(Boolean).slice(0, 3);
          return `<div class="fwfb">${typeTable(t, l, true, q.marks || forms.map(() => ({ ok: false, given: '' })))}${q.marks && q.marks.some((m) => m.ok && !m.acc) ? `<p class="fwnote">${T('accentNote')}</p>` : ''}${ex.map((e) => exHtml(e)).join('')}${t.note ? `<p class="fwnote">${esc(t.note)}</p>` : ''}</div>`;
        },
      };
      return q;
    },
    ref: () => ({ html: FW_TABLES.map((t) => tableRef(t, false)).join('') }),
    cheat: (o, q) => tableCheat(q),
  };
}
