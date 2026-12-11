import { t as tt } from '../i18n.js';
import { course } from '../ctx.js';
import { Db } from './db.js';
import { Col, NeedFullSync } from './col.js';
import { SyncClient, SyncError, ANKIWEB, nativeHttp } from './sync.js';
import { previewIntervals } from './sched.js';
import { accounts, account, saveAccounts, updateAccount, getCol, putCol, deleteAccountData, getMedia, putMedia, listMedia, clearMedia } from './store.js';
import { readPackage, writePackage } from './pkg.js';
import * as droid from './droid.js';
import { logCard } from '../activity.js';
import { logTime, timeLine, forecastLine, fastTimer, fastPrefsHtml, bindFastPrefs, markAgain, againToday } from './stats.js';
import { cheerer, celebrateCard, pickCelebrate, paceDing, settings as cheerBase } from '../cheer/cheer.js';

const CHEER_KEY = 'gt.anki.cheerCfg';
const STEP_SETS = { rare: [10, 25, 50, 100, 150, 200, 300, 400, 500], ten: 'every10', five: 'every5', off: [] };
function ankiCheerCfg() {
  let own = {};
  try { own = JSON.parse(localStorage.getItem(CHEER_KEY)) || {}; } catch {}
  const c = { ...cheerBase(), cheerEvery: 15, cheerGap: 180, steps: 'rare', between: true, ...own };
  if (c.between) c.hold = (el, ms) => { held = { el, ms: c.betweenAuto === false ? 0 : ms, at: Date.now() }; };
  const set = STEP_SETS[c.steps] ?? STEP_SETS.rare;
  c.streakAt = Array.isArray(set) ? (n) => set.includes(n) || (set.length > 0 && n > set[set.length - 1] && n % 100 === 0) : set === 'every10' ? (n) => n % 10 === 0 : (n) => n % 5 === 0;
  return c;
}
let held = null;
function betweenCards() {
  const h = held;
  held = null;
  if (!h || Date.now() - h.at > 60000) return null;
  return new Promise((res) => {
    let done = false;
    const go = () => { if (done) return; done = true; clearTimeout(tm); document.onkeydown = null; res(); };
    ui.view.innerHTML = `<div class="between"><div class="betweenMsg"></div><button class="wide" id="betweenGo">${tt('showTour.dalshe')}</button><p class="hint center">${tt('anki.betweenCards.nazhmiVLyubomMeste')}</p></div>`;
    ui.view.querySelector('.betweenMsg').append(h.el);
    ui.view.querySelector('.between').addEventListener('click', go);
    document.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(); } };
    const tm = h.ms ? setTimeout(go, h.ms + 1500) : 0;
  });
}
const ankiCheer = cheerer('gt.anki.cheer');
const cheerAnswer = (ok) => { if (ok && cheerBase().ding) paceDing('gt.anki.dingLog'); return ankiCheer.answer(ok, { cfg: ankiCheerCfg() }); };
const progress = () => dispatchEvent(new Event('gt:progress'));
function deckDone(count, name) {
  if (count && ankiCheerCfg().cheer) celebrateCard(pickCelebrate('deckDone'), { num: count, numLabel: count === 1 ? tt('anki.deckDone.kartochkaZaPodhod') : count < 5 ? tt('anki.deckDone.kartochkiZaPodhod') : tt('anki.deckDone.kartochekZaPodhod'), small: name, cfg: ankiCheerCfg() });
}
function cheerPrefsHtml() {
  const c = ankiCheerCfg();
  return `<h3>${tt('anki.cheerPrefsHtml.podbadrivanieVAnki')}</h3>
    <label class="row"><input type="checkbox" id="chOn" ${c.cheer ? 'checked' : ''}> ${tt('anki.cheerPrefsHtml.pokazyvatTablichki')}</label>
    <label class="row"><input type="checkbox" id="chBetween" ${c.between ? 'checked' : ''}> ${tt('anki.cheerPrefsHtml.tablichkaOtdelnymEkranomMezhdu')}</label>
    <label class="row"><input type="checkbox" id="chBetweenAuto" ${c.betweenAuto !== false ? 'checked' : ''}> ${tt('anki.cheerPrefsHtml.samaPerehoditKSleduyuschey')}</label>
    <label>${tt('anki.cheerPrefsHtml.tablichkiZaSeriyuHorosho')}
      <select id="chSteps">${[['rare', '10, 25, 50, 100, 150…'], ['ten', tt('anki.cheerPrefsHtml.kazhdye10')], ['five', tt('anki.cheerPrefsHtml.kazhdye5')], ['off', tt('anki.cheerPrefsHtml.nePokazyvat')]].map(([v, l]) => `<option value="${v}" ${c.steps === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </label>
    <label>${tt('anki.cheerPrefsHtml.obychnayaPohvalaNeRanshe')} <b id="chEveryV">${c.cheerEvery}</b> ${tt('startExam.kartochek')}
      <input type="range" id="chEvery" min="3" max="60" step="1" value="${c.cheerEvery}">
    </label>
    <label>${tt('anki.cheerPrefsHtml.iNeChascheChem')} <b id="chGapV">${tt('fmtMin.min2', { v: Math.round(c.cheerGap / 60 * 10) / 10 })}</b>
      <input type="range" id="chGap" min="0" max="1200" step="30" value="${c.cheerGap}">
    </label>
    <p class="hint">${tt('anki.cheerPrefsHtml.tablichkiZaSeriiPokazyvayutsya')}</p>`;
}
function bindCheerPrefs() {
  const $ = (q) => ui.view.querySelector(q);
  const set = (k, v) => { let o = {}; try { o = JSON.parse(localStorage.getItem(CHEER_KEY)) || {}; } catch {} o[k] = v; localStorage.setItem(CHEER_KEY, JSON.stringify(o)); };
  $('#chOn').onchange = (e) => set('cheer', e.target.checked);
  $('#chBetween').onchange = (e) => set('between', e.target.checked);
  $('#chBetweenAuto').onchange = (e) => set('betweenAuto', e.target.checked);
  $('#chSteps').onchange = (e) => set('steps', e.target.value);
  $('#chEvery').oninput = (e) => { set('cheerEvery', +e.target.value); $('#chEveryV').textContent = e.target.value; ankiCheer.state.next = 0; };
  $('#chGap').oninput = (e) => { set('cheerGap', +e.target.value); $('#chGapV').textContent = `${tt('fmtMin.min2', { v: Math.round(+e.target.value / 60 * 10) / 10 })}`; };
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cols = new Map();
const saveTimers = new Map();
let ui = null;
let busy = false;

function dark() { return matchMedia('(prefers-color-scheme: dark)').matches; }

async function openCol(acc) {
  if (cols.has(acc.id)) return cols.get(acc.id);
  const bytes = await getCol(acc.id);
  if (!bytes) return null;
  return attach(acc.id, new Col(await Db.open(bytes)));
}
function attach(id, col) {
  const old = cols.get(id);
  if (old && old !== col) try { old.db.close(); } catch {}
  col.onChange = () => schedulePersist(id);
  col.newCap = account(id)?.newCap ?? null;
  cols.set(id, col);
  return col;
}
function schedulePersist(id, ms = 1500) {
  clearTimeout(saveTimers.get(id));
  saveTimers.set(id, setTimeout(() => persist(id), ms));
}
async function persist(id) {
  clearTimeout(saveTimers.get(id));
  saveTimers.delete(id);
  const col = cols.get(id);
  if (col) await putCol(id, col.db.export());
  if (col && id === BUILTIN_ID) updateAccount(id, { savedAt: Date.now() });
  cacheCounts(id);
}
function cacheCounts(id) {
  const col = cols.get(id);
  if (!col) return;
  try {
    const roots = col.decks().filter((d) => !d.filtered && !d.name.includes('::'));
    const t = { new: 0, learn: 0, review: 0 };
    for (const d of roots) { const c = col.counts(d.id); t.new += c.new; t.learn += c.learn; t.review += c.review; }
    if (col.newCap != null) t.new = Math.min(t.new, Math.max(0, col.newCap - col.introducedToday()));
    updateAccount(id, { counts: t, countsAt: Date.now(), pending: col.pendingCount() });
  } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') for (const id of saveTimers.keys()) persist(id);
});
addEventListener('hashchange', () => { if (location.hash.includes('/study/')) return; stopSound(); clearSwipe(); });
window.__beforeNativeReload = () => Promise.all([...saveTimers.keys()].map((id) => persist(id)).concat(flushDroid().catch(() => {})));

function client(acc) {
  const c = new SyncClient(acc.server || ANKIWEB, acc.hkey || '');
  c.onEndpoint = (base) => updateAccount(acc.id, { server: base });
  return c;
}

const transportOk = (acc) => !!nativeHttp() || (acc.server && !/ankiweb\.net/.test(acc.server));

export function render(parts, ctx) {
  ui = ctx;
  const [id, viewName, arg] = parts;
  if (!id || id === 'new') {
    ui.settings(null);
    if (viewName === 'web') return renderNew();
    if (viewName === 'file') return renderNewFile();
    if (viewName === 'droid') return renderNewDroid();
    if (viewName === 'builtin') return enableBuiltin();
    return renderChoose();
  }
  const acc = account(id);
  if (!acc) { ctx.view.innerHTML = `<p>${tt('anki.transportOk.takogoAnkiBlokaNet')}</p><a class="btnlink" href="#/">${tt('anki.transportOk.naGlavnuyu')}</a>`; ctx.title('Anki'); return; }
  ctx.title(acc.name);
  ctx.settings(`#/anki/${acc.id}/settings`);
  if (acc.kind === 'ankidroid') {
    if (viewName === 'study') return renderDroidStudy(acc, arg);
    if (viewName === 'settings') return renderDroidSettings(acc);
    return renderDroidDecks(acc);
  }
  if (viewName === 'study') return renderStudy(acc, arg === 'all' ? 'all' : +arg);
  if (viewName === 'add') return renderAdd(acc);
  if (viewName === 'settings') return renderSettings(acc);
  if (viewName === 'login') return renderLogin(acc);
  return renderDecks(acc);
}

function formRow(label, html) { return `<label>${label}${html}</label>`; }

const isWeb = (acc) => !acc.kind || acc.kind === 'ankiweb';
export const BUILTIN_ID = 'builtin';
export const BUILTIN_OFF = 'gt.anki.builtinOff';
const BUILTIN_URL = course.deck ? course.rel(course.deck.url) : '';
const BUILTIN_NAME = course.deck?.name || '';
const hasDroid = () => accounts().some((a) => a.kind === 'ankidroid');

async function fetchBuiltin(msg) {
  msg(tt('anki.fetchBuiltin.skachivayuKolodu45'));
  const r = await fetch(BUILTIN_URL);
  if (!r.ok) throw new Error(`${tt('anki.fetchBuiltin.neSkachalasKoloda', { status: r.status })}`);
  return r.blob();
}
async function installBuiltin(acc, msg) {
  const blob = await fetchBuiltin(msg);
  await importInto(acc.id, blob, msg);
  updateAccount(acc.id, { mediaMissing: false });
}
async function restoreBuiltinMedia(acc, msg) {
  const pkg = readPackage(new Uint8Array(await (await fetchBuiltin(msg)).arrayBuffer()));
  let i = 0;
  for (const m of pkg.media) {
    if (++i % 20 === 0) msg(`${tt('anki.restoreBuiltinMedia.audioIz', { i, length: pkg.media.length })}`);
    await putMedia(acc.id, m.name, new Blob([m.data], { type: mimeOf(m.name) }));
  }
  updateAccount(acc.id, { mediaMissing: false });
}
function enableBuiltin() {
  localStorage.removeItem(BUILTIN_OFF);
  if (!account(BUILTIN_ID)) saveAccounts([...accounts(), { id: BUILTIN_ID, kind: 'local', builtin: true, name: BUILTIN_NAME, created: Date.now() }]);
  location.replace(`#/anki/${BUILTIN_ID}`);
}

function renderChoose() {
  ui.title(tt('anki.choose.podklyuchitAnki'));
  const native = !!droid.plugin();
  ui.view.innerHTML = `<div class="tiles">
    ${account(BUILTIN_ID) ? '' : `<a class="tile" href="#/anki/new/builtin"><b>${tt('anki.choose.vstroennayaKoloda')}</b><span>${tt('anki.choose.builtinAbout', { BUILTIN_NAME, v: hasDroid() ? tt('anki.choose.uTebyaUzhePodklyuchen') : '' })}</span><i>&nbsp;</i></a>`}
    <a class="tile" href="#/anki/new/droid"><b>📱 AnkiDroid</b><span>${native ? tt('anki.choose.uchitKolodyIzAnkidroid') : tt('anki.choose.dostupnoTolkoVPrilozhenii')}</span><i>&nbsp;</i></a>
    <a class="tile" href="#/anki/new/file"><b>${tt('anki.choose.izFayla')}</b><span>${tt('anki.choose.importApkgIliColpkg')}</span><i>&nbsp;</i></a>
    <a class="tile" href="#/anki/new/web"><b>☁️ AnkiWeb</b><span>${tt('anki.choose.vhodPoLoginuI')}</span><i>&nbsp;</i></a>
  </div>`;
}

function renderNew() {
  ui.title(tt('anki.new.podklyuchitAnkiweb'));
  ui.settings(null);
  const noNative = !nativeHttp();
  ui.view.innerHTML = `<div class="settings anki-form">
    ${noNative ? `<p class="warn">${tt('anki.new.sinhronizatsiyaSAnkiwebRabotaet')}</p>` : ''}
    ${formRow(tt('anki.new.nazvanieBloka'), tt('anki.new.nameInput'))}
    ${formRow(tt('anki.new.loginAnkiwebEmail'), '<input id="aUser" type="email" autocomplete="username" autocapitalize="off">')}
    ${formRow(tt('anki.new.parol'), '<input id="aPass" type="password" autocomplete="current-password">')}
    <details><summary>${tt('anki.new.serverSinhronizatsii')}</summary>${formRow(tt('anki.new.adres'), `<input id="aServer" value="${ANKIWEB}" autocapitalize="off">`)}<p class="hint">${tt('anki.new.ostavAnkiwebEsliNe')}</p></details>
    <p class="hint">${tt('anki.new.parolNeSohranyaetsyaPrilozhenie')}</p>
    <button class="wide" id="aGo">${tt('anki.new.podklyuchitISkachatKolody')}</button>
    <p class="hint" id="aMsg"></p>
  </div>`;
  const msg = (t) => { ui.view.querySelector('#aMsg').textContent = t; };
  ui.view.querySelector('#aGo').onclick = async () => {
    const name = ui.view.querySelector('#aName').value.trim() || 'Anki';
    const user = ui.view.querySelector('#aUser').value.trim();
    const pass = ui.view.querySelector('#aPass').value;
    const server = ui.view.querySelector('#aServer').value.trim() || ANKIWEB;
    if (!user || !pass) return msg(tt('anki.new.nuzhnyLoginIParol'));
    const btn = ui.view.querySelector('#aGo');
    btn.disabled = true;
    try {
      msg(tt('anki.new.vhozhu'));
      const c = new SyncClient(server);
      await c.login(user, pass);
      const acc = { id: 'a' + Date.now().toString(36), name, user, hkey: c.hkey, server: c.base, created: Date.now() };
      msg(tt('anki.new.skachivayuKollektsiyu'));
      const bytes = await c.download();
      const col = attach(acc.id, new Col(await Db.open(bytes)));
      col.run('update col set ls=mod');
      saveAccounts([...accounts(), { ...acc, lastSync: Date.now() }]);
      await persist(acc.id);
      location.replace(`#/anki/${acc.id}`);
    } catch (e) {
      msg(tt('feedbackUrl.oshibka') + e.message);
      btn.disabled = false;
    }
  };
}

function renderLogin(acc) {
  ui.view.innerHTML = `<div class="settings anki-form">
    <p>${tt('anki.login.vhodDlyaUstarelIli', { v: esc(acc.name) })}</p>
    ${formRow(tt('anki.login.login'), `<input id="aUser" value="${esc(acc.user || '')}" autocapitalize="off">`)}
    ${formRow(tt('anki.new.parol'), '<input id="aPass" type="password" autocomplete="current-password">')}
    <button class="wide" id="aGo">${tt('anki.login.voyti')}</button><p class="hint" id="aMsg"></p></div>`;
  ui.view.querySelector('#aGo').onclick = async () => {
    try {
      const c = client(acc);
      await c.login(ui.view.querySelector('#aUser').value.trim(), ui.view.querySelector('#aPass').value);
      updateAccount(acc.id, { hkey: c.hkey, user: ui.view.querySelector('#aUser').value.trim() });
      location.replace(`#/anki/${acc.id}`);
    } catch (e) { ui.view.querySelector('#aMsg').textContent = tt('feedbackUrl.oshibka') + e.message; }
  };
}

function statHtml(acc, fc) {
  return `<p class="anki-stat">${timeLine(acc.id)}<br><span id="ankiFc">${fc}</span></p>`;
}
function fileForecast(col) {
  try {
    const left = col.val('select count() from cards where type=0 and queue<>-1') || 0;
    const intro = col.val('select count() from cards c where c.type<>0 and (select min(id) from revlog where cid=c.id) >= ?', [Date.now() - 7 * 864e5]) || 0;
    return forecastLine(left, intro, 7);
  } catch { return ''; }
}

function when(ts) {
  if (!ts) return tt('ringText.nikogda');
  const d = new Date(ts);
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

async function renderDecks(acc) {
  ui.view.innerHTML = `<p class="hint center">${tt('anki.importInto.otkryvayuKollektsiyu')}</p>`;
  const col = await openCol(acc);
  if (acc.builtin && (!col || acc.mediaMissing)) {
    ui.view.innerHTML = `<p class="hint center" id="syncMsg">${tt('anki.decks.gotovlyuVstroennuyuKolodu')}</p>`;
    const m = (t) => { const b = ui.view.querySelector('#syncMsg'); if (b) b.textContent = t; };
    try {
      if (!col) await installBuiltin(acc, m);
      else await restoreBuiltinMedia(acc, m);
      return renderDecks(account(acc.id));
    } catch (e) {
      ui.view.innerHTML = `<p class="warn">${tt('anki.decks.nePoluchilos', { v: esc(e.message) })}</p><button class="wide" id="retry">${tt('anki.decks.poprobovatEscheRaz')}</button>`;
      ui.view.querySelector('#retry').onclick = () => renderDecks(account(acc.id));
      return;
    }
  }
  if (!col) {
    ui.view.innerHTML = `<p>${tt('anki.decks.kollektsiiNaUstroystveNet')}</p><button class="wide" id="dl">${tt('anki.decks.skachatSServera')}</button><p class="hint" id="syncMsg"></p>`;
    ui.view.querySelector('#dl').onclick = () => fullSync(acc, null, 'download');
    return;
  }
  const decks = col.decks().filter((d) => !d.filtered);
  const rows = decks.map((d) => {
    const c = col.counts(d.id);
    const depth = d.name.split('::').length - 1;
    return `<a class="deck" href="#/anki/${acc.id}/study/${d.id}" style="padding-left:${12 + depth * 18}px"><span>${esc(d.name.split('::').pop())}</span><b class="n new">${c.new}</b><b class="n lrn">${c.learn}</b><b class="n rev">${c.review}</b></a>`;
  }).join('');
  const pending = col.pendingCount();
  const fc = fileForecast(col);
  if (!isWeb(acc)) {
    const head = acc.builtin ? `${tt('anki.decks.vstroennayaKoloda', { v: acc.moved ? ' · ' + esc(acc.moved) : '' })}` : `${tt('anki.decks.izFayla', { v: acc.imported ? ' · ' + esc(acc.imported) : '' })}`;
    ui.view.innerHTML = `<div class="syncbar"><span>${head}</span><a class="reflink" href="#/anki/${acc.id}/settings">⇅ ${acc.builtin ? tt('anki.decks.ankidroidFayl') : tt('anki.decks.importEksport')}</a></div>
      ${acc.builtin && hasDroid() ? `<p class="warn">${tt('anki.decks.podklyuchenIAnkidroidEsli')}</p>` : ''}
      <div class="decks"><div class="deck head"><span>${tt('anki.decks.koloda')}</span><b class="n new">${tt('anki.decks.nov')}</b><b class="n lrn">${tt('anki.decks.izuch')}</b><b class="n rev">${tt('anki.decks.povt')}</b></div>${rows || `<p class="hint">${tt('anki.decks.kolodNet')}</p>`}</div>
      ${rows ? `<a class="wide btnlink" href="#/anki/${acc.id}/study/all">${tt('anki.decks.vseKolodyPodryad')}</a>` : ''}
      ${statHtml(acc, fc)}
      <a class="wide btnlink2" href="#/anki/${acc.id}/add">${tt('anki.decks.dobavitKartochku')}</a>
      <p class="hint">${tt('anki.decks.kartochek', { v: col.useFsrs ? tt('anki.decks.planirovschikFsrs') : tt('anki.decks.planirovschikSm2'), v2: col.val('select count() from cards') })}</p>`;
    cacheCounts(acc.id);
    progress();
    return;
  }
  ui.view.innerHTML = `<div class="syncbar"><span id="syncState">${syncStateText(acc, pending)}</span><button id="syncBtn" ${transportOk(acc) ? '' : 'disabled'}>${tt('anki.decks.sinhr')}</button></div>
    <p class="hint" id="syncMsg"></p>
    <div class="decks"><div class="deck head"><span>${tt('anki.decks.koloda')}</span><b class="n new">${tt('anki.decks.nov')}</b><b class="n lrn">${tt('anki.decks.izuch')}</b><b class="n rev">${tt('anki.decks.povt')}</b></div>${rows || `<p class="hint">${tt('anki.decks.kolodNet')}</p>`}</div>
    ${rows ? `<a class="wide btnlink" href="#/anki/${acc.id}/study/all">${tt('anki.decks.vseKolodyPodryad')}</a>` : ''}
      ${statHtml(acc, fc)}
    <a class="wide btnlink2" href="#/anki/${acc.id}/add">${tt('anki.decks.dobavitKartochku')}</a>
    <p class="hint">${tt('anki.decks.kartochek2', { v: col.useFsrs ? tt('anki.decks.planirovschikFsrs') : tt('anki.decks.planirovschikSm2'), v2: col.val('select count() from cards'), v3: transportOk(acc) ? '' : tt('anki.decks.sinhronizatsiyaDostupnaTolkoV') })}</p>`;
  ui.view.querySelector('#syncBtn').onclick = () => doSync(acc);
  cacheCounts(acc.id);
  if (transportOk(acc) && !busy && Date.now() - (acc.lastSyncTry || 0) > 10 * 60e3) doSync(acc, true);
}

function syncStateText(acc, pending) {
  return `${tt('anki.syncStateText.sinhronizatsiya', { v: when(acc.lastSync), v2: pending ? ` ${tt('anki.syncStateText.neOtpravleno', { pending })}` : '' })}`;
}

async function doSync(acc, auto = false) {
  if (busy) return;
  busy = true;
  const here = location.hash;
  const msg = (t) => { const el = document.querySelector('#syncMsg'); if (el && location.hash === here) el.textContent = t; };
  const btn = document.querySelector('#syncBtn');
  if (btn) btn.disabled = true;
  updateAccount(acc.id, { lastSyncTry: Date.now() });
  try {
    const col = await openCol(acc);
    msg(tt('anki.doSync.sinhronizatsiya'));
    const r = await col.normalSync(client(acc), (t) => msg(t));
    updateAccount(acc.id, { lastSync: Date.now() });
    await persist(acc.id);
    busy = false;
    if (location.hash === here) await renderDecks(account(acc.id));
    msg(r.kind === 'none' ? tt('anki.doSync.vseUzheSinhronizirovano') : `${tt('anki.doSync.gotovoPoluchenoOtpravleno', { got: r.got, sent: r.sent })}`);
    if (r.msg) msg(r.msg);
  } catch (e) {
    busy = false;
    if (e instanceof SyncError && e.status === 403) { location.hash = `#/anki/${acc.id}/login`; return; }
    if (e instanceof NeedFullSync) return askFull(acc, e.message, auto);
    msg((auto ? tt('anki.doSync.avtosinhronizatsiyaNeUdalas') : tt('feedbackUrl.oshibka')) + e.message);
    if (btn) btn.disabled = false;
  }
}

async function askFull(acc, reason, auto) {
  const col = cols.get(acc.id);
  const m = col?.meta;
  const localClean = !m || m.mod === m.ls || !col.pendingCount();
  if (localClean) return fullSync(acc, reason, 'download');
  const box = document.querySelector('#syncMsg');
  if (!box) return;
  box.innerHTML = `<span class="warn">${tt('anki.askFull.nuzhnaPolnayaSinhronizatsiyaNa', { v: esc(reason) })}</span>
    <button class="wide" id="fsDown">${tt('anki.askFull.vzyatSServeraIzmeneniya')}</button>
    <button class="wide ghost2" id="fsUp">${tt('anki.askFull.otpravitSTelefonaZamenit')}</button>`;
  box.querySelector('#fsDown').onclick = () => fullSync(acc, reason, 'download');
  box.querySelector('#fsUp').onclick = () => { if (confirm(tt('anki.askFull.kollektsiyaNaServereBudet'))) fullSync(acc, reason, 'upload'); };
}

async function fullSync(acc, reason, dir) {
  if (busy) return;
  busy = true;
  const msg = (t) => { const el = document.querySelector('#syncMsg'); if (el) el.textContent = t; };
  try {
    const c = client(acc);
    if (dir === 'download') {
      msg(tt('anki.fullSync.skachivayuKollektsiyuTselikom'));
      const bytes = await c.download();
      const col = attach(acc.id, new Col(await Db.open(bytes)));
      col.run('update col set ls=mod');
    } else {
      msg(tt('anki.fullSync.otpravlyayuKollektsiyuTselikom'));
      const col = await openCol(acc);
      col.prepareUpload();
      await c.upload(col.db.export());
    }
    updateAccount(acc.id, { lastSync: Date.now(), lastSyncTry: Date.now() });
    await persist(acc.id);
    busy = false;
    await renderDecks(account(acc.id));
    msg(dir === 'download' ? tt('anki.fullSync.kollektsiyaSkachanaSServera') : tt('anki.fullSync.kollektsiyaOtpravlenaNaServer'));
  } catch (e) {
    busy = false;
    if (e instanceof SyncError && e.status === 403) { location.hash = `#/anki/${acc.id}/login`; return; }
    msg(tt('feedbackUrl.oshibka') + e.message);
  }
}

const CARD_BASE = `html,body{margin:0;padding:0}body{padding:12px 10px 16px;font:20px/1.4 Roboto,system-ui,-apple-system,sans-serif;text-align:center;overflow-wrap:anywhere;-webkit-text-size-adjust:100%}img{max-width:100%;height:auto}.cloze{font-weight:700;color:#1f5fa8}hr#answer{border:0;border-top:1px solid #8884;margin:14px 0}`;
const CARD_DARK = `html,body,.card{background:transparent!important;color:#e8ebef!important}.cloze{color:#6ea8ec!important}a{color:#6ea8ec}`;
const CARD_DARK_SOFT = `html{background:transparent}body{color:#e8ebef}.cloze{color:#6ea8ec}a{color:#6ea8ec}`;

function grade(face, box, times, again, good, tap = replaySound, fast = null) {
  face.dataset.revealed = '1';
  const live = () => !!fast && fast.timer.on && fast.timer.left() > 0;
  const hintText = () => live() ? tt('anki.grade.pokaIdetTaymerVpravo') : tt('anki.grade.smahniKartochkuVpravoHorosho');
  const easyBtn = live() ? `<button class="a4" data-g="2"><small>${esc(fast.time)}</small>${tt('anki.grade.otlichno')} <b class="cd">${(fast.timer.left() / 1000).toFixed(1)}</b></button>` : '';
  box.innerHTML = `<div class="anki-ans${easyBtn ? ' three' : ''}"><button class="a1" data-g="0"><small>${esc(times[0])}</small>${tt('anki.grade.snova')}</button><button class="a3" data-g="1"><small>${esc(times[1])}</small>${tt('anki.grade.horosho', { v: easyBtn ? '' : ' →' })}</button>${easyBtn}</div>
    <p class="hint center swipe-hint">${hintText()}</p>`;
  let done = false, tick = null;
  const fire = (g) => { if (done) return; done = true; clearInterval(tick); (g === 2 ? fast.easy : g === 1 ? good : again)(); };
  const right = () => fire(live() ? 2 : 1);
  if (easyBtn) {
    const ans = box.querySelector('.anki-ans'), cd = box.querySelector('.cd');
    tick = setInterval(() => {
      if (!box.isConnected || done) { clearInterval(tick); return; }
      const l = fast.timer.left();
      if (l > 0) { cd.textContent = (l / 1000).toFixed(1); return; }
      clearInterval(tick);
      box.querySelector('.a4')?.remove();
      ans.classList.remove('three');
      box.querySelector('.a3').textContent = '';
      box.querySelector('.a3').innerHTML = `<small>${esc(times[1])}</small>${tt('anki.grade.horosho2')}`;
      box.querySelector('.swipe-hint').textContent = hintText();
    }, 100);
  }
  box.querySelectorAll('button').forEach((b) => b.onclick = () => fire(+b.dataset.g));
  swipeable(face, () => fire(0), right, true, tap);
  return (e) => {
    if (e.key === 'ArrowLeft' || e.key === '1') fire(0);
    else if (e.key === '4') { if (live()) fire(2); }
    else if (e.key === '2' || e.key === '3') fire(1);
    else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); right(); }
  };
}

