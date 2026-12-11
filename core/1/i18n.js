import { fill } from './util.js';
import ru from './i18n/ru.js';

const DICTS = { ru: { ...ru } };
let lang = 'ru';
let over = {};

export function setStrings(s = {}, uiLang) {
  over = s || {};
  if (uiLang) lang = uiLang;
}
export function register(prefix, dicts = {}) {
  for (const [l, d] of Object.entries(dicts)) {
    const dst = (DICTS[l] ||= {});
    for (const [k, v] of Object.entries(d)) if (!(`${prefix}.${k}` in dst)) dst[`${prefix}.${k}`] = v;
  }
}
export const uiLang = () => lang;
export const t = (key, vars) => fill(over[key] ?? DICTS[lang]?.[key] ?? DICTS.ru[key] ?? key, vars);
export const scoped = (prefix, dicts) => { register(prefix, dicts); return (k, vars) => t(`${prefix}.${k}`, vars); };
const PLURAL = {
  ru: (n, f) => f[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2],
  en: (n, f) => f[n === 1 ? 0 : 1] ?? f[1],
};
export const plural = (n, a, b, c) => (PLURAL[lang] || PLURAL.ru)(n, [a, b, c]);
