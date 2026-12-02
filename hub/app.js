'use strict';
const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => {
  const n = document.createElement(tag);
  Object.assign(n, props || {});
  n.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
  return n;
};
const btn = (text, onclick, className) => el('button', { type: 'button', textContent: text, onclick, className: className || '' });

/* ───────── 저장 (같은 github.io 의 다른 앱과 겹치지 않게 'hub.' 접두어) ───────── */
const KEY = 'hub.v1', REPO_KEY = 'hub.repos';
const read = (k, store) => { try { return JSON.parse((store || localStorage).getItem(k)); } catch (e) { return null; } };
const write = (k, v, store) => { try { (store || localStorage).setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
function safeUrl(v) {
  let s = str(v, 2000);
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
  try { const u = new URL(s); return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.') ? u.href : ''; }
  catch (e) { return ''; }
}
const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : []);
/* ───────── 분류: id 는 고정, 이름·색·순서는 바꿀 수 있어요 ───────── */
const ALL = '전체', NEW_CAT = '새 앱', FALLBACK = '기타', COLORS = ['주황', '초록', '노랑', '빨강', '파랑', '보라', '청록', '분홍'];
const DEFAULT_CATS = CATEGORIES.map((name, i) => ({ id: name, name, color: i % COLORS.length }));
const reserved = (name) => name === ALL || name === NEW_CAT;
const newId = (prefix) => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function cleanCats(v) {
  if (!Array.isArray(v)) return null;                       // 바꾼 적이 없으면 기본 분류
  const out = [], seenId = new Set(), seenName = new Set();
  for (const c of v.filter(isObj)) {
    const id = str(c.id, 60), name = str(c.name, 20);
    if (!id || !name || reserved(id) || reserved(name) || seenId.has(id) || seenName.has(name)) continue;
    seenId.add(id); seenName.add(name);
    out.push({ id, name, color: Number.isInteger(c.color) && c.color >= 0 && c.color < COLORS.length ? c.color : 0 });
    if (out.length >= 30) break;
  }
  if (!seenId.has(FALLBACK)) out.push({ ...DEFAULT_CATS.find((c) => c.id === FALLBACK), name: seenName.has(FALLBACK) ? '그 밖' : FALLBACK });
  return out;
}
const fields = (o) => {
  const r = {};
  if (str(o.name, 40)) r.name = str(o.name, 40);
  if (typeof o.desc === 'string') r.desc = str(o.desc, 80);
  if (str(o.emoji, 8)) r.emoji = str(o.emoji, 8);
  if (str(o.cat, 60)) r.cat = str(o.cat, 60);
  if (safeUrl(o.url)) r.url = safeUrl(o.url);
  return r;
};
/* 저장값·백업 파일은 항상 이 함수를 거쳐요 (이상한 값·위험한 주소 제거) */
function clean(d) {
  d = isObj(d) ? d : {};
  const custom = (Array.isArray(d.custom) ? d.custom : []).filter(isObj)
    .map((c) => ({ desc: '', emoji: '🔗', cat: '기타', ...fields(c), id: str(c.id, 60) }))
    .filter((c) => c.id.startsWith('link:') && c.name && c.url);
  const edit = {};
  if (isObj(d.edit)) for (const [k, v] of Object.entries(d.edit)) if (isObj(v) && k !== '__proto__') edit[k] = fields(v);
  return { fav: ids(d.fav), hidden: ids(d.hidden), recent: ids(d.recent).slice(0, 4), custom, edit, cats: cleanCats(d.cats), order: ids(d.order).slice(0, 800), folded: ids(d.folded), view: d.view === 'grid' ? 'grid' : 'list' };
}
let data = clean(read(KEY));
const cats = () => data.cats || DEFAULT_CATS;
const catOf = (id) => (id === NEW_CAT ? { id: NEW_CAT, name: NEW_CAT, color: 5 } : cats().find((c) => c.id === id));
function editCats() { if (!data.cats) data.cats = DEFAULT_CATS.map((c) => ({ ...c })); return data.cats; }
function save() {
  if (!write(KEY, data)) toast('이 브라우저에서는 저장할 수 없어요', null, null, 4000);
  else if (typeof syncChanged === 'function') syncChanged();   // sync.js
}

/* ───────── 앱 목록 만들기 ───────── */
const ORIGIN_PATH = (id) => '/' + encodeURIComponent(id) + '/';
let repos = (() => { const r = read(REPO_KEY); return r && Array.isArray(r.list) ? r : { t: 0, list: [] }; })();
const dead = read('hub.dead', window.sessionStorage) || {};

function allItems() {
  const known = new Set(APPS.map((a) => a.id.toLowerCase()));
  const base = APPS.map((a) => ({
    ...a, kind: 'app', url: a.needsUrl ? '' : ORIGIN_PATH(a.id),
    img: a.icon ? ORIGIN_PATH(a.id) + a.icon : ''
  }));
  const found = repos.list
    .filter((r) => r && typeof r.name === 'string' && !known.has(r.name.toLowerCase()))
    .map((r) => ({ id: r.name, kind: 'found', name: r.name, desc: str(r.desc, 80) || '새로 찾은 앱', emoji: '✨', cat: '새 앱', url: ORIGIN_PATH(r.name), img: '' }));
  const mine = data.custom.map((c) => ({ ...c, kind: 'link', img: '' }));
  return [...base, ...found, ...mine].map((it) => (it.kind === 'link' ? { ...it } : { ...it, ...(data.edit[it.id] || {}) }))
    .map((it) => ({ ...it, cat: catOf(it.cat) ? it.cat : FALLBACK }))   // 없어진 분류의 앱은 '기타'로
    .map((it, i) => ({ it, i, k: data.order.indexOf(it.id) }))           // 직접 정한 순서가 먼저, 나머지는 원래 순서
    .sort((a, b) => (a.k < 0 ? 1e9 : a.k) - (b.k < 0 ? 1e9 : b.k) || a.i - b.i).map((x) => x.it);
}
const visible = () => allItems().filter((i) => !data.hidden.includes(i.id));
const fullUrl = (item) => new URL(item.url, location.origin).href;

/* ───────── 알림 ───────── */
let toastT = null;
function toast(msg, label, fn, ms) {
  clearTimeout(toastT);
  $('toastText').textContent = msg; $('toast').hidden = false;
  const b = $('toastBtn'); b.hidden = !label; b.textContent = label || '';
  b.onclick = () => { $('toast').hidden = true; if (fn) fn(); };
  toastT = setTimeout(() => { $('toast').hidden = true; }, ms || 2600);
}

/* ───────── 화면 ───────── */
let q = '', cat = ALL;
let selecting = false;            // 여러 개 고르는 중 (select.js)
const picked = new Set();

function iconFor(item) {
  const box = el('span', { className: 'ico' }, item.emoji);
  box.setAttribute('aria-hidden', 'true');
  box.dataset.color = String(catOf(item.cat).color);
  if (item.img) {
    const img = el('img', { alt: '', width: 48, height: 48, decoding: 'async' });
    img.onload = () => box.replaceChildren(img);
    img.src = item.img;
  }
  return box;
}

function card(item) {
  const note = !item.url ? '주소를 넣어 주세요' : (dead[item.id] && item.url === ORIGIN_PATH(item.id) ? '지금은 열리지 않아요' : (typeof linkNote === 'function' ? linkNote(item) : ''));
  const text = el('span', { className: 'text' },
    el('b', { textContent: item.name }),
    el('span', { textContent: note || item.desc, className: note ? 'warn' : '' }));
  let open;
  if (item.url) {
    open = el('a', { className: 'open', href: item.url }, iconFor(item), text);
    open.onclick = () => remember(item.id);
  } else {
    open = el('button', { type: 'button', className: 'open', onclick: () => openSheet('edit', item.id) }, iconFor(item), text);
  }
  const fav = data.fav.includes(item.id);
  const star = btn(fav ? '★' : '☆', () => toggleFav(item.id), 'star');
  star.setAttribute('aria-pressed', String(fav));
  star.setAttribute('aria-label', item.name + ' 즐겨찾기');
  const more = btn('⋮', () => openSheet('item', item.id), 'more');
  more.setAttribute('aria-label', item.name + ' 더보기');
  open.draggable = false;
  if (selecting) {                                    // 고르는 중에는 눌러도 열리지 않고 선택만 바뀌어요
    open.onclick = (e) => { e.preventDefault(); togglePick(item.id); };
    open.setAttribute('role', 'checkbox'); open.setAttribute('aria-checked', String(picked.has(item.id)));
  }
  const li = el('li', { className: 'card' + (selecting ? ' sel' : '') + (selecting && picked.has(item.id) ? ' picked' : '') }, open, el('span', { className: 'tools' }, star, more));
  li.dataset.id = item.id;
  return li;
}

function section(key, title, items, color, foldable) {
  const closed = foldable && data.folded.includes(key);
  const dot = color === undefined ? null : el('i', { className: 'dot' });
  if (dot) dot.dataset.color = String(color);
  const parts = [dot, el('span', { textContent: title }), el('small', { textContent: String(items.length) })];
  let head;
  if (foldable) {
    head = el('button', { type: 'button', className: 'fold', onclick: () => {
      data.folded = closed ? data.folded.filter((x) => x !== key) : [...data.folded, key];
      save(); render();
      const again = [...document.querySelectorAll('.fold')].find((b) => b.dataset.key === key);
      if (again) again.focus({ preventScroll: true });
    } }, ...parts, el('em', { textContent: closed ? '▸' : '▾' }));
    head.dataset.key = key; head.setAttribute('aria-expanded', String(!closed));
  } else head = el('span', { className: 'fold' }, ...parts);
  const box = el('section', {}, el('h2', {}, head), closed ? null : el('ul', {}, ...items.map(card)));
  if (key.startsWith('cat:') && key !== 'cat:' + NEW_CAT) box.dataset.drop = key.slice(4);   // 끌어다 놓을 수 있는 분류
  return box;
}

function render() {
  if (typeof dragHoldsRender === 'function' && dragHoldsRender()) return;   // drag.js
  const items = visible();
  const allCats = [...cats(), catOf(NEW_CAT)];
  const used = allCats.filter((c) => c.id.startsWith('c:') || items.some((i) => i.cat === c.id));
  if (cat !== ALL && !used.some((c) => c.id === cat)) cat = ALL;
  $('count').textContent = items.length + '개';
  const left = $('chips').scrollLeft;
  $('chips').replaceChildren(...[{ id: ALL, name: ALL }, ...used].map((c) => {
    const b = btn(c.name, () => setFilter(q, c.id), 'chip');
    b.setAttribute('aria-pressed', String(c.id === cat));
    if (c.color !== undefined) { const d = el('i', { className: 'dot' }); d.dataset.color = String(c.color); b.prepend(d); }
    return b;
  }), btn('✎ 분류 관리', () => openSheet('cats'), 'chip manage'));
  $('chips').scrollLeft = left;
  $('viewBtn').textContent = data.view === 'grid' ? '☰' : '▦';
  $('viewBtn').setAttribute('aria-label', data.view === 'grid' ? '목록으로 보기' : '아이콘으로 보기');
  $('list').className = data.view;

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = items.filter((i) => (cat === ALL || i.cat === cat) &&
    words.every((w) => [i.name, i.desc, catOf(i.cat).name, i.id, i.url].join(' ').toLowerCase().includes(w)));
  const out = [];
  if (!words.length && cat === ALL) {
    const byId = new Map(items.map((i) => [i.id, i]));
    const favs = data.fav.map((id) => byId.get(id)).filter(Boolean);
    const recent = data.recent.map((id) => byId.get(id)).filter((i) => i && !data.fav.includes(i.id));
    if (favs.length) out.push(section('fav', '⭐ 즐겨찾기', favs, undefined, true));
    if (recent.length) out.push(section('recent', '🕘 최근에 연 앱', recent, undefined, true));
    for (const c of allCats) { const g = match.filter((i) => i.cat === c.id); if (g.length) out.push(section('cat:' + c.id, c.name, g, c.color, true)); }
  } else if (match.length) {
    const c = catOf(cat);
    const box = section('result', words.length ? '검색 결과' : c.name, match, words.length ? undefined : c.color, false);
    if (!words.length && cats().some((x) => x.id === cat)) box.dataset.drop = cat;     // 분류 하나만 볼 때도 끌어 놓을 수 있어요
    out.push(box);
  }
  if (!out.length) {
    out.push(el('p', { className: 'empty', textContent: words.length ? '찾는 앱이 없어요.' : '이 분류는 아직 비어 있어요.' }));
    if (!words.length) out.push(btn('＋ 이 분류에 웹사이트 추가', () => openSheet('edit'), 'primary wide'));
  }
  $('list').replaceChildren(...out);
  if (typeof selRefresh === 'function') selRefresh();   // select.js
}

function remember(id) { data.recent = [id, ...data.recent.filter((x) => x !== id)].slice(0, 4); save(); }
function toggleFav(id) {
  data.fav = data.fav.includes(id) ? data.fav.filter((x) => x !== id) : [...data.fav, id];
  save(); render();
}

/* ───────── 뒤로가기: 창 닫기 → 검색·분류 해제 → 앱 종료 ───────── */
let afterPop = null;
const state = () => history.state || { v: 'home' };
const isEmpty = (s) => !s.q && (!s.cat || s.cat === ALL);

function setFilter(nq, ncat) {
  q = nq; cat = ncat;
  const s = { v: 'filter', q, cat, sel: selecting };
  if (state().v === 'filter') history.replaceState(s, '');
  else if (!isEmpty(s)) history.pushState(s, '');
  render(); track();
}
/* deeper: 지금 창 위에 한 단계 더 열기 (뒤로가기 하면 이전 창) */
function openSheet(name, id, extra, deeper) {
  const s = { v: 'sheet', name, id, q, cat, sel: selecting, ...(extra || {}) };
  if (state().v === 'sheet' && !deeper) history.replaceState(s, ''); else history.pushState(s, '');
  renderSheet(s);
}
function closeSheet(then) {
  if (state().v !== 'sheet') { hideSheet(); if (then) then(); return; }
  afterPop = then || null; history.back();
}
let lastView = state().v, lastEmpty = true, opener = null;
window.addEventListener('popstate', () => {
  const s = state();
  if (s.v === 'select' && !selecting) { history.back(); return; }      // 이미 끝난 선택 단계는 건너뛰어요
  if (selecting && !s.sel) { selecting = false; picked.clear(); }       // 뒤로가기 = 선택 끝내기
  /* 이미 비어 있는 검색 단계는 화면 변화가 없으므로 한 번에 건너뛰어요 */
  const skip = s.v === 'home' && lastView === 'filter' && lastEmpty;
  q = s.q || ''; cat = s.cat || ALL; $('q').value = q;
  if (s.v === 'sheet') renderSheet(s); else hideSheet();
  render(); track();
  if (skip) { history.back(); return; }
  if (afterPop) { const fn = afterPop; afterPop = null; fn(); }
});
function track() { lastView = state().v; lastEmpty = !q && cat === ALL; }

/* ───────── 아래에서 올라오는 창 ───────── */
function hideSheet() {
  if ($('backdrop').hidden) return;
  $('backdrop').hidden = true; document.body.classList.remove('locked');
  for (const n of document.querySelectorAll('header,main,.bar')) n.inert = false;
  if (opener && opener.isConnected) opener.focus({ preventScroll: true });
}
function showSheet(title, ...body) {
  const keep = !$('backdrop').hidden && $('sheetTitle').textContent === title ? $('sheet').scrollTop : 0;
  if ($('backdrop').hidden) opener = document.activeElement;
  $('sheetTitle').textContent = title; $('sheetBody').replaceChildren(...body.filter(Boolean));
  $('backdrop').hidden = false; document.body.classList.add('locked');
  for (const n of document.querySelectorAll('header,main,.bar')) n.inert = true;
  $('sheet').focus({ preventScroll: true }); $('sheet').scrollTop = keep;
}
function renderSheet(s) {
  track();
  const item = s.id ? allItems().find((i) => i.id === s.id) : null;
  if (s.name === 'menu') return menuSheet();
  if (s.name === 'edit' && (!s.id || item)) return editSheet(item, s.pre);
  if (s.name === 'bulk') return bulkSheet();
  if (s.name === 'selmove' && typeof selMoveSheet === 'function') return selMoveSheet();
  if (s.name === 'check' && typeof checkSheet === 'function') return checkSheet();
  if (s.name === 'cats') return catsSheet();
  if (s.name === 'cat' && cats().some((c) => c.id === s.id)) return catSheet(s.id);
  if (s.name === 'item' && item) return itemSheet(item);
  closeSheet();
}

function share(title, url) {
  if (navigator.share) { navigator.share({ title, url }).catch(() => { /* 취소 */ }); return; }
  const done = () => toast('주소를 복사했어요'), no = () => toast(url, null, null, 8000);
  if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, no); else no();
}

function itemSheet(item) {
  showSheet(item.name,
    el('p', { className: 'hint', textContent: item.url ? fullUrl(item) : '아직 주소가 없어요.' }),
    item.url && btn('열기', () => closeSheet(() => { remember(item.id); location.href = item.url; }), 'primary'),
    item.url && btn('주소 공유하기', () => share(item.name, fullUrl(item))),
    btn(data.fav.includes(item.id) ? '즐겨찾기 빼기' : '즐겨찾기 넣기', () => { toggleFav(item.id); closeSheet(); }),
    btn('이름·아이콘·분류·주소 고치기', () => openSheet('edit', item.id)),
    el('h3', { textContent: '분류 옮기기' }),
    el('div', { className: 'picks' }, ...cats().map((c) => {
      const b = btn(c.name, () => { moveTo(item, c.id); closeSheet(() => toast('‘' + c.name + '’(으)로 옮겼어요')); }, 'chip');
      const d = el('i', { className: 'dot' }); d.dataset.color = String(c.color); b.prepend(d);
      b.setAttribute('aria-pressed', String(c.id === item.cat));
      return b;
    })),
    item.kind === 'link'
      ? btn('이 링크 삭제', () => {
          if (!confirm('"' + item.name + '" 링크를 삭제할까요?')) return;
          data.custom = data.custom.filter((c) => c.id !== item.id);
          for (const k of ['fav', 'recent', 'hidden']) data[k] = data[k].filter((x) => x !== item.id);
          save(); render(); closeSheet();
        }, 'danger')
      : btn('내 화면에서 숨기기', () => {
          data.hidden.push(item.id); save(); render();
          closeSheet(() => toast('숨겼어요. 설정에서 다시 꺼낼 수 있어요', null, null, 4000));
        }, 'danger'));
}

function moveTo(item, catId) {
  if (item.kind === 'link') data.custom = data.custom.map((c) => (c.id === item.id ? { ...c, cat: catId } : c));
  else data.edit[item.id] = { ...(data.edit[item.id] || {}), cat: catId };
  data.order = data.order.filter((x) => x !== item.id);   // 옮긴 앱은 새 분류의 맨 끝으로
  save(); render();
}
function addCat(name) {
  const n = name.trim().slice(0, 20);
  if (!n || reserved(n)) return null;
  const found = cats().find((c) => c.name === n);
  if (found) return found.id;
  const list = editCats();
  if (list.length >= 30) return null;
  const taken = new Set(list.map((c) => c.color));
  const free = COLORS.findIndex((_, i) => !taken.has(i));
  const c = { id: newId('c:'), name: n, color: free >= 0 ? free : list.length % COLORS.length };
  const at = list.findIndex((x) => x.id === FALLBACK);       // '기타' 앞에 넣어요
  list.splice(at < 0 ? list.length : at, 0, c);
  return c.id;
}

const input = (value, props) => el('input', { type: 'text', value, autocomplete: 'off', ...props });
const label = (t, n) => el('label', {}, el('span', { textContent: t }), n);
const EMOJIS = ['🔗', '🏠', '🛒', '📚', '🎮', '🎵', '📺', '💰', '🏀', '🍽️', '✈️', '🛠️'];
const NEW_OPTION = '__new__';
const hostName = (u) => new URL(u).hostname.replace(/^www\./, '');

function editSheet(item, pre) {
  const isNew = !item;
  const startCat = catOf(cat) && cat !== NEW_CAT ? cat : FALLBACK;   // 보고 있던 분류를 미리 선택
  const v = item || { name: '', url: '', desc: '', emoji: '🔗', cat: startCat, ...(pre || {}) };
  const name = input(v.name, { maxLength: 40, placeholder: '비워 두면 주소로 정해져요' });
  const url = input(v.url ? (item ? fullUrl(v) : v.url) : '', { inputMode: 'url', placeholder: '예: naver.com 또는 https://…', autocapitalize: 'off', spellcheck: false });
  const desc = input(v.desc, { maxLength: 80, placeholder: '한 줄 설명 (선택)' });
  const emoji = input(v.emoji, { maxLength: 8 });
  const picks = el('div', { className: 'picks' }, ...EMOJIS.map((e) => btn(e, () => { emoji.value = e; }, 'chip')));
  const options = [...cats(), ...(v.cat === NEW_CAT ? [catOf(NEW_CAT)] : [])];
  const sel = el('select', {}, ...options.map((c) => el('option', { value: c.id, textContent: c.name, selected: c.id === v.cat })),
    el('option', { value: NEW_OPTION, textContent: '＋ 새 분류 만들기' }));
  const catName = input('', { maxLength: 20, placeholder: '예: 쇼핑, 공부' });
  const catRow = label('새 분류 이름', catName); catRow.hidden = true;
  sel.onchange = () => { catRow.hidden = sel.value !== NEW_OPTION; if (!catRow.hidden) catName.focus(); };
  const err = el('p', { className: 'warn', role: 'alert' });
  const form = el('form', { noValidate: true },
    label('주소', url), label('이름', name), label('분류', sel), catRow, label('아이콘 (이모지)', emoji), picks, label('설명', desc), err,
    el('button', { type: 'submit', className: 'primary', textContent: isNew ? '등록하기' : '저장하기' }),
    !isNew && item.kind !== 'link' && data.edit[item.id] && btn('원래대로 되돌리기', () => { delete data.edit[item.id]; save(); render(); closeSheet(); }),
    isNew && el('p', { className: 'hint', textContent: '어떤 웹사이트든 등록할 수 있어요. 주소는 공개되지 않고 이 기기에 저장돼요. 동기화를 켜면 내 Google 계정에도 보관해요.' }));
  form.onsubmit = (e) => {
    e.preventDefault();
    err.textContent = '';
    const raw = url.value.trim();
    const kept = !isNew && !!item.url && raw === fullUrl(item);   // 주소를 건드리지 않은 경우
    const u = kept ? fullUrl(item) : safeUrl(raw);
    if ((raw && !u) || (!raw && (isNew || item.kind === 'link'))) { err.textContent = '주소를 확인해 주세요. 예: naver.com'; url.focus(); return; }
    const n = name.value.trim() || (isNew ? hostName(u).slice(0, 40) : '');
    if (!n) { err.textContent = '이름을 넣어 주세요.'; name.focus(); return; }
    const twin = u && !kept && allItems().find((i) => i.url && (!item || i.id !== item.id) && fullUrl(i) === u);
    if (twin) { err.textContent = '이미 등록된 주소예요: ' + twin.name + (data.hidden.includes(twin.id) ? ' (설정의 숨긴 앱에 있어요)' : ''); url.focus(); return; }
    let catId = sel.value;
    if (catId === NEW_OPTION) {
      catId = addCat(catName.value);
      if (!catId) { err.textContent = '다른 분류 이름을 넣어 주세요.'; catName.focus(); return; }
    }
    const next = { name: n, desc: desc.value.trim(), emoji: emoji.value.trim() || v.emoji, cat: catId };
    if (isNew) data.custom.push({ id: newId('link:'), ...next, url: u });
    else if (item.kind === 'link') data.custom = data.custom.map((c) => (c.id === item.id ? { ...c, ...next, url: u } : c));
    else {
      /* 원래 주소와 같으면 따로 저장하지 않아요 */
      const prev = (data.edit[item.id] || {}).url;
      const url2 = kept ? prev : (u === new URL(ORIGIN_PATH(item.id), location.origin).href ? '' : u);
      data.edit[item.id] = url2 ? { ...next, url: url2 } : next;
    }
    save(); render(); closeSheet(() => toast(isNew ? '등록했어요' : '저장했어요'));
  };
  showSheet(isNew ? '웹사이트 등록' : '고치기', isNew && btn('📋 여러 개 한 번에 등록', () => openSheet('bulk')), form);
}

/* ───────── 한 번에 등록 ─────────
 * 한 줄에 하나씩 "이름, 주소". "[분류 이름]" 줄 아래는 그 분류로, 이름 앞 이모지는 아이콘으로. */
const EMOJI_HEAD = /^(\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*)\s*/u;
const SEPS = /^[\s,|:=>→–—-]+|[\s,|:=>→–—-]+$/g;           // 이름과 주소 사이의 구분 기호
function parseLines(text) {
  const rows = [];
  let group = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^(?:[-*•]|\d{1,2}[.)])\s+/, '');
    if (!line) continue;
    const head = line.match(/^\[([^[\]]+)\]$/);
    if (head) { group = head[1].trim(); continue; }
    let name = '', url = '';
    const found = line.match(/https?:\/\/\S+/i);
    if (found) {
      const after = line.slice(found.index + found[0].length);
      if (!/https?:\/\//i.test(after)) {                      // 한 줄에 주소 두 개는 받지 않아요
        url = safeUrl(found[0].replace(/[,;|]+$/, ''));
        name = line.slice(0, found.index).replace(SEPS, '') || after;
      }
    } else {                                                  // https:// 없이 적은 주소 (예: naver.com)
      const m = line.match(/^(.*?)[\s,|]*([^\s,|]+)$/);
      if (m && /^[^/:]+\.[a-z]{2,}(?:[/?#]|$)/i.test(m[2])) { url = safeUrl(m[2]); name = m[1]; }
    }
    name = name.replace(SEPS, '');
    let emoji = '';
    const e = name.match(EMOJI_HEAD);
    if (e && e[1].length <= 8) { emoji = e[1]; name = name.slice(e[0].length); }
    rows.push({ line: raw.trim(), group, name: name.trim().slice(0, 40), url, emoji });
  }
  return rows;
}

function bulkSheet() {
  const startCat = catOf(cat) && cat !== NEW_CAT ? cat : FALLBACK;
  const text = el('textarea', { rows: 8, spellcheck: false, autocapitalize: 'off', autocomplete: 'off',
    placeholder: '예산 관리, https://script.google.com/macros/s/…/exec\n[투자]\n시세 보기, https://…' });
  const sel = el('select', {}, ...cats().map((c) => el('option', { value: c.id, textContent: c.name, selected: c.id === startCat })),
    el('option', { value: NEW_OPTION, textContent: '＋ 새 분류 만들기' }));
  const catName = input('', { maxLength: 20, placeholder: '예: 쇼핑, 공부' });
  const catRow = label('새 분류 이름', catName); catRow.hidden = true;
  sel.onchange = () => { catRow.hidden = sel.value !== NEW_OPTION; if (!catRow.hidden) catName.focus(); };
  const err = el('p', { className: 'warn', role: 'alert' });
  const form = el('form', { noValidate: true },
    el('p', { className: 'hint', textContent: '한 줄에 하나씩 “이름, 주소”를 붙여 넣으세요. [업무]처럼 쓴 줄 아래는 그 분류로 들어가고, 이름 앞에 이모지를 붙이면 아이콘이 돼요.' }),
    label('붙여 넣기', text), label('분류 ([ ] 줄이 없는 주소)', sel), catRow, err,
    el('button', { type: 'submit', className: 'primary', textContent: '한 번에 등록하기' }),
    el('p', { className: 'hint', textContent: '이미 있는 주소는 건너뛰고 기존 설정은 그대로 둬요. 등록한 주소는 공개되지 않아요.' }));
  form.onsubmit = (ev) => {
    ev.preventDefault();
    err.textContent = '';
    const rows = parseLines(text.value);
    if (!rows.length) { err.textContent = '등록할 주소를 붙여 넣어 주세요.'; text.focus(); return; }
    if (rows.length > 100) { err.textContent = '한 번에 100줄까지 등록할 수 있어요.'; text.focus(); return; }
    const taken = new Set(allItems().filter((i) => i.url).map(fullUrl));
    const bad = [], fresh = [];
    let dup = 0;
    for (const r of rows) {
      if (!r.url) bad.push(r);
      else if (taken.has(r.url)) dup++;
      else { taken.add(r.url); fresh.push(r); }
    }
    let base = sel.value;
    if (base === NEW_OPTION && fresh.some((r) => !r.group)) {
      base = addCat(catName.value);
      if (!base) { err.textContent = '다른 분류 이름을 넣어 주세요.'; catName.focus(); return; }
    }
    if (base === NEW_OPTION) base = FALLBACK;
    fresh.forEach((r, i) => data.custom.push({
      id: newId('link:') + i.toString(36), name: r.name || hostName(r.url).slice(0, 40), desc: '',
      emoji: r.emoji || '🔗', cat: (r.group && addCat(r.group)) || base, url: r.url
    }));
    if (fresh.length) { save(); render(); }
    const done = fresh.length + '개 등록했어요' + (dup ? ' (이미 있는 ' + dup + '개는 건너뜀)' : '');
    if (bad.length) {                                          // 못 읽은 줄만 남겨 두고 알려 줘요
      let last = '';
      text.value = bad.map((r) => {
        const h = r.group !== last ? '[' + r.group + ']\n' : '';
        last = r.group;
        return h + r.line;
      }).join('\n');
      err.textContent = done + '. 남은 ' + bad.length + '줄은 주소를 확인해 주세요.';
      text.focus();
      return;
    }
    closeSheet(() => toast(fresh.length ? done : '모두 이미 등록된 주소예요', null, null, 5000));
  };
  showSheet('한 번에 등록', form);
}

function catsSheet() {
  const list = cats(), items = allItems();
  const move = (i, step) => {
    const l = editCats(); [l[i], l[i + step]] = [l[i + step], l[i]];
    save(); render(); catsSheet();
  };
  const rows = list.map((c, i) => {
    const d = el('i', { className: 'dot' }); d.dataset.color = String(c.color);
    const open = el('button', { type: 'button', className: 'catname', onclick: () => openSheet('cat', c.id, null, true) },
      d, el('span', { textContent: c.name }), el('small', { textContent: items.filter((x) => x.cat === c.id).length + '개 ✎' }));
    const up = btn('↑', () => move(i, -1), 'move'); up.disabled = i === 0; up.setAttribute('aria-label', c.name + ' 위로');
    const down = btn('↓', () => move(i, 1), 'move'); down.disabled = i === list.length - 1; down.setAttribute('aria-label', c.name + ' 아래로');
    const grip = el('span', { className: 'grip', textContent: '≡', title: '끌어서 순서 바꾸기' });
    grip.setAttribute('aria-hidden', 'true');   // 화면 낭독기·키보드는 ↑↓ 버튼을 써요
    const row = el('div', { className: 'catrow' }, grip, open, up, down);
    row.dataset.id = c.id;
    if (typeof sortable === 'function') sortable(grip, row);   // drag.js
    return row;
  });
  const name = input('', { maxLength: 20, placeholder: '새 분류 이름', ariaLabel: '새 분류 이름' });
  const err = el('p', { className: 'warn', role: 'alert' });
  const form = el('form', { noValidate: true }, el('div', { className: 'addrow' }, name, el('button', { type: 'submit', className: 'primary', textContent: '만들기' })), err);
  form.onsubmit = (e) => {
    e.preventDefault();
    err.textContent = '';
    const n = name.value.trim();
    if (cats().some((c) => c.name === n)) { err.textContent = '같은 이름의 분류가 있어요.'; return; }
    if (!addCat(n)) { err.textContent = '다른 이름을 넣어 주세요. (분류는 30개까지)'; return; }
    save(); render(); catsSheet(); toast('분류를 만들었어요');
  };
  showSheet('분류 관리', form, ...rows,
    el('p', { className: 'hint', textContent: '≡ 를 끌면 순서가 바뀌고, 이름을 누르면 이름·색을 바꾸거나 지울 수 있어요. 앱은 목록에서 끌어(휴대폰은 길게 눌러) 다른 분류에 놓으세요.' }));
}

function catSheet(id) {
  const c = cats().find((x) => x.id === id);
  const name = input(c.name, { maxLength: 20 });
  let color = c.color;
  const swatches = COLORS.map((t, i) => {
    const b = btn('', () => { color = i; swatches.forEach((x, j) => x.setAttribute('aria-pressed', String(i === j))); }, 'swatch');
    b.dataset.color = String(i); b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', String(i === color));
    return b;
  });
  const err = el('p', { className: 'warn', role: 'alert' });
  const form = el('form', { noValidate: true }, label('이름', name), el('div', { className: 'swatches' }, ...swatches), err,
    el('button', { type: 'submit', className: 'primary', textContent: '저장하기' }),
    id !== FALLBACK && btn('이 분류 삭제', () => {
      const n = allItems().filter((x) => x.cat === id).length;
      if (!confirm('"' + c.name + '" 분류를 삭제할까요?' + (n ? ' 안에 있는 ' + n + '개는 삭제되지 않고 기타 분류로 옮겨져요.' : ''))) return;
      data.cats = editCats().filter((x) => x.id !== id);
      data.folded = data.folded.filter((x) => x !== 'cat:' + id);
      save(); render(); closeSheet();
    }, 'danger'));
  form.onsubmit = (e) => {
    e.preventDefault();
    err.textContent = '';
    const n = name.value.trim();
    if (!n || reserved(n) || cats().some((x) => x.id !== id && x.name === n)) { err.textContent = '다른 이름을 넣어 주세요.'; return; }
    Object.assign(editCats().find((x) => x.id === id), { name: n, color });
    save(); render(); closeSheet(() => toast('저장했어요'));
  };
  showSheet('분류 고치기', form);
}

function menuSheet() {
  const hidden = allItems().filter((i) => data.hidden.includes(i.id));
  const file = el('input', { type: 'file', accept: '.json,application/json', className: 'file' });
  file.onchange = () => restore(file.files[0]);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  showSheet('설정',
    !isStandalone() && deferredPrompt && btn('홈 화면에 앱으로 설치하기', install, 'primary'),
    !isStandalone() && ios && el('p', { className: 'hint', textContent: 'Safari 공유 버튼에서 “홈 화면에 추가”를 누르면 앱처럼 쓸 수 있어요.' }),
    ...(typeof syncSection === 'function' ? syncSection() : []),
    el('h3', { textContent: '앱 목록' }),
    btn('웹사이트 여러 개 한 번에 등록', () => openSheet('bulk')),
    btn('분류 관리', () => openSheet('cats')),
    btn('앱 서랍 공유하기', () => share('앱 서랍', location.origin + location.pathname)),
    btn('새 앱 지금 찾기', () => discover(true)),
    typeof checkSheet === 'function' && btn('링크 상태 점검', () => openSheet('check')),
    el('h3', { textContent: '백업' }),
    el('p', { className: 'hint', textContent: '즐겨찾기·분류·등록한 웹사이트를 파일로 보관하거나 옮길 수 있어요. 불러오면 지금 내용이 파일 내용으로 바뀌어요.' }),
    btn('백업 파일 저장', backup),
    el('label', { className: 'btn' }, '백업 파일 불러오기', file),
    hidden.length > 0 && el('h3', { textContent: '숨긴 앱' }),
    ...hidden.map((i) => btn(i.name + ' 다시 보이기', () => {
      data.hidden = data.hidden.filter((x) => x !== i.id); save(); render(); menuSheet();
    })),
    el('a', { href: 'privacy.html', textContent: '개인정보 처리방침' }));
}

function backup() {
  const blob = new Blob([JSON.stringify({ app: 'app-drawer', ...data }, null, 2)], { type: 'application/json' });
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  const a = el('a', { href: URL.createObjectURL(blob), download: 'app-drawer-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '.json' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast('백업 파일을 저장했어요');
}
function restore(file) {
  if (!file) return;
  const fail = () => toast('앱 서랍 백업 파일이 아니에요', null, null, 4000);
  if (file.size > 1024 * 1024) return fail();
  file.text().then((t) => {
    const j = JSON.parse(t);
    if (!isObj(j) || j.app !== 'app-drawer') return fail();
    if (!confirm('지금 설정을 백업 파일 내용으로 바꿀까요?' + (read('hub.sync') === true ? ' 동기화 중이라 다른 기기에도 반영돼요.' : ''))) return;
    data = clean(j); save(); render(); closeSheet(() => toast('불러왔어요'));
  }).catch(fail);
}

/* ───────── 새 앱 자동 찾기 & 열림 확인 ───────── */
const onPages = location.hostname === GITHUB_USER + '.github.io';
let discovering = false;
async function discover(manual) {
  if (discovering) return;
  if (!manual && Date.now() - repos.t < 60 * 60 * 1000) return;
  discovering = true;
  try {
    const res = await fetch('https://api.github.com/users/' + GITHUB_USER + '/repos?per_page=100&sort=created', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    const json = await res.json();
    const list = json.filter((r) => r.has_pages && !r.archived && !r.fork && r.name.toLowerCase() !== GITHUB_USER + '.github.io' && r.name !== 'hub')
      .map((r) => ({ name: r.name, desc: r.description || '' }));
    const before = new Set(allItems().map((i) => i.id));
    repos = { t: Date.now(), list }; write(REPO_KEY, repos);
    const added = allItems().filter((i) => !before.has(i.id)).length;
    render();
    if (added) toast('새 앱 ' + added + '개를 찾았어요', null, null, 4000);
    else if (manual) toast('새로 생긴 앱이 없어요');
    checkAlive();
  } catch (e) { if (manual) toast('지금은 확인할 수 없어요. 잠시 뒤 다시 해 주세요', null, null, 4000); }
  discovering = false;
}
async function checkAlive() {
  if (!onPages || !navigator.onLine) return;
  const targets = allItems().filter((i) => i.kind !== 'link' && i.url === ORIGIN_PATH(i.id) && !(i.id in dead));
  await Promise.all(targets.map(async (i) => {
    try {
      const r = await fetch(i.url, { method: 'HEAD', cache: 'no-store' });
      if (r.ok || r.status === 404) dead[i.id] = r.status === 404;
    } catch (e) { /* 통신 실패는 판단하지 않아요 */ }
  }));
  write('hub.dead', dead, window.sessionStorage);
  if (targets.some((i) => dead[i.id])) render();
}

/* ───────── 설치 ───────── */
let deferredPrompt = null;
const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; if (state().name === 'menu') menuSheet(); });
window.addEventListener('appinstalled', () => { deferredPrompt = null; if (state().name === 'menu') menuSheet(); toast('설치가 끝났어요'); });
function install() {
  if (!deferredPrompt) return;
  const p = deferredPrompt; deferredPrompt = null;
  p.prompt(); p.userChoice.finally(() => closeSheet());
}

/* ───────── 서비스워커 & 자동 업데이트 ───────── */
let pendingReload = false;
if ('serviceWorker' in navigator) {
  let hadController = !!navigator.serviceWorker.controller;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      setInterval(check, 30 * 60 * 1000);
    }).catch(() => { /* 등록에 실패해도 앱은 정상 동작 */ });
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }   // 최초 설치는 알림 없이 통과
    pendingReload = true;
    toast('새 버전이 준비됐어요', '새로고침', () => location.reload(), 12000);
  });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { discover(false); return; }
  if (pendingReload && state().v !== 'sheet') location.reload();
});