const SWIPE_KEY = 'gt.anki.swipe';
function swipeLevel() {
  const v = +localStorage.getItem(SWIPE_KEY);
  return v >= 1 && v <= 10 ? v : 7;
}
function swipeThreshold() {
  return Math.round(84 * Math.pow(0.8, swipeLevel() - 1));
}

let swipeOff = null;
function clearSwipe() {
  if (swipeOff) { swipeOff(); swipeOff = null; }
  document.documentElement.style.touchAction = '';
  native()?.setGestureExclusion?.({ rects: [] }).catch(() => {});
}
const native = () => globalThis.Capacitor?.Plugins?.Content || null;

function excludeEdges(el) {
  const p = native();
  if (!p?.setGestureExclusion) return;
  const r = (document.querySelector('#act') || el).getBoundingClientRect();
  const mid = Math.max(100, Math.min(innerHeight - 100, r.top + r.height / 2));
  const top = Math.max(0, mid - 100);
  p.setGestureExclusion({ rects: [{ x: 0, y: top, w: innerWidth, h: 200 }] }).catch(() => {});
}

function swipeable(el, onLeft, onRight, fly = true, onTap = null) {
  clearSwipe();
  const root = document.documentElement;
  root.style.touchAction = 'pan-y';
  excludeEdges(el);
  let start = null, dx = 0, dy = 0;
  const width = () => el.offsetWidth || root.clientWidth || 360;
  const reset = () => {
    el.style.transition = 'transform .15s ease-out';
    el.style.transform = '';
    el.style.setProperty('--sw', 0);
    el.removeAttribute('data-dir');
    setTimeout(() => { el.style.transition = ''; }, 160);
  };
  const begin = (x, y, target) => {
    if (!el.isConnected) { clearSwipe(); return; }
    if (target?.closest?.('input,textarea,select,a[href]')) { start = null; return; }
    start = { x, y, t: Date.now(), tap: !!onTap && !target?.closest?.('button,label,summary,details,.reflink,#snd,header,nav') }; dx = dy = 0;
  };
  const move = (x, y) => {
    if (!start) return;
    dx = x - start.x; dy = y - start.y;
    const th = swipeThreshold();
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 6) {
      el.style.transform = `translateX(${dx}px) rotate(${dx / width() * 8}deg)`;
      el.dataset.dir = fly ? (dx > 0 ? 'good' : 'again') : 'show';
      el.style.setProperty('--sw', Math.min(1, Math.abs(dx) / th));
    } else if (el.dataset.dir) reset();
  };
  const finish = (x, y) => {
    if (!start) return;
    dx = x - start.x; dy = y - start.y;
    const long = Date.now() - start.t > 1500;
    const tap = start.tap && Date.now() - start.t < 450 && Math.abs(dx) < 10 && Math.abs(dy) < 10;
    start = null;
    if (tap) { if (el.dataset.dir || el.style.transform) reset(); onTap(); return; }
    const hit = !long && Math.abs(dx) > swipeThreshold() && Math.abs(dx) > Math.abs(dy);
    if (!hit) { if (el.dataset.dir || el.style.transform) reset(); return; }
    const go = dx > 0 ? onRight : onLeft;
    if (!fly) { reset(); go(); return; }
    clearSwipe();
    el.onclick = null;
    const w = width();
    el.style.transition = 'transform .16s ease-in';
    el.style.transform = `translateX(${Math.sign(dx) * w * 1.4}px) rotate(${Math.sign(dx) * 12}deg)`;
    setTimeout(go, 140);
  };
  const ts = (e) => { if (e.touches.length === 1) begin(e.touches[0].clientX, e.touches[0].clientY, e.target); else { start = null; reset(); } };
  const tm = (e) => { const t = e.touches[0]; if (t) move(t.clientX, t.clientY); };
  const te = (e) => { if (e.touches.length) return; const t = e.changedTouches[0]; if (t) finish(t.clientX, t.clientY); };
  const tc = () => { start = null; reset(); };
  const pd = (e) => { if (e.pointerType === 'mouse' && e.button === 0) begin(e.clientX, e.clientY, e.target); };
  const pm = (e) => { if (e.pointerType === 'mouse') move(e.clientX, e.clientY); };
  const pu = (e) => { if (e.pointerType === 'mouse') finish(e.clientX, e.clientY); };
  const opt = { passive: true };
  document.addEventListener('touchstart', ts, opt);
  document.addEventListener('touchmove', tm, opt);
  document.addEventListener('touchend', te, opt);
  document.addEventListener('touchcancel', tc, opt);
  document.addEventListener('pointerdown', pd);
  document.addEventListener('pointermove', pm);
  document.addEventListener('pointerup', pu);
  swipeOff = () => {
    document.removeEventListener('touchstart', ts, opt);
    document.removeEventListener('touchmove', tm, opt);
    document.removeEventListener('touchend', te, opt);
    document.removeEventListener('touchcancel', tc, opt);
    document.removeEventListener('pointerdown', pd);
    document.removeEventListener('pointermove', pm);
    document.removeEventListener('pointerup', pu);
  };
}

