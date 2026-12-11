import { course, rt } from './ctx.js';
import { t as tt, plural as tPlural } from './i18n.js';
import { version as CORE_VERSION } from './version.js';
import { logAnswer, touch as touchActivity, activity, dayTotals, pastDays, actDay, seedFromAnki } from './activity.js';
seedFromAnki();
import { noteAnswer, groups as confuseGroups, backlog as confuseBacklog, confuseModes, CLEAR_RUN } from './confuse.js';
import { cheerRules, ding, paceDing, celebrateCard, pickCelebrate, bigFanfare, fanfare, soft, msgStats, allLists, readMs, seenInfo, rarityOf, RARITY, msgKey, rememberSeen, seenTexts, packReady, topicOn, pack as cheerPack } from './cheer/cheer.js';
import { canNotify, canRecognize, recognize, onListen, stopRecognize, canWidget, widgetUpdate, isApp, canPortrait, setPortrait, appVersion, checkUpdate, canSelfInstall, installUpdate } from './native.js';
import { LIB_DEFAULT, libUrls, libInfo, touchLibs, refreshLibs } from './cheer/lib.js';
import { reschedule, notifyPrefs, notifyPermission, testNotify, notifyPack, hookTaps } from './notify/notify.js';

const $ = (s, el = document) => el.querySelector(s);
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const shuffle = arr => arr.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const digits = s => s.replace(/\D/g, '');
const fmtInt = n => n.toLocaleString('ru-RU').replace(/ /g, ' ');
const pad2 = n => String(n).padStart(2, '0');
const lower = L => pick(L.lo.split(' / '));
const sayAttr = x => `data-say="${esc(JSON.stringify(x))}"`;
const LANG = course.lang;
const BUILTIN_DECK = course.deck?.name || '';

function load(key, def) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? def; } catch { return def; }
}
function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

const settings = Object.assign({ rate: 0.9, voice: '', autoplay: true, sayEx: true, tapNext: true, swipe: false, autoNext: true, autoNextDelay: 0, seqPause: 0.6, waitSpeech: true, varyRepeat: false, cheer: true, cheerSound: true, ding: true, toastMul: 1, toastFreq: 1, cheerEvery: 5, cheerGap: 60, ringShrink: 5, ringGrow: 3, portrait: false }, load('gt.settings', {}));
if (settings.portrait) setPortrait(true);
const stats = load('gt.stats', {});
const items = load('gt.items', {});
const modeOpts = load('gt.opts', {});
const modeSettings = load('gt.modeSettings', {});
let activeMode = null;
const cfg = () => ({ ...settings, ...(activeMode ? modeSettings[activeMode] || {} : {}) });
const voiced = (q, v) => (q?.exVoice && !cfg().sayEx && Array.isArray(v) ? v[0] : v);

let voices = [];
function refreshVoices() {
  voices = (window.speechSynthesis?.getVoices() || []).filter(v => LANG.voice.test(v.lang));
}
if ('speechSynthesis' in window) {
  refreshVoices();
  speechSynthesis.onvoiceschanged = () => { refreshVoices(); const r = route(); if (r.name === 'settings') renderSettings(r.id); };
}

let speakToken = 0;
let finishSpeech = () => {};
let speechDone = Promise.resolve();

function speakOne(text, mul, onend) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LANG.speech;
  const v = voices.find(v => v.voiceURI === settings.voice) || voices[0];
  if (v) u.voice = v;
  u.rate = Math.max(0.3, cfg().rate * mul);
  let started = false;
  u.onstart = () => { started = true; };
  u.onend = e => onend(started, e);
  u.onerror = e => { lastSpeechError = e.error || 'error'; onend(started, e); };
  if (speechSynthesis.paused) speechSynthesis.resume();
  speechSynthesis.speak(u);
}

let lastSpeechError = '';
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && window.speechSynthesis) { speechSynthesis.cancel(); speechSynthesis.resume(); }
});
window.addEventListener('pageshow', () => { if (window.speechSynthesis) { speechSynthesis.cancel(); speechSynthesis.resume(); } });

function stopSpeech() {
  speakToken++;
  finishSpeech();
  if (window.speechSynthesis) speechSynthesis.cancel();
}

function speak(text, mul = 1) {
  if (!('speechSynthesis' in window) || !text) return Promise.resolve();
  const busy = speechSynthesis.speaking || speechSynthesis.pending;
  stopSpeech();
  const token = speakToken;
  const parts = Array.isArray(text) ? text : [text];
  let resolve;
  speechDone = new Promise(r => { resolve = r; });
  const watchdog = setTimeout(() => resolve(), 15000);
  finishSpeech = () => { clearTimeout(watchdog); resolve(); };
  const end = finishSpeech;
  const step = (i, retry = 0) => {
    if (token !== speakToken) return end();
    if (i >= parts.length) return end();
    let fired = false;
    speakOne(parts[i], mul, started => {
      if (fired) return;
      fired = true;
      if (token !== speakToken) return end();
      if (!started && retry < 2) return setTimeout(() => step(i, retry + 1), 150);
      if (i + 1 < parts.length) setTimeout(() => step(i + 1), cfg().seqPause * 1000);
      else end();
    });
  };
  if (busy) setTimeout(() => step(0), 150);
  else step(0);
  return speechDone;
}

function typedMatch(v, variants, norm = LANG.norm, exactNorm = LANG.exact) {
  const nv = norm(v);
  const ok = variants.some(x => norm(x) === nv);
  const exact = variants.some(x => exactNorm(x) === exactNorm(v));
  return { ok, acc: ok && exact };
}
const wrongLayout = v => !!LANG.wrongLayout?.(v);
const greekInput = ph => `<form class="inp typf"><input id="inp" lang="el" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${tt('greekInput.pustoNeZnayu', { ph })}"><button>${tt('greekInput.proverit')}</button></form><p class="err" id="kbd" hidden>${tt('greekInput.switchLayout')}</p>`;
function bindGreekInput(onAnswer) {
  const f = $('#answer form'), inp = $('#inp');
  f.addEventListener('submit', e => {
    e.preventDefault();
    const v = inp.value.trim();
    if (v && wrongLayout(v)) { $('#kbd').hidden = false; return; }
    if (!v) grade(false, null);
    else onAnswer(v);
  });
  inp.focus();
}
const MODES = course.modes.filter(m => m.needs !== 'recognize' || canRecognize() || window.__forceSpeak);
rt.mode = id => MODES.find(m => m.id === id) || course.modes.find(m => m.id === id);
rt.optsFor = m => optsFor(m);
for (const m of MODES) if (typeof m.options === 'function') m.options = m.options();
window.__MODES = MODES;

const sayNorm = s => (LANG.sayNorm ? LANG.sayNorm(s) : String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim());
function editDist(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}
function spokenMatch(heard, alts, fuzzy) {
  const want = alts.flat().filter(Boolean).map(sayNorm);
  for (const h of heard.map(sayNorm)) {
    if (want.includes(h)) return true;
    if (want.some(w => /^\d+$/.test(w.replace(/ /g, '')) && w.replace(/ /g, '') === h.replace(/ /g, ''))) return true;
    if (fuzzy && want.some(w => w.length >= 5 && editDist(h, w) <= Math.floor(w.length / 6))) return true;
    if (fuzzy && want.some(w => h.split(' ').includes(w))) return true;
  }
  return false;
}
for (const m of MODES) if (!m.goals) m.goals = [{}];

for (const [sid, sc] of Object.entries(items)) {
  const m = MODES.find(x => x.legacyKey && sid.startsWith(`${x.id}|`));
  if (!m) continue;
  let moved = false;
  for (const [k, v] of Object.entries(sc)) {
    const parts = m.legacyKey(sid, k);
    if (!parts) continue;
    for (const u of parts) sc[u] = Math.max(sc[u] || 0, v);
    delete sc[k];
    moved = true;
  }
  if (moved) save('gt.items', items);
}
const ONLY = { key: 'only', label: tt('only.ochered'), values: [['all', tt('only.vseKartochki')], ['new', tt('only.tolkoNevyuchennye')]] };
for (const m of MODES) {
  if (!examable(m)) continue;
  m.options = [...(m.options || []), ONLY];
  m.scopeOpts ||= [];
}

const WEIGHTS = Object.fromEntries(MODES.filter(m => m.weight).map(m => [m.id, m.weight]));

for (const m of MODES) {
  if (!m.scopeOpts || m.scopeOpts.length) continue;
  for (const k of Object.keys(items)) {
    if (!k.startsWith(`${m.id}|`)) continue;
    const dst = (items[m.id] ||= {});
    for (const [key, v] of Object.entries(items[k])) dst[key] = Math.max(dst[key] || 0, v);
    delete items[k];
  }
}
save('gt.items', items);

const days = load('gt.days', {});
const cheerState = Object.assign({ run: 0, since: 0, next: 0 }, load('gt.cheer', {}));
const MIN_GOAL = 10;
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const TIERS = [
  { key: 'fire', frac: 0.75, name: tt('tiers.ogon'), cls: '' },
  { key: 'blue', frac: 0.99, name: tt('tiers.siniyOgon'), cls: 'blue' },
  { key: 'black', frac: 1, name: tt('tiers.chernyyOgon'), cls: 'black' },
];
const tier = key => TIERS.find(t => t.key === key) || TIERS[0];
const fireIcon = key => `<span class="fire ${tier(key).cls}">🔥</span>`;
function dayGoal(d = new Date(), key = 'fire') {
  const x = new Date(d);
  let sum = 0;
  for (let i = 0; i < 7; i++) { x.setDate(x.getDate() - 1); sum += days[dayKey(x)] || 0; }
  return Math.max(MIN_GOAL, Math.ceil((tier(key).frac * sum) / 7));
}
function bumpDay() {
  const k = dayKey();
  const goals = TIERS.map(t => [t.key, dayGoal(new Date(), t.key)]);
  days[k] = (days[k] || 0) + 1;
  save('gt.days', days);
  const hit = goals.filter(([, g]) => days[k] === g).map(([t]) => t);
  if (hit.length) setTimeout(progressChanged, 0);
  else { clearTimeout(bumpDay.t); bumpDay.t = setTimeout(pushWidget, 3000); }
  return hit.length ? hit[hit.length - 1] : false;
}
const FREEZE_MAX = 3;
const FREEZE_FROM = '2026-12-11';
const walkCache = {};
function streakWalk(key = 'fire') {
  const today = dayKey();
  const ks = Object.keys(days).sort();
  const sig = `${today}|${days[today] || 0}|${ks.length}|${ks[0]}`;
  if (walkCache[key]?.sig === sig) return walkCache[key];
  const marks = {};
  let n = 0, bank = 0;
  if (ks.length) {
    for (const d = new Date(`${ks[0]}T12:00`); dayKey(d) <= today; d.setDate(d.getDate() + 1)) {
      const k = dayKey(d);
      if ((days[k] || 0) >= dayGoal(d, key)) { n++; bank = Math.min(FREEZE_MAX, bank + 1); marks[k] = 'hit'; }
      else if (k === today) break;
      else if (k >= FREEZE_FROM && n > 0 && bank > 0) { bank--; marks[k] = 'freeze'; }
      else { n = 0; bank = 0; }
    }
  }
  return (walkCache[key] = { sig, n, bank, marks });
}
const streak = (key = 'fire') => streakWalk(key).n;
const freezes = (key = 'fire') => streakWalk(key).bank;
let calMonth = null;
function calendarHtml() {
  const today = dayKey();
  const first = Object.keys(days).sort()[0] || today;
  const walks = TIERS.map(t => [t, streakWalk(t.key).marks]);
  const cur = calMonth || today.slice(0, 7);
  const [y, m] = cur.split('-').map(Number);
  const start = new Date(y, m - 1, 1, 12);
  const cells = [];
  for (let i = 0; i < (start.getDay() + 6) % 7; i++) cells.push('<i></i>');
  for (const d = new Date(start); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) {
    const k = dayKey(d);
    const hit = walks.filter(([, mk]) => mk[k] === 'hit').map(([t]) => t).pop();
    const frozen = walks.filter(([t, mk]) => mk[k] === 'freeze' && (!hit || TIERS.indexOf(t) > TIERS.indexOf(hit))).map(([t]) => t);
    const mark = hit ? fireIcon(hit.key) : frozen.length ? '<span class="frz">❄️</span>' : '';
    const badge = hit && frozen.length ? '<sup class="frz">❄</sup>' : '';
    const tip = [hit ? hit.name : '', ...frozen.map(t => tt('calendar.frozenTier', { name: t.name }))].filter(Boolean).join(', ');
    cells.push(`<span class="cday${k === today ? ' now' : ''}${k > today ? ' future' : ''}" title="${esc(tip)}"><small>${d.getDate()}</small>${mark}${badge}</span>`);
  }
  const prev = new Date(y, m - 2, 1, 12), next = new Date(y, m, 1, 12);
  const pk = dayKey(prev).slice(0, 7), nk = dayKey(next).slice(0, 7);
  const monthName = `${start.toLocaleDateString(tt('calendar.locale'), { month: 'long' })} ${y}`;
  const wd = tt('calendar.weekdays').split(',');
  return `<div class="cal" id="cal">
    <div class="calhead"><button data-cal="${pk}" ${pk < first.slice(0, 7) ? 'disabled' : ''}>‹</button><b>${esc(monthName)}</b><button data-cal="${nk}" ${nk > today.slice(0, 7) ? 'disabled' : ''}>›</button></div>
    <div class="calgrid">${wd.map(w => `<i class="wd">${esc(w)}</i>`).join('')}${cells.join('')}</div>
    <p class="hint">${tt('calendar.legend', { fire: fireIcon('fire'), blue: fireIcon('blue'), black: fireIcon('black') })}</p>
    <p class="hint">${tt('calendar.rules', { max: FREEZE_MAX })}</p>
  </div>`;
}
function bindCalendar(root) {
  root.querySelector('#cal')?.addEventListener('click', e => {
    const b = e.target.closest('[data-cal]');
    if (!b || b.disabled) return;
    calMonth = b.dataset.cal;
    const box = root.querySelector('#cal');
    box.outerHTML = calendarHtml();
    bindCalendar(root);
  });
}
function ankiDone() {
  const today = dayKey();
  return ankiAccounts().filter(a => a.studiedAt && Date.now() - a.studiedAt < 7 * 864e5)
    .every(a => a.countsAt && dayKey(new Date(a.countsAt)) === today && a.counts && a.counts.new + a.counts.learn + a.counts.review === 0);
}
function publishStatus() {
  try {
    const all = JSON.parse(localStorage.getItem('study.status') || '{}');
    const anki = ankiAccounts().filter(a => a.counts).reduce((n, a) => n + a.counts.new + a.counts.learn + a.counts.review, 0);
    all[new URL('./', location.href).href] = { name: course.name, done: days[dayKey()] || 0, goal: dayGoal(), streak: streak(), anki: ankiAccounts().some(a => a.counts) ? anki : null, at: Date.now() };
    localStorage.setItem('study.status', JSON.stringify(all));
  } catch {}
}
function pushWidget() {
  publishStatus();
  if (!canWidget()) return;
  const k = dayKey(), done = days[k] || 0;
  const next = new Date(); next.setDate(next.getDate() + 1);
  widgetUpdate({
    day: k,
    pwa: (() => { const t = TIERS.find(t => done < dayGoal(new Date(), t.key)) || TIERS[TIERS.length - 1]; return { done, goal: dayGoal(new Date(), t.key), tier: t.key, base: dayGoal(), goalNext: dayGoal(next) }; })(),
    anki: ankiAccounts().map(a => ({ id: a.id, name: a.name, kind: a.kind, decks: a.decks || [], counts: a.counts || null, countsAt: a.countsAt || 0 })),
  });
}
function progressChanged() {
  pushWidget();
  if (!canNotify()) return;
  hookTaps();
  reschedule({ done: (days[dayKey()] || 0) >= dayGoal() && ankiDone() });
}
addEventListener('gt:progress', () => progressChanged());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') progressChanged(); });
const plural = (n, a, b, c) => tPlural(n, a, b, c);