/* ───────── 시작 ───────── */
$('q').addEventListener('input', () => setFilter($('q').value.trim(), cat));
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('q').blur(); });
$('addBtn').onclick = () => openSheet('edit');
$('catBtn').onclick = () => openSheet('cats');
$('menuBtn').onclick = () => openSheet('menu');
$('selBtn').onclick = () => (selecting ? exitSelect() : enterSelect());   // select.js
$('viewBtn').onclick = () => { data.view = data.view === 'grid' ? 'list' : 'grid'; save(); render(); };
$('closeBtn').onclick = () => closeSheet();
$('backdrop').addEventListener('click', (e) => { if (e.target === $('backdrop')) closeSheet(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('backdrop').hidden) closeSheet(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) { data = clean(read(KEY)); render(); } });   // 앱에서 뒤로 돌아온 경우
window.addEventListener('storage', (e) => { if (e.key === KEY) { data = clean(read(KEY)); render(); } });
window.addEventListener('online', () => { toast('다시 연결됐어요'); discover(false); });
window.addEventListener('offline', () => toast('오프라인이에요. 목록은 볼 수 있어요', null, null, 4000));

/* 휴대폰의 "공유" 메뉴에서 앱 서랍을 고르면 등록 창이 바로 열려요 (설치한 안드로이드 앱) */
function sharedSite() {
  const p = new URLSearchParams(location.search);
  if (!['url', 'text', 'title'].some((k) => p.has(k))) return null;
  const found = [p.get('url'), p.get('text')].map((t) => (t || '').match(/https?:\/\/\S+/)).find(Boolean);
  const url = found ? safeUrl(found[0]) : '';
  const title = str(p.get('title'), 40);
  return { url, name: /^https?:/i.test(title) ? '' : title };
}
const shared = sharedSite();
if (shared) history.replaceState({ v: 'home' }, '', location.pathname);   // 주소창에 남기지 않아요
(() => {
  const s = state();
  if (s.v === 'sheet' || s.v === 'select') { history.back(); return; }   // 새로고침하면 열린 창·선택은 닫아요
  q = s.q || ''; cat = s.cat || ALL; $('q').value = q;
})();
render(); track();
if (shared) openSheet('edit', undefined, { pre: shared });
discover(false);
checkAlive();
