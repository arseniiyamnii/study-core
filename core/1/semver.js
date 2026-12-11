export const parse = (v) => String(v).replace(/^[v^~=]/, '').split('.').map((x) => +x || 0).concat([0, 0, 0]).slice(0, 3);
export const compare = (a, b) => {
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};
export const major = (v) => parse(v)[0];
export function satisfies(version, range) {
  if (!range || range === '*') return true;
  const r = String(range).trim();
  if (r.startsWith('^')) return major(version) === major(r) && compare(version, r) >= 0;
  if (r.startsWith('>=')) return compare(version, r.slice(2)) >= 0;
  return compare(version, r) === 0;
}
export function splitRef(ref) {
  const at = String(ref).lastIndexOf('@');
  return at > 0 ? { name: ref.slice(0, at), range: ref.slice(at + 1) } : { name: ref, range: '*' };
}