function modeDone(m) {
  const parts = m.goals.map(g => {
    const o = { ...optsFor(m), ...g };
    const total = m.size ? m.size(o) : 0;
    return total ? Math.min(1, learnedCount(m, o) / total) : null;
  }).filter(v => v !== null);
  return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null;
}

const progHist = load('gt.progHist', {});
function forecastText(total) {
  const today = dayKey();
  progHist[today] = Math.max(progHist[today] || 0, total);
  for (const k of Object.keys(progHist)) if ((Date.now() - new Date(k)) / 864e5 > 40) delete progHist[k];
  save('gt.progHist', progHist);
  if (total >= 0.999) return tt('forecastText.vseProydeno');
  const past = Object.keys(progHist).filter(k => k < today).sort();
  const d = new Date(); d.setDate(d.getDate() - 7);
  const base = past.find(k => k >= dayKey(d)) || past[past.length - 1];
  if (!base) return tt('forecastText.prognozPoyavitsyaZavtraNuzhna');
  const days = Math.max(1, Math.round((new Date(today) - new Date(base)) / 864e5));
  const rate = (total - progHist[base]) / days;
  if (rate <= 0.00001) return tt('forecastText.zaPoslednieDniProgress');
  const left = Math.ceil((1 - total) / rate);
  const end = new Date(); end.setDate(end.getDate() + left);
  const span = left < 60 ? `${left} ${plural(left, tt('forecastText.den'), tt('forecastText.dnya'), tt('forecastText.dney'))}` : left < 730 ? `${tt('forecastText.mes', { v: Math.round(left / 30) })}` : `${tt('forecastText.g', { v: (left / 365).toFixed(1) })}`;
  return `${tt('forecastText.priTempeVDen', { v: days === 1 ? tt('forecastText.zaPosledniyDen') : `${tt('forecastText.zaPoslednie', { days, v: plural(days, tt('forecastText.den'), tt('forecastText.dnya'), tt('forecastText.dney')) })}`, v2: (rate * 100).toFixed(1), span, v3: end.toLocaleDateString('ru-RU') })}`;
}

function overallPct() {
  let sum = 0, wsum = 0;
  for (const m of MODES) {
    const w = WEIGHTS[m.id] || 0, v = w ? modeDone(m) : null;
    if (v === null) continue;
    sum += w * v;
    wsum += w;
  }
  const total = wsum ? sum / wsum : 0;
  return `${tt('overallPct.proydeno', { v: total > 0 && total < 0.01 ? '<1' : Math.floor(total * 100), v2: TIERS.map(t => `${fireIcon(t.key)} ${streak(t.key)}`).join(' ') })}`;
}

function overallHtml() {
  let sum = 0, wsum = 0;
  for (const m of MODES) {
    const w = WEIGHTS[m.id] || 0, v = w ? modeDone(m) : null;
    if (v === null) continue;
    sum += w * v;
    wsum += w;
  }
  const total = wsum ? sum / wsum : 0;
  const forecast = forecastText(total);
  const st = streak(), today = days[dayKey()] || 0;
  const fires = TIERS.map(t => { const n = streak(t.key), g = dayGoal(new Date(), t.key); const fz = freezes(t.key); return `<span class="tier" title="${tt('overallHtml.otSrednego', { name: t.name, v: Math.round(t.frac * 100) })} · ${tt('freeze.title', { n: fz, max: FREEZE_MAX })}">${fireIcon(t.key)} <b>${n}</b> <small>${today >= g ? '✓' : `${today}/${g}`}</small> <small class="frz">${'❄'.repeat(fz) || '·'}</small></span>`; }).join('');
  const pctS = `${total > 0 && total < 0.01 ? '<1' : Math.floor(total * 100)}%`;
  return `<a class="overall" href="#/stats">
    <div class="ovtop"><b>${tt('overallHtml.yazykProydenNa', { pctS })}</b><span>${tt('overallHtml.podryad', { st, v: plural(st, tt('forecastText.den'), tt('forecastText.dnya'), tt('forecastText.dney')) })}</span></div>
    <div class="tiers">${fires}</div>
    <div class="bar"><i style="width:${(total * 100).toFixed(1)}%"></i></div>
    <div class="ovday">${tt('overallHtml.segodnyaIzPravilnyh', { today, dayGoal: dayGoal(), v: today >= dayGoal() ? tt('overallHtml.strikProdlen') : '' })}</div>
    <div class="ovday">${forecast}</div>
    <div class="ovmore">${tt('overallHtml.vsyaStatistika')}</div>
  </a>`;
}


function optsFor(mode) {
  const o = { ...(modeOpts[mode.id] || {}) };
  for (const op of mode.options || []) {
    if (op.multi) {
      const valid = new Set(op.values.map(v => v[0]).filter(v => v !== 'all'));
      if (valid.has(o[op.key])) { o[`${op.key}Sel`] = [o[op.key]]; o[op.key] = 'sel'; }
      o[`${op.key}Sel`] = (Array.isArray(o[`${op.key}Sel`]) ? o[`${op.key}Sel`] : []).filter(v => valid.has(v));
      if (o[op.key] !== 'sel' || !o[`${op.key}Sel`].length) o[op.key] = 'all';
    } else if (!op.values.some(v => v[0] === o[op.key])) o[op.key] = op.values[0][0];
  }
  for (const [k, v] of Object.entries(mode.defaults || {})) if (o[k] === undefined) o[k] = v;
  return o;
}

const scopeId = (mode, o) => [mode.id, ...(mode.options || []).filter(op => !mode.scopeOpts || mode.scopeOpts.includes(op.key)).map(op => o[op.key]), mode.scopeExtra ? mode.scopeExtra(o) : ''].filter(Boolean).join('|');

function learnedCount(mode, o) {
  const sc = items[scopeId(mode, o)] || {};
  const need = mode.need || 2;
  if (mode.units) return mode.units(o).filter(k => (sc[k] || 0) >= need).length;
  return Object.values(sc).filter(v => v >= need).length;
}

function progressText(mode, o) {
  const n = learnedCount(mode, o);
  const total = mode.size ? mode.size(o) : null;
  return total ? `${tt('progressText.vyuchenoIz', { n, total })}` : `${tt('progressText.vyucheno', { n })}`;
}

function recordItem(mode, o, q, ok, given, cheated) {
  if (q.key === undefined) return;
  const sc = (items[scopeId(mode, o)] ||= {});
  if (mode.record) mode.record(sc, q, given, ok, cheated);
  else sc[q.key] = ok ? (sc[q.key] || 0) + 1 : 0;
  save('gt.items', items);
}

