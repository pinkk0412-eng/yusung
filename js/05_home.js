/* 유성 현장 관리 프로그램 — 렌더 루프, 상단바, 첫 화면(데이터 폴더 연결 · 폴더 없이 품의서), 법인카드 남은 일
 * (모든 js/*.js 는 같은 전역 공간을 공유하며 html 에 적힌 순서대로 읽힘) */
'use strict';


/* ---------- 렌더 ---------- */
let renderTimer = null;
const VIEW_SESSION_KEY = 'yusung_current_view';
function saveCurrentView() {
  try {
    const route = { tab: state.tab, ym: state.ym };
    if ((state.tab === 'settings' || state.tab === 'appset') && state.setSub) route.setSub = state.setSub;
    sessionStorage.setItem(VIEW_SESSION_KEY, JSON.stringify(route));
  } catch (e) { }
}
function scheduleRender() { clearTimeout(renderTimer); renderTimer = setTimeout(render, 0); }
function render() {
  const ae = document.activeElement;
  const fid = ae && ae.dataset ? ae.dataset.fid : null;
  const scrollY = window.scrollY;
  if (!FS.ready) {   // 폴더 연결 전: 첫 화면 · 또는 폴더 없이 품의서 작성 (14)
    document.body.classList.add('data-gate'); view.innerHTML = state.pmSolo ? viewPumui() : gateView();
    document.querySelector('#tabs').style.visibility = 'hidden'; document.querySelectorAll('.topbar .field-inline').forEach(x => x.style.visibility = 'hidden');
    frameWraps(); stickyHeads();
    if (fid) { const el = view.querySelector(`[data-fid="${CSS.escape(fid)}"]`); if (el) el.focus(); }
    window.scrollTo(0, scrollY); return;
  }
  document.body.classList.remove('data-gate');
  document.querySelector('#tabs').style.visibility = '';
  document.querySelectorAll('.topbar .field-inline').forEach(x => x.style.visibility = '');
  if (!VIEWS[state.tab]) state.tab = 'pumui';   // 예전에 쓰던 탭(홈·전도금·출근부 등은 11/27 삭제) → 품의서
  if (state.tab === 'settings' && SET_APP.includes(state.setSub)) state.tab = 'appset';   // 설정은 현장 설정 / 프로그램 설정 두 메뉴 (10 SET_SECS)
  if (state.tab === 'appset' && !SET_APP.includes(state.setSub)) state.setSub = SET_APP[0];
  saveCurrentView();
  renderTop();
  const fn = VIEWS[state.tab];
  // 넓은 표의 가로 스크롤: 같은 화면을 다시 그릴 때는 그 자리 그대로, 화면이 바뀌면 처음 위치 (data-scroll-end 표는 오른쪽 끝 = 최근 달)
  const vkey = [state.tab, db.cur, state.ym, state.setSub, state.pwSub, state.pwCur].join('|');
  const keepX = vkey === render.vkey ? [...view.querySelectorAll('.tbl-wrap')].map(w => [w.scrollLeft, w.scrollTop]) : null;   // 표 상자 안 위아래 위치도 그대로
  render.vkey = vkey;
  view.innerHTML = conflictBanner() + fn();
  if (!view.querySelector('.hint, .phd-guide, .qb-h, .banner.info')) view.querySelectorAll('.phd-hint').forEach(b => { b.hidden = true; });   // 안내 글이 없는 화면은 [사용법] 안 보임
  frameWraps();   // 04 화면 나누기 (메뉴 / 표가 창 바닥까지)
  view.querySelectorAll('.tbl-wrap').forEach((w, i) => { if (keepX) { if (keepX[i]) { w.scrollLeft = keepX[i][0]; w.scrollTop = keepX[i][1]; } } else if (w.hasAttribute('data-scroll-end')) w.scrollLeft = w.scrollWidth; });
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
  if (fid) { const el = view.querySelector(`[data-fid="${CSS.escape(fid)}"]`); if (el) { el.focus(); if (el.select && el.type !== 'checkbox' && el.tagName === 'INPUT') try { el.select(); } catch (e) { } } }
  window.scrollTo(0, scrollY);
  stickyHeads();   // 04 머리줄 틀 고정
}
function gateView() {
  const api = !!window.showDirectoryPicker;
  let old = null; try { old = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { }
  // 전에 연 폴더가 있음 = 새로고침·다시 열기 → 브라우저가 폴더 권한을 한 번 다시 물음 (프로그램이 대신 누를 수 없음). 아무 곳이나 눌러도 열림 (18 init)
  if (api && state.savedRootName && !state.gateFull) return `<div class="panel gate-reopen" style="max-width:620px;margin:60px auto;text-align:center">
      <h2 style="margin-top:0">이어서 열기</h2>
      <p>브라우저가 보안을 위해 <b>새로고침·다시 열 때마다 폴더 사용 권한</b>을 한 번 더 묻습니다.<br>아래 버튼(또는 화면 아무 곳)을 누르고 <b>[허용]</b>하면 보던 화면으로 돌아갑니다.</p>
      <button class="btn primary" data-act="fsReopen" style="font-size:16px;padding:10px 22px">📁 "${esc(state.savedRootName)}" 폴더 열기</button>
      <p class="muted small" style="margin-top:14px">권한 창에 <b>"방문할 때마다 허용"</b>이 보이면 그것을 고르세요 — 다음부터는 새로고침해도 바로 열립니다 (웹 주소로 열 때).</p>
      <p class="small"><button class="lnk" data-act="fsPick">다른 데이터 폴더 선택…</button></p>
    </div>`;
  return `<div class="panel" style="max-width:760px;margin:30px auto">
      <h2>데이터 폴더 연결</h2>
      <p>이 프로그램은 자료를 <b>PC의 폴더에 파일로</b> 저장합니다. <b>회사가 만들어 둔 현장 폴더</b>를 골라 연결하면, 월별 자료와 영수증 사진이 그 폴더 안에 보관됩니다.</p>
      ${gatePick(api, old)}
      <details style="margin-top:14px"><summary class="small muted" style="cursor:pointer">폴더 구조 보기</summary>
      <pre class="small" style="background:#f7f8fa;border:1px solid var(--line);border-radius:6px;padding:10px;overflow-x:auto">📁 데이터 폴더 = 현장 폴더들이 들어 있는 폴더 (예: Dropbox)
 ├ 공통설정.txt
 ├ 📁 ○○○. ○○ 현장           (회사가 만든 현장 폴더 → 프로그램에서 연결)
 │  ├ 현장설정.txt               현장정보·결재라인·카드·직원·거래처
 │  ├ 📁 A. 기안품의             C. 작성완료(엑셀) · A. 결재완료 · B. 스캔본
 │  ├ 📁 B. 자금관련
 │  │  ├ 📁 26년 08월 서류철     데이터.txt · 📁 영수증 · 📁 증빙(카드 명세서 PDF 등)
 │  │  └ 📁 A~F. … 스캔         법인카드 사용내역서(20만원 이상)·법인카드 정산·선결제·월결제·인건비·전도금 정산
 │  ├ 📁 C. 근무이행각서  📁 D. 기타(휴가계 등)
 └ 📁 다른 현장 …</pre></details>
    </div>
    <div class="panel" style="max-width:760px;margin:0 auto 30px">
      <h2 style="margin-top:0">품의서만 쓸 때</h2>
      <p>데이터 폴더 없이 바로 기안품의서를 쓰고 <b>엑셀·PDF로 저장</b>할 수 있습니다 (쓴 품의는 이 PC 브라우저에 남음).</p>
      <button class="btn primary" data-act="pmSolo">📝 품의서 작성 (폴더 없이)</button></div>`;
}
/* 첫 화면: 데이터 폴더 고르기 버튼 (설명 그림보다 먼저 보이게) */
function gatePick(api, old) {
  return `${api && state.rootLost ? `<div class="banner warn small">전에 <b>📁 ${esc(state.rootLost.name)}</b> 폴더를 열었는데 브라우저가 기억하지 못했습니다 — 이유: ${esc(state.rootLost.why)}<br>아래 [데이터 폴더 선택…]에서 같은 폴더를 다시 고르세요. 계속 이러면 이 화면을 캡처해서 보내 주세요.</div>` : ''}
      ${api ? `<div class="row">${state.savedRootName ? `<button class="btn primary" data-act="fsReopen">📁 "${esc(state.savedRootName)}" 폴더 열기</button>` : ''}
        <button class="btn ${state.savedRootName ? '' : 'primary'}" data-act="fsPick">데이터 폴더 선택…</button></div>
        <p class="muted small">현장 폴더들이 들어 있는 폴더(예: <b>Dropbox</b>)를 고르세요. "파일 수정 허용"을 물으면 <b>허용</b>.</p>
        ${old && old.sites && old.sites.length ? `<div class="banner info small">이 PC에 예전 자료가 있습니다. 빈 폴더를 고르면 그리로 옮깁니다.</div>` : ''}`
      : `<div class="banner warn">이 브라우저는 폴더 저장을 지원하지 않습니다. <b>크롬</b> 또는 <b>엣지</b>로 "유성 현장 관리 프로그램.html"을 열어 주세요.</div>`}`;
}
function conflictBanner() {
  if (!FS.conflict.length) return '';
  return `<div class="banner warn">다른 PC에서 먼저 수정된 파일이 있어 덮어쓰지 않았습니다: <b>${FS.conflict.map(esc).join(', ')}</b><br>
      <button class="btn sm" data-act="fsReload">폴더에서 다시 불러오기</button> <span class="small">(이 화면에서 그 뒤에 고친 내용은 사라집니다)</span>
      <button class="btn sm danger" data-act="fsForce">내 내용으로 덮어쓰기</button></div>`;
}
function renderTop() {
  $('#siteSelect').innerHTML = db.sites.map(s => `<option value="${s.id}" ${s.id === db.cur ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  $('#monthInput').value = state.ym;
}

/* 정산 남은 일: 미분류 · 사용내역 없음 · 영수증 없음 */
const ISSUE = {
  unset: { label: '미분류', f: t => !t.cat },
  nomemo: { label: '사용내역 없음', f: t => !String(t.memo || '').trim() },
  norc: { label: '영수증 없음', f: t => !(t.receipts || []).length },
  rcbad: { label: '영수증 확인 필요', f: t => Object.values(t.rcCheck || {}).some(Boolean), title: '어둡거나 흐려서 인쇄하면 안 보일 수 있는 사진' },
  memo: { label: '사용내역 확인', f: t => memoWarns(t).length > 0, title: '인원수 대신 이름 · 소모품 사유 · 주문 수량≠인원 · 편의점 품목 없는 영수증' },
  u200: { label: '20만원↑ 사용내역서', f: t => isU200(t) && !u200Done(t), title: '20만원 이상 법인카드 사용내역서 (사용목적·참석자)' },
};
const issueCount = list => Object.fromEntries(Object.entries(ISSUE).map(([k, v]) => [k, list.filter(v.f).length]));
