'use strict';
/* ───────── PC·휴대폰 동기화 (선택 기능, app.js 다음에 읽혀요) ─────────
 * Google 로그인 + Firestore 의 users/{내 uid}/hub/state 문서 하나. 보안 규칙상 본인만 읽고 쓸 수 있어요.
 * 맞추는 것   : 등록한 웹사이트 · 고친 내용 · 분류 · 앱 순서 · 즐겨찾기 · 숨긴 앱
 * 기기에 두는 것: 최근에 연 앱 · 접어 둔 목록 · 보기 방식
 * 동기화를 켠 적이 없으면 설정을 열기 전까지 외부 코드를 불러오지 않아요.
 */
const FIREBASE = {                                   // 메모 앱과 같은 Firebase 프로젝트 (웹 설정값은 공개돼도 되는 값)
  apiKey: 'AIzaSyDxEPFHEF_Kb7xoZWe23syM_8Igrc4u-GQ',
  authDomain: 'my-memo-f7bfd.firebaseapp.com',
  projectId: 'my-memo-f7bfd',
  appId: '1:173366391454:web:8eea82f5e594d65a60c18f'
};
const SDK = 'https://www.gstatic.com/firebasejs/9.23.0/';
const ON_KEY = 'hub.sync', BASE_KEY = 'hub.sync.base';

/* ───────── 합치기: 마지막으로 맞춘 값(base)과 비교해서 양쪽의 변경을 모두 살려요 ───────── */
const canon = (v) => JSON.stringify(v, (k, x) => (isObj(x) ? Object.fromEntries(Object.keys(x).sort().map((n) => [n, x[n]])) : x));
const same = (a, b) => canon(a) === canon(b);
const syncPart = (d) => ({ custom: d.custom, edit: d.edit, cats: d.cats, fav: d.fav, hidden: d.hidden, order: d.order });
const EMPTY = () => ({ custom: [], edit: {}, cats: null, fav: [], hidden: [], order: [] });

/* 한 항목의 세 값 중 남길 것. 한쪽만 바꿨으면 그쪽, 지움과 수정이 겹치면 수정을 살려요 */
function pick(b, l, r, preferRemote) {
  if (same(l, r)) return l;
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  if (l === undefined) return r;
  if (r === undefined) return l;
  return preferRemote ? r : l;
}
const wrapId = (id) => ({ id });
const byId = (list) => new Map(list.map((x) => [x.id, x]));
/* 순서가 있는 목록(분류·등록한 웹사이트) */
function mergeList(b, l, r, preferRemote, tail) {
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  const bm = byId(b), lm = byId(l), rm = byId(r);
  const reordered = (list, map) => !same(b.filter((x) => map.has(x.id)).map((x) => x.id), list.filter((x) => bm.has(x.id)).map((x) => x.id));
  const localFirst = reordered(l, lm) && !(preferRemote && reordered(r, rm));
  const first = localFirst ? l : r, second = localFirst ? r : l;
  const out = [];
  const add = (id, beforeTail) => {
    const v = pick(bm.get(id), lm.get(id), rm.get(id), preferRemote);
    if (v === undefined) return;
    const at = beforeTail ? out.findIndex((x) => x.id === tail) : -1;
    if (at < 0) out.push(v); else out.splice(at, 0, v);
  };
  const done = new Set(first.map((x) => x.id));
  for (const x of first) add(x.id, false);
  for (const x of second) if (!done.has(x.id)) add(x.id, !!tail && x.id !== tail);
  return out;
}
/* 있다/없다만 있는 목록(즐겨찾기·숨긴 앱) */
function mergeSet(b, l, r, preferRemote) {
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  const order = preferRemote ? [...r, ...l] : [...l, ...r];
  return [...new Set(order)].filter((id) => pick(b.includes(id), l.includes(id), r.includes(id), preferRemote));
}