function route() {
  const h = location.hash.replace(/^#\/?/, '').split('/');
  if ((h[0] === 'mode' || h[0] === 'ref') && MODES.some(m => m.id === h[1])) return { name: h[0], id: h[1] };
  if (h[0] === 'settings') return { name: 'settings', id: MODES.some(m => m.id === h[1]) ? h[1] : null };
  if (h[0] === 'hall') return { name: 'hall' };
  if (h[0] === 'cards') return { name: 'cards' };
  if (h[0] === 'stats') return { name: 'stats' };
  if (h[0] === 'anki') return { name: 'anki', parts: h.slice(1) };
  return { name: 'home' };
}

const view = $('#view');
const title = $('#title');
const backBtn = $('#back');

function render() {
  const r = route();
  stopSpeech();
  backBtn.hidden = r.name === 'home';
  activeMode = r.id || null;
  $('#ver').textContent = r.name === 'home' ? `${tt('render.vYadro', { version: course.version, CORE_VERSION })}` : `v${course.version}`;
  $('#settingsBtn').href = r.id ? `#/settings/${r.id}` : '#/settings';
  $('#settingsBtn').hidden = r.name === 'settings';
  title.classList.toggle('switch', r.name === 'home');
  document.onkeydown = null;
  if (r.name === 'mode') renderMode(MODES.find(m => m.id === r.id));
  else if (r.name === 'anki') renderAnkiRoute(r.parts);
  else if (r.name === 'ref') renderRef(MODES.find(m => m.id === r.id));
  else if (r.name === 'settings') renderSettings(r.id);
  else if (r.name === 'hall') renderHall();
  else if (r.name === 'cards') renderCards();
  else if (r.name === 'stats') renderStats();
  else renderHome();
  window.scrollTo(0, 0);
}

function pct(id) {
  const s = stats[id];
  if (!s || !s.total) return '';
  return ` · ${Math.round((100 * s.ok) / s.total)}%`;
}

function ankiAccounts() {
  try { return JSON.parse(localStorage.getItem('gt.anki.accounts')) || []; } catch { return []; }
}
function ensureBuiltin() {
  if (localStorage.getItem('gt.anki.builtinOff') || ankiAccounts().length) return;
  localStorage.setItem('gt.anki.accounts', JSON.stringify([{ id: 'builtin', kind: 'local', builtin: true, name: BUILTIN_DECK, created: Date.now() }]));
}
const u8b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64u8 = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
async function builtinSnapshot() {
  const acc = ankiAccounts().find(a => a.id === 'builtin');
  if (!acc) return null;
  await window.__beforeNativeReload?.();
  const st = await import('./anki/store.js');
  const bytes = await st.getCol('builtin');
  return bytes ? { name: acc.name, savedAt: acc.savedAt || 0, col: u8b64(new Uint8Array(bytes)) } : null;
}
async function builtinRestore(inc) {
  if (!inc?.col) return '';
  const st = await import('./anki/store.js');
  const cur = st.account('builtin');
  const has = cur && (await st.getCol('builtin'));
  if (has && (cur.savedAt || 0) >= (inc.savedAt || 0)) return tt('builtinRestore.vstroennayaKolodaZdesNovee');
  await st.putCol('builtin', b64u8(inc.col));
  const media = await st.listMedia('builtin');
  const list = st.accounts().filter(a => a.id !== 'builtin');
  st.saveAccounts([{ ...(cur || { id: 'builtin', kind: 'local', builtin: true, name: inc.name || BUILTIN_DECK, created: Date.now() }), savedAt: inc.savedAt || Date.now(), counts: null, mediaMissing: !media.length, moved: `${tt('builtinRestore.izEksportaNastroek', { v: new Date().toLocaleDateString('ru-RU') })}` }, ...list]);
  localStorage.removeItem('gt.anki.builtinOff');
  return tt('builtinRestore.vstroennayaKolodaZagruzhenaS');
}

const ankiCnt = a => a.counts ? `<i><span class="new">${a.counts.new}</span> · <span class="lrn">${a.counts.learn}</span> · <span class="rev">${a.counts.review}</span></i>` : '<i>&nbsp;</i>';
const ankiKind = a => (a.kind === 'ankidroid' ? 'AnkiDroid' : a.builtin ? tt('ankiKind.vstroennayaKoloda') : a.kind === 'local' ? tt('ankiKind.izFayla') : a.user || '');
function homeAnkiHtml() {
  const accs = ankiAccounts();
  return `<section id="homeAnki"><h2>Anki <a class="h2add" href="#/anki/new" aria-label="${tt('homeAnkiHtml.podklyuchitKolodu')}">＋</a></h2><div class="tiles">
    ${accs.map(a => `<a class="tile" href="#/anki/${a.id}"><b>🗂 ${esc(a.name)}</b><span>${esc(ankiKind(a))}</span>${ankiCnt(a)}</a>`).join('')}
    ${accs.length ? '' : `<a class="tile add" href="#/anki/new"><b>${tt('homeAnkiHtml.podklyuchit')}</b><span>${tt('homeAnkiHtml.vstroennayaKolodaIliKoloda', { BUILTIN_DECK })}</span><i>&nbsp;</i></a>`}
  </div></section>`;
}

let ankiMod = null;
async function renderAnkiRoute(parts) {
  const here = location.hash;
  view.innerHTML = `<p class="hint center">${tt('ankiRoute.zagruzka')}</p>`;
  try {
    ankiMod ||= await import('./anki/ui.js');
  } catch (e) {
    view.innerHTML = `<p class="warn">${tt('ankiRoute.neUdalosZagruzitModul', { v: esc(e.message) })}</p>`;
    return;
  }
  if (location.hash !== here) return;
  ankiMod.render(parts, {
    view,
    title: t => { title.textContent = t; },
    settings: href => { const b = $('#settingsBtn'); b.hidden = !href; if (href) b.href = href; },
  });
}

const hubUrl = () => `${localStorage.getItem('study.hub') || new URL('../study-app/', location.href).href}?home`;
title.addEventListener('click', () => { if (title.classList.contains('switch')) { publishStatus(); location.href = hubUrl(); } });

const FEEDBACK = course.feedback;
const HELP = course.help ? course.rel(course.help) : '';
function feedbackUrl(kind, appVer) {
  const body = `${tt('feedbackUrl.nNNkursV', { id: course.id, version: course.version, CORE_VERSION, v: appVer ? ` ${tt('feedbackUrl.prilozhenie', { appVer })}` : '', userAgent: navigator.userAgent })}`;
  return `${FEEDBACK}?labels=${kind === 'bug' ? 'bug' : 'enhancement'}&title=${encodeURIComponent(kind === 'bug' ? tt('feedbackUrl.oshibka') : tt('feedbackUrl.ideya'))}&body=${encodeURIComponent(body)}`;
}
function appSectionHtml() {
  return `<h2>${tt('appSectionHtml.prilozhenie')}</h2>
      ${canPortrait() ? `<label class="row"><input type="checkbox" id="portrait" ${settings.portrait ? 'checked' : ''}> ${tt('appSectionHtml.tolkoVertikalnyyEkran')}</label>
      <p class="hint">${tt('appSectionHtml.ekranNePovorachivaetsyaDazhe')}</p>` : ''}
      ${isApp() ? `<p class="hint" id="appVer">${tt('appSectionHtml.versiyaPrilozheniya')}</p>
      <button class="wide ghost2" id="updCheck">${tt('appSectionHtml.proveritObnovleniePrilozheniya')}</button>
      <p class="hint" id="updMsg">${tt('appSectionHtml.prilozhenieSamoProveryaetGithub')}</p>` : ''}
      <a class="wide btnlink2" href="${HELP}">${tt('appSectionHtml.kakVseUstroenoSpravka')}</a>
      <button class="wide ghost2" id="tourAgain">${tt('appSectionHtml.pokazatZnakomstvoZanovo')}</button>
      <h2>${tt('appSectionHtml.obratnayaSvyaz')}</h2>
      <a class="wide btnlink2" id="fbBug" href="${feedbackUrl('bug')}" target="_blank" rel="noopener">${tt('appSectionHtml.soobschitObOshibke')}</a>
      <a class="wide btnlink2" id="fbIdea" href="${feedbackUrl('idea')}" target="_blank" rel="noopener">${tt('appSectionHtml.predlozhitIdeyu')}</a>
      <p class="hint">${tt('appSectionHtml.otkroetsyaStranitsaGithubS')}</p>`;
}
function bindAppSection($) {
  $('#portrait')?.addEventListener('change', e => { settings.portrait = e.target.checked; save('gt.settings', settings); setPortrait(e.target.checked); });
  $('#tourAgain').onclick = () => { localStorage.removeItem('gt.tour'); location.hash = '#/'; setTimeout(() => showTour(true), 50); };
  appVersion().then(v => {
    if (!v) return;
    const el = $('#appVer'); if (el) el.textContent = `${tt('bindAppSection.versiyaPrilozheniya', { v })}`;
    for (const [id, k] of [['#fbBug', 'bug'], ['#fbIdea', 'idea']]) { const a = $(id); if (a) a.href = feedbackUrl(k, v); }
  });
  $('#updCheck')?.addEventListener('click', async () => {
    const m = $('#updMsg');
    m.textContent = tt('bindAppSection.proveryayu');
    try {
      const u = await checkUpdate(true);
      if (!u) { m.textContent = tt('bindAppSection.ustanovlenaPoslednyayaVersiya'); return; }
      m.innerHTML = '';
      m.append(updateBox(u));
    } catch (e) { m.textContent = tt('bindAppSection.neUdalosProverit') + e.message; }
  });
}
function updateBox(u) {
  const box = document.createElement('div');
  box.className = 'card upd';
  box.innerHTML = `<b>${tt('updateBox.dostupnaNovayaVersiyaPrilozheniy', { v: esc(u.tag.replace(/^v/, '')) })}</b> <small class="hint">${tt('updateBox.seychas', { v: esc(u.cur) })}</small>
    ${u.notes ? `<p class="hint">${esc(u.notes).replace(/\n/g, '<br>')}</p>` : ''}
    ${canSelfInstall() ? `<button class="wide" data-upd>${tt('updateBox.skachatIUstanovit')}</button>` : `<a class="wide btnlink" href="${esc(u.page)}" target="_blank" rel="noopener">${tt('updateBox.otkrytStranitsuZagruzki')}</a>`}
    <p class="hint" data-updmsg></p>`;
  const btn = box.querySelector('[data-upd]'), msg = box.querySelector('[data-updmsg]');
  if (btn) btn.onclick = async () => {
    btn.disabled = true;
    msg.textContent = tt('updateBox.skachivayu');
    try {
      const r = await installUpdate(u.url, p => { msg.textContent = p >= 0 ? `${tt('updateBox.skachivayu2', { p })}` : tt('updateBox.skachivayu'); });
      if (r?.needPermission) { msg.textContent = tt('updateBox.razreshiUchebeUstanavlivatPriloz'); btn.disabled = false; return; }
      msg.textContent = tt('updateBox.skachanoPodtverdiUstanovkuV');
    } catch (e) { msg.textContent = tt('feedbackUrl.oshibka') + e.message; }
    btn.disabled = false;
  };
  return box;
}
function updateBanner() {
  if (!isApp()) return;
  checkUpdate().then(u => {
    const el = view.querySelector('#updBanner');
    if (!u || !el || route().name !== 'home') return;
    el.replaceChildren(updateBox(u));
  }).catch(() => {});
}

const TOUR = [
  ['👋', 'Καλώς ήρθες!', tt('tour.intro')],
  ['🧩', tt('tour.uprazhneniya'), tt('tour.tiles')],
  ['🔁', tt('tour.krugIVyucheno'), tt('tour.slovaKrutyatsyaNebolshimKrugom')],
  ['🔥', tt('tour.strik'), tt('tour.kazhdyyDenEstNorma')],
  ['🗂', tt('tour.kartochkiAnki'), tt('tour.anki')],
  ['⚙', tt('tour.nastroykiISpravka'), tt('tour.golosSkorostZvukiNapominaniya')],
];
function showTour(force) {
  if (document.querySelector('.tour')) return;
  if (!force && localStorage.getItem('gt.tour')) return;
  let i = 0;
  const box = document.createElement('div');
  box.className = 'tour';
  const done = () => { localStorage.setItem('gt.tour', String(Date.now())); box.remove(); };
  const draw = () => {
    const [icon, head, text] = TOUR[i];
    const last = i === TOUR.length - 1;
    box.innerHTML = `<div class="tourcard"><div class="touricon">${icon}</div><h3>${head}</h3><p>${text}</p>
      <div class="tourdots">${TOUR.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="tourbtns">${i ? `<button class="wide ghost2" data-t="prev">${tt('showTour.nazad')}</button>` : `<button class="wide ghost2" data-t="skip">${tt('showTour.propustit')}</button>`}<button class="wide" data-t="${last ? 'end' : 'next'}">${last ? tt('showTour.nachat') : tt('showTour.dalshe')}</button></div>
      ${last ? `<a href="${HELP}" data-t="help">${tt('showTour.otkrytPodrobnuyuSpravku')}</a>` : ''}</div>`;
  };
  box.addEventListener('click', e => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (t === 'next') { i++; draw(); }
    else if (t === 'prev') { i--; draw(); }
    else if (t === 'skip' || t === 'end' || t === 'help') done();
  });
  draw();
  document.body.append(box);
}

function renderHome() {
  title.textContent = course.name;
  const groups = [...new Set(MODES.map(m => m.group))];
  const warn = voices.length || !('speechSynthesis' in window) ? '' : `<a class="warn" href="#/settings">${tt('home.voiceMissing')}</a>`;
  if (ankiAccounts().some(a => a.kind === 'ankidroid')) {
    import('./anki/ui.js').then(m => m.refreshDroidCounts()).then(ch => {
      const sec = view.querySelector('#homeAnki');
      if (ch && sec && route().name === 'home') { sec.outerHTML = homeAnkiHtml(); pushWidget(); }
    }).catch(() => {});
  }
  updateBanner();
  view.innerHTML = warn + '<div id="updBanner"></div>' + overallHtml() + homeAnkiHtml() + groups.map(g => `
    <section><h2>${g}</h2><div class="tiles">
      ${MODES.filter(m => m.group === g).map(m => `
        <a class="tile" href="#/mode/${m.id}"><b>${m.title}</b><span>${m.sub}</span><i>${progressText(m, optsFor(m))}${pct(m.id)}</i></a>`).join('')}
    </div></section>`).join('') + `<p class="hint center">${tt('home.vyuchenoOtvetilPravilnoDva')}<br>${tt('home.yazykProydenVzveshennoSluzhebnye', { MIN_GOAL })}</p>`;
}

let session = null;
let parked = null;

function renderMode(mode) {
  title.textContent = mode.title;
  touchActivity();
  const restored = parked && parked.mode === mode && parked.q && !parked.done ? parked : null;
  parked = null;
  session = restored || { mode, opts: optsFor(mode), ok: 0, total: 0, count: 0, ring: newRing(), ringSize: RING_SIZE, wrongRun: 0, rightRun: 0, slot: 0, seen: {}, q: null, done: false, answered: false };
  const foldable = (mode.options || []).length || mode.extra;
  const folded = !!load('gt.optsFold', {})[mode.id];
  view.innerHTML = `
    ${foldable ? `<button class="optsToggle ${folded ? 'folded' : ''}" id="optsToggle" aria-expanded="${!folded}"><span>${tt('mode.temyINastroyki')}</span><small id="optsSum"></small><b>${folded ? '▸' : '▾'}</b></button>` : ''}
    <div class="opts" ${folded ? 'hidden' : ''}>${(mode.options || []).map(op => `
      <div class="seg" data-key="${op.key}" ${op.multi ? 'data-multi="1"' : ''}>${op.values.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>`).join('')}
      <div id="extra"></div>
    </div>
    <div class="score"><span id="rep"></span><span id="progress"></span><a class="reflink" href="#/ref/${mode.id}">${tt('mode.slovar')}</a></div>
    ${examable(mode) ? `<div class="exambar"><button class="exbtn" data-act="exam">${tt('mode.ekzamenPoGruppe')}</button></div>` : ''}
    <div class="card" id="card"></div>
    <div id="answer"></div>
    <div id="feedback"></div>
    ${mode.cheat ? `<details class="cheat" id="cheat"><summary>${tt('mode.shpargalka')} <small>${tt('mode.sNeyOtvetNe')}</small></summary><div>${mode.cheat(session.opts)}</div></details>` : ''}`;
  view.querySelectorAll('.seg').forEach(seg => {
    seg.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const k = seg.dataset.key, o = session.opts, v = b.dataset.v;
      if (seg.dataset.multi) {
        const sel = new Set(o[`${k}Sel`] || []);
        if (v === 'all') o[k] = o[k] === 'all' && sel.size ? 'sel' : 'all';
        else {
          if (o[k] === 'all') sel.clear();
          sel.has(v) ? sel.delete(v) : sel.add(v);
          if (sel.size) { o[`${k}Sel`] = [...sel]; o[k] = 'sel'; }
          else o[k] = 'all';
        }
      } else o[k] = v;
      modeOpts[mode.id] = session.opts;
      save('gt.opts', modeOpts);
      session.ring = newRing();
      session.seen = {};
      stopExam();
      syncSegs();
      renderExtra();
      const cd = $('#cheat > div');
      if (cd) cd.innerHTML = mode.cheat(session.opts);
      nextQuestion();
    });
  });
  $('#optsToggle')?.addEventListener('click', () => {
    const f = load('gt.optsFold', {});
    const now = !f[mode.id];
    if (now) f[mode.id] = true; else delete f[mode.id];
    save('gt.optsFold', f);
    const t = $('#optsToggle');
    t.classList.toggle('folded', now);
    t.setAttribute('aria-expanded', String(!now));
    $('b', t).textContent = now ? '▸' : '▾';
    $('.opts', view).hidden = now;
  });
  renderExtra();
  $('#cheat')?.addEventListener('toggle', e => { if (e.target.open && !session.done) { session.cheated = true; updateScore(); } });
  syncSegs();
  if (restored) renderQuestion();
  else nextQuestion();
}

function renderExtra() {
  const box = $('#extra');
  const { mode, opts } = session;
  if (!box || !mode.extra) return;
  box.innerHTML = mode.extra(opts);
  const apply = force => {
    if (force !== true && !mode.readExtra(opts)) return;
    modeOpts[mode.id] = opts;
    save('gt.opts', modeOpts);
    session.ring = newRing();
    session.seen = {};
    renderExtra();
    nextQuestion();
  };
  if (mode.bindExtra) mode.bindExtra(box, opts, () => apply(true));
  const f = $('#rangeForm');
  if (!f) return;
  f.addEventListener('submit', e => { e.preventDefault(); apply(); document.activeElement?.blur(); });
  f.querySelectorAll('input').forEach(i => i.addEventListener('change', apply));
}

function syncSegs() {
  view.querySelectorAll('.seg').forEach(seg => {
    const k = seg.dataset.key, o = session.opts;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', seg.dataset.multi
      ? (o[k] === 'all' ? b.dataset.v === 'all' : b.dataset.v !== 'all' && (o[`${k}Sel`] || []).includes(b.dataset.v))
      : o[k] === b.dataset.v));
  });
  const sum = $('#optsSum');
  if (sum) sum.textContent = [...view.querySelectorAll('.seg')].map(seg => [...seg.querySelectorAll('button.on')].map(b => b.textContent.trim()).join(', ')).filter(Boolean).join(' · ');
}