function swipePrefsHtml() {
  return `<h3>${tt('anki.swipePrefsHtml.chuvstvitelnostSmahov')}</h3>
    <label class="row">${tt('anki.swipePrefsHtml.tugo')} <input type="range" id="swLvl" min="1" max="10" step="1" value="${swipeLevel()}" style="flex:1"> ${tt('anki.swipePrefsHtml.chutko')}</label>
    <div class="anki-card swipe-pad" id="swPad"><p>${tt('anki.swipePrefsHtml.poprobuySmahnutZdesIli')}</p></div>
    <p class="hint center" id="swRes">${tt('anki.swipePrefsHtml.urovenIz10Porog', { swipeLevel: swipeLevel(), swipeThreshold: swipeThreshold() })}</p>`;
}
function bindSwipePrefs() {
  const pad = ui.view.querySelector('#swPad'), res = ui.view.querySelector('#swRes');
  const arm = () => swipeable(pad, () => hit(tt('anki.bindSwipePrefs.vlevo')), () => hit(tt('anki.bindSwipePrefs.vpravo')), false);
  const hit = (t) => { res.textContent = `${tt('anki.bindSwipePrefs.zaschitanoUrovenPorogPx', { t, swipeLevel: swipeLevel(), swipeThreshold: swipeThreshold() })}`; arm(); };
  ui.view.querySelector('#swLvl').oninput = (e) => { localStorage.setItem(SWIPE_KEY, e.target.value); res.textContent = `${tt('anki.bindSwipePrefs.urovenIz10Porog', { value: e.target.value, swipeThreshold: swipeThreshold() })}`; };
  arm();
}

