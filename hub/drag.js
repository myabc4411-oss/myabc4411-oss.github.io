'use strict';
/* ───────── 끌어서 옮기기 (app.js 다음에 읽혀요) ─────────
 * 1) 목록의 앱 → 다른 분류, 또는 같은 분류 안의 다른 앱 앞·뒤(순서)
 *                              : 마우스는 바로 끌기, 터치는 길게 누른 뒤 끌기
 * 2) 분류 관리의 ≡ → 순서    : 바로 끌기
 * ⋮ → 분류 옮기기, ↑↓ 버튼은 그대로 쓸 수 있어요.
 */
const HOLD_MS = 400;      // 터치: 이만큼 누르고 있으면 집어요
const HOLD_SLOP = 10;     // 터치: 이만큼 움직이면 끌기가 아니라 화면 넘기기
const MOUSE_SLOP = 5;     // 마우스·≡: 이만큼 움직여야 끌기
const EDGE = 56, SPEED = 10;   // 가장자리에 대면 화면이 따라 움직여요
const EDGE_WAIT = 250;         // 분류 칸으로 지나가기만 할 때는 움직이지 않게
let drag = null, quietUntil = 0;

/* 끌기가 끝나면서 따라오는 '누름'으로 앱이 열리거나 창이 닫히지 않게 */
const quiet = () => { quietUntil = Date.now() + 350; };
document.addEventListener('click', (e) => {
  if (Date.now() < quietUntil && (e.target === $('backdrop') || e.target.closest('.card, .grip'))) { e.preventDefault(); e.stopPropagation(); }
}, true);

/* 손을 떼기 전에 취소된 경우: 나중에 손을 뗄 때의 '누름'도 막아요 */
function quietOnRelease(touch) {
  const up = touch ? 'touchend' : 'pointerup', down = touch ? 'touchstart' : 'pointerdown';
  const done = (e) => {
    window.removeEventListener(up, done, true); window.removeEventListener(down, done, true);
    if (e.type === up) quiet();
  };
  window.addEventListener(up, done, true); window.addEventListener(down, done, true);
}
/* released: 이미 손을 뗀 상태에서 부를 때만 true */
function cancelDrag(released) {
  const d = drag;
  if (!d) return;
  drag = null;
  clearTimeout(d.timer); cancelAnimationFrame(d.raf);
  if (!d.active) return;
  document.body.classList.remove('dragging');
  if (d.type === 'app') {
    d.ghost.remove(); d.tray.remove(); d.li.classList.remove('lifted'); markOver(d, null);
    if (released !== true) quietOnRelease(d.touch);
    if (d.stale) render();
  } else {
    for (const r of d.rows) { r.classList.remove('lifted', 'shift'); r.style.transform = ''; }
  }
}
/* app.js 의 render() 가 불러요: 끄는 동안에는 목록을 다시 그리지 않고 끝난 뒤에 그려요 */
function dragHoldsRender() {
  if (!drag || drag.type !== 'app') return false;
  if (!drag.active) { cancelDrag(); return false; }
  drag.stale = true;
  return true;
}
function frame() {
  const d = drag;
  if (!d || !d.active) return;
  if (d.type === 'app') scrollApp(d); else scrollSort(d);
  d.raf = requestAnimationFrame(frame);
}
const nudge = (y, top, bottom) => (y < top + EDGE ? -SPEED : (y > bottom - EDGE ? SPEED : 0));