function markAlsoWrong(key, label) {
  const s = session;
  if (s.mode.units && !s.mode.units(s.opts).includes(key)) return;
  if (s.exam) {
    const at = s.exam.queue.indexOf(key, s.exam.i);
    if (at >= 0) {
      s.exam.queue.splice(at, 1);
      s.exam.bad++;
      s.exam.wrong.push(label || String(key));
      const st = (stats[s.mode.id] ||= { ok: 0, total: 0 });
      st.total++;
      save('gt.stats', stats);
    }
  }
  const sc = (items[scopeId(s.mode, s.opts)] ||= {});
  sc[key] = 0;
  save('gt.items', items);
  if (!s.exam && s.mode.keyed && !s.ring.some(x => x && x.key === key)) {
    const free = s.ring.findIndex((x, i) => !x && i !== s.slot && i < ringSize(s));
    if (free >= 0) {
      try { s.ring[free] = { key, q: s.mode.gen(s.opts, key), hits: 0 }; } catch {}
    }
  }
  updateScore();
}

function examable(mode) {
  return !!(mode.keyed && mode.units && !mode.record);
}

function examOrder(units, group) {
  const a = [...units];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const out = [];
  while (a.length) {
    const prev = out.length ? group(out[out.length - 1]) : undefined;
    let i = a.findIndex(k => group(k) !== prev);
    if (i < 0) i = 0;
    out.push(a.splice(i, 1)[0]);
  }
  return out;
}

function startExam() {
  const s = session;
  const units = s.mode.units(s.opts);
  if (!units.length) return;
  if (!confirm(`${tt('startExam.ekzamenPodryadVSluchaynom', { length: units.length, v: plural(units.length, tt('startExam.kartochka'), tt('startExam.kartochki'), tt('startExam.kartochek')) })}`)) return;
  s.exam = { queue: examOrder(units, s.mode.unitGroup || (k => String(k).split(/[:.]/)[0])), i: 0, ok: 0, bad: 0, wrong: [] };
  s.ring = newRing();
  nextQuestion();
}

function stopExam() {
  const s = session;
  s.exam = null;
}

function renderAllLearned() {
  const s = session;
  s.done = true;
  $('#rep').innerHTML = '';
  $('#answer').innerHTML = '';
  $('#feedback').innerHTML = '';
  $('#card').innerHTML = `<div class="exres">
    <div class="cicon">🎓</div>
    <h3>${tt('allLearned.vseKartochkiGruppyVyucheny')}</h3>
    <p>${tt('allLearned.nevyuchennyhNeOstalosPereklyuchi')}</p>
    <button class="wide" data-act="exam">${tt('allLearned.ekzamen')}</button>
    <button class="wide ghost2" data-act="onlyAll">${tt('allLearned.ocheredVseKartochki')}</button>
  </div>`;
  if (cfg().cheerSound) bigFanfare();
}

function setOnly(v) {
  const s = session;
  s.opts.only = v;
  modeOpts[s.mode.id] = s.opts;
  save('gt.opts', modeOpts);
  s.ring = newRing();
  s.seen = {};
  syncSegs();
  nextQuestion();
}

function renderExamResult() {
  const s = session, e = s.exam;
  const total = e.ok + e.bad, pc = total ? Math.round((100 * e.ok) / total) : 0;
  stopExam();
  $('#rep').innerHTML = '';
  $('#answer').innerHTML = '';
  $('#feedback').innerHTML = '';
  $('#card').innerHTML = `<div class="exres">
    <div class="cicon">${pc >= 90 ? '🏆' : pc >= 70 ? '🎉' : pc >= 50 ? '💪' : '🌱'}</div>
    <h3>${tt('examResult.ekzamenZavershen')}</h3>
    <div class="exscore">${pc}%</div>
    <p>${tt('examResult.pravilno', { ok: e.ok, bad: e.bad, v: plural(e.bad, tt('examResult.oshibka'), tt('examResult.oshibki'), tt('examResult.oshibok')) })}</p>
    ${e.wrong.length ? `<details class="exwrong"><summary>${tt('examResult.oshibki2', { length: e.wrong.length })}</summary>${e.wrong.map(w => `<div>${esc(w)}</div>`).join('')}</details>` : `<p>${tt('examResult.bezEdinoyOshibki')}</p>`}
    ${e.bad ? `<button class="wide" data-act="learnWrong">${tt('examResult.uchitNevyuchennye')}</button>` : ''}
    <button class="wide ${e.bad ? 'ghost2' : ''}" data-act="examAgain">${tt('examResult.escheRaz')}</button>
    <button class="wide ghost2" data-act="next">${tt('examResult.prodolzhitObychnyyRezhim')}</button>
  </div>`;
  updateScore();
  if (cfg().cheerSound) (pc >= 70 ? bigFanfare : soft)();
  if (e.reached) setTimeout(() => celebrate(false, e.reached), 1500);
}

function updateScore() {
  const s = session;
  const bar = $('.exambar');
  if (bar && bar.dataset.on !== String(!!s.exam)) {
    bar.dataset.on = String(!!s.exam);
    bar.innerHTML = s.exam ? `<button class="exbtn stop" data-act="examStop">${tt('updateScore.prervatEkzamen')}</button>` : `<button class="exbtn" data-act="exam">${tt('mode.ekzamenPoGruppe')}</button>`;
  }
  if (s.exam) {
    $('#rep').innerHTML = `<span class="exstat">📝 ${Math.min(s.exam.i, s.exam.queue.length)}/${s.exam.queue.length} · ✓ ${s.exam.ok} ✗ ${s.exam.bad}</span>`;
    $('#progress').textContent = progressText(s.mode, s.opts);
    return;
  }
  $('#rep').innerHTML = [s.q?.repeat ? tt('updateScore.povtor') : '', ringSize(s) < RING_SIZE ? `<span class="ringsz" title="${tt('updateScore.krugPovtoreniyaSuzhenOshibki')}">⭕ ${ringSize(s)}</span>` : '', s.cheated && !s.done ? `<span class="peek">${tt('updateScore.podsmotreno')}</span>` : ''].filter(Boolean).join(' ');
  $('#progress').textContent = `${progressText(s.mode, s.opts)}${s.total ? ` · ✓ ${s.ok}/${s.total}` : ''}`;
}

function isListen() {
  const { mode, opts } = session;
  if (mode.kind === 'input') return opts.dir === 'listen';
  return !!mode.listen;
}

let autoTimer = null;
let autoToken = 0;
function scheduleAutoNext() {
  clearTimeout(autoTimer);
  const s = session;
  const token = ++autoToken;
  const started = Date.now();
  const minMs = cfg().autoNextDelay * 1000;
  const go = () => { if (token === autoToken && session === s && s.done) nextQuestion(); };
  if (cfg().waitSpeech) {
    speechDone.then(() => {
      if (token !== autoToken) return;
      autoTimer = setTimeout(go, Math.max(0, minMs - (Date.now() - started)));
    });
  } else {
    autoTimer = setTimeout(go, minMs);
  }
}

function celebrate(force, key = 'fire') {
  if (!cfg().cheer && !force) return;
  const st = streak(key), t = tier(key);
  const c = pickCelebrate('celebrate');
  celebrateCard(c && key !== 'fire' ? { ...c, cls: t.cls, icon: key === 'blue' ? '💙' : '🖤', title: `${t.name[0].toUpperCase()}${t.name.slice(1)}! ${c.title}` } : c, { num: st, numLabel: `${tt('celebrate.podryad', { v: plural(st, tt('forecastText.den'), tt('forecastText.dnya'), tt('forecastText.dney')), v2: key === 'fire' ? '' : ` · ${t.name}` })}`, small: `${tt('celebrate.segodnyaPravilnyh', { v: days[dayKey()] || 0 })}`, cfg: cfg(), sound: cfg().cheerSound || force });
}

const RING_SIZE = 5;
const RING_MIN = 3;
const RING_HITS = 3;
const newRing = () => Array(RING_SIZE).fill(null);
const ringSize = s => Math.max(RING_MIN, Math.min(RING_SIZE, s.ringSize || RING_SIZE));

const ringText = (n, one, many) => (n ? `${tt('ringText.poslePodryad', { n, v: n % 10 === 1 && n % 100 !== 11 ? one : many })}` : tt('ringText.nikogda'));

function resizeRing(s, size) {
  const kept = s.ring.map((r, i) => [r, i]).filter(([r]) => r).sort((a, b) => a[0].hits - b[0].hits || a[1] - b[1]).slice(0, size);
  const ring = newRing();
  const nextSlot = s.count % size;
  kept.forEach(([r], i) => { ring[(nextSlot + 1 + i) % size] = r; });
  s.ring = ring;
  s.ringSize = size;
}

function balanceRing(s, ok) {
  if (s.exam) return;
  const c = cfg();
  if (ok) {
    s.wrongRun = 0;
    s.rightRun = (s.rightRun || 0) + 1;
    if (c.ringGrow > 0 && s.rightRun >= c.ringGrow && ringSize(s) < RING_SIZE) { s.rightRun = 0; resizeRing(s, ringSize(s) + 1); }
  } else {
    s.rightRun = 0;
    s.wrongRun = (s.wrongRun || 0) + 1;
    if (c.ringShrink > 0 && s.wrongRun >= c.ringShrink && ringSize(s) > RING_MIN) { s.wrongRun = 0; resizeRing(s, ringSize(s) - 1); }
  }
}

function pickFresh(s) {
  const busy = new Set(s.ring.filter(Boolean).map(r => r.key));
  const streaks = items[scopeId(s.mode, s.opts)] || {};
  const prev = s.q?.key;
  let best = null, bestScore = Infinity;
  for (let i = 0; i < 40; i++) {
    const q = s.mode.gen(s.opts);
    const base = s.mode.freshScore ? s.mode.freshScore(q, streaks) : Math.min(streaks[q.key] || 0, 5);
    const score = (q.key === prev ? 1000 : 0) + (busy.has(q.key) ? 500 : 0) + (s.seen[q.key] || 0) * 10 + base + Math.random();
    if (score < bestScore) { best = q; bestScore = score; }
  }
  return best;
}

function nextQuestion() {
  clearTimeout(autoTimer);
  autoToken++;
  const s = session;
  s.count++;
  s.done = false;
  s.answered = false;
  s.cheated = false;
  const ch = $('#cheat');
  if (ch) ch.open = false;
  s.slot = (s.count - 1) % ringSize(s);
  const r = s.exam ? null : s.ring[s.slot];
  if (s.exam) {
    if (s.exam.i >= s.exam.queue.length) return renderExamResult();
    s.q = s.mode.gen(s.opts, s.exam.queue[s.exam.i++]);
    s.q.repeat = null;
  } else if (r) {
    let nq = null;
    if (cfg().varyRepeat && s.mode.keyed) {
      for (let i = 0; i < 6 && (!nq || nq.prompt === r.q.prompt); i++) nq = s.mode.gen(s.opts, r.key);
    }
    if (nq) r.q = nq;
    else if (r.q.choices) r.q.choices = shuffle(r.q.choices);
    s.q = r.q;
    s.q.repeat = r;
  } else if (s.opts.only === 'new') {
    const sc = items[scopeId(s.mode, s.opts)] || {}, need = s.mode.need || 2;
    const busy = new Set(s.ring.filter(Boolean).map(x => x.key));
    const cand = s.mode.units(s.opts).filter(k => (sc[k] || 0) < need && !busy.has(k) && k !== s.q?.key);
    if (cand.length) {
      const k = cand.map(k => [(s.seen[k] || 0) + Math.random(), k]).sort((a, b) => a[0] - b[0])[0][1];
      s.q = s.mode.gen(s.opts, k);
      s.q.repeat = null;
    } else {
      const ri = s.ring.findIndex(Boolean);
      const lastLeft = s.q && (sc[s.q.key] || 0) < need && !busy.has(s.q.key);
      if (ri >= 0) { s.slot = ri; s.q = s.ring[ri].q; s.q.repeat = s.ring[ri]; }
      else if (lastLeft) { s.q = s.mode.gen(s.opts, s.q.key); s.q.repeat = null; }
      else return renderAllLearned();
    }
  } else {
    s.q = pickFresh(s);
    s.q.repeat = null;
  }
  s.q.accentWarn = false;
  s.picked = null;
  s.seen[s.q.key] = (s.seen[s.q.key] || 0) + 1;
  renderQuestion();
}

function playButtons() {
  return `<div class="play"><button data-act="play">${tt('playButtons.escheRaz')}</button><button data-act="slow">${tt('playButtons.medlenno')}</button></div>`;
}