function frontSounds(html) {
  const i = html.search(/<hr[^>]*id=["']?answer/i);
  return i < 0 ? [] : sounds(html.slice(0, i)).sounds;
}

function sounds(html) {
  const list = [];
  const out = html.replace(/\[sound:([^\]]+)\]/g, (_, f) => { list.push(f); return ''; });
  return { html: out, sounds: list };
}

function cardFrame(html, css) {
  const f = document.createElement('iframe');
  f.className = 'anki-frame';
  f.setAttribute('sandbox', 'allow-same-origin');
  const isDark = dark();
  const ownNight = /night_?mode/i.test(css || '');
  f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${CARD_BASE}${isDark && ownNight ? CARD_DARK_SOFT : ''}${css || ''}${isDark && !ownNight ? CARD_DARK : ''}</style></head><body class="card${isDark ? ' nightMode night_mode' : ''}">${html}</body></html>`;
  const fit = () => { try { const d = f.contentDocument; if (d?.body) f.style.height = Math.max(110, Math.ceil(d.body.getBoundingClientRect().height)) + "px"; } catch {} };
  f.onload = () => { fit(); setTimeout(fit, 300); try { f.contentDocument.querySelectorAll('img').forEach((i) => i.addEventListener('load', fit)); } catch {} };
  return f;
}

async function renderStudy(acc, did) {
  const col = await openCol(acc);
  if (!col) return renderDecks(acc);
  const everything = did === 'all';
  const roots = everything ? col.decks().filter((d) => !d.filtered && !d.name.includes('::')).map((d) => d.id) : [did];
  const deck = everything ? null : col.deck(did);
  ui.title(everything ? tt('anki.study.vseKolody') : deck ? deck.name.split('::').pop() : acc.name);
  let undo = null, undoId = 0, answered = 0, partied = false;
  let last = 0;
  const goBack = () => { if (!undo) return; col.undo(undo); undo = null; show(0, undoId); };
  const show = async (skip = 0, forceId = 0) => {
    await betweenCards();
    const c = { new: 0, learn: 0, review: 0 };
    for (const r of roots) { const x = col.counts(r); c.new += x.new; c.learn += x.learn; c.review += x.review; }
    if (col.newCap != null) c.new = Math.min(c.new, Math.max(0, col.newCap - col.introducedToday()));
    let card = forceId ? col.one('select * from cards where id=?', [forceId]) : null;
    for (const r of roots) { if (card) break; card = col.nextCard(r, skip); }
    if (!card) {
      if (!partied) { partied = true; deckDone(answered, everything ? acc.name : deck?.name.split('::').pop()); cacheCounts(acc.id); progress(); }
      ui.view.innerHTML = `<div class="card"><div class="mid">🎉</div><p>${tt('anki.study.naSegodnyaVse', { v: everything ? tt('anki.study.voVsehKolodah') : tt('anki.study.vEtoyKolode') })}</p></div>
        ${undo ? `<button class="wide ghost2" id="undo">${tt('anki.study.nazadKPosledneyKartochke')}</button>` : ''}
        <a class="wide btnlink2" href="#/anki/${acc.id}">${tt('anki.study.kKolodam')}</a>`;
      ui.view.querySelector('#undo')?.addEventListener('click', goBack);
      return;
    }
    const r = col.render(card);
    const qs = sounds(await withMedia(acc, r.q)), as = sounds(await withMedia(acc, r.a));
    const fresh = !forceId && (card.type === 2 || card.type === 3) && !againToday(`${acc.id}:${card.id}`)
      && !col.val('select 1 from revlog where cid=? and ease=1 and id>=?', [card.id, col.timing().dayStart]);
    const timer = fastTimer(fresh);
    if (!qs.sounds.length || !autoplayOn(acc, 'front')) timer.read(qs.html);
    const started = Date.now();
    ui.view.innerHTML = `<div class="score"><span class="new">${c.new}</span> · <span class="lrn">${c.learn}</span> · <span class="rev">${c.review}</span>${undo ? `<button class="reflink" id="undo" style="margin-left:auto">${tt('anki.study.nazad')}</button>` : ''}</div>
      <div class="anki-card" id="face"></div>
      <div id="snd" class="play"></div>
      <div id="act"><button class="wide" id="showA">${tt('question.pokazatOtvet')}</button><p class="hint center swipe-hint">${tt('anki.study.smahniVLyubuyuStoronu')}</p></div>`;
    const face = ui.view.querySelector('#face');
    face.append(cardFrame(qs.html, r.css));
    const say = qs.sounds.length || as.sounds.length ? ttsFrom(col.val('select flds from notes where id=?', [card.nid]).split('\x1f')) : null;
    if (!forceId) soundButtons(qs.sounds, [], say, 'front', () => timer.start());
    else { stopSound(); replayFn = null; }
    ui.view.querySelector('#undo')?.addEventListener('click', goBack);
    const reveal = () => {
      face.replaceChildren(cardFrame(as.html, r.css));
      if (!as.sounds.filter((f) => !frontSounds(r.a).includes(f)).length || !autoplayOn(acc, 'back')) timer.read(as.html, true);
      soundButtons(as.sounds, frontSounds(r.a), say, 'back');
      timer.start();
      const iv = previewIntervals(card, col.ctxFor(card), col.useFsrs);
      keys = grade(face, ui.view.querySelector('#act'), [iv[0], iv[2]], () => answer(1), () => answer(3), replaySound, { timer, time: iv[3], easy: () => answer(4) });
    };
    const answer = (rating) => {
      if (Date.now() - last < 300) return;
      last = Date.now();
      undo = col.answer(card, rating, Date.now() - started).undo;
      undoId = card.id;
      logTime(acc.id, Date.now() - started);
      logCard(acc.id, Date.now() - started, rating > 1);
      if (rating === 1) markAgain(`${acc.id}:${card.id}`);
      if (!forceId) answered++;
      cheerAnswer(rating > 1);
      updateAccount(acc.id, { studiedAt: Date.now() });
      show(card.id);
    };
    let keys = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); reveal(); } };
    if (forceId) reveal();
    else {
      ui.view.querySelector('#showA').onclick = reveal;
      swipeable(face, reveal, reveal, false, replaySound);
    }
    document.onkeydown = (e) => {
      if (!location.hash.includes('/study/') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'Backspace' || e.key === 'z') { e.preventDefault(); goBack(); return; }
      keys(e);
    };
  };
  const soundButtons = (list, skip, say, side, onEnd) => soundBox(acc, ui.view.querySelector('#snd'), list, skip, null, say, side, onEnd);
  show();
}

async function renderAdd(acc) {
  const col = await openCol(acc);
  if (!col) return renderDecks(acc);
  const nts = col.notetypes();
  const decks = col.decks().filter((d) => !d.filtered);
  const lastNt = acc.lastNt && nts.some((n) => n.id === acc.lastNt) ? acc.lastNt : nts[0]?.id;
  const lastDeck = acc.lastDeck && decks.some((d) => d.id === acc.lastDeck) ? acc.lastDeck : decks[0]?.id;
  ui.title(tt('anki.add.novayaKartochka'));
  ui.view.innerHTML = `<div class="settings anki-form">
    ${formRow(tt('anki.add.tipZapisi'), `<select id="nt">${nts.map((n) => `<option value="${n.id}" ${n.id === lastNt ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select>`)}
    ${formRow(tt('anki.decks.koloda'), `<select id="deck">${decks.map((d) => `<option value="${d.id}" ${d.id === lastDeck ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>`)}
    <div id="fields"></div>
    ${formRow(tt('anki.add.metki'), '<input id="tags" autocapitalize="off">')}
    <button class="wide" id="addBtn">${tt('anki.add.dobavit')}</button><p class="hint" id="addMsg"></p></div>`;
  const $ = (s) => ui.view.querySelector(s);
  const draw = () => {
    const nt = nts.find((n) => n.id === +$('#nt').value);
    $('#fields').innerHTML = nt.fields.map((f, i) => formRow(esc(f), `<textarea data-i="${i}" rows="2"></textarea>`)).join('') + (nt.kind === 1 ? tt('anki.add.propuskiC1TekstC2') : '');
  };
  $('#nt').onchange = draw;
  draw();
  $('#addBtn').onclick = async () => {
    const nt = +$('#nt').value, deck = +$('#deck').value;
    const vals = [...ui.view.querySelectorAll('#fields textarea')].map((t) => t.value.trim().replace(/\n/g, '<br>'));
    if (!vals[0]) { $('#addMsg').textContent = tt('anki.add.pervoePolePustoe'); return; }
    const r = await col.addNote(nt, deck, vals, $('#tags').value);
    if (!r.cards) { $('#addMsg').textContent = tt('anki.add.zapisDobavlenaNoNi'); return; }
    updateAccount(acc.id, { lastNt: nt, lastDeck: deck });
    $('#addMsg').textContent = `${tt('anki.add.dobavlenoKartochek', { v: vals[0].replace(/<[^>]+>/g, ''), cards: r.cards })}`;
    ui.view.querySelectorAll('#fields textarea').forEach((t) => (t.value = ''));
    ui.view.querySelector('#fields textarea')?.focus();
  };
}

function newCapHtml(acc, col) {
  const root = col.decks().find((d) => !d.filtered && !d.name.includes('::'));
  const own = root ? col.deckConf(root.confId).newPerDay : 20;
  const cur = acc.newCap ?? null;
  const opts = [0, 1, 2, 3, 5, 7, 10, 15, 20, 30, 50];
  if (cur != null && !opts.includes(cur)) opts.push(cur);
  return `${formRow(tt('anki.newCapHtml.novyhKartochekVDen'), `<select id="sNewCap"><option value="" ${cur == null ? 'selected' : ''}>${tt('anki.newCapHtml.kakVNastroykahKolody', { own })}</option>${opts.sort((a, b) => a - b).map((n) => `<option value="${n}" ${cur === n ? 'selected' : ''}>${n === 0 ? tt('anki.newCapHtml.0TolkoPovtorenie') : `${tt('anki.newCapHtml.vsego', { n })}`}</option>`).join('')}</select>`)}
    <p class="hint">${tt('anki.newCapHtml.mensheNovyhSpokoyneeTemp')}</p>`;
}

async function renderSettings(acc) {
  const col = await openCol(acc);
  const web = isWeb(acc);
  ui.title(tt('settings.nastroyki2') + acc.name);
  ui.settings(null);
  ui.view.innerHTML = `<div class="settings anki-form">
    ${formRow(tt('anki.new.nazvanieBloka'), `<input id="sName" value="${esc(acc.name)}">`)}
    ${web ? `<p class="hint">${tt('settings.akkauntServer', { v: esc(acc.user || '—'), v2: esc(acc.server || ANKIWEB) })}</p>` : ''}
    ${col ? `<label class="row"><input type="checkbox" id="sFsrs" ${col.useFsrs ? 'checked' : ''}> ${tt('settings.planirovschikFsrsInacheSm')}</label>` : ''}
    ${col ? newCapHtml(acc, col) : ''}
    ${audioPrefsHtml(acc)}
    ${swipePrefsHtml()}
    ${fastPrefsHtml()}
    ${cheerPrefsHtml()}
    ${acc.builtin ? `<h3>${tt('settings.perenosVAnkidroidI')}</h3>
    <button class="wide" id="eApkg" ${col ? '' : 'disabled'}>${tt('settings.vygruzitKoloduSProgressom')}</button>
    <p class="hint">${tt('settings.vAnkidroidOtkrytFayl', { v: esc(acc.name) })}</p>
    <button class="wide ghost2" id="iRep">${tt('settings.vzyatKoloduSProgressom')}</button>
    <p class="hint">${tt('settings.vAnkidroidMenyuKolody')}</p>` : `<h3>${tt('settings.eksport')}</h3>
    <button class="wide ghost2" id="eCol" ${col ? '' : 'disabled'}>${tt('settings.vsyaKollektsiyaSProgressom')}</button>
    <p class="hint">${tt('settings.colpkgPriImporteV')} <b>${tt('settings.zamenyaet')}</b> ${tt('settings.tamVsyuKollektsiyuApkg')}</p>
    <button class="wide ghost2" id="eApkg" ${col ? '' : 'disabled'}>${tt('settings.kolodyApkg')}</button>
    <h3>${tt('settings.import')}</h3>
    <button class="wide ghost2" id="iRep">${tt('settings.zamenitKollektsiyuFaylomApkg')}</button>`}
    ${web ? `<h3>AnkiWeb</h3>
    <button class="wide ghost2" id="sDown">${tt('settings.skachatVseSServera')}</button>
    <button class="wide ghost2" id="sUp">${tt('settings.otpravitVseNaServer')}</button>
    <button class="wide ghost2" id="sRelogin">${tt('settings.voytiZanovo')}</button>` : ''}
    <button class="wide ghost" id="sDel">${tt('settings.udalitBlokSUstroystva')}</button>
    <p class="hint" id="syncMsg"></p></div>`;
  const $ = (s) => ui.view.querySelector(s);
  const msg = (t) => { $('#syncMsg').textContent = t; };
  $('#sName').onchange = (e) => { updateAccount(acc.id, { name: e.target.value.trim() || acc.name }); ui.title(tt('settings.nastroyki2') + (e.target.value.trim() || acc.name)); };
  bindAudioPrefs(acc);
  bindSwipePrefs();
  bindFastPrefs(ui.view);
  bindCheerPrefs();
  $('#sFsrs')?.addEventListener('change', (e) => { col.setConfig('fsrs', e.target.checked); col.touch(); });
  $('#sNewCap')?.addEventListener('change', (e) => {
    const v = e.target.value === '' ? null : +e.target.value;
    updateAccount(acc.id, { newCap: v });
    col.newCap = v;
    cacheCounts(acc.id);
  });
  if ($('#eCol')) $('#eCol').onclick = () => exportPkg(acc, 'colpkg', msg);
  $('#eApkg').onclick = () => exportPkg(acc, 'apkg', msg);
  $('#iRep').onclick = () => pickFile(async (file) => {
    if (!confirm(`${tt('settings.kollektsiyaNaUstroystveBudet', { name: acc.name, name2: file.name })}`)) return;
    try {
      await importInto(acc.id, file, msg);
      updateAccount(acc.id, acc.builtin ? { moved: `${tt('settings.izFayla', { v: new Date().toLocaleDateString('ru-RU') })}`, mediaMissing: false } : { imported: file.name });
      location.hash = `#/anki/${acc.id}`;
    } catch (e) { msg(tt('feedbackUrl.oshibka') + e.message); }
  });
  if (web) {
    $('#sDown').onclick = () => { if (!col?.pendingCount() || confirm(tt('settings.neotpravlennyeIzmeneniyaNaUstroy'))) fullSync(acc, null, 'download'); };
    $('#sUp').onclick = () => { if (confirm(tt('settings.kollektsiyaNaServereBudet'))) fullSync(acc, null, 'upload'); };
    $('#sRelogin').onclick = () => { location.hash = `#/anki/${acc.id}/login`; };
  }
  $('#sDel').onclick = async () => {
    const pend = web ? col?.pendingCount() || 0 : 0;
    if (!confirm(`${tt('settings.udalitSEtogoUstroystva', { name: acc.name, v: pend ? ` ${tt('settings.neOtpravlenoNaServer', { pend })}` : '', v2: web ? tt('settings.naServereNichegoNe') : tt('settings.progressPropadetEsliNe') })}`)) return;
    cols.get(acc.id)?.db.close();
    cols.delete(acc.id);
    await deleteAccountData(acc.id);
    saveAccounts(accounts().filter((a) => a.id !== acc.id));
    if (acc.builtin) localStorage.setItem(BUILTIN_OFF, '1');
    location.replace('#/');
  };
}

const SCRIPTS = [[/[\u0370-\u03ff\u1f00-\u1fff]/, 'el-GR'], [/[\u3040-\u30ff\u4e00-\u9fff]/, 'ja-JP'], [/[\uac00-\ud7af]/, 'ko-KR']];
function ttsFrom(fields) {
  for (const f of fields) {
    if (/\[sound:/.test(f)) continue;
    const text = f.replace(/\[[^\]]*\]/g, '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/gi, '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 300) continue;
    const hit = SCRIPTS.find(([re]) => re.test(text));
    if (hit) return { text, lang: hit[1] };
  }
  return null;
}

let player = null;
let playToken = 0;
function stopSound() {
  playToken++;
  if (player) { player.pause(); player = null; }
  try { if (window.speechSynthesis?.speaking) speechSynthesis.cancel(); } catch {}
}
function speak(say, done) {
  if (!say || !window.speechSynthesis) return done?.();
  const u = new SpeechSynthesisUtterance(say.text);
  u.lang = say.lang;
  const vs = speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(say.lang.slice(0, 2).toLowerCase()));
  let pref = null;
  try { pref = JSON.parse(localStorage.getItem('gt.settings'))?.voice; } catch {}
  const v = vs.find((x) => x.voiceURI === pref) || vs[0];
  if (v) u.voice = v;
  u.onend = () => done?.();
  u.onerror = () => done?.();
  speechSynthesis.speak(u);
}
function autoplayOn(acc, side) {
  const a = account(acc.id) || acc;
  return side === 'back' ? a.autoBack !== false : a.autoFront !== false;
}
function audioPrefsHtml(acc) {
  return `<h3>${tt('anki.audioPrefsHtml.avtoproigryvanieZvuka')}</h3>
    <label class="row"><input type="checkbox" id="apFront" ${acc.autoFront !== false ? 'checked' : ''}> ${tt('anki.audioPrefsHtml.naLitsevoyStoroneVopros')}</label>
    <label class="row"><input type="checkbox" id="apBack" ${acc.autoBack !== false ? 'checked' : ''}> ${tt('anki.audioPrefsHtml.naOboroteOtvet')}</label>
    <p class="hint">${tt('anki.audioPrefsHtml.knopkaRabotaetVsegdaNastroyka')}</p>`;
}
function bindAudioPrefs(acc) {
  ui.view.querySelector('#apFront').onchange = (e) => updateAccount(acc.id, { autoFront: e.target.checked });
  ui.view.querySelector('#apBack').onchange = (e) => updateAccount(acc.id, { autoBack: e.target.checked });
}

