/* 유성 현장 관리 프로그램 — 품의서 세부내역 표를 엑셀처럼 (14 pwGridHtml 의 .pw-xg)
 * 선택 범위 state.pwSel = { id(품의), ar, ac (처음 누른 칸) , fr, fc (끝 칸) } · 행 -1 = 1행(열 이름)
 *  · 마우스: 끌어서 범위 · Shift+클릭 · 행 번호(data-grow)·열 글자(data-gcol)·왼쪽 위(data-gall) = 줄 전체
 *  · 키: 방향키 이동(Shift = 범위 늘리기) · Enter·Tab · Delete/Backspace = 범위 지우기 · Ctrl+A · Esc
 *  · Ctrl+C/X/V (탭·줄 = 엑셀과 같은 모양) · 한 값 → 여러 칸 채우기 · Ctrl+Z/Y = 이 표만 되돌리기 (PWU)
 *  · 오른쪽 클릭 메뉴: 잘라내기·복사·붙여넣기 · 행/열 넣기·삭제 · 내용 지우기 */
'use strict';

/* ---------- 선택 범위 ---------- */
function pwRect(d = pwCur()) {
  const s = state.pwSel; if (!s || s.id !== d.id) return null;
  const R = d.rows.length - 1, C = d.cols.length - 1, cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return { r0: cl(Math.min(s.ar, s.fr), -1, R), r1: cl(Math.max(s.ar, s.fr), -1, R), c0: cl(Math.min(s.ac, s.fc), 0, C), c1: cl(Math.max(s.ac, s.fc), 0, C) };
}
const pwSelSet = (d, ar, ac, fr = ar, fc = ac) => { state.pwSel = { id: d.id, ar, ac, fr, fc }; };
const pwMulti = R => !!R && (R.r0 !== R.r1 || R.c0 !== R.c1);
const pwCellVal = (d, r, c, calc) => (r < 0 ? String(d.cols[c] ?? '') : String((calc || pwCalc(d).rows)[r][c] ?? ''));
function pwSelInfo(d) {   // 도구 줄 오른쪽: 선택 칸 수 · 숫자 합계 (엑셀 아래 상태 줄처럼)
  const R = pwRect(d); if (!pwMulti(R)) return '';
  const rows = pwCalc(d).rows; let n = 0, s = 0, k = 0;
  for (let r = Math.max(0, R.r0); r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) { const v = rows[r][c]; if (String(v ?? '').trim()) { k++; if (pwIsNum(v)) { n++; s += toNum(v); } } }
  return `선택 ${(R.r1 - R.r0 + 1) * (R.c1 - R.c0 + 1)}칸${k ? ` · 값 ${k}개` : ''}${n ? ` · 합계 ${fmt(s)}` : ''}`;
}
function pwPaint() {   // 다시 그리지 않고 선택 표시만
  const d = pwCur(), R = pwRect(d), t = view.querySelector('.pw-xg'); if (!t) return;
  t.querySelectorAll('td[data-tr]').forEach(td => { const r = +td.dataset.tr, c = +td.dataset.tc; td.classList.toggle('pw-s', !!R && r >= R.r0 && r <= R.r1 && c >= R.c0 && c <= R.c1); });
  t.querySelectorAll('[data-grow]').forEach(td => { const r = +td.dataset.grow; td.classList.toggle('sel', !!R && r >= R.r0 && r <= R.r1); });
  t.querySelectorAll('[data-gcol]').forEach(th => { const c = +th.dataset.gcol; th.classList.toggle('sel', !!R && c >= R.c0 && c <= R.c1); });
  const inf = $('#pwSelInfo'); if (inf) inf.textContent = pwSelInfo(d);
}
const pwInp = (r, c) => view.querySelector(r < 0 ? `.pw-xg input[data-gh="${c}"]` : `.pw-xg input[data-gr="${r}"][data-gc="${c}"]`);
const pwRC = el => { const td = el && el.closest && el.closest('td[data-tr]'); return td ? [+td.dataset.tr, +td.dataset.tc] : null; };
function pwFocus(r, c, select = true) {   // 그 칸으로 (지금 칸을 먼저 떠나 바뀐 값이 반영되게 — change 에서 다시 그려질 수 있음)
  const a = document.activeElement, rc = pwRC(a);
  if (rc && (rc[0] !== r || rc[1] !== c)) a.blur();
  const el = pwInp(r, c); if (el) { el.focus(); if (select) el.select(); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  pwPaint();
}

/* ---------- 되돌리기 (이 표만 · 품의마다) ---------- */
const PWU = { id: '', u: [], r: [] };
function pwSnap(d) {
  if (PWU.id !== d.id) { PWU.id = d.id; PWU.u = []; PWU.r = []; }
  PWU.u.push(JSON.stringify({ cols: d.cols, rows: d.rows })); if (PWU.u.length > 80) PWU.u.shift();
  PWU.r = [];
}
function pwUndo(redo) {
  const d = pwCur(); if (PWU.id !== d.id) { toast('되돌릴 것이 없습니다.'); return; }
  const from = redo ? PWU.r : PWU.u, to = redo ? PWU.u : PWU.r;
  if (!from.length) { toast(redo ? '다시 실행할 것이 없습니다.' : '되돌릴 것이 없습니다.'); return; }
  const rc = pwRC(document.activeElement); if (document.activeElement) document.activeElement.blur();
  to.push(JSON.stringify({ cols: d.cols, rows: d.rows }));
  Object.assign(d, JSON.parse(from.pop())); pwSave(); render();
  if (rc) pwFocus(Math.min(rc[0], d.rows.length - 1), Math.min(rc[1], d.cols.length - 1));
}

/* ---------- 행·열 넣기·삭제 · 지우기 ---------- */
const pwBlankRow = d => d.cols.map(() => '');
function pwRowsIns(d, at, n) { d.rows.splice(at, 0, ...Array.from({ length: n }, () => pwBlankRow(d))); }
function pwRowsDel(d, r0, r1) { d.rows.splice(r0, r1 - r0 + 1); if (!d.rows.length) d.rows.push(pwBlankRow(d)); }
function pwColsIns(d, at, n) { d.cols.splice(at, 0, ...Array.from({ length: n }, (_, k) => `열${at + k + 1}`)); d.rows.forEach(r => r.splice(at, 0, ...Array(n).fill(''))); }
function pwColsDel(d, c0, c1) {
  if (c1 - c0 + 1 >= d.cols.length) { d.cols = ['']; d.rows = d.rows.map(() => ['']); return; }   // 다 지우면 빈 열 하나
  d.cols.splice(c0, c1 - c0 + 1); d.rows.forEach(r => r.splice(c0, c1 - c0 + 1));
}
function pwClear(d, R) { for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) { if (r < 0) d.cols[c] = ''; else d.rows[r][c] = ''; } }
function pwTsv(d, R) {   // 엑셀에 붙여넣는 모양 (칸 = 탭, 줄 = 줄바꿈 · 칸 안 줄바꿈은 따옴표)
  const calc = pwCalc(d).rows, q = v => (/[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const out = []; for (let r = R.r0; r <= R.r1; r++) { const l = []; for (let c = R.c0; c <= R.c1; c++) l.push(q(pwCellVal(d, r, c, calc))); out.push(l.join('\t')); }
  return out.join('\r\n');
}
function pwPasteText(d, txt, R) {   // 범위 왼쪽 위부터 · 한 칸짜리 값이면 범위 전체를 그 값으로
  const L = tsvGrid(txt.replace(/\r?\n$/, '')); if (!L.length) return;
  pwSnap(d);
  const put = (r, c, v) => { v = String(v ?? '').trim().replace(/^₩/, ''); if (r < 0) d.cols[c] = v || d.cols[c]; else d.rows[r][c] = pwIsNum(v) ? v.replace(/[,\s원]/g, '') : v; };
  if (L.length === 1 && L[0].length === 1 && pwMulti(R)) { for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) put(r, c, L[0][0]); pwSave(); render(); pwPaint(); toast(`${(R.r1 - R.r0 + 1) * (R.c1 - R.c0 + 1)}칸을 같은 값으로 채웠습니다.`); return; }
  const r0 = R.r0, c0 = R.c0, w = c0 + Math.max(...L.map(l => l.length));
  while (d.cols.length < w) { d.cols.push(`열${d.cols.length + 1}`); d.rows.forEach(x => x.push('')); }
  L.forEach((l, k) => { const ri = r0 + k; if (ri >= 0) while (d.rows.length <= ri) d.rows.push(pwBlankRow(d)); l.forEach((v, j) => put(ri, c0 + j, v)); });
  pwSelSet(d, r0, c0, r0 + L.length - 1, w - 1);
  pwSave(); render(); pwFocus(r0, c0);
  if (L.length > 1 || L[0].length > 1) toast(`${L.length}행 × ${Math.max(...L.map(l => l.length))}열을 붙여넣었습니다.`);
}

/* ---------- 마우스: 끌어서 선택 ---------- */
let pwDrag = null;   // 'cell' | 'row' | 'col'
view.addEventListener('mousedown', ev => {
  if (ev.button !== 0) return;
  const tb = ev.target.closest && ev.target.closest('.pw-xg'); if (!tb) return;
  const d = pwCur(), R0 = d.rows.length - 1, C0 = d.cols.length - 1, s = state.pwSel && state.pwSel.id === d.id ? state.pwSel : null;
  const all = ev.target.closest('[data-gall]'), col = ev.target.closest('[data-gcol]'), row = ev.target.closest('[data-grow]'), rc = pwRC(ev.target);
  if (all) { ev.preventDefault(); pwSelSet(d, -1, 0, R0, C0); pwFocus(-1, 0); return; }
  if (col) { ev.preventDefault(); const c = +col.dataset.gcol; if (ev.shiftKey && s) pwSelSet(d, -1, s.ac, R0, c); else pwSelSet(d, -1, c, R0, c); pwDrag = 'col'; pwFocus(-1, state.pwSel.ac); return; }
  if (row) { ev.preventDefault(); const r = +row.dataset.grow; if (ev.shiftKey && s) pwSelSet(d, s.ar, 0, r, C0); else pwSelSet(d, r, 0, r, C0); pwDrag = 'row'; pwFocus(state.pwSel.ar, 0); return; }
  if (!rc) return;
  const [r, c] = rc;
  if (ev.shiftKey && s) { ev.preventDefault(); state.pwSel = { ...s, fr: r, fc: c }; pwPaint(); return; }   // 지금 칸에서 여기까지
  pwSelSet(d, r, c); pwDrag = 'cell';
  const same = pwRC(document.activeElement); if (same && same[0] === r && same[1] === c) { pwPaint(); return; }   // 이미 쓰는 칸 = 글자 사이에 커서 (엑셀 두 번째 클릭)
  ev.preventDefault(); pwFocus(r, c);   // 처음 누르면 칸 전체 선택 → 바로 덮어쓰기 · Delete = 지우기
});
view.addEventListener('mouseover', ev => {
  if (!pwDrag || !(ev.buttons & 1)) { pwDrag = null; return; }
  const d = pwCur(), s = state.pwSel; if (!s || s.id !== d.id) return;
  if (pwDrag === 'row') { const row = ev.target.closest && (ev.target.closest('[data-grow]') || ev.target.closest('td[data-tr]')); if (!row) return; const r = row.dataset.grow !== undefined ? +row.dataset.grow : +row.dataset.tr; if (s.fr !== r) { s.fr = r; pwPaint(); } return; }
  if (pwDrag === 'col') { const th = ev.target.closest && (ev.target.closest('[data-gcol]') || ev.target.closest('td[data-tr]')); if (!th) return; const c = th.dataset.gcol !== undefined ? +th.dataset.gcol : +th.dataset.tc; if (s.fc !== c) { s.fc = c; pwPaint(); } return; }
  const rc = pwRC(ev.target); if (!rc || (rc[0] === s.fr && rc[1] === s.fc)) return;
  s.fr = rc[0]; s.fc = rc[1];
  if (pwMulti(pwRect(d))) { const a = document.activeElement; if (a && a.setSelectionRange && pwRC(a)) try { a.select(); } catch (e) { } window.getSelection && window.getSelection().removeAllRanges(); }   // 여러 칸을 끄는 중엔 글자 선택 대신 칸 선택
  pwPaint();
});
document.addEventListener('mouseup', () => { pwDrag = null; });

/* ---------- 키보드 ---------- */
view.addEventListener('keydown', ev => {
  const t = ev.target; if (!t.closest || !t.closest('.pw-xg') || ev.isComposing) return;
  const rc = pwRC(t); if (!rc) return;
  const d = pwCur(), [r, c] = rc, R = pwRect(d), C0 = d.cols.length - 1, mod = ev.ctrlKey || ev.metaKey, k = ev.key;
  if (!state.pwSel || state.pwSel.id !== d.id) pwSelSet(d, r, c);
  const s = state.pwSel;
  const all = t.selectionStart === 0 && t.selectionEnd === String(t.value).length, atL = t.selectionStart === 0 && t.selectionEnd === 0, atR = t.selectionStart === String(t.value).length;
  const go = (nr, nc) => {   // 한 칸으로 옮김 (마지막 행 아래로 가면 새 행)
    ev.preventDefault();
    nc = Math.max(0, Math.min(C0, nc)); if (nr < -1) nr = -1;
    if (nr >= d.rows.length) { pwSnap(d); d.rows.push(pwBlankRow(d)); pwSave(); t.blur(); render(); }
    pwSelSet(d, nr, nc); pwFocus(nr, nc);
  };
  if (mod && (k === 'z' || k === 'Z' || ev.code === 'KeyZ')) { ev.preventDefault(); ev.stopPropagation(); pwUndo(ev.shiftKey); return; }   // 18 의 프로그램 되돌리기 대신 이 표만
  if (mod && (k === 'y' || k === 'Y' || ev.code === 'KeyY')) { ev.preventDefault(); ev.stopPropagation(); pwUndo(true); return; }
  if (mod && (k === 'a' || k === 'A' || ev.code === 'KeyA')) { ev.preventDefault(); pwSelSet(d, -1, 0, d.rows.length - 1, C0); pwPaint(); return; }
  if (k === 'Escape') { if (pwMulti(R)) { ev.stopPropagation(); pwSelSet(d, r, c); pwPaint(); } return; }
  if ((k === 'Delete' || k === 'Backspace') && (pwMulti(R) || (k === 'Delete' && all))) {   // 범위 지우기 (한 칸이면 칸 전체가 선택됐을 때 Delete)
    ev.preventDefault(); pwSnap(d); pwClear(d, R); pwSave(); t.blur(); render(); pwFocus(r, c); return;
  }
  if (ev.shiftKey && /^Arrow/.test(k)) {   // 범위 늘리기
    ev.preventDefault();
    if (k === 'ArrowUp') s.fr = Math.max(-1, s.fr - 1); if (k === 'ArrowDown') s.fr = Math.min(d.rows.length - 1, s.fr + 1);
    if (k === 'ArrowLeft') s.fc = Math.max(0, s.fc - 1); if (k === 'ArrowRight') s.fc = Math.min(C0, s.fc + 1);
    pwPaint(); return;
  }
  if (k === 'Enter') { if (ev.shiftKey) go(r - 1, c); else go(r + 1, c); return; }
  if (k === 'ArrowDown') { go(r + 1, c); return; }
  if (k === 'ArrowUp') { if (r > -1) go(r - 1, c); else ev.preventDefault(); return; }
  if (k === 'Tab') { let nr = r, nc = ev.shiftKey ? c - 1 : c + 1; if (nc > C0) { nc = 0; nr = r + 1; } if (nc < 0) { nc = C0; nr = r - 1; } if (nr < -1) { ev.preventDefault(); return; } go(nr, nc); return; }
  if (k === 'ArrowLeft' && (atL || all) && c > 0) { go(r, c - 1); return; }   // 글자 맨 앞(또는 칸 전체 선택)에서 ← = 옆 칸
  if (k === 'ArrowRight' && (atR || all) && c < C0) { go(r, c + 1); return; }
  if (!mod && k.length === 1 && pwMulti(R)) { pwSelSet(d, r, c); pwPaint(); }   // 글자를 치면 범위는 풀고 이 칸만
});

/* ---------- 복사 · 잘라내기 · 붙여넣기 ---------- */
const pwInGrid = el => !!(el && el.closest && el.closest('.pw-xg') && pwRC(el));
view.addEventListener('copy', ev => {
  if (!pwInGrid(ev.target)) return;
  const d = pwCur(), R = pwRect(d); if (!pwMulti(R)) return;   // 한 칸은 글자 그대로
  ev.preventDefault(); ev.clipboardData.setData('text/plain', pwTsv(d, R)); toast(`${(R.r1 - R.r0 + 1) * (R.c1 - R.c0 + 1)}칸을 복사했습니다.`);
});
view.addEventListener('cut', ev => {
  if (!pwInGrid(ev.target)) return;
  const d = pwCur(), R = pwRect(d); if (!pwMulti(R)) { pwSnap(d); return; }
  ev.preventDefault(); ev.clipboardData.setData('text/plain', pwTsv(d, R));
  const rc = pwRC(ev.target); pwSnap(d); pwClear(d, R); pwSave(); ev.target.blur(); render(); if (rc) pwFocus(rc[0], rc[1]);
});
view.addEventListener('paste', ev => {
  const t = ev.target; if (!pwInGrid(t)) return;
  const txt = (ev.clipboardData && ev.clipboardData.getData('text')) || '';
  const d = pwCur(), rc = pwRC(t); let R = pwRect(d);
  if (!R || R.r0 > rc[0] || R.r1 < rc[0] || R.c0 > rc[1] || R.c1 < rc[1]) { pwSelSet(d, rc[0], rc[1]); R = pwRect(d); }
  if (!/[\t\n]/.test(txt.replace(/\r?\n$/, '')) && !pwMulti(R)) return;   // 한 칸에 한 값 = 그냥 붙여넣기
  ev.preventDefault(); ev.stopPropagation(); t.blur();
  pwPasteText(d, txt, R);
}, true);

/* ---------- 오른쪽 클릭 메뉴 ---------- */
function pwMenuClose() { const m = $('#pwMenu'); if (m) m.remove(); }
document.addEventListener('mousedown', ev => { if (!(ev.target.closest && ev.target.closest('#pwMenu'))) pwMenuClose(); }, true);
window.addEventListener('scroll', pwMenuClose, true);
view.addEventListener('contextmenu', ev => {
  const tb = ev.target.closest && ev.target.closest('.pw-xg'); if (!tb) return;
  const d = pwCur(); let rc = pwRC(ev.target);
  const row = ev.target.closest('[data-grow]'), col = ev.target.closest('[data-gcol]');
  if (!rc && !row && !col) return;
  ev.preventDefault(); pwMenuClose();
  let R = pwRect(d);
  const inside = (r, c) => R && r >= R.r0 && r <= R.r1 && c >= R.c0 && c <= R.c1;
  // 행 번호·열 글자: 그 줄 전체가 이미 선택된 범위 안이면 그대로, 아니면 그 줄 전체를 선택
  if (row && !(R && R.c0 === 0 && R.c1 === d.cols.length - 1 && +row.dataset.grow >= R.r0 && +row.dataset.grow <= R.r1)) pwSelSet(d, +row.dataset.grow, 0, +row.dataset.grow, d.cols.length - 1);
  if (col && !(R && R.r0 === -1 && R.r1 === d.rows.length - 1 && +col.dataset.gcol >= R.c0 && +col.dataset.gcol <= R.c1)) pwSelSet(d, -1, +col.dataset.gcol, d.rows.length - 1, +col.dataset.gcol);
  if (rc && !inside(rc[0], rc[1])) pwSelSet(d, rc[0], rc[1]);
  R = pwRect(d); pwPaint();
  const wholeRow = R.c0 === 0 && R.c1 === d.cols.length - 1 && !(R.r0 === -1 && R.r1 === d.rows.length - 1), wholeCol = R.r0 === -1 && R.r1 === d.rows.length - 1 && !(R.c0 === 0 && R.c1 === d.cols.length - 1);   // 행 전체 = 행 메뉴만 · 열 전체 = 열 메뉴만
  const nr = R.r1 - Math.max(0, R.r0) + 1, ncl = R.c1 - R.c0 + 1, foc = () => pwFocus(Math.max(-1, Math.min(R.r0, d.rows.length - 1)), Math.min(R.c0, d.cols.length - 1));
  const run = fn => () => { pwMenuClose(); const a = document.activeElement; if (a) a.blur(); pwSnap(d); fn(); pwSave(); render(); foc(); };
  const items = [
    ['잘라내기', 'Ctrl+X', async () => { pwMenuClose(); try { await navigator.clipboard.writeText(pwTsv(d, R)); pwSnap(d); pwClear(d, R); pwSave(); render(); foc(); } catch (e) { toast('잘라내지 못했습니다: Ctrl+X 를 누르세요.'); } }],
    ['복사', 'Ctrl+C', async () => { pwMenuClose(); try { await navigator.clipboard.writeText(pwTsv(d, R)); toast('복사했습니다.'); } catch (e) { toast('복사하지 못했습니다: Ctrl+C 를 누르세요.'); } }],
    ['붙여넣기', 'Ctrl+V', async () => { pwMenuClose(); try { const tx = await navigator.clipboard.readText(); pwPasteText(d, tx, R); } catch (e) { toast('붙여넣지 못했습니다: 칸을 누르고 Ctrl+V 를 누르세요.'); } }],
    null,
    ...(wholeCol ? [] : [
      [`위에 행 ${nr}개 넣기`, '', run(() => pwRowsIns(d, Math.max(0, R.r0), nr))],
      [`아래에 행 ${nr}개 넣기`, '', run(() => pwRowsIns(d, R.r1 + 1, nr))],
      R.r1 >= 0 && [`행 ${nr}개 삭제`, '', run(() => pwRowsDel(d, Math.max(0, R.r0), R.r1)), 'danger'],
      null]),
    ...(wholeRow ? [] : [
      [`왼쪽에 열 ${ncl}개 넣기`, '', run(() => pwColsIns(d, R.c0, ncl))],
      [`오른쪽에 열 ${ncl}개 넣기`, '', run(() => pwColsIns(d, R.c1 + 1, ncl))],
      [`열 ${ncl}개 삭제`, '', run(() => pwColsDel(d, R.c0, R.c1)), 'danger'],
      null]),
    ['내용 지우기', 'Delete', run(() => pwClear(d, R))],
  ].filter(x => x !== false);
  const m = document.createElement('div'); m.className = 'pd-menu pw-menu'; m.id = 'pwMenu';
  m.innerHTML = items.map((x, i) => x ? `<button type="button" data-k="${i}"${x[3] ? ` class="${x[3]}"` : ''}><span>${x[0]}</span><small>${x[1]}</small></button>` : '<hr>').join('');
  document.body.appendChild(m);
  m.style.left = Math.max(4, Math.min(ev.clientX, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(4, Math.min(ev.clientY, innerHeight - m.offsetHeight - 8)) + 'px';
  m.onmousedown = e => e.preventDefault();   // 칸의 커서를 그대로 두고
  m.onclick = e => { const b = e.target.closest('[data-k]'); if (b) items[+b.dataset.k][2](); };
});