function renderQuestion() {
  const { mode, q } = session;
  const listen = isListen();
  const card = $('#card'), ans = $('#answer');
  $('#feedback').innerHTML = '';
  const cd = $('#cheat > div');
  if (cd && mode.cheat) cd.innerHTML = mode.cheat(session.opts, q);
  updateScore();

  if (mode.kind === 'speak') {
    card.innerHTML = `${q.display ? `<span class="mid">${esc(q.display)}</span>` : q.prompt}<p class="hint">${tt('question.sayInTarget')}</p>`;
    ans.innerHTML = `<button class="wide mic" data-act="mic">${tt('question.skazat')}</button><p class="hint center" id="micState"></p><button class="wide ghost2 idk" data-act="idk">${tt('question.neZnayu')}</button>`;
    if (cfg().autoplay) setTimeout(() => { if (session?.q === q && !session.answered) listenAnswer(); }, 200);
    return;
  }
  if (mode.kind === 'type') {
    card.innerHTML = q.prompt;
    ans.innerHTML = `<form class="inp typf"><input id="inp" lang="el" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${tt('question.formyPoPoryadkuCherez')}"><button>${tt('greekInput.proverit')}</button></form><p class="err" id="kbd" hidden>${tt('greekInput.switchLayout')}</p>`;
    const f = $('form', ans), inp = $('#inp');
    f.addEventListener('submit', e => {
      e.preventDefault();
      const v = inp.value.trim();
      if (v && wrongLayout(v)) { $('#kbd').hidden = false; return; }
      if (!v) grade(false, null);
      else { const ok = q.grade(v); grade(ok, ok ? '' : v); }
    });
    inp.focus();
    return;
  }
  if (mode.kind === 'input' && session.opts.dir === 'write' && q.words) {
    card.innerHTML = `<span class="mid">${esc(q.display)}</span><p class="hint">${tt('question.writeWords')}</p>`;
    ans.innerHTML = greekInput(tt('question.wordsPlaceholder'));
    bindGreekInput(v => { const m = typedMatch(v, q.words, LANG.numNorm, LANG.numExact); q.accentWarn = m.ok && !m.acc; grade(m.ok, m.ok ? '' : v); });
    return;
  }
  if (mode.kind === 'choice' && session.opts.ans === 'type' && q.accept) {
    card.innerHTML = listen ? `<div class="listen">🎧</div>${playButtons()}` : q.prompt + (q.say ? playButtons() : '');
    ans.innerHTML = greekInput(listen ? tt('question.napishiUslyshannoeSlovo') : tt('question.writeInTarget'));
    bindGreekInput(v => { const m = typedMatch(v, q.accept); q.accentWarn = m.ok && !m.acc; grade(m.ok, m.ok ? '' : v); });
    if (cfg().autoplay && q.say) setTimeout(() => { if (session?.q === q && !session.answered) speak(voiced(q, q.say)); }, 250);
    return;
  }
  const read = mode.kind === 'input' && session.opts.dir === 'read';
  if (mode.kind === 'input' && (listen || read)) {
    card.innerHTML = listen
      ? `<div class="listen">🎧</div><p class="hint">${tt('question.poslushayIZapishiTsiframi')}</p>${playButtons()}`
      : `<div class="mid greek readq">${esc(q.say)}</div><p class="hint">${tt('question.prochitayIZapishiTsiframi')}</p>`;
    ans.innerHTML = `<form class="inp"><input id="inp" inputmode="${mode.inputmode}" autocomplete="off" placeholder="${tt('question.pustoNeZnayu', { placeholder: mode.placeholder })}"><button>${tt('greekInput.proverit')}</button></form>`;
    const f = $('form', ans), inp = $('#inp');
    f.addEventListener('submit', e => { e.preventDefault(); const v = inp.value.trim(); grade(!!v && q.check(v), v || null); });
    inp.focus();
  } else if (mode.kind === 'input' || mode.kind === 'card') {
    const shown = mode.kind === 'input' ? `<span class="mid">${esc(q.display)}</span>` : q.prompt;
    card.innerHTML = `${shown}<p class="hint">${q.hint || tt('question.sayAloud')}</p>`;
    ans.innerHTML = `<button class="wide" data-act="reveal">${tt('question.pokazatOtvet')}</button>`;
  } else {
    card.innerHTML = listen ? `<div class="listen">🎧</div>${playButtons()}` : q.prompt + (q.say ? playButtons() : '');
    ans.innerHTML = `<div class="choices ${q.grid || ''} ${q.multi ? 'multi' : ''}">${q.choices.map((c, i) => `<button data-choice="${i}" class="${c.greek ? 'greek' : ''}">${esc(c.label)}</button>`).join('')}</div>${q.multi ? `<button class="wide" data-act="checkMulti">${tt('greekInput.proverit')}</button>` : ''}<button class="wide ghost2 idk" data-act="idk">${tt('question.neZnayu')}</button>`;
  }
  if ((listen || (mode.kind === 'choice' && q.say)) && cfg().autoplay) setTimeout(() => { if (session?.q === q && !session.answered) speak(voiced(q, q.say)); }, 250);
}

let listening = false;
async function listenAnswer() {
  const s = session, q = s?.q;
  if (!q || s.done || listening) return;
  const st = $('#micState'), btn = $('[data-act=mic]');
  const say = t => { if (st) st.textContent = t; };
  listening = true;
  btn?.classList.add('on');
  say(tt('listenAnswer.slushayu'));
  const off = onListen(e => { if (e.state === 'speech') say(tt('listenAnswer.slyshu')); else if (e.state === 'end') say(tt('listenAnswer.raspoznayu')); });
  try {
    stopSpeech();
    const heard = await recognize(LANG.speech);
    if (session !== s || s.q !== q || s.done) return;
    if (!heard.length) { say(tt('listenAnswer.neRasslyshalNazhmiI')); return; }
    const ok = spokenMatch(heard, q.alts || [], s.mode.fuzzy);
    say('');
    grade(ok, ok ? '' : heard[0]);
  } catch (e) {
    if (String(e?.message) !== 'cancelled') say(e?.message || tt('listenAnswer.oshibkaRaspoznavaniya'));
  } finally {
    listening = false;
    off();
    btn?.classList.remove('on');
  }
}

function grade(ok, given, feedback = true) {
  const s = session;
  if (s.done) return;
  s.done = true;
  const cheated = !!s.cheated;
  const raw = ok;
  ok = ok && !cheated;
  s.total++;
  if (ok) s.ok++;
  const q = s.q;
  const r = s.exam ? null : s.ring[s.slot];
  if (s.exam) {
    if (ok) s.exam.ok++;
    else { s.exam.bad++; s.exam.wrong.push(q.answer); }
  } else if (r && q.repeat === r) {
    if (!ok) r.hits = 0;
    else if (++r.hits >= RING_HITS) s.ring[s.slot] = null;
  } else if (!ok) {
    s.ring[s.slot] = { key: q.key, q, hits: 0 };
  }
  balanceRing(s, ok);
  const st = (stats[s.mode.id] ||= { ok: 0, total: 0 });
  st.total++;
  if (ok) st.ok++;
  save('gt.stats', stats);
  logAnswer(s.mode.id, ok);
  if (s.exam) {
    const sc = (items[scopeId(s.mode, s.opts)] ||= {});
    sc[q.key] = ok ? Math.max(sc[q.key] || 0, s.mode.need || 2) : 0;
    save('gt.items', items);
  } else recordItem(s.mode, s.opts, q, ok, given, cheated);
  s.confused = q.choices && !q.multi ? noteAnswer(s.mode.id, q.choices.find(c => c.ok), ok, !ok && s.picked && !s.picked.ok ? [s.picked] : []) : null;
  const reached = ok ? bumpDay() : false;
  const unknown = given === null && !ok;
  if (ok && cfg().ding) paceDing();
  if (s.exam && reached) s.exam.reached = reached;
  s.run = cheerRules(cheerState, { ok, unknown, reached: !s.exam && !!reached, quiet: !!s.exam, cfg: cfg(), onReached: () => celebrate(false, reached) });
  save('gt.cheer', cheerState);
  updateScore();
  if (s.exam && ok === false) { setTimeout(nextQuestion, 0); return; }
  if (feedback) showFeedback(raw, given, cheated);
}

function confuseHtml(list) {
  return `<div class="confuse"><b>${tt('confuseHtml.tyPutaesh', { v: list.length === 2 ? tt('confuseHtml.etiDva') : `${tt('confuseHtml.eti', { length: list.length })}` })}</b>${list.map(x => `<div><span class="${x.greek ? 'greek' : ''}">${esc(x.whom)}</span> <small>✗${x.bad}</small></div>`).join('')}</div>`;
}

function showFeedback(ok, given, cheated = false) {
  const { mode, q } = session;
  session.answered = true;
  const greekText = q.say && (mode.kind === 'input' || (mode.kind === 'speak' && !q.accept)) ? q.say : q.greek;
  const head = ok === null ? '' : ok && cheated ? `<div class="res cheat">${tt('showFeedback.vernoNoSPodskazkoy')}</div>` : ok ? `<div class="res ok">${tt('showFeedback.verno')}</div>` : given === null ? `<div class="res bad">${tt('showFeedback.neZnayu')}</div>` : `<div class="res bad">${tt('showFeedback.neverno', { v: given ? `: <s>${esc(given)}</s>` : '' })}</div>`;
  $('#feedback').innerHTML = `
    <div class="fb ${ok === false ? 'bad' : ok && cheated ? 'cheat' : ok ? 'ok' : ''}">
      ${head}
      <div class="ans">${esc(q.answer)}</div>
      ${greekText ? `<div class="gr greek">${esc(greekText)}</div>` : ''}
      ${q.accentWarn ? `<p class="fwnote">${tt('showFeedback.zaschitanoNoProverUdarenie')}</p>` : ''}
      ${ok === false && session.picked && !session.picked.ok && session.picked.whom ? `<p class="whom">${tt('showFeedback.tyVybral')} <b class="greek">${esc(session.picked.whom)}</b></p>` : ''}
      ${ok === false && session.confused ? confuseHtml(session.confused) : ''}
      ${typeof q.html === 'function' ? q.html() : q.html || ''}
      ${q.say || q.sayAfter ? playButtons() : ''}
      ${ok === null
        ? `<div class="self"><button data-act="know">${tt('showFeedback.znal')}</button><button data-act="dontknow">${tt('showFeedback.neZnal')}</button></div>`
        : `<button class="wide" data-act="next" id="nextBtn">${tt('showTour.dalshe')}</button>`}
    </div>`;
  const ans = $('#answer');
  if ($('#inp') && ok !== null) $('#inp').disabled = true;
  if (mode.kind === 'choice') {
    const idk = $('.idk', ans);
    if (idk) idk.hidden = true;
    const cm = $('[data-act=checkMulti]', ans);
    if (cm) cm.hidden = true;
    ans.querySelectorAll('[data-choice]').forEach(b => {
      const c = q.choices[+b.dataset.choice];
      b.classList.add('locked');
      b.setAttribute('aria-disabled', 'true');
      if (c.ok) b.classList.add('right');
    });
  } else if (ok !== null) {
    const inp = $('#inp');
    if (inp) inp.disabled = true;
  } else {
    ans.innerHTML = '';
  }
  $('#nextBtn')?.focus({ preventScroll: true });
  $('#feedback').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  if (q.sayAfter || mode.kind === 'card' || mode.kind === 'speak' || (mode.kind === 'input' && !isListen())) speak(voiced(q, q.sayAfter || q.say));
  if (ok === true && !cheated && cfg().autoNext) scheduleAutoNext();
}

function renderRef(mode) {
  title.textContent = `${tt('ref.slovar', { title: mode.title })}`;
  const full = !!load('gt.refFull', false);
  const ref = mode.ref(optsFor(mode), full);
  if (ref.html) {
    const tog = ref.partial ? `<label class="row reftog"><input type="checkbox" id="refFull" ${full ? 'checked' : ''}> ${tt('ref.polnyySlovar')} <small>${full ? `${tt('ref.vse', { total: ref.total })}` : `${tt('ref.seychasTolkoVybrannyeIz', { count: ref.count, total: ref.total })}`}</small></label>` : '';
    view.innerHTML = `${tog}<p class="hint">${tt('ref.nazhmiNaStrokuIli')}</p>${ref.html}
      <a class="wide btnlink" href="#/mode/${mode.id}">${tt('ref.kUprazhneniyu')}</a>`;
    $('#refFull')?.addEventListener('change', e => { save('gt.refFull', e.target.checked); renderRef(mode); });
    return;
  }
  view.innerHTML = `
    <p class="hint">${tt('ref.vvediZnacheniePokazhuKak')}</p>
    <form class="inp" id="convForm"><input id="convIn" inputmode="${ref.inputmode}" autocomplete="off" placeholder="${ref.placeholder}"><button>🔊</button></form>
    <div id="convOut"></div>
    <a class="wide btnlink" href="#/mode/${mode.id}">${tt('ref.kUprazhneniyu')}</a>`;
  const inp = $('#convIn'), out = $('#convOut');
  let last = null;
  const update = () => {
    const r = ref.convert(inp.value);
    last = r;
    if (!r) { out.innerHTML = ''; return; }
    if (r.error) { out.innerHTML = `<p class="err">${esc(r.error)}</p>`; return; }
    out.innerHTML = r.rows.map(row => `
      <div class="conv" ${sayAttr(row.text)}>
        <small>${esc(row.label)}</small>
        <div class="greek">${esc(row.text)}</div>
      </div>`).join('');
  };
  inp.addEventListener('input', update);
  $('#convForm').addEventListener('submit', e => { e.preventDefault(); update(); if (last?.rows) speak(last.rows[0].text); });
  inp.focus();
}

view.addEventListener('click', e => {
  const sayEl = e.target.closest('[data-say]');
  if (sayEl) {
    try { speak(JSON.parse(sayEl.dataset.say)); } catch {}
    return;
  }
  const b = e.target.closest('button');
  if (!b || !session) return;
  const q = session.q;
  const act = b.dataset.act;
  const what = voiced(q, session.answered ? q.sayAfter || q.say : q.say || q.sayAfter);
  if (act === 'play') speak(what);
  else if (act === 'slow') speak(what, 0.6);
  else if (act === 'next') nextQuestion();
  else if (act === 'exam') startExam();
  else if (act === 'learnWrong') setOnly('new');
  else if (act === 'onlyAll') setOnly('all');
  else if (act === 'examAgain') { session.exam = null; startExam(); }
  else if (act === 'examStop') { if (confirm(tt('ref.prervatEkzamenUzheDannye'))) { stopExam(); nextQuestion(); } }
  else if (act === 'idk' && !session.done) { stopRecognize(); grade(false, null); }
  else if (act === 'mic' && !session.done) listenAnswer();
  else if (act === 'reveal') { session.done = false; showFeedback(null); }
  else if (act === 'know' || act === 'dontknow') {
    session.done = false;
    grade(act === 'know', act === 'know' ? '' : null, false);
    nextQuestion();
  } else if (act === 'checkMulti' && !session.done) {
    const btns = [...view.querySelectorAll('[data-choice]')];
    const sel = btns.map(x => x.classList.contains('sel'));
    const ok = q.choices.every((c, i) => c.ok === sel[i]);
    const wrongPicked = q.choices.map((c, i) => (sel[i] && !c.ok ? c : null)).filter(Boolean);
    btns.forEach((x, i) => { if (sel[i] && !q.choices[i].ok) x.classList.add('wrong'); if (!sel[i] && q.choices[i].ok) x.classList.add('missed'); });
    session.picked = wrongPicked[0] || null;
    b.hidden = true;
    grade(ok, ok ? '' : q.choices.filter((c, i) => sel[i]).map(c => c.label).join(', ') || '—');
    for (const c of wrongPicked) if (c.key !== undefined && c.key !== q.key) markAlsoWrong(c.key, c.whom || c.label);
  } else if (b.dataset.choice !== undefined && b.classList.contains('locked')) {
    if (session.done && cfg().tapNext && $('#nextBtn')) nextQuestion();
  } else if (b.dataset.choice !== undefined && !session.done && q.multi) {
    b.classList.toggle('sel');
  } else if (b.dataset.choice !== undefined && !session.done) {
    const c = q.choices[+b.dataset.choice];
    session.picked = c;
    if (!c.ok) b.classList.add('wrong');
    grade(c.ok, c.ok ? '' : c.label);
    if (!c.ok && c.key !== undefined && c.key !== q.key) markAlsoWrong(c.key, c.whom || c.label);
  }
});