function merge(base, local, remote, preferRemote) {
  const b = base || EMPTY();                           // 처음 연결: 양쪽을 합치고, 겹치면 먼저 올라간 값(remote)
  const catsOf = (d) => d.cats || DEFAULT_CATS;
  let list = mergeList(catsOf(b), catsOf(local), catsOf(remote), preferRemote, FALLBACK);

  /* 두 기기에서 같은 이름의 분류를 따로 만든 경우 하나로 */
  const catMap = new Map(), names = new Map(), remoteCats = byId(catsOf(remote));
  const rank = (c) => (c.id === FALLBACK ? 2 : 0) + (remoteCats.has(c.id) ? 1 : 0);   // '기타'는 늘 남겨요
  for (const c of [...list].sort((x, y) => rank(y) - rank(x))) {
    if (names.has(c.name)) catMap.set(c.id, names.get(c.name)); else names.set(c.name, c.id);
  }
  list = list.filter((c) => !catMap.has(c.id));
  const toCat = (o) => (o.cat && catMap.has(o.cat) ? { ...o, cat: catMap.get(o.cat) } : o);

  let custom = mergeList(b.custom, local.custom, remote.custom, preferRemote).map(toCat);
  /* 두 기기에서 같은 주소를 따로 등록한 경우 하나로 */
  const idMap = {}, urls = new Map(), remoteLinks = byId(remote.custom);
  for (const c of [...custom].sort((x, y) => remoteLinks.has(y.id) - remoteLinks.has(x.id))) {
    if (urls.has(c.url)) idMap[c.id] = urls.get(c.url); else urls.set(c.url, c.id);
  }
  custom = custom.filter((c) => !idMap[c.id]);
  const toIds = (arr) => [...new Set(arr.map((id) => idMap[id] || id))];

  const edit = {};
  for (const k of new Set([...Object.keys(b.edit), ...Object.keys(local.edit), ...Object.keys(remote.edit)])) {
    const v = pick(b.edit[k], local.edit[k], remote.edit[k], preferRemote);
    if (v !== undefined) edit[k] = toCat(v);
  }
  const merged = clean({
    custom, edit, cats: same(list, DEFAULT_CATS) ? null : list,
    fav: toIds(mergeSet(b.fav, local.fav, remote.fav, preferRemote)),
    hidden: toIds(mergeSet(b.hidden, local.hidden, remote.hidden, preferRemote)),
    order: toIds(mergeList(b.order.map(wrapId), local.order.map(wrapId), remote.order.map(wrapId), preferRemote).map((x) => x.id))
  });
  return { data: syncPart(merged), ids: idMap };
}

/* ───────── 연결 상태 ───────── */
let auth = null, db = null, user = null, ref = null, unwatch = null;
let sdk = null, ready = false, loadFailed = false;
let syncing = false, again = false, timer = null, syncStatus = '', announce = false, retries = 0;

const syncOn = () => read(ON_KEY) === true;
/* 고치는 창이 열려 있는 동안에는 화면 밑의 내용을 바꾸지 않아요 */
const editing = () => { const s = state(); return s.v === 'sheet' && s.name !== 'menu'; };
function refreshMenu() { if (!$('backdrop').hidden && state().name === 'menu') menuSheet(); }
function setStatus(text) { syncStatus = text; refreshMenu(); }
function schedule(ms) {
  if (!user) return;
  clearTimeout(timer);
  timer = setTimeout(() => { timer = null; syncNow(); }, ms === undefined ? 800 : ms);
}

function loadScript(src) {
  return new Promise((ok, no) => {
    const s = el('script', { src });
    s.onload = ok;
    s.onerror = () => { s.remove(); no(new Error('load')); };
    document.head.append(s);
  });
}
function loadSdk() {
  if (sdk) return sdk;
  loadFailed = false;
  sdk = (async () => {
    for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) await loadScript(SDK + f);
    /* 'hub' 이름의 별도 연결: 같은 주소의 메모 앱 로그인과 섞이지 않아요 */
    const app = firebase.apps.find((a) => a.name === 'hub') || firebase.initializeApp(FIREBASE, 'hub');
    auth = app.auth(); db = app.firestore();
    auth.onAuthStateChanged(onUser);
  })().catch(() => { sdk = null; loadFailed = true; refreshMenu(); });
  return sdk;
}

function stopWatching() { if (unwatch) unwatch(); unwatch = null; clearTimeout(timer); timer = null; }
function onUser(u) {
  ready = true; stopWatching();
  user = u || null; ref = null; syncStatus = '';
  if (user) {
    write(ON_KEY, true);
    ref = db.collection('users').doc(user.uid).collection('hub').doc('state');
    watch();
    schedule(0);
  } else if (syncOn()) toast('동기화하려면 다시 로그인해 주세요', '설정', () => openSheet('menu'), 6000);
  refreshMenu();
}
function watch() {
  if (unwatch || !ref) return;
  unwatch = ref.onSnapshot((snap) => {
    if (snap.metadata && snap.metadata.hasPendingWrites) return;
    let remote = null;
    try { remote = snap.exists ? syncPart(clean(JSON.parse(snap.data().json))) : null; } catch (e) { return; }
    if (!remote || (matchesBase(remote) && matchesBase(syncPart(clean(data))))) return;   // 이미 맞춘 내용
    schedule(200);
  }, () => { unwatch = null; setStatus('연결이 끊겼어요. “지금 맞추기”를 눌러 주세요'); });
}

/* 마지막으로 맞춘 내용과 같은가 */
function matchesBase(part) {
  const saved = read(BASE_KEY);
  return !!user && !!saved && saved.uid === user.uid && same(part, syncPart(clean(saved.data)));
}