let replayFn = null;
function replaySound() { replayFn?.(); }
async function soundBox(acc, box, list, skip = [], fixHref = null, say = null, side = 'front', onEnd = null) {
  stopSound();
  replayFn = null;
  const token = playToken;
  box.innerHTML = '';
  const urls = await Promise.all(list.map((f) => mediaUrl(acc, f)));
  if (token !== playToken) return;
  let missing = 0;
  const play = (i) => {
    stopSound();
    if (urls[i]) { player = new Audio(urls[i]); player.play().catch(() => {}); } else speak(say);
  };
  list.forEach((f, i) => {
    const b = document.createElement('button');
    b.textContent = urls[i] ? '🔊' : '🗣';
    b.title = urls[i] ? f : tt('anki.soundBox.faylaNetChitaetSintez');
    if (!urls[i]) { missing++; if (!say) b.disabled = true; }
    b.onclick = () => play(i);
    box.append(b);
  });
  if (missing && fixHref) box.insertAdjacentHTML('beforeend', `<a class="hint" href="${fixHref}">${tt('anki.soundBox.zagruzitMedia', { v: say ? tt('anki.soundBox.sintezRechiVmestoZapisi') : tt('anki.soundBox.netZvuka') })}</a>`);
  const frontPlayed = side === 'back' && autoplayOn(acc, 'front');
  const auto = list.map((f, i) => i).filter((i) => !(frontPlayed && skip.includes(list[i])) && (urls[i] || say));
  const runSeq = (seq, tk, end = null) => {
    let spoke = false;
    const playAt = (k) => {
      if (tk !== playToken) return;
      if (k >= seq.length) { end?.(); return; }
      const i = seq[k];
      if (urls[i]) {
        const a = new Audio(urls[i]);
        player = a;
        a.onended = () => { if (player === a) playAt(k + 1); };
        a.onerror = a.onended;
        a.play().catch(() => { if (player === a) playAt(k + 1); });
      } else if (!spoke) { spoke = true; speak(say, () => { if (tk === playToken) playAt(k + 1); }); }
      else playAt(k + 1);
    };
    playAt(0);
  };
  const playable = list.map((f, i) => i).filter((i) => urls[i] || say);
  const own = playable.filter((i) => !(side === 'back' && skip.includes(list[i])));
  replayFn = () => { stopSound(); runSeq(own.length ? own : playable, playToken); };
  if (!playable.length && say && side === 'back') replayFn = () => { stopSound(); speak(say); };
  if (autoplayOn(acc, side)) runSeq(auto, token, onEnd);
  else onEnd?.();
}