let swipeStart = null;
document.addEventListener('touchstart', e => {
  swipeStart = null;
  if (e.touches.length !== 1 || !session || route().name !== 'mode' || !cfg().swipe) return;
  const t = e.touches[0];
  if (t.clientX < 30 || t.clientX > innerWidth - 30) return;
  if (e.target.closest('.opts, input, textarea, select, .seg, details, .optsToggle')) return;
  swipeStart = { x: t.clientX, y: t.clientY, at: Date.now() };
}, { passive: true });
document.addEventListener('touchend', e => {
  const s0 = swipeStart;
  swipeStart = null;
  if (!s0 || !session || route().name !== 'mode') return;
  const t = e.changedTouches[0];
  const dx = t.clientX - s0.x, dy = t.clientY - s0.y;
  if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6 || Date.now() - s0.at > 900) return;
  if (session.done) { if ($('#nextBtn')) nextQuestion(); return; }
  const btn = view.querySelector('#answer [data-act=idk]:not([hidden]), #answer [data-act=reveal]:not([hidden])');
  if (btn) btn.click();
}, { passive: true });

document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && session?.done && route().name === 'mode' && document.activeElement?.id !== 'inp') {
    e.preventDefault();
    nextQuestion();
  }
});

async function offlineStatus() {
  const el = $('#offline');
  if (!el) return;
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    const keys = 'caches' in window ? await caches.keys() : [];
    const c = keys.length ? await caches.open(keys[keys.length - 1]) : null;
    const n = c ? (await c.keys()).length : 0;
    const local = voices.filter(v => v.localService).length;
    el.innerHTML = `${reg?.active && n >= 10 ? `${tt('offlineStatus.prilozhenieSohranenoNaUstroystve', { n, v: esc(keys[keys.length - 1]) })}` : tt('offlineStatus.oflaynKopiyaEscheNe')}<br>${local ? `${tt('offlineStatus.voiceLocal')}` : voices.length ? tt('offlineStatus.voiceOnline') : ''}`;
  } catch { el.textContent = ''; }
}

const fmtGap = s => (s === 0 ? tt('fmtGap.bezOgranicheniya') : `${tt('fmtGap.razV', { v: s < 60 ? `${tt('fmtGap.s', { s })}` : `${tt('fmtGap.min', { v: Math.floor(s / 60), v2: s % 60 ? ` ${tt('fmtGap.s2', { v: s % 60 })}` : '' })}` })}`);

const IO_KEYS = ['gt.settings', 'gt.modeSettings', 'gt.opts', 'gt.stats', 'gt.items', 'gt.days', 'gt.cheer', 'gt.usedMsg', 'gt.progHist', 'gt.msgSeen', 'gt.optsFold', 'gt.refFull', 'gt.activity', 'gt.confuse', 'gt.msgText'];
function snapshot() {
  const data = {};
  for (const k of IO_KEYS) { const v = load(k, null); if (v !== null) data[k] = v; }
  return data;
}
async function exportData() {
  const payload = { app: course.id, version: course.version, exported: new Date().toISOString(), data: snapshot() };
  const bi = await builtinSnapshot().catch(() => null);
  if (bi) payload.ankiBuiltin = bi;
  const json = JSON.stringify(payload);
  const name = `${course.id}-${dayKey()}.json`;
  const native = globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.Content?.saveFile;
  if (native) {
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const r = await globalThis.Capacitor.Plugins.Content.saveFile({ name, mime: 'application/json', data: btoa(bin) });
    return r?.saved ? 'app' : 'cancel';
  }
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return 'web';
}
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const maxMerge = (a, b) => {
  const out = { ...(isObj(a) ? a : {}) };
  for (const [k, v] of Object.entries(isObj(b) ? b : {})) {
    if (typeof v === 'number') out[k] = Math.max(typeof out[k] === 'number' ? out[k] : 0, v);
    else if (isObj(v)) out[k] = maxMerge(out[k], v);
    else if (!(k in out)) out[k] = v;
  }
  return out;
};
const fillMerge = (cur, inc, override) => {
  const out = { ...(isObj(cur) ? cur : {}) };
  for (const [k, v] of Object.entries(isObj(inc) ? inc : {})) {
    if (isObj(v) && isObj(out[k])) out[k] = fillMerge(out[k], v, override);
    else if (override || !(k in out)) out[k] = v;
  }
  return out;
};
async function importData(text, overrideSettings) {
  const p = JSON.parse(text);
  if (!p || p.app !== course.id || !isObj(p.data)) throw new Error(tt('importData.etoNeFaylEksporta'));
  const cur = snapshot(), inc = p.data;
  localStorage.setItem('gt.backup', JSON.stringify(cur));
  const next = { ...cur };
  for (const k of ['gt.items', 'gt.stats', 'gt.days', 'gt.progHist', 'gt.activity']) if (inc[k]) next[k] = maxMerge(cur[k], inc[k]);
  for (const k of ['gt.settings', 'gt.modeSettings', 'gt.opts']) if (inc[k]) next[k] = fillMerge(cur[k], inc[k], overrideSettings);
  if (inc['gt.cheer']) next['gt.cheer'] = { ...inc['gt.cheer'], ...(cur['gt.cheer'] || {}), run: Math.max(cur['gt.cheer']?.run || 0, inc['gt.cheer'].run || 0) };
  if (isObj(inc['gt.msgSeen'])) {
    const m = { ...(cur['gt.msgSeen'] || {}) };
    for (const [k, v] of Object.entries(inc['gt.msgSeen'])) { const o = m[k]; m[k] = o ? [Math.max(o[0], v[0]), Math.max(o[1], v[1])] : v; }
    next['gt.msgSeen'] = m;
  }
  if (isObj(inc['gt.msgText'])) {
    next['gt.msgText'] = { ...inc['gt.msgText'], ...(cur['gt.msgText'] || {}) };
  }
  if (inc['gt.optsFold']) next['gt.optsFold'] = { ...inc['gt.optsFold'], ...(cur['gt.optsFold'] || {}) };
  if (inc['gt.usedMsg'] && !cur['gt.usedMsg']) next['gt.usedMsg'] = inc['gt.usedMsg'];
  for (const [k, v] of Object.entries(next)) save(k, v);
  return p.ankiBuiltin ? builtinRestore(p.ankiBuiltin) : '';
}

function collectionHtml() {
  const st = msgStats([...allLists(), ...allLists(notifyPack())]);
  const row = (k, label) => (st[k] ? `${label}: <b>${tt('collectionHtml.iz', { v: st[k].seen, v2: st[k].total })}</b>` : '');
  return `<p class="hint collection">${tt('collectionHtml.kollektsiyaFraz', { v: [row('c', tt('collectionHtml.obychnye')), row('r', tt('collectionHtml.redkie')), row('e', tt('collectionHtml.legendarnye'))].filter(Boolean).join(' · ') })}<br>${tt('collectionHtml.obychnyeKrutyatsyaPostoyannoRedk')}</p><a class="wide btnlink" href="#/hall">${tt('collectionHtml.zalFraz')}</a><a class="wide btnlink" href="#/cards">${tt('collectionHtml.vyborKartochek')}</a>`;
}

function renderCards() {
  title.textContent = tt('cards.vyborKartochek');
  const off = () => settings.topicsOff || [];
  const n = k => `${k} ${plural(k, tt('startExam.kartochka'), tt('startExam.kartochki'), tt('startExam.kartochek'))}`;
  let roots, kids, names, count;
  const scan = () => {
    const cp = cheerPack() || {}, np = notifyPack() || {};
    names = { ...(np.topics || {}), ...(cp.topics || {}) };
    count = {};
    for (const m of [...allLists(cp), ...allLists(np)].flat()) for (const t of m?.t || []) count[t] = (count[t] || 0) + 1;
    const paths = Object.keys(names).filter(p => count[p] || Object.keys(names).some(q => q.startsWith(`${p}/`) && count[q]));
    roots = paths.filter(p => !p.includes('/'));
    kids = r => paths.filter(p => p.startsWith(`${r}/`));
  };
  const libOn = () => libUrls().includes(LIB_DEFAULT);
  const draw = () => {
    scan();
    const o = off();
    const lib = libInfo(LIB_DEFAULT);
    view.innerHTML = `<section class="cards"><h2>${tt('cards.biblioteki')}</h2><label class="row"><input type="checkbox" data-lib ${libOn() ? 'checked' : ''}> <b>${esc(lib?.name || tt('cards.obschayaBibliotekaTablichek'))}</b></label><p class="hint">${tt('cards.animeFaktyIObschie')} <a href="https://github.com/arseniiyamnii/study-notifications" target="_blank" rel="noopener">study-notifications</a>.</p></section>
      <h2>${tt('cards.temy')}</h2><p class="hint">${tt('cards.topicsHint')}</p>
      ${roots.map(r => {
        const ks = kids(r);
        if (!ks.length) return `<section class="cards"><label class="row"><input type="checkbox" data-t="${esc(r)}" ${topicOn(r, o) ? 'checked' : ''}> <b>${esc(names[r])}</b> <small>${n(count[r] || 0)}</small></label></section>`;
        const on = ks.filter(k => topicOn(k, o)).length;
        return `<section class="cards"><label class="row"><input type="checkbox" data-g="${esc(r)}" ${on === ks.length ? 'checked' : ''} ${on && on < ks.length ? 'data-mixed' : ''}> <b>${esc(names[r])}</b></label>
          ${ks.map(k => `<label class="row sub"><input type="checkbox" data-t="${esc(k)}" ${topicOn(k, o) ? 'checked' : ''}> ${esc(names[k])} <small>${n(count[k] || 0)}</small></label>`).join('')}</section>`;
      }).join('')}`;
    view.querySelectorAll('[data-mixed]').forEach(x => { x.indeterminate = true; });
  };
  const set = (list, on) => {
    const cur = new Set(off());
    for (const t of list) { if (on) cur.delete(t); else cur.add(t); }
    settings.topicsOff = [...cur];
    save('gt.settings', settings);
    draw();
    progressChanged();
  };
  view.onchange = e => {
    const x = e.target;
    if ('lib' in x.dataset) {
      settings.phraseLibs = x.checked ? [LIB_DEFAULT] : [];
      save('gt.settings', settings);
      touchLibs();
      refreshLibs().then(() => { draw(); progressChanged(); });
      draw();
      return;
    }
    if (x.dataset.g) set(kids(x.dataset.g), x.checked);
    else if (x.dataset.t) set([x.dataset.t], x.checked);
  };
  draw();
}

function renderHall() {
  title.textContent = tt('hall.zalFraz');
  view.innerHTML = hallHtml();
}
function hallHtml() {
  const cp = cheerPack() || {}, np = notifyPack() || {};
  const groups = [
    [tt('hallHtml.pohvalaZaOtvet'), cp.praise],
    [tt('hallHtml.podderzhkaPosleOshibki'), cp.comfort],
    [tt('hallHtml.seriiPodryad'), [...(cp.streak || []), ...(cp.streakAny || []), ...Object.values(cp.streakN || {}).flat()]],
    [tt('hallHtml.strikDnya'), cp.celebrate],
    [tt('hallHtml.kolodaAnkiProydena'), cp.deckDone],
    [tt('hallHtml.napominaniyaNormaNeSdelana'), np.todo],
    [tt('hallHtml.napominaniyaVseSdelano'), np.done],
  ].filter(([, l]) => l?.length);
  rememberSeen(groups.map(([, l]) => l));
  const known = new Set(groups.flatMap(([, l]) => l.map(msgKey)));
  const gone = Object.entries(seenTexts()).filter(([k]) => !known.has(k) && seenInfo({ k })).map(([k, m]) => ({ ...m, k }));
  if (gone.length && cp.praise && np.todo) groups.push([tt('hallHtml.izOtklyuchennyhTem'), gone]);
  const ORDER = { e: 0, r: 1, c: 2 };
  const text = m => {
    if (typeof m === 'string') return `<b>${esc(m.replaceAll('{n}', 'N'))}</b>`;
    const head = m.title ? `<b>${esc(m.icon ? `${m.icon} ${m.title}` : m.title)}</b>` : '';
    const gr = m.gr ? `<b class="greek">${esc(m.gr)}</b>${m.tr ? ` <em>«${esc(m.tr)}»</em>` : ''}` : '';
    const ru = m.ru ? `<span>${esc(m.ru.replaceAll('{n}', 'N'))}</span>` : '';
    const body = m.body ? `<span>${esc(m.body)}</span>` : '';
    return [head, gr, m.gr ? ru : ru && !head ? `<b>${esc(m.ru.replaceAll('{n}', 'N'))}</b>` : ru, body].filter(Boolean).join('<br>');
  };
  const total = { c: [0, 0], r: [0, 0], e: [0, 0] };
  const html = groups.map(([name, list]) => {
    const items = list.map(m => ({ m, t: rarityOf(m), s: seenInfo(m) }));
    const got = items.filter(x => x.s).sort((a, b) => ORDER[a.t] - ORDER[b.t] || b.s[1] - a.s[1]);
    const left = { c: 0, r: 0, e: 0 };
    for (const x of items) { total[x.t][1]++; if (x.s) total[x.t][0]++; else left[x.t]++; }
    const locked = [['c', tt('hallHtml.obychnyh')], ['r', tt('hallHtml.redkih')], ['e', tt('hallHtml.legendarnyh')]].filter(([k]) => left[k]).map(([k, l]) => `${left[k]} ${l}`).join(' · ');
    return `<section class="hall"><h2>${name} <small>${tt('hallHtml.iz', { length: got.length, length2: items.length })}</small></h2>
      ${got.map(x => `<div class="hitem rar-${x.t}">${x.t !== 'c' ? `<i class="rbadge">${RARITY[x.t].badge}</i>` : ''}${text(x.m)}<small>${tt('hallHtml.posledniyRaz', { v: x.s[1], v2: new Date(x.s[0]).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) })}</small></div>`).join('') || `<p class="hint">${tt('hallHtml.pokaNiOdnoy')}</p>`}
      ${locked ? `<div class="hitem locked">${tt('hallHtml.escheNeVypadali', { locked })}</div>` : ''}
    </section>`;
  }).join('');
  const sum = [['c', tt('collectionHtml.obychnye')], ['r', tt('collectionHtml.redkie')], ['e', tt('collectionHtml.legendarnye')]].map(([k, l]) => `${l} ${total[k][0]}/${total[k][1]}`).join(' · ');
  return `<p class="hint">${tt('hallHtml.zdesTolkoTeFrazy', { sum })}</p>${html}`;
}

