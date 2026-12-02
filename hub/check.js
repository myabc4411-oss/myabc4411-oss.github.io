'use strict';
/* ───────── 링크 상태 점검 (app.js 다음에 읽혀요) ─────────
 * 설정 → 링크 상태 점검 을 직접 눌렀을 때만 동작해요. 페이지를 열지 않고 응답만(HEAD) 물어봐요.
 * - 이 앱과 같은 주소(github.io)의 앱: 정확한 결과 (정상 / 없음 404 / 오류)
 * - 외부 주소(Apps Script 등): 브라우저 보안 때문에 "응답이 있었는지"만 알 수 있어요.
 *   응답이 없으면(주소 오류·접속 불가·시간 초과) 표시하고, 응답이 있으면 정상 화면인지까지는 몰라요.
 * 결과는 이 기기에만 저장해요.
 */
const CHECK_KEY = 'hub.check', CHECK_TTL = 7 * 24 * 3600 * 1000, CHECK_TIMEOUT = 10000, CHECK_PARALLEL = 4;
let checkState = (() => { const r = read(CHECK_KEY); return r && isObj(r.r) && Number.isFinite(r.t) ? r : { t: 0, r: {} }; })();
let checkRun = null;        // { done, total, results }

const linkNote = (item) => (checkState.r[item.id] === 'down' && Date.now() - checkState.t < CHECK_TTL ? '점검에서 응답이 없었어요' : '');

async function checkOne(item) {
  const same = item.url.startsWith('/');
  if (!same && !/^https:\/\//i.test(item.url)) return 'skip';      // http 는 이 화면(https)에서 확인할 수 없어요
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), CHECK_TIMEOUT);
  try {
    const r = await fetch(item.url, { method: 'HEAD', mode: same ? 'same-origin' : 'no-cors', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal });
    if (!same) return 'ok';                                         // 응답이 있었다는 뜻이에요 (내용은 읽을 수 없어요)
    return r.ok ? 'ok' : (r.status === 404 ? 'gone' : 'down');
  } catch (e) { return 'down'; } finally { clearTimeout(timer); }
}
async function runCheck() {
  if (checkRun) return;
  if (!navigator.onLine) { toast('오프라인이에요. 연결된 뒤에 점검해 주세요', null, null, 4000); return; }
  const items = visible().filter((i) => i.url);
  const run = checkRun = { done: 0, total: items.length, results: {} };
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = items[next++];
      run.results[i.id] = await checkOne(i);
      run.done++;
      if (state().name === 'check') checkSheet();
    }
  };
  await Promise.all(Array.from({ length: Math.min(CHECK_PARALLEL, items.length) }, worker));
  checkRun = null;
  checkState = { t: Date.now(), r: run.results };
  write(CHECK_KEY, checkState);
  for (const i of items) if (i.url === ORIGIN_PATH(i.id)) dead[i.id] = run.results[i.id] === 'gone';
  write('hub.dead', dead, window.sessionStorage);
  render();
  if (state().name === 'check') checkSheet();
  else toast('링크 점검이 끝났어요 (응답 없음 ' + Object.values(run.results).filter((s) => s === 'down' || s === 'gone').length + '개)', null, null, 4000);
}

function checkSheet() {
  const all = allItems();
  const res = checkState.t ? checkState.r : {};
  const count = (...ks) => Object.entries(res).filter(([id, s]) => ks.includes(s) && all.some((i) => i.id === id)).length;
  const bad = all.filter((i) => ['down', 'gone'].includes(res[i.id]));
  const parts = [];
  if (checkRun) {
    parts.push(el('p', { textContent: '점검하는 중… ' + checkRun.done + ' / ' + checkRun.total, role: 'status' }));
  } else {
    parts.push(btn(checkState.t ? '다시 점검하기' : '점검 시작', runCheck, 'primary'));
    if (checkState.t) {
      const mins = Math.max(0, Math.round((Date.now() - checkState.t) / 60000));
      parts.push(el('p', { textContent: '✅ 응답 있음 ' + count('ok') + '개 · ⚠️ 응답 없음 ' + bad.length + '개' + (count('skip') ? ' · 건너뜀 ' + count('skip') + '개' : '') + ' (' + (mins < 1 ? '방금' : mins < 60 ? mins + '분 전' : mins < 1440 ? Math.round(mins / 60) + '시간 전' : Math.round(mins / 1440) + '일 전') + ' 점검)', role: 'status' }));
    }
  }
  const rows = checkRun ? [] : bad.map((i) => {
    const why = res[i.id] === 'gone' ? '페이지를 찾을 수 없어요 (404)' : '응답이 없어요';
    return el('div', { className: 'checkrow' },
      el('span', { className: 'text' }, el('b', { textContent: i.name }), el('span', { className: 'warn', textContent: why })),
      btn('열어 보기', () => closeSheet(() => { remember(i.id); location.href = i.url; })),
      btn('고치기', () => openSheet('edit', i.id, null, true)));
  });
  showSheet('링크 상태 점검',
    el('p', { className: 'hint', textContent: '등록한 주소로 응답만 물어봐요. 페이지를 열거나 실행하지는 않아요.' }),
    ...parts, ...rows,
    el('p', { className: 'hint', textContent: '※ Apps Script 같은 외부 주소는 보안 때문에 "응답이 있는지"만 알 수 있어요. 응답이 있어도 배포가 지워졌거나 로그인이 필요한 경우는 구분하지 못해요. "응답 없음"은 주소 오류·접속 불가·시간 초과일 때 떠요. 결과는 이 기기에만 저장돼요.' }));
}