const mediaUrls = new Map();
async function mediaUrl(acc, name) {
  const key = `${acc.id}/${name}`;
  if (mediaUrls.has(key)) return mediaUrls.get(key);
  let u = null;
  try { const b = await getMedia(acc.id, name); if (b) u = URL.createObjectURL(b); } catch {}
  mediaUrls.set(key, u);
  return u;
}
async function withMedia(acc, html) {
  const names = [...new Set([...html.matchAll(/<img[^>]*?\ssrc=["']?([^"' >]+)/gi)].map((m) => m[1]).filter((n) => !/^(data|blob|https?):/i.test(n)))];
  for (const n of names) {
    const u = await mediaUrl(acc, n) || await mediaUrl(acc, decodeURIComponent(n));
    if (u) html = html.split(n).join(u);
  }
  return html;
}

const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', opus: 'audio/ogg', webm: 'audio/webm', flac: 'audio/flac', mp4: 'video/mp4' };
const mimeOf = (n) => MIME[n.split('.').pop().toLowerCase()] || 'application/octet-stream';

function pickFile(cb) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.onchange = () => { if (inp.files[0]) cb(inp.files[0]); };
  inp.click();
}

async function importMedia(id, file, msg) {
  msg(tt('anki.importMedia.chitayuFayl'));
  const pkg = readPackage(new Uint8Array(await file.arrayBuffer()));
  let i = 0;
  for (const m of pkg.media) {
    if (++i % 20 === 0) msg(`${tt('anki.importMedia.mediafaylyIz', { i, length: pkg.media.length })}`);
    await putMedia(id, m.name, new Blob([m.data], { type: mimeOf(m.name) }));
    const k = `${id}/${m.name}`;
    if (mediaUrls.has(k) && !mediaUrls.get(k)) mediaUrls.delete(k);
  }
  return pkg.media.length;
}

async function importInto(id, file, msg) {
  msg(tt('anki.importMedia.chitayuFayl'));
  const pkg = readPackage(new Uint8Array(await file.arrayBuffer()));
  msg(tt('anki.importInto.otkryvayuKollektsiyu'));
  const col = attach(id, new Col(await Db.open(pkg.col)));
  col.val('select count() from cards');
  await clearMedia(id);
  for (const k of [...mediaUrls.keys()]) if (k.startsWith(id + '/')) { if (mediaUrls.get(k)) URL.revokeObjectURL(mediaUrls.get(k)); mediaUrls.delete(k); }
  let i = 0;
  for (const m of pkg.media) {
    if (++i % 20 === 0) msg(`${tt('anki.importMedia.mediafaylyIz', { i, length: pkg.media.length })}`);
    await putMedia(id, m.name, new Blob([m.data], { type: mimeOf(m.name) }));
  }
  await persist(id);
  return col;
}

function renderNewFile() {
  ui.title(tt('anki.newFile.kolodaIzFayla'));
  ui.view.innerHTML = `<div class="settings anki-form">
    ${formRow(tt('anki.new.nazvanieBloka'), tt('anki.new.nameInput'))}
    <p class="hint">${tt('anki.newFile.faylVAnkidroidMenyu')}</p>
    <button class="wide" id="aGo">${tt('anki.newFile.vybratFayl')}</button>
    <p class="hint" id="aMsg"></p></div>`;
  const msg = (t) => { ui.view.querySelector('#aMsg').textContent = t; };
  ui.view.querySelector('#aGo').onclick = () => pickFile(async (file) => {
    const id = 'a' + Date.now().toString(36);
    const name = ui.view.querySelector('#aName').value.trim() || file.name.replace(/\.(apkg|colpkg)$/i, '');
    try {
      saveAccounts([...accounts(), { id, kind: 'local', name, created: Date.now(), imported: file.name }]);
      await importInto(id, file, msg);
      location.replace(`#/anki/${id}`);
    } catch (e) {
      saveAccounts(accounts().filter((a) => a.id !== id));
      await deleteAccountData(id).catch(() => {});
      cols.delete(id);
      msg(tt('feedbackUrl.oshibka') + e.message);
    }
  });
}

function b64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

async function exportPkg(acc, ext, msg) {
  try {
    const col = await openCol(acc);
    msg(tt('anki.exportPkg.gotovlyuFayl'));
    await persist(acc.id);
    const media = [];
    for (const m of await listMedia(acc.id)) media.push({ name: m.name, data: new Uint8Array(await m.blob.arrayBuffer()) });
    const bytes = await writePackage(col.db.export(), media);
    if (acc.builtin) updateAccount(acc.id, { moved: `${tt('anki.exportPkg.vygruzhenoVFayl', { v: new Date().toLocaleDateString('ru-RU') })}` });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    const name = `${acc.name.replace(/[\\/:*?"<>|]+/g, '_')}-${stamp}.${ext}`;
    const p = droid.plugin();
    if (p) {
      msg('');
      const box = document.querySelector('#syncMsg');
      box.innerHTML = `<button class="wide ghost2" id="xShare">${tt('anki.exportPkg.otpravitAnkidroidTelegramDisk')}</button><button class="wide ghost2" id="xSave">${tt('anki.exportPkg.sohranitVFayly')}</button>`;
      const data = b64(bytes);
      box.querySelector('#xShare').onclick = async () => { try { await p.shareFile({ name, data, mime: 'application/octet-stream', title: name }); } catch (e) { msg(tt('feedbackUrl.oshibka') + e.message); } };
      box.querySelector('#xSave').onclick = async () => { try { const r = await p.saveFile({ name, data, mime: 'application/octet-stream' }); msg(r.saved ? `${tt('anki.exportPkg.sohraneno', { name })}` : tt('anki.exportPkg.otmeneno')); } catch (e) { msg(tt('feedbackUrl.oshibka') + e.message); } };
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
    msg(`${tt('anki.exportPkg.mb', { name, v: (bytes.length / 1048576).toFixed(1) })}`);
  } catch (e) { msg(tt('feedbackUrl.oshibka') + e.message); }
}

function droidRoots(all, acc) {
  if (!acc.decks?.length) return all;
  const roots = all.filter((d) => acc.decks.includes(d.id)).map((d) => d.name);
  return all.filter((d) => roots.some((r) => d.name === r || d.name.startsWith(r + '::')));
}

async function droidGate(box, after) {
  const st = await droid.status();
  if (!st.native) { box.innerHTML = `<p class="warn">${tt('anki.droidGate.ankidroidDostupenTolkoV')}</p>`; return false; }
  if (!st.installed) { box.innerHTML = `<p class="warn">${tt('anki.droidGate.ankidroidNeUstanovlenNa')}</p>`; return false; }
  if (st.permission !== 'granted') {
    box.innerHTML = `<p>${tt('anki.droidGate.nuzhnoRazreshenieChitatI', { v: esc(st.version || '') })}</p><button class="wide" id="perm">${tt('anki.droidGate.datDostupKAnkidroid')}</button><p class="hint" id="permMsg"></p>`;
    box.querySelector('#perm').onclick = async () => {
      const r = await droid.requestAccess();
      if (r === 'granted') after();
      else box.querySelector('#permMsg').textContent = tt('anki.droidGate.dostupNeDanEsli');
    };
    return false;
  }
  return true;
}

async function renderNewDroid() {
  ui.title(tt('anki.newDroid.podklyuchitAnkidroid'));
  ui.view.innerHTML = `<p class="hint center">${tt('anki.newDroid.proveryayuAnkidroid')}</p>`;
  if (!(await droidGate(ui.view, renderNewDroid))) return;
  let all;
  try { all = await droid.decks(); } catch (e) { ui.view.innerHTML = `<p class="warn">${esc(e.message)}</p><button class="wide ghost2" id="open">${tt('anki.newDroid.otkrytAnkidroid')}</button>`; ui.view.querySelector('#open').onclick = droid.openApp; return; }
  const roots = all.filter((d) => !d.name.includes('::'));
  ui.view.innerHTML = `<div class="settings anki-form">
    ${formRow(tt('anki.new.nazvanieBloka'), tt('anki.new.nameInput'))}
    <p>${tt('anki.newDroid.kakieKolodyAnkidroidPokazyvat')}</p>
    ${roots.map((d) => `<label class="row"><input type="checkbox" value="${d.id}"> ${esc(d.name)} <small class="hint">${tt('anki.newDroid.kPovtoreniyu', { v: d.new + d.learn + d.review })}</small></label>`).join('')}
    <p class="hint">${tt('anki.newDroid.nichegoNeVybranoPokazyvat')}</p>
    <button class="wide" id="aGo">${tt('anki.newDroid.podklyuchit')}</button></div>`;
  ui.view.querySelector('#aGo').onclick = () => {
    const id = 'a' + Date.now().toString(36);
    const picked = [...ui.view.querySelectorAll('input[type=checkbox]:checked')].map((c) => c.value);
    const name = ui.view.querySelector('#aName').value.trim() || (picked.length === 1 ? roots.find((r) => r.id === picked[0]).name : 'AnkiDroid');
    saveAccounts([...accounts(), { id, kind: 'ankidroid', name, decks: picked, created: Date.now() }]);
    location.replace(`#/anki/${id}`);
  };
}

let droidVisHook = null;
function droidKids(list, d) {
  const depth = d.name.split('::').length;
  return list.filter((x) => x.name.startsWith(d.name + '::') && x.name.split('::').length === depth + 1);
}
function droidAgg(list) {
  const memo = new Map();
  const agg = (d) => {
    if (memo.has(d.id)) return memo.get(d.id);
    let r = { new: d.new, learn: d.learn, review: d.review };
    const kids = droidKids(list, d);
    if (kids.length) {
      r = { new: 0, learn: 0, review: 0 };
      for (const k of kids) { const c = agg(k); r.new += c.new; r.learn += c.learn; r.review += c.review; }
    }
    memo.set(d.id, r);
    return r;
  };
  return agg;
}
function droidTops(list) {
  const norm = list.filter((d) => !d.dyn);
  const top = Math.min(...norm.map((d) => d.name.split('::').length));
  return [...list.filter((d) => d.dyn), ...norm.filter((d) => d.name.split('::').length === top)];
}
function droidTotal(list, tops = droidTops(list)) {
  const agg = droidAgg(list.filter((d) => !d.dyn));
  const t = { new: 0, learn: 0, review: 0 };
  for (const d of tops) { const c = d.dyn ? d : agg(d); t.new += c.new; t.learn += c.learn; t.review += c.review; }
  return t;
}
export async function refreshDroidCounts() {
  if (!droid.plugin()) return false;
  const list = accounts().filter((a) => a.kind === 'ankidroid');
  for (const a of list) await droidCounts(a);
  return list.length > 0;
}
async function droidCounts(acc) {
  try {
    const t = droidTotal(droidRoots(await droid.decks(), acc));
    updateAccount(acc.id, { counts: t, countsAt: Date.now() });
  } catch {}
}

async function droidForecast(acc, list, top) {
  try {
    const scope = acc.decks?.length ? droid.deckSearch(list.filter((d) => d.name.split('::').length === top).map((d) => d.name)) : '';
    const [left, intro] = await Promise.all([droid.countNotes(`${scope} is:new -is:suspended`.trim()), droid.countNotes(`${scope} introduced:7`.trim())]);
    return forecastLine(left, intro, 7, true);
  } catch { return null; }
}

async function renderDroidDecks(acc) {
  const here = location.hash;
  if (!ui.view.querySelector('.decks')) ui.view.innerHTML = `<p class="hint center">${tt('anki.droidDecks.chitayuAnkidroid')}</p>`;
  if (!(await droidGate(ui.view, () => renderDroidDecks(acc)))) return;
  let list;
  try { list = droidRoots(await droid.decks(), acc); } catch (e) {
    ui.view.innerHTML = `<p class="warn">${esc(e.message)}</p><button class="wide ghost2" id="open">${tt('anki.newDroid.otkrytAnkidroid')}</button>`;
    ui.view.querySelector('#open').onclick = droid.openApp;
    return;
  }
  if (location.hash !== here) return;
  const norm = list.filter((d) => !d.dyn);
  const top = Math.min(...norm.map((d) => d.name.split('::').length));
  const rows = [...list.filter((d) => d.dyn), ...norm].map((d) => {
    const depth = d.dyn ? 0 : d.name.split('::').length - top;
    return `<a class="deck" href="#/anki/${acc.id}/study/${d.id}" style="padding-left:${12 + depth * 18}px"><span>${esc(d.name.split('::').pop())}${d.dyn ? ` <small class="hint">${tt('anki.droidDecks.filtr')}</small>` : ''}</span><b class="n new">${d.new}</b><b class="n lrn">${d.learn}</b><b class="n rev">${d.review}</b></a>`;
  }).join('');
  const t = droidTotal(list);
  updateAccount(acc.id, { counts: t, countsAt: Date.now() });
  progress();
  const fc = acc.forecast || tt('anki.droidDecks.schitayuPrognoz');
  ui.view.innerHTML = `<div class="syncbar"><span>📱 AnkiDroid</span><button id="syncBtn">${tt('anki.decks.sinhr')}</button></div>
    <p class="hint" id="syncMsg"></p>
    <div class="decks"><div class="deck head"><span>${tt('anki.decks.koloda')}</span><b class="n new">${tt('anki.decks.nov')}</b><b class="n lrn">${tt('anki.decks.izuch')}</b><b class="n rev">${tt('anki.decks.povt')}</b></div>${rows || `<p class="hint">${tt('anki.decks.kolodNet')}</p>`}</div>
    ${rows ? `<a class="wide btnlink" href="#/anki/${acc.id}/study/all">${tt('anki.decks.vseKolodyPodryad')}</a>` : ''}
      ${statHtml(acc, fc)}
    <button class="wide ghost2" id="openAd">${tt('anki.newDroid.otkrytAnkidroid')}</button>
    <p class="hint">${tt('anki.droidDecks.otvetySrazuPishutsyaV')}</p>`;
  ui.view.querySelector('#syncBtn').onclick = () => droid.sync().catch((e) => { ui.view.querySelector('#syncMsg').textContent = tt('feedbackUrl.oshibka') + e.message; });
  ui.view.querySelector('#openAd').onclick = () => droid.openApp();
  droidForecast(acc, norm, top).then((line) => {
    if (!line) return;
    updateAccount(acc.id, { forecast: line });
    const el = ui.view.querySelector('#ankiFc');
    if (el && location.hash === here) el.innerHTML = line;
  });
  if (droidVisHook) document.removeEventListener('visibilitychange', droidVisHook);
  droidVisHook = () => { if (document.visibilityState === 'visible' && location.hash === here) renderDroidDecks(account(acc.id)); };
  document.addEventListener('visibilitychange', droidVisHook);
}

let droidPending = null;
async function flushDroid() {
  const p = droidPending;
  droidPending = null;
  if (p) try { await droid.answer(p.c, p.ease, p.ms, p.rid); } catch (e) { droidPending = p; throw e; }
}
addEventListener('hashchange', () => { if (!location.hash.includes('/study/')) flushDroid().catch(() => {}); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushDroid().catch(() => {}); });
addEventListener('pagehide', () => { flushDroid().catch(() => {}); });

function droidTargets(list, d) {
  if (d.dyn) return [d];
  const kids = droidKids(list, d);
  return kids.length ? [{ ...d, own: true }, ...kids.flatMap((x) => droidTargets(list, x)), d] : [d];
}
async function droidCat(c) {
  const s = `nid:${c.nid} card:${+c.ord + 1}`;
  try {
    if (await droid.countNotes(`${s} is:new`)) return 'new';
    if (await droid.countNotes(`${s} is:learn`)) return 'learn';
    return 'review';
  } catch { return null; }
}

async function renderDroidStudy(acc, did) {
  let busyAns = false, answered = 0, partied = false;
  const everything = did === 'all';
  const backBtn = () => droidPending ? `<button class="reflink" id="ankiBack">${tt('anki.study.nazad')}</button>` : '';
  const loadView = async (c) => {
    const card = await droid.card(c.nid, c.ord);
    if (!card) return null;
    let info = { mid: null, fields: [] }, css = '';
    try { info = await droid.noteInfo(c.nid); css = await droid.modelCss(info.mid); } catch {}
    let fresh = false;
    if (!againToday(`${acc.id}:${c.nid}:${c.ord}`)) try { fresh = await droid.isFreshReview(c); } catch {}
    const cat = await droidCat(c);
    return { c, card, css, info, fresh, cat, qs: sounds(await withMedia(acc, card.question)), as: sounds(await withMedia(acc, card.answer)) };
  };
  const show = async (back = null) => {
    await betweenCards();
    const here = location.hash;
    let v = back, deck, total = null, cur = null;
    try {
      const list = droidRoots(await droid.decks(), acc);
      const tops = everything ? droidTops(list) : list.filter((d) => d.id === String(did));
      deck = everything ? null : tops[0];
      total = droidTotal(list, tops);
      const pc = droidPending?.view?.cat;
      if (pc && total[pc] > 0) total[pc]--;
      const skip = droidPending?.c;
      for (const t of tops.flatMap((d) => droidTargets(list, d))) {
        if (v) break;
        if (t.own && t.new + t.review === 0) continue;
        const q = await droid.queue(t.id, skip ? 2 : 1);
        const c = q.find((x) => !skip || x.nid !== skip.nid || x.ord !== skip.ord);
        if (c) { cur = t; v = await loadView(c); if (v) { v.pos = q.indexOf(c) + 1; v.deck = t.name; v.qids = q.map((x) => `${x.nid}:${x.ord}`); } }
      }
      if (back) v = back;
    } catch (e) {
      ui.view.innerHTML = `<p class="warn">${esc(e.message)}</p><a class="wide btnlink2" href="#/anki/${acc.id}">${tt('anki.study.kKolodam')}</a>`;
      return;
    }
    if (location.hash !== here) return;
    ui.title(everything ? `${tt('anki.droidStudy.vseKolody', { v: cur ? ' · ' + cur.name.split('::').pop() : '' })}` : deck ? deck.name.split('::').pop() : acc.name);
    const goBack = () => { if (droidPending) { const p = droidPending; droidPending = null; droid.logPatch(p.rid, { undone: Date.now() }); show(p.view); } };
    if (!v) {
      if (!partied) { partied = true; deckDone(answered, everything ? acc.name : deck?.name.split('::').pop()); droidCounts(acc).then(progress); }
      ui.view.innerHTML = `<div class="card"><div class="mid">🎉</div><p>${tt('anki.study.naSegodnyaVse', { v: everything ? tt('anki.study.voVsehKolodah') : tt('anki.study.vEtoyKolode') })}</p></div>
        ${droidPending ? `<button class="wide ghost2" id="ankiBack">${tt('anki.study.nazadKPosledneyKartochke')}</button>` : ''}
        <a class="wide btnlink2" href="#/anki/${acc.id}">${tt('anki.study.kKolodam')}</a>`;
      ui.view.querySelector('#ankiBack')?.addEventListener('click', goBack);
      return;
    }
    const { c, card, css, info, qs, as } = v;
    const k = `${c.nid}:${c.ord}`;
    const prev = droid.cardLog().findLast((x) => x.k === k && x.ease);
    const rid = droid.logShow({
      k, txt: card.question.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>|\[sound:[^\]]*\]|&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50),
      deck: v.deck || null, pos: v.pos || null, queue: v.qids || null, cnt: total ? [total.new, total.learn, total.review] : null,
      cat: v.cat, times: c.times, back: !!back, pend: droidPending ? `${droidPending.c.nid}:${droidPending.c.ord}` : null,
      again: prev ? Math.round((Date.now() - prev.id) / 1000) : null, prevEase: prev?.ease ?? null,
    });
    const timer = fastTimer(!back && v.fresh);
    if (!qs.sounds.length || !autoplayOn(acc, 'front')) timer.read(qs.html);
    const started = Date.now();
    ui.view.innerHTML = `<div class="score">${total ? `<span class="new">${total.new}</span> · <span class="lrn">${total.learn}</span> · <span class="rev">${total.review}</span>` : ''}<span style="margin-left:auto;display:flex;gap:6px">${backBtn()}<button class="reflink" id="bury">${tt('anki.droidStudy.otlozhit')}</button></span></div>
      <div class="anki-card" id="face"></div>
      <div id="snd" class="play"></div>
      <div id="act"><button class="wide" id="showA">${tt('question.pokazatOtvet')}</button><p class="hint center swipe-hint">${tt('anki.study.smahniVLyubuyuStoronu')}</p></div>`;
    const face = ui.view.querySelector('#face');
    face.append(cardFrame(qs.html, css));
    const say = qs.sounds.length || as.sounds.length ? ttsFrom(info.fields) : null;
    const snd = (list, skip, side, onEnd) => soundBox(acc, ui.view.querySelector('#snd'), list, skip, `#/anki/${acc.id}/settings`, say, side, onEnd);
    const act = async (fn) => {
      if (busyAns) return;
      busyAns = true;
      try { await fn(); } catch (e) { busyAns = false; ui.view.querySelector('#act').insertAdjacentHTML('beforeend', `<p class="warn">${esc(e.message)}</p>`); return; }
      busyAns = false;
      show();
    };
    const answer = (ease) => act(async () => {
      await flushDroid();
      droidPending = { c, ease, ms: Date.now() - started, view: v, rid };
      droid.logPatch(rid, { ease, ms: Date.now() - started });
      logTime(acc.id, Date.now() - started);
      logCard(acc.id, Date.now() - started, ease > 1);
      if (ease === 1) markAgain(`${acc.id}:${c.nid}:${c.ord}`);
      if (!back) answered++;
      cheerAnswer(ease > 1);
      updateAccount(acc.id, { studiedAt: Date.now() });
    });
    ui.view.querySelector('#bury').onclick = () => act(async () => { await flushDroid(); await droid.bury(c, rid); });
    ui.view.querySelector('#ankiBack')?.addEventListener('click', goBack);
    const reveal = () => {
      face.replaceChildren(cardFrame(as.html, css));
      if (!as.sounds.filter((f) => !frontSounds(card.answer).includes(f)).length || !autoplayOn(acc, 'back')) timer.read(as.html, true);
      snd(as.sounds, frontSounds(card.answer), 'back');
      timer.start();
      const good = c.buttons === 4 ? 3 : 2;
      const easy = c.buttons >= 3 ? c.buttons : 0;
      keys = grade(face, ui.view.querySelector('#act'), [c.times[0] || '', c.times[good - 1] || ''], () => answer(1), () => answer(good), replaySound, easy ? { timer, time: c.times[easy - 1] || '', easy: () => answer(easy) } : null);
    };
    let keys = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); reveal(); } };
    if (back) reveal();
    else {
      snd(qs.sounds, [], 'front', () => timer.start());
      ui.view.querySelector('#showA').onclick = reveal;
      swipeable(face, reveal, reveal, false, replaySound);
    }
    document.onkeydown = (e) => {
      if (!location.hash.includes('/study/') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'Backspace' || e.key === 'z') { e.preventDefault(); goBack(); return; }
      keys(e);
    };
  };
  ui.view.innerHTML = `<p class="hint center">${tt('anki.droidStudy.beruKartochkuIzAnkidroid')}</p>`;
  show();
}