const fmtMin = ms => {
  const m = Math.round(ms / 60000);
  if (ms > 0 && m < 1) return tt('fmtMin.1Min');
  if (m < 60) return `${tt('fmtMin.min', { m })}`;
  return `${tt('fmtMin.ch', { v: Math.floor(m / 60), v2: m % 60 ? `${tt('fmtMin.min2', { v: m % 60 })}` : '' })}`.trim();
};
const fmtNum = v => (v >= 10 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1).replace('.', ','));
function avgOver(keys, fn, since) {
  const ks = keys.filter(k => !since || k >= since);
  if (!ks.length) return null;
  return ks.reduce((a, k) => a + fn(k), 0) / ks.length;
}
function statRow(label, today, fn, since, fmt) {
  const cells = [[tt('statRow.segodnya'), today], [tt('statRow.vchera'), avgOver(pastDays(1), fn, since)], [tt('statRow.sr3Dnya'), avgOver(pastDays(3), fn, since)], [tt('statRow.sr7Dney'), avgOver(pastDays(7), fn, since)]];
  return `<h3>${label}</h3><div class="stgrid">${cells.map(([l, v], i) => `<div class="stcell${i ? '' : ' now'}"><b>${v == null ? '—' : fmt(v)}</b><small>${l}</small></div>`).join('')}</div>`;
}
function confuseStatsHtml() {
  const blocks = confuseModes().map(id => {
    const m = MODES.find(x => x.id === id);
    const gs = confuseGroups(id), bl = confuseBacklog(id);
    if (!bl.length) return '';
    const inG = new Set(gs.flat().map(x => x.id));
    const rest = bl.filter(x => !inG.has(x.id));
    return `<div class="stanki"><b>${esc(m ? m.title : id)}</b>${gs.map(g => `<div class="confuse">${g.map(x => `<div><span class="${x.greek ? 'greek' : ''}">${esc(x.whom)}</span> <small>✗${x.bad} · ✓${x.run}/${CLEAR_RUN}</small></div>`).join('')}</div>`).join('')}
      ${rest.length ? `<details><summary>${tt('confuseStatsHtml.escheOshibki', { length: rest.length })}</summary>${rest.map(x => `<div><span class="${x.greek ? 'greek' : ''}">${esc(x.whom)}</span> <small>✗${x.bad} · ✓${x.run}/${CLEAR_RUN}</small></div>`).join('')}</details>` : ''}</div>`;
  }).filter(Boolean);
  return blocks.length ? `<h3>${tt('confuseStatsHtml.chtoYaPutayu')}</h3><p class="hint">${tt('confuseStatsHtml.oshibkiVZadaniyahS', { CLEAR_RUN })}</p>${blocks.join('')}` : '';
}

function renderStats() {
  calMonth = null;
  title.textContent = tt('stats.statistika');
  const act = activity();
  const today = actDay();
  const totalsOf = k => dayTotals(act[k]);
  const firstAct = Object.keys(act).sort()[0] || today;
  const firstDay = Object.keys(days).sort()[0] || today;
  const accs = ankiAccounts();
  const accName = id => accs.find(a => a.id === id)?.name || 'Anki';
  const td = act[today] || {};
  const modeRows = Object.entries(td.m || {}).sort((a, b) => b[1].ms - a[1].ms).map(([id, b]) => {
    const m = MODES.find(x => x.id === id);
    return `<tr><td>${esc(m ? `${m.title}` : id)}<small>${m ? esc(m.group) : ''}</small></td><td>${b.n}</td><td>${b.n ? Math.round(100 * b.ok / b.n) + '%' : ''}</td><td>${fmtMin(b.ms)}</td></tr>`;
  });
  const ankiRows = Object.entries(td.a || {}).sort((a, b) => b[1].ms - a[1].ms).map(([id, b]) =>
    `<tr><td>🗂 ${esc(accName(id))}<small>Anki</small></td><td>${b.n}</td><td>${b.n ? Math.round(100 * b.ok / b.n) + '%' : ''}</td><td>${fmtMin(b.ms)}</td></tr>`);
  const rows = [...modeRows, ...ankiRows];
  const chartDays = [today, ...pastDays(13)].reverse();
  const maxMs = Math.max(60000, ...chartDays.map(k => totalsOf(k).ms));
  const chart = chartDays.map(k => {
    const t = totalsOf(k), d = new Date(k + 'T12:00');
    const h = v => (100 * v / maxMs).toFixed(1);
    return `<div class="stbar${k === today ? ' now' : ''}" title="${k}: ${fmtMin(t.ms)}"><span>${t.ms ? Math.round(t.ms / 60000) : ''}</span><div class="stcol"><i class="anki" style="height:${h(t.ankiMs)}%"></i><i class="pwa" style="height:${h(t.pwaMs)}%"></i></div><small>${d.getDate()}</small></div>`;
  }).join('');
  const ankiCards = accs.map(a => {
    const b = td.a?.[a.id];
    const left = a.counts ? a.counts.new + a.counts.learn + a.counts.review : null;
    const wk = pastDays(7).reduce((s, k) => s + (act[k]?.a?.[a.id]?.n || 0), 0);
    return `<div class="stanki"><b>🗂 ${esc(a.name)}</b>
      <span>${tt('stats.ostalosNaSegodnya', { v: a.counts ? `<span class="new">${a.counts.new}</span> · <span class="lrn">${a.counts.learn}</span> · <span class="rev">${a.counts.review}</span>${left === 0 ? ' ✓' : ''}` : '—' })}</span>
      <span>${tt('stats.segodnya', { v: b ? `${tt('stats.sNaKartochku', { n: b.n, v: plural(b.n, tt('startExam.kartochka'), tt('startExam.kartochki'), tt('startExam.kartochek')), v2: fmtMin(b.ms), v3: (b.ms / b.n / 1000).toFixed(1).replace('.', ',') })}` : tt('stats.escheNeZanimalsya') })}</span>
      <span>${tt('stats.zaProshlye7Dney', { wk, v: plural(wk, tt('startExam.kartochka'), tt('startExam.kartochki'), tt('startExam.kartochek')) })}</span></div>`;
  }).join('');
  const allTime = MODES.filter(m => stats[m.id]?.total).map(m => {
    const s = stats[m.id];
    return `<tr><td>${esc(m.title)}<small>${esc(m.group)}</small></td><td>${s.total}</td><td>${Math.round(100 * s.ok / s.total)}%</td><td>${progressText(m, optsFor(m))}</td></tr>`;
  }).join('');
  const t0 = totalsOf(today);
  view.innerHTML = overallHtml().replace('<a class="overall" href="#/stats">', '<div class="overall">').replace(/<div class="ovmore">.*?<\/div>\s*<\/a>/s, '</div>')
    + `<section class="stats">
      <h3>${tt('calendar.head')}</h3>
      ${calendarHtml()}
      ${statRow(tt('stats.vremyaZanyatiy'), t0.ms, k => totalsOf(k).ms, firstAct, fmtMin)}
      ${statRow(tt('stats.pravilnyhOtvetovVTrenazhere'), days[dayKey()] || 0, k => days[k] || 0, firstDay, fmtNum)}
      ${statRow(tt('stats.kartochekAnki'), t0.ankiN, k => totalsOf(k).ankiN, firstAct, fmtNum)}
      <p class="hint">${tt('stats.srednieSchitayutsyaPoProshlym')}</p>
      <h3>${tt('stats.poslednie14DneyMinut')}</h3>
      <div class="stchart">${chart}</div>
      <p class="hint center"><span class="lg pwa"></span> ${tt('stats.trenazher')} <span class="lg anki"></span> Anki</p>
      <h3>${tt('stats.segodnya2')}</h3>
      ${rows.length ? `<table class="sttab"><tr><th></th><th>${tt('stats.otvetov')}</th><th>${tt('stats.verno')}</th><th>${tt('stats.vremya')}</th></tr>${rows.join('')}</table>` : `<p class="hint">${tt('stats.segodnyaEscheNeZanimalsya')}</p>`}
      ${accs.length ? `<h3>🗂 Anki</h3>${ankiCards}` : ''}
      ${confuseStatsHtml()}
      ${allTime ? `<h3>${tt('stats.trenazherZaVseVremya')}</h3><table class="sttab"><tr><th></th><th>${tt('stats.otvetov')}</th><th>${tt('stats.verno')}</th><th>${tt('stats.vyucheno')}</th></tr>${allTime}</table>` : ''}
    </section>
    <section><h2>${tt('collectionHtml.zalFraz')}</h2>${hallHtml()}</section>`;
  bindCalendar(view);
}

