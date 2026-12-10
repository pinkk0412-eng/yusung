/* 유성 현장 관리 프로그램 — 인쇄 양식: 20만원 이상 사용내역서 · 법인카드 집계표·명세 · 서명 · 지출결의서 · 인쇄
 * (모든 js/*.js 는 같은 전역 공간을 공유하며 html 에 적힌 순서대로 읽힘) */
'use strict';

/* ================= 20만원 이상 법인카드 사용내역서 (회사 양식) ================= */
function u200Dialog(t) {
  const s = site(), u = t.u200 || {};
  const att0 = u.attendees ?? String(t.memo || '').replace(/^[^/]{1,6}\//, '').trim();
  const read = root => { t.u200 = { person: $('#u2Person', root).value.trim(), date: $('#u2Date', root).value || t.date, purpose: $('#u2Purpose', root).value.trim(), attendees: $('#u2Att', root).value.trim(), place: $('#u2Place', root).value.trim() }; if (t.u200.person) site().u200Person = t.u200.person; };
  modal(`법인카드 사용내역서 (20만원 이상) — ${t.date} ${t.merchant || ''} ${fmt(t.amount)}원`, `<div class="form-grid">
      <label>담당자 (직책 이름)<input id="u2Person" value="${esc(u.person ?? s.u200Person ?? String(s.manager || '').replace(/\s*\/\s*/g, ' ').trim())}" placeholder="예) 대리 홍길동"></label>
      <label>사용일자<input id="u2Date" type="date" value="${esc(u.date || t.date)}"></label>
      <label style="grid-column:span 2">사용목적 (수집정보 등)<input id="u2Purpose" value="${esc(u.purpose || '')}" placeholder="예) 현장 단합을 위한 회식 진행"></label>
      <label style="grid-column:span 2">내용 (참석자 — 소속별로 이름·직책)<textarea id="u2Att" rows="3" placeholder="예) 시행사 : 홍길동 소장&#10;유성 : 김철수 상무, 이영희 대리">${esc(att0)}</textarea></label>
      <label>사용장소<input id="u2Place" value="${esc(u.place ?? t.merchant ?? '')}"></label>
      <label>지출금액<input class="num" value="${fmt(t.amount)}" disabled></label></div>
      <p class="muted small">회사 양식에 영수증이 붙어 한 장으로 인쇄됩니다 · 결재 스캔본은 법인카드 탭 아래에 올리세요.</p>`, [
    { label: '취소' },
    { label: '저장', onClick: root => { read(root); save(); render(); } },
    { label: '저장 후 인쇄', cls: 'primary', onClick: async root => { read(root); save(); render(); await printU200([t]); } }], 'm');
}
// 스캔본(결재 완료) 양식: 왼쪽 위 로고 · 가운데 제목 · 오른쪽 위 결재란(현장 결재라인 + 실무책임자), 영수증은 표 안, 별첨은 표 아래
function docU200(t, imgs) {
  const s = site(), u = t.u200 || {}, ap = (s.approvers || []).length ? s.approvers : [{ title: '', name: '' }];
  const sp = '&nbsp;&nbsp;', n = ap.length;
  return `<div class="doc u2">
      <div class="u2-top"><img class="u2-logo" src="lib/yusung_logo.jpg" alt=""><h1 class="u2-title">법인카드 사용내역서</h1>
        <table class="u2-appr">
          <tr>${ap.map(a => `<th>${esc(a.title)}</th>`).join('')}</tr>
          <tr>${ap.map(a => `<td class="nm">${esc(a.name)}</td>`).join('')}</tr>
          <tr>${ap.map(a => `<td class="sg ${a.name ? '' : 'x'}"></td>`).join('')}</tr>
          <tr>${ap.map(() => '<td class="sg"></td>').join('')}</tr>
          <tr><th class="mgr">실무책임자</th>${n > 1 ? `<td colspan="${n - 1}" class="mgrn">${esc(s.manager || '')} ${signHtml()}</td>` : ''}</tr></table></div>
      <table class="u2-tbl"><colgroup><col style="width:19%"><col style="width:26%"><col style="width:24%"><col style="width:31%"></colgroup>
        <tr class="u2-h"><th>항${sp}목</th><th colspan="3">지${sp}출${sp}내${sp}역 (20만원이상 사용내역)</th></tr>
        <tr><th>담 당 자</th><td class="c">${esc(u.person || '')}</td><th>사용일자</th><td class="c">${esc(u.date || t.date)}</td></tr>
        <tr class="u2-purp"><th>사용목적<br>(수집정보등)</th><td colspan="3" class="c">${esc(u.purpose || '')}</td></tr>
        <tr class="u2-att"><th>내용</th><td colspan="3" class="pre">${esc(u.attendees || '')}</td></tr>
        <tr><th>사용장소</th><td class="c">${esc(u.place || t.merchant || '')}</td><th>지출금액</th><td class="c">${fmt(t.amount)}</td></tr>
        <tr class="u2-rc"><td colspan="4"><div class="u2-imgs">${imgs.map(x => `<img src="${x}">`).join('') || '<span class="muted">(영수증 첨부)</span>'}</div></td></tr></table>
      <div class="u2-foot">* 별 첨 : 증빙영수증</div></div>`;
}
async function printU200(list) {
  if (!list.length) { toast('이 달에 20만원 이상 카드 사용 건이 없습니다.'); return; }
  const docs = [];
  for (const t of list) {
    const imgs = [];
    for (const rel of t.receipts || []) { try { const f = await (await fileAt(`${site().folder}/${rel}`, false)).getFile();
      for (const c of await fileCanvases(f)) imgs.push(await canvasURL(scaledCanvas(c, 1800)));
    } catch (e) { } }
    docs.push(docU200(t, imgs));
  }
  printDocs(docs);
}

/* ================= 인쇄 양식 ================= */
// 실무책임자 서명 그림: 데이터 폴더를 열었으면 그 현장 site.sign (현장설정.txt), 아니면 품의서 기본정보(14 pmSolo, 이 PC 브라우저). 있으면 "(서명)" 자리에 인쇄
const signData = () => { const s = pmSite(); return (s && s.sign) || ''; };
const signHtml = () => { const d = signData(); return d ? `<img class="sign-img" src="${d}" alt="서명">` : '<span class="pf-sign">(서명)</span>'; };
async function signSet() {
  const [f] = await pickFile('image/*', false); if (!f) return;
  try {
    const c = await toCanvas(f, 1200), g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4, v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (v > 170) d[i + 3] = 0; else { d[i] = d[i + 1] = d[i + 2] = Math.max(0, v - 60); d[i + 3] = 255; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }   // 흰 배경 투명 · 글씨 진하게
    if (x1 < 0) { toast('서명을 찾지 못했습니다. 흰 종이에 진하게 쓴 서명 사진을 올리세요.'); return; }
    g.putImageData(im, 0, 0);
    const w = x1 - x0 + 1, h = y1 - y0 + 1, sc = Math.min(1, 160 / h), o = newCanvas(w * sc, h * sc);
    o.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, o.width, o.height);
    const png = o.toDataURL('image/png');
    if (FS.ready && site()) { site().sign = png; save(); toast(`서명을 ${site().name}현장 데이터에 저장했습니다.`); }
    else { pmSoloSet({ sign: png }); toast('서명을 이 PC 브라우저에 저장했습니다.'); }
    render();
  } catch (e) { toast('서명 그림을 저장하지 못했습니다: ' + e.message); }
}
/* 법인카드 월별 사용집계표 — 카드마다 한 장 (샘플 양식: 결재란 + 계정과목/금액/비고, 소계 연두·합계 회색) */
function apprBoxCard(s) {
  const ap = s.approvers || [];
  return `<table class="cs-appr">
      <tr>${ap.map(a => `<th>${esc(a.title)}</th>`).join('')}</tr>
      <tr>${ap.map(a => `<td class="nm">${esc(a.name)}</td>`).join('')}</tr>
      <tr>${ap.map(a => `<td class="sg ${a.name ? '' : 'x'}"></td>`).join('')}</tr>
      <tr>${ap.map(a => `<td class="sg2 ${a.name ? '' : 'x2'}"></td>`).join('')}</tr>
      <tr><td colspan="${Math.max(1, ap.length)}" class="mgrn"><b class="mgr">실무책임자</b> <span class="mgr-nm">${esc(s.manager || '')}</span>${signHtml()}</td></tr></table>`;   // 샘플 결재란 12행: 한 칸에 "실무책임자 직급 / 이름 (서명)"
}
function cardIdsOf(ym) {
  const all = txOf(ym, 'card');
  return { all, ids: [...new Set([...siteCards().map(c => c.last4), ...all.map(t => t.card)])].filter(id => all.some(t => t.card === id)) };
}
function docCardSummary(ym, onlyId) {
  const { all, ids } = cardIdsOf(ym);
  const agg = cardAggregate(all, ids);
  const s = site(), st = cardStart(db.cur);
  const p0 = st > 1 ? `${ym}-${pad2(st)}` : `${ym}-01`, p1 = st > 1 ? `${ymAdd(ym, 1)}-${pad2(st - 1)}` : `${ym}-${daysIn(ym)}`;
  const per = `( ${p0.replace(/-/g, '.')} ~ ${p1.replace(/-/g, '.')} )`;
  // 샘플과 같은 과목 순서. 건물관리비·수도광열비(주로 전도금)는 금액이 있을 때만
  const cats = CATS.filter(c => !['건물관리비', '수도광열비'].includes(c.g) || c.s.some(sb => ids.some(id => agg[id][sb])));
  const page = id => {
    const a = agg[id];
    const rows = cats.map(c => {
      if (c.s.length === 1) return `<tr><td class="g">${c.g}</td><td class="c">${c.s[0]}</td><td class="num">${dashN(a[c.s[0]])}</td><td></td></tr>`;
      return c.s.map((sb, i) => `<tr>${i === 0 ? `<td class="g" rowspan="${c.s.length + 1}">${c.g}</td>` : ''}<td class="c">${sb}</td><td class="num">${dashN(a[sb])}</td><td></td></tr>`).join('')
        + `<tr class="cs-sub"><td class="c"><b>소&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;계</b></td><td class="num"><b>${dashN(sum(c.s, sb => a[sb]))}</b></td><td></td></tr>`;
    }).join('');
    return `<div class="doc cs">
        <h1 class="cs-title">법인카드 월별 사용집계표</h1>
        <div class="cs-apprwrap">${apprBoxCard(s)}</div>
        <table class="cs-tbl">
          <colgroup><col style="width:21%"><col style="width:19%"><col style="width:27%"><col style="width:33%"></colgroup>
          <tr class="cs-h"><th colspan="2" rowspan="2">계&nbsp;&nbsp;&nbsp;&nbsp;정&nbsp;&nbsp;&nbsp;&nbsp;과&nbsp;&nbsp;&nbsp;&nbsp;목</th><th class="cardno">법인카드(${esc(id)})</th><th rowspan="2">비&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;고</th></tr>
          <tr class="cs-h"><td class="per">${per}</td></tr>
          ${rows}
          ${a[''] ? `<tr><td class="g">미분류</td><td class="c">미분류</td><td class="num">${dashN(a[''])}</td><td></td></tr>` : ''}
          <tr class="cs-tot"><td colspan="2" class="c"><b>합&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;계</b></td><td class="num"><b>${dashN(a.total)}</b></td><td></td></tr>
        </table></div>`;
  };
  return (onlyId ? [onlyId] : ids).map(page).join('') || `<div class="doc"><p>${ymLabel(ym)} 법인카드 사용 내역이 없습니다.</p></div>`;
}
/* 카드 사용내역 명세 — 카드마다 (A4 가로): 이용일자·카드번호·가맹점·이용금액·선결제·계정과목·내역 */
function docCardDetail(ym, id) {
  return docCardDetailOf(txOf(ym, 'card').filter(t => t.card === id), id);
}
// 카드 사용내역 명세 (회사 양식) — 내역 목록을 받아서 · cap = 표 위 제목 (품의서 오픈기간 카드: 14 pmCardPages)
function docCardDetailOf(list0, id, cap = '') {
  const list = list0.slice().sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  if (!list.length) return '';
  const rows = list.map(t => `<tr><td class="c xs">${t.date.slice(5).replace('-', '.')}</td><td class="c">${esc(t.card)}</td><td>${esc(t.merchant)}</td><td class="num">${fmt(t.amount)}</td><td></td><td class="c">${esc(t.cat || '미분류')}</td><td class="c">${esc(t.memo || '')}${t.overReason ? ` (식대 초과: ${esc(t.overReason)})` : ''}</td></tr>`).join('');
  return `<div class="doc cd">${cap ? `<div style="font-size:15px;font-weight:700;margin:0 0 3mm">${esc(cap)}</div>` : ''}
      <table class="cd-tbl"><colgroup><col style="width:5%"><col style="width:5%"><col style="width:22%"><col style="width:9%"><col style="width:7%"><col style="width:9%"><col style="width:43%"></colgroup>
        <thead><tr class="cs-h"><th rowspan="2">이용<br>일자</th><th rowspan="2">카드<br>번호</th><th rowspan="2">이용가맹점(은행)명</th><th rowspan="2">이용금액</th><th rowspan="2">선결제</th><th colspan="2">이용내역</th></tr>
        <tr class="cs-h"><th>계정과목</th><th>내역</th></tr></thead><tbody>
        ${rows}
        <tr class="cs-foot"><td></td><td class="c"><b>${esc(id)}</b></td><td class="c"><b>소계(일시불이용분)</b></td><td class="num"><b>${fmt(sum(list, t => t.amount))}</b></td><td class="c">-</td><td colspan="2"></td></tr>
      </tbody></table></div>`;
}
function printCardDocs(withDetail) {
  const { ids } = cardIdsOf(state.ym);
  if (!ids.length) { toast('이 달의 법인카드 내역이 없습니다.'); return; }
  printDocs(ids.map(id => docCardSummary(state.ym, id) + (withDetail ? docCardDetail(state.ym, id) : '')));
}
const apCols6 = n => { const per = Math.floor(6 / Math.max(1, n)), ex = 6 - per * Math.max(1, n); return Array.from({ length: Math.max(1, n) }, (_, i) => per + (i === n - 1 ? ex : 0)); };
// 지출결의서 (회사 양식, A4 세로). items: [{a: 업체, b: 구분·거래내역, amount, note}] 또는 {label, amount, note}
/* 지출결의서 — 회사 양식 (A4 가로, 왼쪽에 양식: 로고 · 현장 지출결의서 · 발의/결재/지출 · 결재란 · 일금 · 내역/실무책임자 · 적요/금액/비고 · 계 · 영수) */
function docExpense({ title, date, items, note, head, minRows = 12 }) {
  const s = pmSite(), ap = pmApprovers().slice(0, 3), [y, mo, d] = String(date || todayStr()).split('-');   // 14: 폴더 없이 쓰는 품의서도
  const list = (items || []).filter(x => x && (x.amount || x.a || x.b || x.label)).map(x => ({ text: x.a !== undefined ? x.a || '' : '', text2: x.a !== undefined ? x.b || '' : (x.label || ''), amount: x.amount, note: x.note || '' }));   // 적요 A:D(좁은 칸) = 업체, E:J = 구분·거래내역 (업체 없으면 A:J 한 칸)
  if (head) list.unshift({ text: head, amount: 0, note: '', head: true });
  const total = sum(list, x => x.amount);
  // 원본 엑셀 "지출결의서" 시트(A1:S32)를 칸 그대로 옮김: 열 19개(px), 행 높이(pt), 맑은 고딕 10pt 굵게 · 제목 15pt.
  // 엑셀 인쇄 배율 74% 는 CSS(.ex-frame zoom)에서 적용
  const W = [37, 33, 33, 25, 33, 33, 33, 33, 33, 33, 33, 33, 33, 33, 33, 33, 33, 33, 33];
  const nA = Math.max(1, ap.length), apSpan = Array.from({ length: nA }, (_, i) => Math.floor(9 / nA) + (i < 9 % nA ? 1 : 0));   // 결재자 칸 K~S (9열)
  const td = (cs, rs, cls, h = '') => `<td${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}${cls ? ` class="${cls}"` : ''}>${h}</td>`;
  // 엑셀 "축소하여 전체 표시"(shrinkToFit) 흉내: 칸 너비(px)에 안 들어가면 글자 크기를 줄임 (한글 1em, 영문·숫자 약 0.55em 로 어림)
  const fit = (t, px) => { const em = [...String(t || '')].reduce((a, c) => a + (/[\u0000-ÿ]/.test(c) ? 0.55 : 1), 0) * 13.33, room = px - 8; return em > room ? ` style="font-size:${Math.max(5.5, 10 * room / em).toFixed(1)}pt"` : ''; };
  const tdF = (cs, cls, h, px) => `<td colspan="${cs}" class="${cls}"${fit(h, px)}>${esc(h)}</td>`;
  const sp6 = t => [...t].join('&nbsp;'.repeat(6));   // "내      역" 처럼 글자 사이 6칸
  const dateCells = (yy, mm, dd, rs) => td(2, rs, 'ex-nr', yy) + td(1, rs, 'ex-nl ex-nr', '년') + td(1, rs, 'ex-nl ex-nr', mm) + td(1, rs, 'ex-nl ex-nr', '월') + td(1, rs, 'ex-nl ex-nr', dd) + td(1, rs, 'ex-nl', '일');   // 원본처럼 날짜 칸 사이 세로선 없음   // D:E 년도 · F 년 · G 월 · H 월 · I 일 · J 일
  const n = Math.max(minRows, list.length);   // 원본: 17~28행 12줄 (품의서에 붙는 지출결의서는 빈 줄을 줄임)
  let rows = '';
  for (let i = 0; i < n; i++) {
    const x = list[i] || { text: '', amount: '', note: '' };
    const txt = x.head ? tdF(10, 'ex-t', x.text, 326) : x.text ? tdF(4, 'ex-t', x.text, 128) + tdF(6, 'ex-t', x.text2 || '', 198) : x.text2 ? tdF(10, 'ex-t', x.text2, 326) : td(4, 1, 'ex-t') + td(6, 1, 'ex-t');   // A:D | E:J
    rows += `<tr class="ex-i${x.head ? ' ex-head' : ''}">${txt}${td(5, 1, 'ex-n', x.amount === '' ? '' : fmt0(x.amount))}${tdF(4, 'ex-note', x.note, 132)}</tr>`;
  }
  return `<div class="doc ex"><div class="ex-frame">
      <table class="ex-tbl"><colgroup>${W.map(w => `<col style="width:${w}px">`).join('')}</colgroup>
        <tr class="ex-r12">${td(19, 1, 'ex-logo', '<img src="lib/yusung_logo.jpg" alt="">')}</tr>
        <tr class="ex-r3">${td(19, 1, 'ex-title', esc(title || `${s.name}현장 지출결의서`))}</tr>
        <tr class="ex-a">${td(3, 2, '', '발의')}${dateCells(y, +mo, +d, 2)}${ap.map((a, i) => td(apSpan[i], 1, '', esc(a.title))).join('')}</tr>
        <tr class="ex-a">${ap.map((a, i) => td(apSpan[i], 1, '', esc(a.name))).join('')}</tr>
        <tr class="ex-a2">${td(3, 1, '', '결재')}${dateCells(y, +mo, +d, 1)}${ap.map((a, i) => td(apSpan[i], 2, 'ex-sg' + (a.name ? '' : ' x'))).join('')}</tr>
        <tr class="ex-a2">${td(3, 1, '', '지출')}${dateCells(y, '', '', 1)}</tr>
        <tr class="ex-a2">${td(3, 2, '', '일금')}${td(6, 1, 'ex-kor ex-nr', numKor(total))}${td(1, 1, 'ex-nl', '원정')}${ap.map((a, i) => td(apSpan[i], 2, 'ex-sg2')).join('')}</tr>
        <tr class="ex-a2">${td(7, 1, 'ex-won', `<span>₩</span><span>${total ? fmt(total) : '-'}</span>`)}</tr>
        <tr class="ex-m">${td(10, 1, '', sp6('내역'))}${td(3, 1, '', '실무책임자')}${td(6, 1, 'ex-mgr', `${esc(s.manager || '')} ${signData() ? signHtml() : '<span>(서명)</span>'}`)}</tr>
        <tr class="ex-i">${td(10, 1, '', sp6('적요'))}${td(5, 1, '', sp6('금액'))}${td(4, 1, '', sp6('비고'))}</tr>
        ${rows}
        <tr class="ex-i">${td(10, 1, '', '계')}${td(5, 1, 'ex-n ex-tot', fmt0(total) || '-')}${td(4, 1, '', esc(note || 'VAT 포함'))}</tr>
        <tr class="ex-f">${td(19, 1, 'ex-fc', '위 금액을 영수합니다.')}</tr>
        <tr class="ex-f">${td(6, 1, 'ex-fc')}${td(2, 1, 'ex-fc right', y)}${td(1, 1, 'ex-fc', '년')}${td(1, 1, 'ex-fc right', +mo)}${td(1, 1, 'ex-fc', '월')}${td(1, 1, 'ex-fc right', +d)}${td(1, 1, 'ex-fc', '일')}${td(6, 1, 'ex-fc')}</tr>
        <tr class="ex-f">${td(6, 1, 'ex-fc')}${td(2, 1, 'ex-fc', '영수자')}${td(4, 1, 'ex-fc')}${td(3, 1, 'ex-fc', '(인)')}${td(4, 1, 'ex-fc')}</tr>
      </table>
    </div></div>`;
}
async function printDocs(htmls) {
  $('#printArea').innerHTML = htmls.join('');
  await Promise.all([...$('#printArea').querySelectorAll('img')].map(img => img.decode ? img.decode().catch(() => { }) : null));
  fitPfPages($('#printArea'));
  printPageName($('#printArea'));
  setTimeout(() => { window.print(); }, 50);
}
/* 크롬은 맨 끝 양식이 이름 붙은 쪽(@page rcland 등)이면 바깥(html·body)의 기본 쪽으로 빈 종이 한 장을 더 붙임
   → 바깥도 마지막 양식과 같은 쪽 이름으로. 이름 없는 양식은 기본 A4(a4p)로 고정해서 바깥 이름을 따라가지 않게 */
