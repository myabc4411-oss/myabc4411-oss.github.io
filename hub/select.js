'use strict';
/* ───────── 여러 개 골라서 한 번에 정리 (app.js 다음에 읽혀요) ─────────
 * 헤더의 ☑ → 앱을 눌러 고르기 → 분류 이동 · 숨기기 · 삭제(내가 등록한 링크만).
 * 끝난 뒤 알림의 "되돌리기"로 취소할 수 있어요.
 */
const selBar = $('selbar'), mainBar = document.querySelector('.bar');
const shownIds = () => [...new Set([...document.querySelectorAll('#list li.card')].map((l) => l.dataset.id))];
const pickedItems = () => { const all = allItems(); return [...picked].map((id) => all.find((i) => i.id === id)).filter(Boolean); };

function enterSelect() {
  if (selecting) return;
  selecting = true; picked.clear();
  history.pushState({ v: 'select', sel: true, q, cat }, '');
  track(); render();
}
function exitSelect() {
  if (!selecting) return;
  selecting = false; picked.clear();
  if (state().v === 'select') history.back();         // popstate 가 화면을 다시 그려요
  else render();
}
function togglePick(id) {
  if (picked.has(id)) picked.delete(id); else picked.add(id);
  for (const li of document.querySelectorAll('#list li.card')) {
    if (li.dataset.id !== id) continue;
    li.classList.toggle('picked', picked.has(id));
    li.querySelector('.open').setAttribute('aria-checked', String(picked.has(id)));
  }
  selRefresh();
}
/* render() 가 끝날 때마다 불러요: 사라진 앱은 선택에서 빼고 아래 막대를 맞춰요 */
function selRefresh() {
  if (selecting) { const have = new Set(visible().map((i) => i.id)); for (const id of [...picked]) if (!have.has(id)) picked.delete(id); }
  document.body.classList.toggle('selecting', selecting);
  selBar.hidden = !selecting; mainBar.hidden = selecting;
  $('selBtn').setAttribute('aria-pressed', String(selecting));
  if (!selecting) return;
  const n = picked.size, links = pickedItems().filter((i) => i.kind === 'link').length;
  $('selCount').textContent = n ? n + '개 선택' : '정리할 앱을 눌러 고르세요';
  $('selMove').disabled = $('selHide').disabled = !n;
  $('selDel').disabled = !links; $('selDel').textContent = links ? '링크 삭제 ' + links : '삭제';
  const ids = shownIds();
  $('selAll').textContent = ids.length && ids.every((id) => picked.has(id)) ? '해제' : '전체';
  $('selAll').disabled = !ids.length;
}

const snap = () => JSON.stringify({ custom: data.custom, edit: data.edit, order: data.order, hidden: data.hidden, fav: data.fav, recent: data.recent });
const undoTo = (s) => () => { Object.assign(data, JSON.parse(s)); save(); render(); };

function moveMany(items, c) {
  const before = snap(), set = new Set(items.map((i) => i.id));
  data.custom = data.custom.map((x) => (set.has(x.id) ? { ...x, cat: c.id } : x));
  for (const i of items) if (i.kind !== 'link') data.edit[i.id] = { ...(data.edit[i.id] || {}), cat: c.id };
  data.order = data.order.filter((x) => !set.has(x));
  save(); exitSelect();
  toast(items.length + '개를 ‘' + c.name + '’(으)로 옮겼어요', '되돌리기', undoTo(before), 6000);
}
function selMoveSheet() {
  if (!selecting || !picked.size) { closeSheet(); return; }
  showSheet('분류 이동',
    el('p', { className: 'hint', textContent: picked.size + '개를 옮길 분류를 고르세요.' }),
    el('div', { className: 'picks' }, ...cats().map((c) => {
      const b = btn(c.name, () => { const items = pickedItems(); closeSheet(() => moveMany(items, c)); }, 'chip');
      const d = el('i', { className: 'dot' }); d.dataset.color = String(c.color); b.prepend(d);
      return b;
    })));
}
function hideMany() {
  const items = pickedItems();
  if (!items.length) return;
  const before = snap();
  data.hidden = [...new Set([...data.hidden, ...items.map((i) => i.id)])];
  save(); exitSelect();
  toast(items.length + '개를 숨겼어요. 설정에서 다시 꺼낼 수 있어요', '되돌리기', undoTo(before), 6000);
}
function deleteMany() {
  const links = pickedItems().filter((i) => i.kind === 'link');
  if (!links.length) return;
  if (!confirm('등록한 링크 ' + links.length + '개를 삭제할까요?\n(고른 앱 중 기본 앱은 지워지지 않아요)')) return;
  const before = snap(), set = new Set(links.map((i) => i.id));
  data.custom = data.custom.filter((c) => !set.has(c.id));
  for (const k of ['fav', 'recent', 'hidden', 'order']) data[k] = data[k].filter((x) => !set.has(x));
  save(); exitSelect();
  toast('링크 ' + links.length + '개를 삭제했어요', '되돌리기', undoTo(before), 6000);
}

$('selAll').onclick = () => {
  const ids = shownIds();
  if (ids.every((id) => picked.has(id))) ids.forEach((id) => picked.delete(id)); else ids.forEach((id) => picked.add(id));
  render();
};
$('selMove').onclick = () => { if (picked.size) openSheet('selmove'); };
$('selHide').onclick = hideMany;
$('selDel').onclick = deleteMany;
$('selDone').onclick = exitSelect;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && selecting && $('backdrop').hidden) exitSelect(); });