/* ───────── 1) 앱을 다른 분류로 ───────── */
function startApp(li, x, y, touch) {
  cancelDrag();
  if (selecting) return;                              // 고르는 중에는 끌지 않아요
  drag = { type: 'app', li, id: li.dataset.id, sx: x, sy: y, x, y, touch, active: false };
  if (touch) drag.timer = setTimeout(liftApp, HOLD_MS);
}
function liftApp() {
  const d = drag;
  if (!d || d.active) return;
  const item = d.li.isConnected && allItems().find((i) => i.id === d.id);
  if (!item) { cancelDrag(); return; }
  d.active = true; d.item = item; d.moved = false; d.over = null;
  d.ax = d.touch ? d.x : d.sx; d.ay = d.touch ? d.y : d.sy;
  const targets = cats().map((c) => {
    const chip = el('span', { className: 'chip drop' + (c.id === item.cat ? ' current' : '') });
    const dot = el('i', { className: 'dot' }); dot.dataset.color = String(c.color);
    chip.append(dot, c.name); chip.dataset.drop = c.id;
    return chip;
  });
  /* 분류 칸은 손가락·마우스의 반대쪽에 띄워요 (집자마자 놓이지 않게) */
  d.tray = el('div', { className: 'dragtray' + (d.y > innerHeight / 2 ? ' above' : '') },
    el('p', { textContent: '‘' + item.name + '’ 옮길 분류 위에 놓으세요' }),
    el('div', { className: 'picks' }, ...targets));
  d.ghost = el('div', { className: 'ghost' }, iconFor(item), el('b', { textContent: item.name }));
  d.tray.setAttribute('aria-hidden', 'true'); d.ghost.setAttribute('aria-hidden', 'true');
  document.body.append(d.tray, d.ghost);
  d.li.classList.add('lifted'); document.body.classList.add('dragging');
  if (d.touch && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(15);
  placeGhost(d);
  d.raf = requestAnimationFrame(frame);
}
function placeGhost(d) { d.ghost.style.left = d.x + 'px'; d.ghost.style.top = d.y + 'px'; }
/* target: 놓을 분류 칸·영역, ref: 그 앞/뒤에 놓을 앱 카드 */
function markOver(d, target, ref, after, axis) {
  if (d.overEl && d.overEl !== target) d.overEl.classList.remove('over');
  if (d.refEl && d.refEl !== ref) { delete d.refEl.dataset.ins; delete d.refEl.dataset.axis; }
  d.overEl = target; d.refEl = ref;
  d.over = target ? target.dataset.drop : null;
  d.ref = ref ? ref.dataset.id : null; d.after = !!after;
  if (target && target.dataset.drop !== d.item.cat) target.classList.add('over');
  if (ref) { ref.dataset.ins = after ? 'after' : 'before'; ref.dataset.axis = axis; }
}
function aim(d) {
  const hit = d.moved ? document.elementFromPoint(d.x, d.y) : null;
  const target = hit && hit.closest('[data-drop]');
  const li = target && target.tagName === 'SECTION' && hit.closest('li.card');
  const ref = li && li.dataset.id !== d.id ? li : null;
  if (!ref && (!target || target.dataset.drop === d.item.cat)) { markOver(d, null); return; }
  let after = false, axis = 'y';
  if (ref) {
    const r = ref.getBoundingClientRect();
    axis = [...ref.parentNode.children].some((s) => s !== ref && Math.abs(s.getBoundingClientRect().top - r.top) < 4) ? 'x' : 'y';
    after = axis === 'x' ? d.x > r.left + r.width / 2 : d.y > r.top + r.height / 2;
  }
  markOver(d, target, ref, after, axis);
}
function moveApp(x, y) {
  const d = drag;
  d.x = x; d.y = y;
  if (!d.moved && Math.hypot(x - d.ax, y - d.ay) > MOUSE_SLOP) d.moved = true;
  placeGhost(d); aim(d);
}
function scrollApp(d) {
  if (!d.moved) return;
  const tray = d.tray.getBoundingClientRect();
  if (d.y >= tray.top && d.y <= tray.bottom) {       // 분류가 많아 칸이 넘칠 때
    d.edgeAt = 0;
    const before = d.tray.scrollTop;
    d.tray.scrollTop += nudge(d.y, tray.top, tray.bottom) / 2;
    if (d.tray.scrollTop !== before) aim(d);
    return;
  }
  const onTop = d.tray.classList.contains('above');
  const top = onTop ? tray.bottom : document.querySelector('.top').getBoundingClientRect().bottom;
  const bottom = onTop ? document.querySelector('.bar').getBoundingClientRect().top : tray.top;
  const step = nudge(d.y, top, bottom);
  if (!step) { d.edgeAt = 0; return; }
  if (!d.edgeAt) d.edgeAt = performance.now();
  if (performance.now() - d.edgeAt < EDGE_WAIT) return;
  const before = window.scrollY;
  window.scrollBy(0, step);
  if (window.scrollY !== before) aim(d);
}
function dropApp() {
  const d = drag, target = d.over, ref = d.ref, after = d.after, id = d.item.id;
  cancelDrag(true); quiet();
  if (!target) return;
  const item = allItems().find((i) => i.id === id), to = cats().find((c) => c.id === target);
  if (!item || !to || ref === id) return;    // 그사이 동기화로 없어졌을 수 있어요
  const undo = rememberState(item), before = JSON.stringify(data);
  const moved = item.cat !== to.id;
  if (moved) moveTo(item, to.id);
  if (ref) place(id, ref, after, to.id);
  if (JSON.stringify(data) === before) return;    // 제자리에 놓은 경우
  toast(moved ? '‘' + to.name + '’(으)로 옮겼어요' : '순서를 바꿨어요', '되돌리기', undo, 5000);
}
/* 분류 안에서 ref 앱의 앞/뒤로 */
function place(id, ref, after, catId) {
  const ids = visible().filter((i) => i.cat === catId && i.id !== id).map((i) => i.id);
  const at = ids.indexOf(ref);
  if (at < 0) return;
  ids.splice(after ? at + 1 : at, 0, id);
  const prev = visible().filter((i) => i.cat === catId).map((i) => i.id);
  if (JSON.stringify(prev) === JSON.stringify(ids)) return;
  data.order = [...data.order.filter((x) => !ids.includes(x)), ...ids];
  save(); render();
}
/* 옮기기 전의 분류·순서를 기억해 두었다가 되돌려요 */
function rememberState(item) {
  const id = item.id, order = data.order.slice();
  const restoreOrder = () => { data.order = order; };
  if (item.kind === 'link') {
    const prev = (data.custom.find((c) => c.id === id) || {}).cat;
    return () => { data.custom = data.custom.map((c) => (c.id === id ? { ...c, cat: prev } : c)); restoreOrder(); save(); render(); };
  }
  const prev = (data.edit[id] || {}).cat;
  return () => {
    const next = { ...(data.edit[id] || {}) };
    if (prev === undefined) delete next.cat; else next.cat = prev;
    if (Object.keys(next).length) data.edit[id] = next; else delete data.edit[id];
    restoreOrder(); save(); render();
  };
}

const list = $('list');
const cardOf = (e) => { const open = e.target.closest && e.target.closest('.card .open'); return open && open.parentNode; };
list.addEventListener('dragstart', (e) => e.preventDefault());       // 브라우저의 기본 링크 끌기는 끔
list.addEventListener('contextmenu', (e) => { if (drag && drag.touch) e.preventDefault(); });
/* 터치 */
list.addEventListener('touchstart', (e) => {
  if (e.touches.length !== 1) { cancelDrag(); return; }
  const li = cardOf(e);
  if (li) startApp(li, e.touches[0].clientX, e.touches[0].clientY, true);
}, { passive: true });
document.addEventListener('touchstart', (e) => { if (e.touches.length > 1) cancelDrag(); }, { passive: true });
list.addEventListener('touchmove', (e) => {
  const d = drag;
  if (!d || d.type !== 'app' || !d.touch) return;
  const t = e.touches[0];
  if (!d.active) {
    d.x = t.clientX; d.y = t.clientY;
    if (Math.hypot(d.x - d.sx, d.y - d.sy) > HOLD_SLOP) cancelDrag();    // 화면 넘기기
    return;
  }
  if (e.cancelable) e.preventDefault();               // 끄는 동안에는 화면이 따라 넘어가지 않게
  moveApp(t.clientX, t.clientY);
}, { passive: false });
list.addEventListener('touchend', (e) => {
  if (!drag || drag.type !== 'app' || !drag.touch) return;
  if (!drag.active) { cancelDrag(); return; }         // 짧게 누름 = 평소처럼 열기
  if (e.cancelable) e.preventDefault();
  dropApp();
});
list.addEventListener('touchcancel', () => { if (drag && drag.touch) cancelDrag(); });
/* 마우스 */
list.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  const li = cardOf(e);
  if (li) startApp(li, e.clientX, e.clientY, false);
});
window.addEventListener('pointermove', (e) => {
  const d = drag;
  if (!d || d.type !== 'app' || d.touch || e.pointerType !== 'mouse') return;
  if (!(e.buttons & 1)) { cancelDrag(true); return; }
  if (!d.active) {
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) <= MOUSE_SLOP) return;
    d.x = e.clientX; d.y = e.clientY;
    liftApp();
    if (!drag) return;
  }
  moveApp(e.clientX, e.clientY);
});
window.addEventListener('pointerup', (e) => {
  if (!drag || drag.type !== 'app' || drag.touch || e.button !== 0) return;
  if (drag.active) dropApp(); else cancelDrag();
});

