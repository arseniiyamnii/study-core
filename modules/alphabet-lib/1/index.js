export const version = '1.0.0';

export function alphabet({ data, ex, util }) {
  const A = data[ex.data || 'alphabet'];
  const { pick, sayAttr } = util;
  const lower = (L) => pick(L.lo.split(' / '));
  const oneCase = (L) => (Math.random() < 0.5 ? L.up : lower(L));
  const digraphCase = (g) => {
    const d = pick(g.split(' / '));
    const r = Math.random();
    if (r < 0.6) return d;
    if (r < 0.85) return d[0].toUpperCase() + d.slice(1);
    return d.toUpperCase();
  };
  const letterTable = () => `<table class="ref">${A.letters.map((l) => `<tr ${sayAttr(l.name)}><td class="greek lg">${l.up} ${l.lo.replace(' / ', ' ')}</td><td class="greek">${l.name}<br><small>${l.ru}</small></td><td>${l.sound}${l.note ? `<br><small>${l.note}</small>` : ''}</td></tr>`).join('')}</table>`;
  const digraphTable = () => `<table class="ref">${A.digraphs.map((d) => `<tr><td class="greek lg" ${sayAttr(d.syl)}>${d.g}</td><td>${d.sound}${d.note ? `<br><small>${d.note}</small>` : ''}</td><td>${d.words.map(([w, ru]) => `<button class="chip" ${sayAttr([d.syl, w])}><span class="greek">${w}</span><small>${ru}</small></button>`).join('')}</td></tr>`).join('')}</table>`;
  return { A, LETTERS: A.letters, DIGRAPHS: A.digraphs, WORDS: A.words, oneCase, digraphCase, letterTable, digraphTable };
}
