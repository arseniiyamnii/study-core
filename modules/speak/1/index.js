export const version = '1.0.0';
export const strings = { ru: { cheat: '<p>Нажми 🎤 и скажи ответ. Распознаёт сервис Google — нужен интернет. Если не понял — можно повторить, ошибкой это не считается.</p>' } };

export function create({ ex, rt, util, lang, T }) {
  const base = () => rt.mode(ex.base);
  const fromBase = (o, key) => { const b = base(); return b.gen({ ...rt.optsFor(b), ...(ex.fix || {}), ...o }, key); };
  const alts = {
    key: (q) => [q.say, String(q.key)],
    digits: (q) => [q.say, util.digits(q.key)],
    date: (q) => { const [d, m] = q.key.split('.').map(Number); return [q.say, `${d} ${lang.MONTHS_GEN[m - 1]}`]; },
  };
  const of = ex.optionsFrom;
  return {
    kind: 'speak', needs: 'recognize', fuzzy: ex.fuzzy || undefined, keyed: ex.keyed || undefined,
    options: of ? () => (base().options || []).filter((op) => of.keys.includes(op.key)).map((op) => (of.values?.[op.key] ? { ...op, values: op.values.filter(([v]) => of.values[op.key].includes(v)) } : op)) : [],
    sayExOpt: ex.sayExOpt || undefined,
    cheat: () => T('cheat'),
    gen(o, key) {
      const q = fromBase(o, key);
      if (ex.alts === 'accept') return { ...q, alts: q.accept || [], say: q.sayAfter?.[0], display: null };
      return { ...q, alts: (alts[ex.alts] || alts.key)(q) };
    },
  };
}