/* ───────── 2) 분류 순서 ───────── */
function sortable(grip, row) {
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag) return;
    e.preventDefault();
    const sheet = $('sheet'), rows = [...row.parentNode.querySelectorAll('.catrow')];
    const mids = rows.map((r) => { const b = r.getBoundingClientRect(); return b.top + b.height / 2 + sheet.scrollTop; });
    const from = rows.indexOf(row);
    drag = { type: 'sort', active: true, grip, row, rows, mids, from, to: from, pointer: e.pointerId,
      step: rows.length > 1 ? mids[1] - mids[0] : 0, sy: e.clientY + sheet.scrollTop, y: e.clientY, startY: e.clientY, moved: false };
    try { grip.setPointerCapture(e.pointerId); } catch (err) { /* 이미 놓은 경우 */ }
    for (const r of rows) r.classList.add(r === row ? 'lifted' : 'shift');
    document.body.classList.add('dragging');
    drag.raf = requestAnimationFrame(frame);
  });
  const mine = (e) => drag && drag.type === 'sort' && drag.grip === grip && drag.pointer === e.pointerId;
  grip.addEventListener('pointermove', (e) => {
    if (!mine(e)) return;
    drag.y = e.clientY;
    if (Math.abs(drag.y - drag.startY) > MOUSE_SLOP) drag.moved = true;
    if (drag.moved) moveSort(drag);
  });
  grip.addEventListener('pointerup', (e) => { if (mine(e)) dropSort(); });
  grip.addEventListener('pointercancel', (e) => { if (mine(e)) cancelDrag(); });
  grip.addEventListener('lostpointercapture', (e) => { if (mine(e)) cancelDrag(); });
}
function moveSort(d) {
  const { from, mids, rows, step } = d;
  const raw = d.y + $('sheet').scrollTop - d.sy;
  const dy = Math.max(mids[0] - mids[from], Math.min(mids[mids.length - 1] - mids[from], raw));
  const center = mids[from] + dy;
  d.to = mids.reduce((best, m, i) => (Math.abs(m - center) < Math.abs(mids[best] - center) ? i : best), 0);
  rows.forEach((r, i) => {
    let shift = 0;
    if (i === from) shift = dy;
    else if (i > from && i <= d.to) shift = -step;
    else if (i < from && i >= d.to) shift = step;
    r.style.transform = shift ? 'translateY(' + shift + 'px)' : '';
  });
}
function scrollSort(d) {
  if (!d.moved) return;
  const sheet = $('sheet'), box = sheet.getBoundingClientRect();
  const step = nudge(d.y, box.top, box.bottom);
  if (!step) return;
  /* 분류 줄 바깥까지는 넘기지 않아요 */
  const dy = d.y + sheet.scrollTop - d.sy;
  if (step < 0 ? dy <= d.mids[0] - d.mids[d.from] : dy >= d.mids[d.mids.length - 1] - d.mids[d.from]) return;
  const before = sheet.scrollTop;
  sheet.scrollTop += step;
  if (sheet.scrollTop !== before) moveSort(d);
}
function dropSort() {
  const { row, from, to, moved } = drag;
  cancelDrag();
  if (!moved) return;
  quiet();
  if (to === from || !row.isConnected) return;
  const order = editCats(), at = order.findIndex((c) => c.id === row.dataset.id);
  if (at < 0) return;
  const [picked] = order.splice(at, 1);
  order.splice(to, 0, picked);
  save(); render(); catsSheet();
}

/* 화면을 벗어나면 끌기를 취소해요 */
window.addEventListener('popstate', cancelDrag);
window.addEventListener('blur', cancelDrag);
window.addEventListener('pagehide', cancelDrag);
window.addEventListener('resize', () => { if (drag && drag.type === 'sort') cancelDrag(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') cancelDrag(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cancelDrag(); });