async function renderDroidSettings(acc) {
  ui.title(tt('settings.nastroyki2') + acc.name);
  ui.settings(null);
  let roots = [];
  try { if (await droid.status().then((s) => s.permission === 'granted')) roots = (await droid.decks()).filter((d) => !d.name.includes('::')); } catch {}
  ui.view.innerHTML = `<div class="settings anki-form">
    ${formRow(tt('anki.new.nazvanieBloka'), `<input id="sName" value="${esc(acc.name)}">`)}
    <p>${tt('anki.droidSettings.kolodyAnkidroidVEtom')}</p>
    ${roots.map((d) => `<label class="row"><input type="checkbox" class="deckPick" value="${d.id}" ${acc.decks?.includes(d.id) ? 'checked' : ''}> ${esc(d.name)}</label>`).join('') || `<p class="hint">${tt('anki.droidSettings.spisokKolodNedostupen')}</p>`}
    ${audioPrefsHtml(acc)}
    ${swipePrefsHtml()}
    ${fastPrefsHtml()}
    ${cheerPrefsHtml()}
    <h3>${tt('anki.droidSettings.zvukIKartinki')}</h3>
    <p class="hint">${tt('anki.droidSettings.androidNeDaetDrugim')}</p>
    <button class="wide ghost2" id="sMedia">${tt('anki.droidSettings.zagruzitMediaIzApkg')}</button>
    <p class="hint" id="syncMsg"></p>
    <button class="wide ghost" id="sDel">${tt('anki.droidSettings.ubratBlok')}</button>
    <p class="hint">${tt('anki.droidSettings.ubiraetsyaTolkoPlitkaZdes')}</p></div>`;
  const $ = (s) => ui.view.querySelector(s);
  $('#sName').onchange = (e) => { updateAccount(acc.id, { name: e.target.value.trim() || acc.name }); ui.title(tt('settings.nastroyki2') + (e.target.value.trim() || acc.name)); };
  ui.view.querySelectorAll('input.deckPick').forEach((cb) => cb.onchange = () => updateAccount(acc.id, { decks: [...ui.view.querySelectorAll('input.deckPick:checked')].map((c) => c.value) }));
  bindAudioPrefs(acc);
  bindSwipePrefs();
  bindFastPrefs(ui.view);
  bindCheerPrefs();
  $('#sMedia').onclick = () => pickFile(async (file) => {
    const msg = (t) => { $('#syncMsg').textContent = t; };
    try { const n = await importMedia(acc.id, file, msg); msg(`${tt('anki.droidSettings.zagruzhenoMediafaylov', { n })}`); } catch (e) { msg(tt('feedbackUrl.oshibka') + e.message); }
  });
  $('#sDel').onclick = async () => {
    if (!confirm(`${tt('anki.droidSettings.ubratBlok2', { name: acc.name })}`)) return;
    await deleteAccountData(acc.id).catch(() => {});
    saveAccounts(accounts().filter((a) => a.id !== acc.id));
    location.replace('#/');
  };
}