async function syncNow() {
  if (!user || !ref) return;
  if (syncing || editing()) { again = true; return; }
  syncing = true; again = false;
  const me = user, doc = ref;
  setStatus('맞추는 중…');
  try {
    let result = null;
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(doc);
      const stored = read(KEY);
      const local = syncPart(clean(stored));
      const saved = stored ? read(BASE_KEY) : null;          // 기기 저장값이 사라졌으면 '지움'으로 보지 않아요
      const base = saved && saved.uid === me.uid ? syncPart(clean(saved.data)) : null;
      let remote = null;
      if (snap.exists) {
        const json = JSON.parse(snap.data().json);
        if (!isObj(json) || json.app !== 'app-drawer') throw new Error('format');   // 모르는 내용은 덮어쓰지 않아요
        remote = syncPart(clean(json));
      }
      const m = remote ? merge(base, local, remote, !base) : { data: local, ids: {} };
      if (!remote || !same(m.data, remote)) tx.set(doc, { json: JSON.stringify({ app: 'app-drawer', ...m.data }), updated: Date.now() });
      result = { start: local, merged: m.data, ids: m.ids };
    });
    if (user !== me) return;                                  // 그사이 로그아웃
    retries = 0;
    if (editing()) again = true;                              // 창을 닫은 뒤에 다시
    else apply(me, result);
  } catch (e) {
    const offline = !navigator.onLine || (e && e.code === 'unavailable');
    setStatus(offline ? '오프라인이에요. 연결되면 맞춰요' : '맞추지 못했어요 (' + ((e && (e.code || e.message)) || '오류') + ')');
    if (retries < 5) schedule(4000 * 2 ** retries++);         // 잠깐의 오류는 점점 간격을 늘려 다시
  } finally {
    syncing = false;
    if (again && !editing()) schedule();
  }
}
function apply(me, result) {
  const now = clean(read(KEY));
  const nowPart = syncPart(now);
  /* 맞추는 동안 이 기기에서 또 바꾼 것이 있으면 그 변경을 얹어요 */
  const final = same(nowPart, result.start) ? result.merged : merge(result.start, nowPart, result.merged, false).data;
  const next = clean({ ...now, ...final, recent: now.recent.map((id) => result.ids[id] || id) });
  const changed = !same(next, now);
  data = next;
  if (!write(KEY, data)) { setStatus('이 브라우저에 저장할 수 없어요'); return; }
  write(BASE_KEY, { uid: me.uid, data: result.merged });      // 반드시 data 를 저장한 다음에
  if (changed) render();
  if (!same(final, result.merged)) again = true;
  const t = new Date();
  setStatus(t.getHours() + ':' + String(t.getMinutes()).padStart(2, '0') + '에 맞췄어요');
  if (announce) { announce = false; toast('동기화를 켰어요'); }
}

/* app.js 의 save() 가 불러요 */
function syncChanged() {
  if (user && !matchesBase(syncPart(clean(data)))) schedule();
}

function signIn() {
  const provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  announce = true;
  auth.signInWithPopup(provider).catch((err) => {            // 누른 즉시 호출해야 팝업이 막히지 않아요
    announce = false;
    const code = (err && err.code) || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
    toast(code === 'auth/popup-blocked' ? '팝업이 막혔어요. 브라우저에서 팝업을 허용해 주세요' : '로그인하지 못했어요 (' + (code || '오류') + ')', null, null, 6000);
  });
}
function signOutSync() {
  if (!confirm('동기화를 끌까요? 이 기기의 내용은 그대로 남아요.')) return;
  stopWatching();
  try { localStorage.removeItem(ON_KEY); localStorage.removeItem(BASE_KEY); } catch (e) { /* 저장 불가 */ }
  auth.signOut();
}

/* 설정 창에 들어가는 부분 */
function syncSection() {
  if (!ready && !sdk && !loadFailed) loadSdk();               // 로그인 팝업을 위해 미리 불러 둬요
  const head = el('h3', { textContent: 'PC·휴대폰 동기화' });
  if (user) {
    return [head,
      el('p', { className: 'hint', textContent: (user.email || 'Google 계정') + (syncStatus ? ' · ' + syncStatus : '') }),
      btn('지금 맞추기', () => { watch(); syncNow(); }),
      btn('동기화 끄기', signOutSync)];
  }
  const b = btn(ready ? 'Google 계정으로 동기화 켜기' : (loadFailed ? '다시 불러오기' : '불러오는 중…'),
    ready ? signIn : () => { loadSdk(); refreshMenu(); }, 'primary');
  b.disabled = !ready && !loadFailed;
  return [head,
    el('p', { className: 'hint', textContent: 'PC와 휴대폰에서 같은 Google 계정으로 켜면 등록한 웹사이트·분류·즐겨찾기·숨긴 앱이 자동으로 맞춰져요. 두 기기의 내용은 합쳐져요.' }),
    loadFailed && el('p', { className: 'warn', textContent: '로그인 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.' }),
    b];
}

window.addEventListener('popstate', () => { if (again) schedule(300); });
window.addEventListener('online', () => { if (syncOn()) loadSdk().then(() => { watch(); schedule(0); }); });
document.addEventListener('visibilitychange', () => {
  if (!user) return;
  if (document.visibilityState === 'visible') { watch(); schedule(0); } else if (timer) { clearTimeout(timer); timer = null; syncNow(); }   // 닫기 전에 바로 올려요
});
if (syncOn()) loadSdk();