function printPageName(area) {
  const kids = [...area.children];
  kids.forEach(el => { el.style.page = ''; if (getComputedStyle(el).page === 'auto') el.style.page = 'a4p'; });
  const last = kids.length ? getComputedStyle(kids[kids.length - 1]).page : '';
  [document.documentElement, document.body, area].forEach(el => { el.style.page = last && last !== 'auto' ? last : ''; });
}
/* 회사 양식(.doc.pf: 품의서 등)이 A4 한 장을 넘으면 통째로 줄여서 한 장에 (A4 210×297, 여백 8·9mm) */
function fitPfPages(area) {
  const docs = [...area.querySelectorAll('.doc.pf')]; if (!docs.length) return;
  const mm = 96 / 25.4, W = 194, H = 278.5, old = area.style.cssText;
  area.style.cssText = `display:block;position:absolute;left:-10000px;top:0;width:${W}mm;visibility:hidden`;
  let minZ = 1;
  docs.forEach(d => {
    const fr = d.querySelector('.pf-frame'); if (!fr) return;
    fr.style.minHeight = '0';
    const h = fr.getBoundingClientRect().height / mm;
    fr.style.minHeight = '';
    if (h <= H - 4.5) return;   // 원래 최소 높이 274mm 안에 들어가면 그대로
    const z = H / h; minZ = Math.min(minZ, z);
    d.style.cssText += `;height:${H}mm;overflow:hidden`;
    fr.style.cssText += `;width:${100 / z}%;min-height:${H / z}mm;transform:scale(${z});transform-origin:0 0`;
  });
  area.style.cssText = old;
  if (minZ < 1) toast(`품의서 내용이 길어서 ${Math.round(minZ * 100)}% 크기로 줄여 한 장에 인쇄합니다.`);
}