const freqLabel = v => (+v ? `×${(+v).toFixed(1).replace('.', ',')}` : tt('freqLabel.vyklyuchen'));
function toastMulLabel(m) {
  const ex = readMs(['Μπράβο! Συνέχισε έτσι', tt('toastMulLabel.bravoProdolzhayVTom')], m) / 1000;
  return `${tt('toastMulLabel.primerS', { v: (+m).toFixed(1).replace('.', ','), v2: ex.toFixed(1).replace('.', ',') })}`;
}
function renderSettings(modeId) {
  const mode = MODES.find(m => m.id === modeId);
  title.textContent = mode ? `${tt('settings.nastroyki', { title: mode.title })}` : tt('settings.obschieNastroyki');
  const tts = 'speechSynthesis' in window;
  const c = cfg();
  const own = mode ? modeSettings[mode.id] || {} : null;
  const mark = k => (own && k in own ? ` <span class="own">${tt('settings.svoe')}</span>` : '');
  view.innerHTML = `
    <section class="settings">
      ${!tts ? `<p class="warn">${tt('settings.brauzerNePodderzhivaetSintez')}</p>` : ''}
      ${tts && !voices.length ? `<div class="warn">${tt('settings.voiceNotFound')}</div>` : ''}
      <p class="hint">${mode
        ? `${tt('settings.deystvuyutTolkoVUprazhnenii', { v: esc(mode.title) })} <a href="#/settings">${tt('settings.obschihNastroek')}</a>.`
        : tt('settings.obschieNastroykiDlyaVseh')}</p>
      ${mode ? '' : `<label>${tt('settings.golos')}
        <select id="voice">${voices.map(v => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === settings.voice ? 'selected' : ''}>${esc(v.name)}${v.localService ? '' : tt('settings.onlayn')}</option>`).join('') || '<option>—</option>'}</select>
      </label>`}
      <label>${tt('settings.skorostRechi')} <b id="rateV">${c.rate.toFixed(2)}</b>${mark('rate')}
        <input type="range" id="rate" min="0.5" max="1.3" step="0.05" value="${c.rate}">
      </label>
      <label class="row"><input type="checkbox" id="autoplay" ${c.autoplay ? 'checked' : ''}> ${tt('settings.proigryvatZadanieSrazu', { v: mark('autoplay') })}</label>
      ${!mode || mode.sayExOpt ? `<label class="row"><input type="checkbox" id="sayEx" ${c.sayEx ? 'checked' : ''}> ${tt('settings.vZadaniyahSoSlovami', { v: mark('sayEx') })}</label>
      <p class="hint">${tt('settings.vyklyuchiBudetZvuchatTolko')}</p>` : ''}
      <label>${tt('settings.pauzaMezhduSochetaniemI')} <b id="seqV">${tt('fmtGap.s2', { v: c.seqPause.toFixed(1) })}</b>${mark('seqPause')}
        <input type="range" id="seq" min="0" max="3" step="0.1" value="${c.seqPause}">
      </label>
      <label class="row"><input type="checkbox" id="autoNext" ${c.autoNext ? 'checked' : ''}> ${tt('settings.srazuDalshePoslePravilnogo', { v: mark('autoNext') })}</label>
      <label class="row"><input type="checkbox" id="tapNext" ${c.tapNext ? 'checked' : ''}> ${tt('settings.povtornyyTapPoLyubomu', { v: mark('tapNext') })}</label>
      <label class="row"><input type="checkbox" id="swipe" ${c.swipe ? 'checked' : ''}> ${tt('settings.svaypVlevoVpravoDo', { v: mark('swipe') })}</label>
      <p class="hint">${tt('settings.dlyaUpravleniyaOdnimPaltsem')}</p>
      <label class="row"><input type="checkbox" id="waitSpeech" ${c.waitSpeech ? 'checked' : ''}> ${tt('settings.nePereklyuchatPokaIdet', { v: mark('waitSpeech') })}</label>
      <label class="row"><input type="checkbox" id="varyRepeat" ${c.varyRepeat ? 'checked' : ''}> ${tt('settings.novyyPrimerPriPovtore', { v: mark('varyRepeat') })}</label>
      <p class="hint">${tt('settings.oshibkaVstaetVKrug', { RING_SIZE, RING_SIZE2: RING_SIZE, RING_HITS })}</p>
      <label>${tt('settings.suzhatKrug')} <b id="ringShrinkV">${ringText(c.ringShrink, tt('examResult.oshibki'), tt('examResult.oshibok'))}</b>${mark('ringShrink')}
        <input type="range" id="ringShrink" min="0" max="20" step="1" value="${c.ringShrink}">
      </label>
      <label>${tt('settings.rasshiryatKrug')} <b id="ringGrowV">${ringText(c.ringGrow, tt('settings.pravilnogo'), tt('settings.pravilnyh'))}</b>${mark('ringGrow')}
        <input type="range" id="ringGrow" min="0" max="10" step="1" value="${c.ringGrow}">
      </label>
      <p class="hint">${tt('settings.esliDolgoNePoluchaetsya', { RING_SIZE, RING_MIN, RING_SIZE2: RING_SIZE })}</p>
      <label class="row"><input type="checkbox" id="cheer" ${c.cheer ? 'checked' : ''}> ${tt('settings.podbadrivat', { v: mark('cheer') })}</label>
      <label>${tt('settings.tablichkaPrimernoKazhdye')} <b id="cheerEveryV">${c.cheerEvery}</b> ${tt('settings.otvetov', { v: mark('cheerEvery') })}
        <input type="range" id="cheerEvery" min="2" max="30" step="1" value="${c.cheerEvery}">
      </label>
      <label>${tt('settings.neChascheChem')} <b id="cheerGapV">${fmtGap(c.cheerGap)}</b>${mark('cheerGap')}
        <input type="range" id="cheerGap" min="0" max="600" step="15" value="${c.cheerGap}">
      </label>
      <p class="hint">${tt('settings.tablichkiZaSeriyuPravilnyh')}</p>
      <label class="row"><input type="checkbox" id="cheerSound" ${c.cheerSound ? 'checked' : ''}> ${tt('settings.zvukiIFanfary', { v: mark('cheerSound') })}</label>
      <label class="row"><input type="checkbox" id="dingOn" ${c.ding ? 'checked' : ''}> ${tt('settings.dzynNaPravilnyyOtvet', { v: mark('ding') })}</label>
      <p class="hint">${tt('settings.dlinaZvukaZavisitOt')}</p>
      <label>${tt('settings.skolkoDerzhatsyaTablichki')} <b id="toastV">${toastMulLabel(c.toastMul)}</b>${mark('toastMul')}
        <input type="range" id="toastMul" min="0.5" max="3" step="0.1" value="${c.toastMul}">
      </label>
      <p class="hint">${tt('settings.toastTimeHint')}</p>
      <label>${tt('settings.uchetRedkosti')} <b id="toastFreqV">${freqLabel(c.toastFreq)}</b>${mark('toastFreq')}
        <input type="range" id="toastFreq" min="0" max="2" step="0.1" value="${c.toastFreq}">
      </label>
      <p class="hint">${tt('settings.privychnyeFrazyKotoryeVidel')}</p>
      ${mode ? '' : `<button class="wide ghost2" id="testCeleb">${tt('settings.pokazatPrazdnikStrika')}</button>${collectionHtml()}`}
      <label>${tt('settings.zaderzhkaPeredSleduyuschimSchita')} <b id="delayV">${tt('fmtGap.s2', { v: c.autoNextDelay.toFixed(1) })}</b>${mark('autoNextDelay')}
        <input type="range" id="delay" min="0" max="5" step="0.1" value="${c.autoNextDelay}">
      </label>
      <button class="wide" id="test">${tt('settings.proveritGolos')}</button>
      <p class="hint" id="diag"></p>
      ${mode ? '' : appSectionHtml()}
      ${mode ? '' : `${canNotify() ? `<h2>${tt('settings.napominaniya')}</h2>
      <label class="row"><input type="checkbox" id="notify" ${notifyPrefs().on ? 'checked' : ''}> ${tt('settings.napominatPozanimatsya')}</label>
      <label>${tt('settings.voSkolkoCherezZapyatuyu')}
        <input id="notifyTimes" value="${esc(notifyPrefs().raw)}" placeholder="19:00, 21:30" inputmode="text">
      </label>
      <label class="row"><input type="checkbox" id="notifyOffer" ${notifyPrefs().offer ? 'checked' : ''}> ${tt('settings.esliVseSdelanoVse')}</label>
      <p class="hint">${tt('settings.neSdelalNormuDnya')}</p>
      <button class="wide ghost2" id="notifyTest">${tt('settings.prislatProbnoeCherez5')}</button>
      <p class="hint" id="notifyMsg"></p>` : ''}${canWidget() ? `<h2>${tt('settings.vidzhet')}</h2>
      <p class="hint">${tt('settings.widgetHint')}</p>` : ''}`}
      ${mode ? `<button class="wide ghost2" id="resetMode">${tt('settings.vernutObschieNastroyki')}</button>
        <a class="wide btnlink" href="#/mode/${mode.id}">${tt('ref.kUprazhneniyu')}</a>` : `<h2>${tt('settings.perenosMezhduBrauzerami')}</h2>
      <p class="hint">${tt('settings.eksportSohranyaetFaylSo')}</p>
      <button class="wide" id="exportBtn">${tt('settings.eksportVFayl')}</button>
      <button class="wide ghost2" id="importBtn">${tt('settings.importIzFayla')}</button>
      <input type="file" id="importFile" accept="application/json,.json" hidden>
      ${localStorage.getItem('gt.backup') ? `<button class="wide ghost2" id="undoImport">${tt('settings.otmenitPosledniyImport')}</button>` : ''}
      <p class="hint" id="ioMsg"></p>
      <button class="wide ghost" id="reset">${tt('settings.sbrositStatistiku')}</button>
      <p class="hint">${tt('settings.ustanovitKakPrilozhenieMenyu')}</p>
      <p class="hint" id="offline">${tt('settings.proveryayuOflaynRezhim')}</p>`}
    </section>`;
  const set = (k, v) => {
    if (mode) {
      (modeSettings[mode.id] ||= {})[k] = v;
      save('gt.modeSettings', modeSettings);
    } else {
      settings[k] = v;
      save('gt.settings', settings);
    }
  };
  if (!mode) $('#voice').onchange = e => { settings.voice = e.target.value; save('gt.settings', settings); };
  $('#rate').oninput = e => { set('rate', +e.target.value); $('#rateV').textContent = (+e.target.value).toFixed(2); };
  $('#autoplay').onchange = e => set('autoplay', e.target.checked);
  $('#sayEx')?.addEventListener('change', e => set('sayEx', e.target.checked));
  $('#seq').oninput = e => { set('seqPause', +e.target.value); $('#seqV').textContent = `${tt('fmtGap.s2', { v: (+e.target.value).toFixed(1) })}`; };
  $('#delay').oninput = e => { set('autoNextDelay', +e.target.value); $('#delayV').textContent = `${tt('fmtGap.s2', { v: (+e.target.value).toFixed(1) })}`; };
  $('#autoNext').onchange = e => set('autoNext', e.target.checked);
  $('#tapNext').onchange = e => set('tapNext', e.target.checked);
  $('#swipe').onchange = e => set('swipe', e.target.checked);
  $('#waitSpeech').onchange = e => set('waitSpeech', e.target.checked);
  $('#varyRepeat').onchange = e => set('varyRepeat', e.target.checked);
  $('#cheer').onchange = e => set('cheer', e.target.checked);
  $('#ringShrink').oninput = e => { set('ringShrink', +e.target.value); $('#ringShrinkV').textContent = ringText(+e.target.value, tt('examResult.oshibki'), tt('examResult.oshibok')); };
  $('#ringGrow').oninput = e => { set('ringGrow', +e.target.value); $('#ringGrowV').textContent = ringText(+e.target.value, tt('settings.pravilnogo'), tt('settings.pravilnyh')); };
  $('#cheerEvery').oninput = e => { set('cheerEvery', +e.target.value); $('#cheerEveryV').textContent = e.target.value; cheerState.next = 0; };
  $('#cheerGap').oninput = e => { set('cheerGap', +e.target.value); $('#cheerGapV').textContent = fmtGap(+e.target.value); };
  $('#toastFreq').oninput = e => { set('toastFreq', +e.target.value); $('#toastFreqV').textContent = freqLabel(+e.target.value); };
  $('#toastMul').oninput = e => { set('toastMul', +e.target.value); $('#toastV').textContent = toastMulLabel(+e.target.value); };
  if (!mode) $('#testCeleb').onclick = () => celebrate(true);
  if (!mode) {
    const nmsg = t => { const m = $('#notifyMsg'); if (m) m.textContent = t; };
    const resched = async ask => { const p = await notifyPermission(ask); if (p !== 'granted' && notifyPrefs().on) nmsg(tt('settings.netRazresheniyaNaUvedomleniya')); else nmsg(''); progressChanged(); };
    $('#notify')?.addEventListener('change', e => { settings.notify = e.target.checked; save('gt.settings', settings); resched(e.target.checked); });
    $('#notifyTimes')?.addEventListener('change', e => { settings.notifyTimes = e.target.value; save('gt.settings', settings); resched(false); });
    $('#notifyOffer')?.addEventListener('change', e => { settings.notifyOffer = e.target.checked; save('gt.settings', settings); resched(false); });
    $('#notifyTest')?.addEventListener('click', async () => { nmsg((await testNotify()) ? tt('settings.otpravlenoPridetCherez5') : tt('settings.netRazresheniyaNaUvedomleniya2')); resched(false); });
  }
  $('#cheerSound').onchange = e => { set('cheerSound', e.target.checked); if (e.target.checked) fanfare(); };
  $('#dingOn').onchange = e => { set('ding', e.target.checked); if (e.target.checked) ding(0.5); };
  if (!mode) bindAppSection($);
  if (!mode) offlineStatus();
  $('#test').onclick = () => {
    const d = $('#diag');
    const all = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    refreshVoices();
    const v = voices.find(x => x.voiceURI === settings.voice) || voices[0];
    const info = `${tt('settings.voicesCount', { length: all.length, length2: voices.length, v: v ? `${v.name}${v.localService ? '' : tt('settings.onlayn')}` : tt('settings.net') })}`;
    d.textContent = `${tt('settings.govoryu', { info })}`;
    lastSpeechError = '';
    const t0 = Date.now();
    let started = false;
    const u = new SpeechSynthesisUtterance('Καλημέρα!');
    u.lang = LANG.speech;
    if (v) u.voice = v;
    u.rate = cfg().rate;
    u.onstart = () => { started = true; d.textContent = `${tt('settings.rechNachalas', { info })}`; };
    u.onend = () => { d.textContent = `${tt('settings.rechProshlaS', { info, v: ((Date.now() - t0) / 1000).toFixed(1) })}`; };
    u.onerror = e => { d.textContent = `${tt('settings.oshibkaSinteza', { info, error: e.error })}`; };
    speechSynthesis.cancel();
    speechSynthesis.resume();
    speechSynthesis.speak(u);
    setTimeout(() => { if (!started && d.textContent.endsWith(tt('settings.govoryu2'))) d.textContent = `${tt('settings.rechNeNachalasZa', { info, speaking: speechSynthesis.speaking, pending: speechSynthesis.pending, paused: speechSynthesis.paused })}`; }, 5000);
  };
  if (mode) {
    $('#resetMode').onclick = () => { delete modeSettings[mode.id]; save('gt.modeSettings', modeSettings); renderSettings(mode.id); };
  } else {
    const msg = $('#ioMsg');
    $('#exportBtn').onclick = async () => {
      try {
        const r = await exportData();
        msg.textContent = r === 'cancel' ? tt('settings.sohranenieOtmeneno') : r === 'app' ? tt('settings.faylSohranenTudaKuda') : tt('settings.faylSohranenVZagruzki');
      } catch (err) { msg.textContent = `${tt('settings.nePoluchilosSohranit', { message: err.message })}`; }
    };
    $('#importBtn').onclick = () => $('#importFile').click();
    $('#importFile').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const text = await f.text();
        const override = confirm(tt('settings.progressBudetObedinenS'));
        const extra = await importData(text, override);
        msg.textContent = `${tt('settings.importVypolnenPerezagruzhayu', { v: extra ? ` (${extra})` : '' })}`;
        setTimeout(() => location.reload(), extra ? 2000 : 800);
      } catch (err) {
        msg.textContent = `${tt('settings.nePoluchilos', { message: err.message })}`;
      }
      e.target.value = '';
    };
    const undo = $('#undoImport');
    if (undo) undo.onclick = () => {
      if (!confirm(tt('settings.vernutVseKakBylo'))) return;
      try {
        const b = JSON.parse(localStorage.getItem('gt.backup'));
        for (const k of IO_KEYS) localStorage.removeItem(k);
        for (const [k, v] of Object.entries(b)) save(k, v);
        localStorage.removeItem('gt.backup');
        location.reload();
      } catch { msg.textContent = tt('settings.rezervnayaKopiyaPovrezhdena'); }
    };
    $('#reset').onclick = () => {
      if (!confirm(tt('settings.sbrositStatistikuIProgress'))) return;
      for (const k in stats) delete stats[k];
      for (const k in items) delete items[k];
      save('gt.stats', stats);
      save('gt.items', items);
      localStorage.removeItem('gt.anki.builtinOff');
      ensureBuiltin();
    };
  }
}

backBtn.addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = ''; });
window.addEventListener('hashchange', () => {
  clearTimeout(autoTimer);
  autoToken++;
  const r = route();
  if (session && r.id === session.mode.id && (r.name === 'ref' || r.name === 'settings')) {
    parked = session;
    if (r.name === 'ref' && !session.done) parked.cheated = true;
  } else if (!parked || r.id !== parked.mode.id) {
    parked = null;
  }
  session = null;
  render();
});
ensureBuiltin();
packReady.then(() => rememberSeen([...allLists(cheerPack()), ...allLists(notifyPack())]));
render();
if (!localStorage.getItem('gt.tour') && !Object.keys(days).length && !Object.keys(stats).length) setTimeout(() => showTour(), 400);
if (canNotify() && notifyPrefs().on && !localStorage.getItem('gt.notifyAsked')) {
  localStorage.setItem('gt.notifyAsked', '1');
  notifyPermission(true).then(progressChanged);
} else progressChanged();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
