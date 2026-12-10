/* 유성 현장 관리 프로그램 — 기안품의서 작성기 (폴더 없이도 씀)
 * 화면 = 엑셀 시트처럼 탭 다섯 개 (state.pwSub): 기본정보 info · 기안품의서 cover · 세부내역 detail · 지출결의서 j · 품의 목록 list
 *  · 기안품의서 탭 = 양식 위에 바로 입력 (연노랑 = 입력 칸, 연파랑 = 자동 칸)
 *  · 세부내역 탭 = 엑셀 같은 빈 표: 아무 칸에나 쓰거나 엑셀에서 붙여넣기 → 수량×단가 = 금액 자동, 숫자 열 합계·부가세 자동,
 *    값이 들어간 열·행만 품의서 "2. 세부사항"에 들어감 · 비교견적은 열 이름 "업체|단가" "업체|금액" (두 줄 머리글)
 *  · 인쇄·엑셀 = 회사 양식 모양 (docPumui · 13 docExpense · 16 saveXl) · 엑셀에는 숨은 시트 '_품의데이터' → [엑셀 품의서 열기]로 다시 고침
 *  · 품의 목록은 이 PC 브라우저에만 (PW_KEY) · 다른 PC로는 [백업 저장] 파일
 *  현장 정보(프로젝트명·실무책임자·결재라인·서명): 데이터 폴더를 열었으면 그 현장 설정, 아니면 기본정보 탭에 적은 값(PM_SOLO_KEY) */
'use strict';
const PW_KEY = 'yusung_pumui_v2', PM_SOLO_KEY = 'yusung_pm_site_v1', PM_XL_SHEET = '_품의데이터';
const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('이 브라우저에 저장하지 못했습니다. [⋯ 더보기 → 백업 저장]을 쓰세요.'); return false; } };

/* ---------- 현장 정보 ---------- */
const pmSolo = () => Object.assign({ name: '', fullName: '', manager: '', docPrefix: '', start: '', approvers: [] }, lsGet(PM_SOLO_KEY, {}));
const pmSoloSet = o => lsSet(PM_SOLO_KEY, Object.assign(lsGet(PM_SOLO_KEY, {}), o));
const pmSite = () => (FS.ready && site()) || pmSolo();
const pmApprovers = () => (pmSite().approvers || []).filter(a => a && (a.title || a.name)).slice(0, 6);

/* ---------- 품의 목록 (이 PC 브라우저) ---------- */
const PW = { docs: null };
const pwDocs = () => PW.docs || (PW.docs = (lsGet(PW_KEY, {}).docs || []));
let pwSaveT = 0;
const pwSave = () => { clearTimeout(pwSaveT); pwSaveT = setTimeout(() => lsSet(PW_KEY, { docs: pwDocs() }), 300); };
const PW_COLS = ['구분', '업체·대상', '품명·내용', '규격', '기간', '수량', '단위', '단가', '금액', '보증금·일시금', '비고'];
const PW_ATT = ['세금계산서/계산서/현금영수증', '견적서/비교견적서', '사업자등록증', '거래명세서', '계약서', '통장사본', '세부내역서', '시안/시행사진'];
const pwStart = () => toNum(FS.ready && site() ? site().pumuiStart : pmSolo().start) || 1;
const pwNextNo = () => Math.max(pwStart(), 1 + Math.max(0, ...pwDocs().map(d => toNum(d.no))));
const pwDocNo = d => `${pmSite().docPrefix || ''}${String(d.date || todayStr()).slice(2, 4)}${String(d.date || todayStr()).slice(5, 7)}-${pad2(toNum(d.no))}`;
const pwBlankRows = (n, w) => Array.from({ length: n }, () => Array.from({ length: w }, () => ''));
function pwNewDoc() {
  return { id: uid(), no: pwNextNo(), date: todayStr(), title: '', vendor: '', period: '', pay: '계좌이체', payDate: '', claim: '가능', budget: '', firstNo: '',
    lead: pwLeadTpl(), body: '', etc: '', note: '', vat: 'ex', cols: PW_COLS.slice(), rows: pwBlankRows(10, PW_COLS.length),
    att: [...PW_ATT, '', '', '', ''].map(n => ({ name: n, v: n === '견적서/비교견적서' ? 'O' : '' })), biz: { name: '', no: '', ceo: '' }, lateWhy: '', jDetail: false, jOff: false };
}
function pwCur() {   // 지금 쓰는 품의 (없으면 새로)
  const L = pwDocs();
  let d = L.find(x => x.id === state.pwCur) || L[L.length - 1];
  if (!d) { d = pwNewDoc(); L.push(d); pwSave(); }
  state.pwCur = d.id;
  return d;
}

/* ---------- 세부내역 계산 ---------- */
const pwNorm = s => String(s ?? '').replace(/\s/g, '');
const pwIsNum = v => String(v ?? '').trim() !== '' && /^-?[\d,]+(\.\d+)?$/.test(String(v).replace(/[\s원₩]/g, ''));
const PW_QTY = /^(수량|인원)/, PW_PRICE = /단가$/, PW_AMT = /금액$/;
const pwCol = (d, re) => d.cols.findIndex(c => re.test(pwNorm(c)));
/* 수량 × 단가 → 금액 : "단가"↔"금액", "업체A|단가"↔"업체A|금액" 처럼 이름이 짝인 열마다 (비교견적도 업체별로) */
function pwPairs(d) {
  const q = pwCol(d, PW_QTY); if (q < 0) return [];
  return d.cols.map((c, j) => [pwNorm(c), j]).filter(([c]) => PW_PRICE.test(c)).map(([c, j]) => [j, d.cols.findIndex(x => pwNorm(x) === c.replace(/단가$/, '금액'))]).filter(([, a]) => a >= 0).map(([p, a]) => ({ q, p, a }));
}
function pwCalc(d) {   // { rows: 계산한 줄, auto: [[칸이 자동인가]] }
  const P = pwPairs(d), auto = d.rows.map(r => r.map(() => false));
  const rows = d.rows.map((r, i) => { const o = r.slice(); P.forEach(({ q, p, a }) => { if (pwIsNum(r[q]) && pwIsNum(r[p])) { o[a] = String(Math.round(toNum(r[q]) * toNum(r[p]))); auto[i][a] = true; } }); return o; });
  return { rows, auto };
}
function pwNumCols(d, rows = pwCalc(d).rows) {   // 값이 있는 칸이 전부 숫자인 열 (금액 열은 늘 숫자)
  return d.cols.map((c, i) => { if (PW_AMT.test(pwNorm(c))) return true; const v = rows.map(r => r[i]).filter(x => String(x ?? '').trim()); return v.length > 0 && v.every(pwIsNum); });
}
function pwSums(d) {   // 열마다 합계 (수량·단가 열은 빼고) — 숫자 열이 아니면 null
  const rows = pwCalc(d).rows, nc = pwNumCols(d, rows);
  return d.cols.map((c, i) => nc[i] && !PW_QTY.test(pwNorm(c)) && !PW_PRICE.test(pwNorm(c)) ? sum(rows, r => toNum(r[i])) : null);
}
function pwAmtCol(d) {   // 품의 금액 열: 확정 업체 금액 → "금액" → 마지막 금액 열 → 첫 숫자 열
  const s = pwSums(d), n = d.cols.map(pwNorm);
  let a = n.findIndex(c => /^확정.*\|금액$/.test(c)); if (a >= 0) return a;
  a = n.indexOf('금액'); if (a >= 0) return a;
  for (let j = n.length - 1; j >= 0; j--) if (PW_AMT.test(n[j]) && s[j]) return j;
  return s.findIndex(v => v != null);
}
const pwMain = d => { const a = pwAmtCol(d); return a >= 0 ? toNum(pwSums(d)[a]) : 0; };
const pwVat = d => (d.vat === 'ex' ? Math.floor(pwMain(d) / 10) : 0);   // 원 미만 버림
const pwTotal = d => pwMain(d) + pwVat(d);
const pwUnit = d => `(단위: 원${d.vat === 'ex' ? ' / VAT 별도' : d.vat === 'in' ? ' / VAT 포함' : ''})`;
function pwView(d) {   // 값이 들어간 열·행만 (품의서 2. 세부사항 · 인쇄 · 엑셀)
  const rows = pwCalc(d).rows, nc = pwNumCols(d, rows), keep = d.cols.map((c, i) => rows.some(r => String(r[i] ?? '').trim() !== ''));
  const ix = d.cols.map((c, i) => i).filter(i => keep[i]), s = pwSums(d), a = pwAmtCol(d);
  return { cols: ix.map(i => ({ name: String(d.cols[i] || ''), num: nc[i], sum: s[i], amt: i === a })), rows: rows.filter(r => r.some(x => String(x ?? '').trim() !== '')).map(r => ix.map(i => r[i] ?? '')) };
}

/* ---------- 문구 ---------- */
/* 1. 내용 첫 줄 (d.lead) = 그냥 쓰는 칸 — 새 품의는 본보기 문장으로 시작 (제목을 따라 바뀌지 않음, 11/30 요청) */
function pwLeadTpl() { const st = String(pmSite().fullName || pmSite().name || '○○').trim(); return `${/현장$/.test(st) ? st : `${st} 현장`} ○○에 관하여 아래와 같이 품의합니다.`; }
const pwLead = d => String(d.lead ?? pwLeadTpl());   // 예전 품의(lead 없음)는 본보기 문장
const pwBodyLines = d => String(d.body || '').split('\n').filter(l => l.replace(/^\s*([가-하]\.|-|※)\s*/, '').trim() !== '');
const pwLate = d => d.att.some(a => a.v === '후첨');
function pwAttNorm(d) {   // 첨부서류 칸: 끝의 빈 칸은 한 줄(3칸) 안으로 정리하되 빈 칸은 늘 하나 이상 (거기에 써서 추가)
  while (d.att.length && !String(d.att[d.att.length - 1].name || '').trim() && d.att.filter(a => !String(a.name || '').trim()).length > 1 && !d.att[d.att.length - 1].v) d.att.pop();
  if (!d.att.some(a => !String(a.name || '').trim())) d.att.push({ name: '', v: '' });
  while (d.att.length % 3) d.att.push({ name: '', v: '' });
}
const pwBiz = d => !!(d.biz && (d.biz.name || d.biz.no || d.biz.ceo));

/* ---------- 회사 양식으로 바꾸기 (docPumui 블록 · 13 docExpense 줄) ---------- */
function pwConv(d) {
  const v = pwView(d), a = v.cols.findIndex(c => c.amt), B = [{ type: 'text', num: true, title: '내용', text: [pwLead(d), ...pwBodyLines(d)].join('\n') }];
  if (v.rows.length) {
    const tot = (lab, val) => v.cols.map((c, j) => j === 0 ? lab : val(c, j));
    const rows = v.rows.map(r => r.map(x => String(x ?? '')));
    if (v.cols.some(c => c.sum != null)) {
      if (d.vat === 'ex') rows.push(tot('계', c => c.sum == null ? '' : String(c.sum)), tot('부가세', (c, j) => j === a ? String(pwVat(d)) : ''), tot('합계', (c, j) => j === a ? String(pwTotal(d)) : ''));
      else rows.push(tot('합계', c => c.sum == null ? '' : String(c.sum)));
    }
    B.push({ type: 'table', num: true, title: '세부사항', unit: pwUnit(d), cols: v.cols.map(c => c.name), rows, sum: false, note: String(d.note || '').trim() });
  }
  B.push({ type: 'attach', num: true, title: '첨부서류', items: d.att.filter(x => String(x.name || '').trim()).map(x => ({ name: x.name.trim(), ok: x.v === 'O', ...(x.v && x.v !== 'O' ? { st: x.v } : {}) })), note: pwLate(d) ? `※ 후첨 사유 : ${d.lateWhy || ''}` : '' });
  if (pwBiz(d)) B.push({ type: 'table', num: true, title: '신규업체 등록사항', cols: ['업체명', '사업자번호', '대표자명'], rows: [[d.biz.name || '', d.biz.no || '', d.biz.ceo || '']], sum: false });
  return { docNo: pwDocNo(d), firstNo: d.firstNo, date: d.date ? `${d.date.replace(/-/g, '.')}.` : '', period: d.period, title: d.title, vendor: d.vendor, payMethod: d.pay, payDate: d.payDate, claim: d.claim, budget: d.budget, amount: pwTotal(d), blocks: B };
}
function pwJLines(d) {   // 지출결의서 줄: 기본 = 업체별 한 줄씩(세부내역에 업체 열이 있으면) · jDetail = 세부내역 줄마다
  if (!d.jDetail) return pmExpItems(pwConv(d));
  const v = pwView(d), a = v.cols.findIndex(c => c.amt);
  const L = v.rows.map(r => ({ a: '', b: r.filter((x, k) => k !== a && !v.cols[k].num && String(x).trim()).slice(0, 2).join(' '), amount: a >= 0 ? toNum(r[a]) : 0 }));
  if (pwVat(d)) L.push({ a: '', b: '부가세', amount: pwVat(d) });
  return L;
}
const pwJDoc = d => docExpense({ date: d.date || todayStr(), items: pwJLines(d), minRows: 6, note: d.vat === 'no' ? '면세' : 'VAT 포함' });
const pwPrintHtml = d => docPumui(pwConv(d)) + (d.jOff ? '' : pwJDoc(d));
function pwWarns(d) {   // 인쇄·저장 전 확인 (경영지원 기준)
  const w = [];
  if (!String(d.title || '').trim()) w.push('제목이 비어 있습니다');
  if (pwLate(d) && !String(d.lateWhy || '').trim()) w.push('후첨 사유가 비어 있습니다');
  if (!d.att.some(a => a.name.trim() && a.v && a.v !== 'X')) w.push('첨부서류 확인(O·후첨)이 없습니다 — 견적서 없이 품의서만 올리지 마세요 (낱장 금지)');
  const vs = pmCmpVendors({ cols: d.cols.filter((c, i) => d.rows.some(r => String(r[i] ?? '').trim())) }).filter(g => !/^확정/.test(g));
  if (vs.length && vs.length < 3) w.push('비교견적 업체가 3곳보다 적습니다');
  if (!d.jOff && !pwTotal(d)) w.push('금액이 0원입니다 — 세부내역 표에 금액(또는 수량·단가)을 넣으세요');
  return w;
}

/* ---------- 지출결의서 업체별 줄 (세부내역 표의 업체 열) ---------- */
const pmCmpVendors = b => [...new Set((b.cols || []).filter(c => String(c).includes('|')).map(c => String(c).split('|')[0]))];
function pmTableRows(it, want, tb) {   // 표에서 열 이름으로 값 뽑기 · 비교견적 표는 확정 업체 열
  if (!tb) return [];
  const ci = Object.fromEntries(Object.entries(want).map(([k, re]) => [k, tb.cols.findIndex(c => re.test(String(c).replace(/\s/g, '')))]));
  const cg = pmCmpVendors(tb).find(g => /^확정/.test(g)), fixName = cg ? ((cg.match(/^확정\s*\((.+)\)$/) || [])[1] || '').replace(/^업체명$/, '') : '';
  if (cg) Object.keys(ci).forEach(k => { const c = tb.cols[ci[k]]; if (c !== undefined && String(c).includes('|')) ci[k] = -1; });
  if (cg && 'amount' in ci) ci.amount = tb.cols.findIndex(c => String(c).startsWith(cg + '|') && /금액/.test(c));
  return (tb.rows || []).map(r => Object.fromEntries(Object.entries(ci).map(([k, i]) => [k, i >= 0 ? String(r[i] ?? '').trim() : '']))).filter(x => Object.values(x).some(Boolean))
    .map(x => (cg && 'name' in x && !x.name ? { ...x, name: fixName } : x));
}
const PM_NOVAT = /면세|비과세|부가세\s*(없음|제외|미포함)|VAT\s*(없음|제외)/i;
/* 업체가 여러 곳이면 업체별로 한 줄씩 — 업체 칸이 빈 줄 = 바로 위 업체 · 계·합계 줄은 뺌 · 업체 없는 부가세 줄 하나 = 업체별 금액 비율로 나눔
   임차 표(호실 열) = 호실·구분마다 한 줄 (회사 샘플 "113호 보증금/임대인") */
function pmExpGroups(it) {
  const want = { item: /^(구분|품목|과목|직종|내역|품명)/, name: /업체|임대인|거래처/, amount: /금액/, room: /호실|소재지/, note: /^비고/ };
  for (const tb of (it.blocks || []).filter(b => b.type === 'table' && b.title !== '신규업체 등록사항')) {
    const rows = pmTableRows(it, want, tb); if (!rows.some(r => r.name)) continue;
    const per = (tb.cols || []).some(c => want.room.test(String(c).replace(/\s/g, '')));
    const g = new Map(), vats = []; let last = '', room = '';
    rows.forEach(r => {
      if (/^(계|소계|합계|합\s*계|총계|VAT합계)$/.test(r.item.replace(/\s/g, ''))) return;
      const amt = toNum(r.amount); if (r.name) last = r.name; if (r.room) room = r.room;
      if (!amt) return;
      if (!r.name && /^(부가세|부가가치세|VAT)/i.test(r.item)) { vats.push({ last, amt }); return; }
      const a = last || it.vendor || '', byRoom = per && /보증금|임차|월세|임대료/.test(r.item);
      const key = per ? `${a}|${byRoom ? room : ''}|${r.item}` : a, x = g.get(key) || { a, items: [], amount: 0, ...(per ? { label: [byRoom ? room : '', r.item].filter(Boolean).join(' ') } : {}) };
      x.amount += amt; if (r.item && !x.items.includes(r.item)) x.items.push(r.item); x.novat = (x.novat !== false) && PM_NOVAT.test(r.note); g.set(key, x);
    });
    const list = [...g.values()]; if (list.length < 2) return list;
    if (vats.length === 1) {
      const V = vats[0].amt, base = list.filter(x => !x.novat && !/보증금/.test(x.label || x.items.join(''))), on = base.length ? base : list, S = sum(on, x => x.amount); let left = V;
      on.forEach((x, k) => { const v = k === on.length - 1 ? left : Math.round(V * x.amount / S); x.amount += v; left -= v; });
    } else vats.forEach(v => { const x = [...g.values()].reverse().find(y => y.a === v.last && !/보증금/.test(y.label || '')) || g.get(v.last); if (x) x.amount += v.amt; });
    return list;
  }
  return [];
}
const pmExpTitle = t => String(t || '').replace(/\s*(?:에\s*관한|에\s*관하여|의)?\s*건(?=\s*(?:\(|$))/, '').trim();   // "수도요금 납부의 건(6월분)" → "수도요금 납부(6월분)"
function pmExpItems(it) {   // 지출결의서 적요: [{ a: 항목, b: 업체, amount }]
  const total = toNum(it.amount), line = (a, b, amount) => (b ? { a, b, amount } : { a: '', b: a, amount });
  const list = pmExpGroups(it);
  if (list.length < 2) { const x = list[0], one = x && x.items.length === 1 ? x.items[0] : ''; return [line(one || pmExpTitle(it.title), it.vendor || (x && x.a) || '', total)]; }
  return list.map(x => line(x.label || x.items.join('·') || pmExpTitle(it.title), x.a, x.amount));
}

/* ================= 기안품의서 양식 (회사 엑셀 양식 21칸 격자 그대로 → 인쇄·엑셀) ================= */
const pmAttMark = a => (a.ok ? '○' : a.st || '');
function docPumui(it) {
  const s = pmSite(), ap = pmApprovers();
  const apCols = apCols6(ap.length);   // 13: 결재 6칸을 결재자 수로 나눔
  const td = (cls, cs, rs, html) => `<td class="${cls}"${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}>${html}</td>`;
  const L = (txt, cs, rs) => td('pf-l', cs, rs, txt), V = (txt, cs, rs, c = '') => td('pf-v ' + c, cs, rs, txt);
  const head = `<table class="pf-grid"><colgroup>${'<col style="width:4.7619%">'.repeat(21)}</colgroup>
      <tr class="r-title"><td colspan="4" class="pf-logo"><img src="lib/yusung_logo.jpg" alt=""></td><td colspan="17" class="pf-title">기 안 품 의 서</td></tr>
      <tr class="r-h">${L('기안 번호', 2, 2)}${V(esc(it.docNo), 5, 2, 'b')}${L('최초<br>기안번호', 2, 2)}${V(esc(it.firstNo || ''), 5, 2, 'b')}<td rowspan="6" class="pf-gyeol"><span>결</span><span>재</span></td>${ap.map((a, i) => td('pf-at', apCols[i], 1, esc(a.title))).join('')}</tr>
      <tr class="r-h">${ap.map((a, i) => td('pf-an', apCols[i], 1, esc(a.name))).join('')}</tr>
      <tr class="r-h">${L('프로젝트명', 2, 2)}${V(esc(s.fullName || s.name), 5, 2, 'b')}${L('실무책임자', 2, 2)}${V(`${esc(s.manager || '')} ${signHtml()}`, 5, 2, 'b')}${ap.map((a, i) => td('pf-sg' + (a.name ? '' : ' x'), apCols[i], 4, '')).join('')}</tr>
      <tr class="r-h"></tr>
      <tr class="r-h">${L('기안일자', 2, 2)}${V(esc(it.date || ''), 5, 2, 'b')}${L('시행기간', 2, 2)}${V(esc(it.period || ''), 5, 2, 'b')}</tr>
      <tr class="r-h"></tr>
      <tr class="r-b">${L('제목', 2)}${V(esc(it.title || ''), 13, 1, 'left b')}${ap.map((a, i) => td('pf-sg2', apCols[i], 2, '')).join('')}</tr>
      <tr class="r-b">${L('업체명', 2)}${V(esc(it.vendor || ''), 13, 1, 'left')}</tr>
      <tr class="r-b">${L('결제방법', 2)}${V(esc(it.payMethod || ''), 3)}${L('결제일', 2)}${V(esc(it.payDate || '자금집행일'), 3)}${L('청구여부', 2)}${V(esc(it.claim || ''), 4)}${L('예산심의한도', 2)}${V(esc(it.budget || '-'), 3)}</tr>
    </table>`;
  let n = 0;
  const secHead = (b, html) => `<div class="pf-sec"><span class="pf-no">${b.num ? `${++n}.` : ''}</span><span>${html}</span></div>`;
  const lineDivs = arr => arr.filter(l => l.trim()).map(l => `<div class="pf-line">${esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</div>`).join('');
  const tableHtml = b => {
    const cols = (b.cols || []).map(c => String(c || ''));
    if (!cols.length) return '';
    const two = cols.some(c => c.includes('|'));
    const isTot = r => /^(계|소계|부가세|합계|합\s*계|총계|VAT)$/.test(String(r[0] || '').trim());
    const isDay = v => /^\d{2,4}\.\d{1,2}\.\d{1,2}\.?$/.test(String(v).trim());   // 2026.01.31. = 날짜 (금액으로 읽지 않음)
    const numCol = cols.map((c, j) => { const vs = (b.rows || []).filter(r => !isTot(r)).map(r => String(r[j] ?? '').trim()).filter(Boolean);
      return j > 0 && vs.some(v => Math.abs(toNum(v)) >= 1000) && vs.every(v => /^-?[\d,.]+$|^-$/.test(v) && !isDay(v)); });
    const isNum = j => /금액|지급액|단가|합계|누계|청구|수량|\d+월|\d+차|계(?!약)|요금|금회|보증금|일시금/.test(cols[j]) || numCol[j];   // 계약일자·계약자는 숫자 칸 아님
    // 두 줄 머리글: 같은 윗칸(업체명 등)이 이어지면 하나로 합침 · "확정" 칸은 굵게 테두리
    const grp = c => (c.includes('|') ? c.split('|')[0] : null), pick = j => /^확정/.test(grp(cols[j]) || '');
    const eh = t => esc(t).replace(/\n/g, '<br>');
    const h1 = cols.map((c, j) => { const [a, x] = c.split('|');
      if (!two) return `<th>${eh(a)}</th>`;
      if (x === undefined) return `<th rowspan="2">${eh(a)}</th>`;
      if (j > 0 && grp(cols[j - 1]) === a) return '';
      let k = 1; while (grp(cols[j + k] || '') === a) k++;
      return `<th colspan="${k}"${pick(j) ? ' class="pick"' : ''}>${eh(a)}</th>`; }).join('');
    const h2 = two ? cols.map((c, j) => { const x = c.split('|')[1]; return x !== undefined ? `<th${pick(j) ? ' class="pick"' : ''}>${eh(x)}</th>` : ''; }).join('') : '';
    const firstNum = Math.max(1, cols.findIndex((c, j) => j > 0 && isNum(j) && !/수량|단위/.test(c)));
    const labSpan = (() => { const q = cols.findIndex((c, j) => j > 0 && /수량/.test(c)); return q > 0 ? q : firstNum; })();
    const cell = (v, j, sp = '') => { const t = String(v ?? '').trim(); const num = isNum(j) && /^-?[\d,.]+$/.test(t) && !isDay(t); return `<td${sp} class="${num ? 'num' : 'center'}${pick(j) ? ' pick' : ''}">${num ? fmt(toNum(t)) : esc(t).replace(/\n/g, '<br>')}</td>`; };
    const R = (b.rows || []).filter(r => r.some(v => String(v ?? '').trim()));
    const body = R.map(r => isTot(r)
      ? `<tr class="pf-tot">${pwTotCells(r[0], cols.map((c, j) => (j ? r[j] ?? '' : '')), cols.length, (x, j) => cell(x, j), (cs, t) => `<td${cs > 1 ? ` colspan="${cs}"` : ''} class="center">${t}</td>`)}</tr>`   // 계·부가세·합계: 가로로 합침
      : `<tr>${cols.map((c, j) => cell(r[j], j)).join('')}</tr>`).join('');
    return `<table class="pf-detail${cols.length > 9 ? ' wide' : ''}"><thead><tr>${h1}</tr>${two ? `<tr>${h2}</tr>` : ''}</thead><tbody>${body}</tbody></table>`;
  };
  const attachHtml = b => {
    const att = (b.items || []).filter(a => a.name);
    const rows = []; for (let i = 0; i < Math.max(1, att.length); i += 3) rows.push(att.slice(i, i + 3));
    return `<table class="pf-att"><colgroup>${[5, 1, 5, 1, 6, 1].map(w => `<col style="width:${(w / 19 * 100).toFixed(2)}%">`).join('')}</colgroup>
        <tr><th>구분</th><th>확인</th><th>구분</th><th>확인</th><th>구분</th><th>확인</th></tr>
        ${rows.map(r => `<tr>${[0, 1, 2].map(i => r[i] ? `<td>${esc(r[i].name)}</td><td>${esc(pmAttMark(r[i]))}</td>` : '<td></td><td></td>').join('')}</tr>`).join('')}</table>`;
  };
  const blockHtml = b => {
    const noteHtml = b.note ? `<div class="pf-note">${esc(b.note)}</div>` : '';
    const t = b.title || '';
    if (b.type === 'text') return secHead(b, `<b>${esc(t)}</b>`) + lineDivs(String(b.text || '').split('\n'));
    const title = secHead(b, t ? `<b>${esc(t)}</b>` : '');
    if (b.type === 'table') return title + `<div class="pf-in">${b.unit ? `<div class="pf-unit">${esc(b.unit)}</div>` : ''}${tableHtml(b)}${noteHtml}</div>`;
    if (b.type === 'attach') return title + `<div class="pf-in">${attachHtml(b)}${noteHtml}</div>`;
    return '';
  };
  return `<div class="doc pf"><div class="pf-frame">${head}<div class="pf-body">${(it.blocks || []).map(blockHtml).join('')}<div class="pf-in"><div class="pf-note">끝.</div></div></div></div></div>`;
}

/* ================= 화면 ================= */
const PW_SUBS = [['info', '기본정보'], ['cover', '기안품의서'], ['detail', '세부내역'], ['j', '지출결의서'], ['list', '품의 목록']];
const pwIn = (f, val, ph = '', attr = '') => `<input data-pw="${f}" data-fid="pw_${f}" value="${esc(val ?? '')}" placeholder="${esc(ph)}" ${attr}>`;
const pwSel = (f, val, list) => `<select data-pw="${f}">${list.map(x => `<option ${x === val ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
/* 계·부가세·합계 줄: 글자 칸은 첫 값 칸 앞까지 가로로 합치고, 값 사이 빈 칸도 이어지면 하나로 합침 (화면·인쇄·엑셀 같게)
   vals = 열마다 값('' = 빈 칸) · val(값) → 값 칸 html · blank(칸 수, 글자) → 합친 칸 html */
function pwTotCells(lab, vals, n, val, blank) {
  const filled = j => String(vals[j] ?? '').trim() !== '';
  let k = 1; while (k < n && !filled(k)) k++;
  let out = blank(Math.min(k, n), esc(lab));
  for (let j = k; j < n;) {
    if (filled(j)) { out += val(vals[j], j); j++; continue; }
    let e = j; while (e < n && !filled(e)) e++;
    out += blank(e - j, ''); j = e;
  }
  return out;
}
function pwDetailHtml(d) {   // 기안품의서 탭의 2. 세부사항 (읽기만 — 세부내역 탭에서 고침)
  const v = pwView(d);
  if (!v.rows.length) return `<div class="pw-empty">세부내역 탭에 쓰면 여기에 자동으로 들어갑니다. <button class="lnk" data-act="pwSub" data-v="detail">세부내역 쓰러 가기 →</button></div>`;
  const a = v.cols.findIndex(c => c.amt), first = v.cols.findIndex(c => c.sum != null);
  const cell = (c, x) => c.num && pwIsNum(x) ? `<td class="n">${fmt(toNum(x))}</td>` : `<td>${esc(x)}</td>`;
  const line = (lab, vals) => `<tr class="sum">${pwTotCells(lab, vals.map(x => x == null ? '' : x), v.cols.length, x => `<td class="n">${fmt(x)}</td>`, (cs, t) => `<td${cs > 1 ? ` colspan="${cs}"` : ''} class="c">${t}</td>`)}</tr>`;
  let foot = '';
  if (first >= 0) {
    foot = line(d.vat === 'ex' ? '계' : '합계', v.cols.map(c => c.sum));
    if (d.vat === 'ex') foot += line('부가세 (10%)', v.cols.map((c, i) => i === a ? pwVat(d) : null)) + line('합계', v.cols.map((c, i) => i === a ? pwTotal(d) : null));
  }
  return `<div class="pw-unit">${pwUnit(d)}</div><table class="pw-d"><thead><tr>${v.cols.map(c => `<th>${esc(c.name.replace('|', ' '))}</th>`).join('')}</tr></thead>
    <tbody>${v.rows.map(r => `<tr>${v.cols.map((c, i) => cell(c, r[i])).join('')}</tr>`).join('')}${foot}</tbody></table>`;
}
function pwCoverHtml(d) {
  const s = pmSite(), ap = pmApprovers();
  const att = d.att, rowsN = Math.ceil(att.length / 3);
  const attCell = n => { const x = att[n]; if (!x) return '<td></td><td></td>'; const base = PW_ATT.includes(x.name);
    const del = String(x.name || '').trim() ? `<button class="pw-x" data-act="pwAttDel" data-n="${n}" title="이 서류 삭제">✕</button>` : '';
    return `<td class="${base ? '' : 'in'}"><span class="pw-att">${base ? `<span>${esc(x.name)}</span>` : `<input data-pwan="${n}" data-fid="pwan${n}" value="${esc(x.name)}" placeholder="(서류 추가)">`}${del}</span></td><td class="c in"><select data-pwav="${n}">${['', 'O', 'X', '후첨'].map(m => `<option ${m === x.v ? 'selected' : ''}>${m}</option>`).join('')}</select></td>`; };
  const ta = (f, ph, minRows = 3) => `<textarea data-pw="${f}" data-fid="pw_${f}" rows="${Math.max(minRows, String(d[f] || '').split('\n').length + 1)}" placeholder="${esc(ph)}">${esc(d[f] || '')}</textarea>`;
  return `<div class="pw-page">
    <div class="pw-head"><img src="lib/yusung_logo.jpg" alt=""><div class="pw-title">기 안 품 의 서</div>
      ${ap.length ? `<table class="pw-ap"><tr><th rowspan="2" class="pw-gy">결<br>재</th>${ap.map(a => `<th>${esc(a.title)}</th>`).join('')}</tr><tr>${ap.map(a => `<td><span class="muted small">${esc(a.name)}</span></td>`).join('')}</tr></table>`
        : '<button class="lnk small" data-act="pwSub" data-v="info">결재라인 넣기 →</button>'}</div>
    <table class="pw-t"><colgroup><col style="width:14%"><col style="width:36%"><col style="width:14%"><col style="width:36%"></colgroup>
      <tr><th>기안번호</th><td class="auto"><b id="pwNo">${esc(pwDocNo(d))}</b> <label class="pw-nol in">번호 <input data-pw="no" data-fid="pw_no" value="${esc(d.no)}" class="c"></label></td><th>최초 기안번호</th><td class="in">${pwIn('firstNo', d.firstNo, '연속 품의일 때만')}</td></tr>
      <tr><th>프로젝트명</th><td class="auto">${esc(s.fullName || s.name || '') || '<button class="lnk" data-act="pwSub" data-v="info">기본정보에 입력 →</button>'}</td><th>실무책임자</th><td class="auto">${esc(s.manager || '')} <span class="pw-sg">${signData() ? '(서명 그림)' : '(서명)'}</span></td></tr>
      <tr><th>기안일자</th><td class="in"><input type="date" data-pw="date" value="${esc(d.date || '')}"></td><th>시행기간</th><td class="in">${pwIn('period', d.period, '예) 2026.12.01.~PJT 종료 시', 'data-rng="text" autocomplete="off"')}</td></tr>
      <tr><th>제목</th><td colspan="3" class="in">${pwIn('title', d.title, '예) 견본주택 생수 업체 섭외의 건')}</td></tr>
      <tr><th>업체명</th><td colspan="3" class="in">${pwIn('vendor', d.vendor, '확정 업체 (여러 곳이면 쉼표로)')}</td></tr>
      <tr><th>결제방법</th><td class="in">${pwSel('pay', d.pay, ['계좌이체', '법인카드', '전도금', '현금', '기타'])}</td><th>결제일</th><td class="in">${pwIn('payDate', d.payDate, '예) 매월 25일 · 비우면 자금집행일')}</td></tr>
      <tr><th>청구여부</th><td class="in">${pwSel('claim', d.claim, ['가능', '불가'])}</td><th>예산심의한도</th><td class="in">${pwIn('budget', d.budget, '예) 예산 심의 전')}</td></tr>
    </table>
    <div class="pw-sec"><h3>1. 내용</h3><div class="pw-body"><div class="in pw-lead"><input data-pw="lead" data-fid="pw_lead" id="pwLead" value="${esc(pwLead(d))}" placeholder="예) ○○ 현장 ○○에 관하여 아래와 같이 품의합니다."></div><div class="in">${ta('body', '가. 목적 :\n나. 업체명 :\n다. 이용 기간 :\n(줄을 바꿔 가며 입력)', 4)}</div></div></div>
    <div class="pw-sec"><h3>2. 세부사항</h3><div class="pw-in auto">${pwDetailHtml(d)}</div>
      <div class="pw-in in pw-noteln">${pwIn('note', d.note, '표 아래 메모 (예: ※ 업체 선정 사유 : 최저가) — 없으면 비워 두기')}</div></div>
    <div class="pw-sec"><h3>3. 첨부서류</h3><div class="pw-in"><table class="pw-a"><colgroup>${'<col style="width:24%"><col style="width:9.3%">'.repeat(3)}</colgroup>
      <tr>${'<th>구분</th><th>확인</th>'.repeat(3)}</tr>
      ${Array.from({ length: rowsN }, (_, r) => `<tr>${[0, 1, 2].map(k => attCell(r * 3 + k)).join('')}</tr>`).join('')}</table>
      ${pwLate(d) ? `<div class="in pw-noteln">※ 후첨 사유 : ${pwIn('lateWhy', d.lateWhy, '후첨 사유를 적어 주세요')}</div>` : ''}</div></div>
    <div class="pw-sec"><h3>4. 신규업체 등록사항<span class="pw-tip">기존 업체면 비워 두세요 (비우면 인쇄에서 빠짐)</span></h3><div class="pw-in"><table class="pw-a"><tr><th>업체명</th><th>사업자번호</th><th>대표자명</th></tr>
      <tr>${['name', 'no', 'ceo'].map(k => `<td class="in">${pwIn(`biz.${k}`, d.biz[k])}</td>`).join('')}</tr></table></div></div>
  </div>`;
}
function pwGridHtml(d) {
  const { rows, auto } = pwCalc(d), nc = pwNumCols(d, rows), s = pwSums(d), a = pwAmtCol(d), R = pwRect(d);   // R = 선택 범위 (14b)
  const inR = (r, c) => R && r >= R.r0 && r <= R.r1 && c >= R.c0 && c <= R.c1, rowSel = r => R && r >= R.r0 && r <= R.r1, colSel = c => R && c >= R.c0 && c <= R.c1;
  const colL = n => { let t = ''; n++; while (n) { const m = (n - 1) % 26; t = String.fromCharCode(65 + m) + t; n = Math.floor((n - 1) / 26); } return t; };
  const head = `<thead><tr><th class="pw-all" data-gall="1" title="표 전체 선택"></th>${d.cols.map((c, i) => `<th data-gcol="${i}" class="${colSel(i) ? 'sel' : ''}" title="누르면 이 열 선택 (끌면 여러 열)">${colL(i)}</th>`).join('')}</tr></thead>`;
  const hdr = `<tr class="hdr"><td class="rn ${rowSel(-1) ? 'sel' : ''}" data-grow="-1">1</td>${d.cols.map((c, i) => `<td data-tr="-1" data-tc="${i}" class="${inR(-1, i) ? 'pw-s' : ''}"><input data-gh="${i}" data-fid="gh${i}" value="${esc(c)}"></td>`).join('')}</tr>`;
  const body = d.rows.map((r, ri) => `<tr><td class="rn ${rowSel(ri) ? 'sel' : ''}" data-grow="${ri}" title="누르면 이 행 선택 (끌면 여러 행)">${ri + 2}</td>${d.cols.map((c, ci) => {
    const au = auto[ri][ci], v = au ? fmt(toNum(rows[ri][ci])) : (nc[ci] && pwIsNum(r[ci]) ? fmt(toNum(r[ci])) : r[ci] ?? '');
    return `<td data-tr="${ri}" data-tc="${ci}" class="${au ? 'auto' : ''}${inR(ri, ci) ? ' pw-s' : ''}"><input data-gr="${ri}" data-gc="${ci}" data-fid="g${ri}_${ci}" class="${nc[ci] ? 'n' : ''}" value="${esc(v)}" ${au ? 'readonly title="수량 × 단가 자동"' : ''}></td>`; }).join('')}</tr>`).join('');
  const first = s.findIndex(x => x != null);
  const foot = (lab, vals) => `<tr><td class="rn"></td>${d.cols.map((c, i) => i === Math.max(0, first - 1) && first > 0 ? `<td class="lab">${lab}</td>` : `<td class="n">${vals[i] == null ? '' : fmt(vals[i])}</td>`).join('')}</tr>`;
  let F = '';
  if (first >= 0) {
    const ai = a >= 0 ? a : first;
    F = foot('계', s);
    if (d.vat === 'ex') F += foot('부가세 (10%)', d.cols.map((c, i) => i === ai ? pwVat(d) : null));
    F += foot(d.vat === 'ex' ? '합계' : '지출 금액', d.cols.map((c, i) => i === ai ? pwTotal(d) : null));
  }
  return `<div class="gtool">
      <button class="btn sm" data-act="pwGrid" data-v="undo" title="되돌리기 (Ctrl+Z)">↶</button><button class="btn sm" data-act="pwGrid" data-v="redo" title="다시 실행 (Ctrl+Y)">↷</button>
      <span class="pw-gsep"></span>
      <button class="btn sm" data-act="pwGrid" data-v="addRow">행 추가</button><button class="btn sm" data-act="pwGrid" data-v="insRow" title="선택한 행 위에 빈 행 (선택한 행 수만큼)">위에 행 넣기</button><button class="btn sm" data-act="pwGrid" data-v="delRow">선택 행 삭제</button>
      <button class="btn sm" data-act="pwGrid" data-v="addCol">열 추가</button><button class="btn sm" data-act="pwGrid" data-v="insCol" title="선택한 열 왼쪽에 빈 열">왼쪽에 열 넣기</button><button class="btn sm" data-act="pwGrid" data-v="delCol">선택 열 삭제</button>
      <button class="btn sm" data-act="pwGrid" data-v="cmp" title="견적 업체마다 단가·금액 열 두 개 (두 줄 머리글: 업체명|단가)">+ 비교견적 업체</button>
      <label class="small" style="margin-left:10px">부가세 <select data-pw="vat"><option value="ex" ${d.vat === 'ex' ? 'selected' : ''}>별도 (10% 더함)</option><option value="in" ${d.vat === 'in' ? 'selected' : ''}>포함</option><option value="no" ${d.vat === 'no' ? 'selected' : ''}>면세·해당 없음</option></select></label>
      <span class="grow"></span><span id="pwSelInfo" class="small muted">${pwSelInfo(d)}</span><button class="lnk small" data-act="pwGrid" data-v="clear">표 비우기</button></div>
    <div class="pw-gwrap"><table class="pw-xg">${head}<tbody>${hdr}${body}</tbody><tfoot>${F}</tfoot></table></div>
    <p class="pw-help"><b>엑셀처럼</b>: 끌어서 여러 칸 선택 (Shift+클릭·Shift+방향키도) · <b>Delete</b> = 선택한 칸 지우기 · <b>Ctrl+C / X / V</b> = 복사 · 잘라내기 · 붙여넣기 · <b>Ctrl+Z / Y</b> = 되돌리기 · <b>오른쪽 클릭</b> = 행·열 넣기·삭제 메뉴 · 행 번호·열 글자(A B C)를 누르면 줄 전체 선택.<br>
      엑셀에서 복사한 칸을 붙여넣으면 그 자리부터 채워집니다 (모자란 행·열은 자동으로 늘어남) · 한 값을 여러 칸에 붙여넣으면 모두 그 값 · 1행은 열 이름 — 고쳐 써도 됩니다.<br>
      <b>수량·단가</b>를 넣으면 <b>금액</b>은 자동(연파랑) · 숫자만 있는 열은 합계 · 품의서 "2. 세부사항"에는 <b>값이 들어간 열·행만</b> 나옵니다.<br>
      비교견적: [+ 비교견적 업체]로 "업체명|단가 · 업체명|금액" 열을 넣고, 고른 업체는 열 이름을 "확정(업체명)|단가 · 확정(업체명)|금액"으로 · 업체 열(업체·대상)에 업체가 여러 곳이면 지출결의서는 업체별로 한 줄씩.</p>`;
}
function pwJHtml(d) {
  return `<div class="pw-jbar"><label><input type="checkbox" data-pw="jOn" ${d.jOff ? '' : 'checked'}> 인쇄·엑셀에 같이 넣기</label>
      <label><input type="checkbox" data-pw="jDetail" ${d.jDetail ? 'checked' : ''}> 적요를 세부내역 줄마다 쓰기 <span class="muted">(끄면 업체별로 한 줄 · 업체 열이 없으면 제목 한 줄)</span></label></div>
    <div class="pm-preview pw-jprev">${pwJDoc(d)}</div><p class="pw-help">지출결의서는 기안품의서·세부내역에서 자동으로 만들어집니다 (여기서 고치는 칸 없음).</p>`;
}
function pwListHtml() {
  const L = pwDocs().slice().sort((a, b) => toNum(b.no) - toNum(a.no));
  return `<div class="tbl-wrap" style="max-width:980px"><table class="t"><thead><tr><th>기안번호</th><th>기안일자</th><th>제목</th><th>업체명</th><th>금액(원)</th><th></th></tr></thead><tbody>
    ${L.map(d => `<tr class="${d.id === state.pwCur ? 'sel' : ''}"><td class="nowrap">${esc(pwDocNo(d))}</td><td class="nowrap">${esc(d.date || '')}</td><td><button class="lnk" data-act="pwOpen" data-id="${d.id}">${esc(d.title || '(제목 없음)')}</button></td><td>${esc(d.vendor || '')}</td><td class="num">${fmt0(pwTotal(d)) || '-'}</td>
      <td class="nowrap"><button class="btn sm" data-act="pwOpen" data-id="${d.id}">열기</button> <button class="btn sm ghost danger" data-act="pwDel" data-id="${d.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="6" class="center muted" style="padding:20px">아직 없습니다.</td></tr>'}
    </tbody></table></div>
    <p class="pw-help">줄을 누르면 그 품의를 엽니다. 목록은 <b>이 PC의 이 브라우저에만</b> 저장됩니다 — 다른 PC로 옮길 때는 [⋯ 더보기 → 백업 저장] 파일, 또는 저장한 엑셀을 [엑셀 품의서 열기]로.</p>`;
}
/* 기본정보 탭: 폴더를 열었으면 그 현장 설정 값, 아니면 여기서 적음 (이 PC 브라우저에 기억) */
function pmSiteForm() {
  if (FS.ready && site()) {
    const s = site();
    return `<div class="panel" style="max-width:760px"><h3 style="margin-top:0">현장 정보 <span class="muted small">— ${esc(s.name)}현장 설정 값을 씁니다</span></h3>
      <p>프로젝트명 <b>${esc(s.fullName || s.name)}</b> · 실무책임자 <b>${esc(s.manager || '-')}</b> · 기안번호 앞부분 <b>${esc(s.docPrefix || '-')}</b><br>결재 ${pmApprovers().map(a => esc(`${a.title} ${a.name}`.trim())).join(' → ') || '-'} · 서명 ${s.sign ? '등록됨' : '없음'}</p>
      <button class="btn sm" data-act="goto" data-tab="settings">현장 설정에서 고치기</button></div>`;
  }
  const s = pmSolo(), ap = Array.from({ length: 6 }, (_, i) => (s.approvers || [])[i] || { title: '', name: '' });
  const inp = (k, label, ph = '') => `<tr><th>${label}</th><td class="in"><input data-ch="pmSite" data-f="${k}" data-fid="ps_${k}" value="${esc(s[k] || '')}" placeholder="${esc(ph)}"></td></tr>`;
  return `<div class="pw-info"><table>
      ${inp('fullName', '프로젝트명', '예) ○○역 ○○○○ 신축공사')}${inp('name', '현장 약칭', '예) ○○')}${inp('manager', '실무책임자 (직급/이름)', '예) 과장/홍길동')}${inp('docPrefix', '기안번호 앞부분', '예) YS-○○현장')}${inp('start', '번호 시작값', '1')}
      ${ap.map((a, i) => `<tr><th>결재 ${i + 1} <span class="muted">(직함 · 이름)</span></th><td class="in pw-2"><input data-ch="pmAppr" data-i="${i}" data-f="title" data-fid="pa${i}t" value="${esc(a.title || '')}" placeholder="${['본부장', '총괄', '최종', '', '', ''][i]}"><input data-ch="pmAppr" data-i="${i}" data-f="name" data-fid="pa${i}n" value="${esc(a.name || '')}" placeholder="이름 (비워도 됨)"></td></tr>`).join('')}
      <tr><th>실무책임자 서명</th><td>${s.sign ? `<img src="${s.sign}" alt="서명" style="height:28px;vertical-align:middle"> <button class="btn sm" data-act="signSet">바꾸기</button> <button class="lnk" data-act="pmSignDel">지우기</button>` : '<button class="btn sm" data-act="signSet">서명 그림 올리기</button> <span class="muted small">흰 종이에 쓴 서명 사진 · 없으면 "(서명)"</span>'}</td></tr>
    </table></div>
    <p class="pw-help">현장마다 처음 한 번만 넣습니다. 기안번호 = 앞부분 + 기안월(YYMM) + "-" + 번호 (예: YS-○○현장2612-07). 빈 결재 칸은 빠집니다.</p>`;
}
function viewPumui() {
  const noSite = !(pmSite().fullName || pmSite().name);
  if (!state.pwSub) state.pwSub = noSite ? 'info' : 'cover';
  const d = pwCur(), sub = state.pwSub;
  const body = sub === 'info' ? pmSiteForm() : sub === 'detail' ? pwGridHtml(d) : sub === 'j' ? pwJHtml(d) : sub === 'list' ? pwListHtml() : pwCoverHtml(d);
  return `<div class="pw">${FS.ready ? '' : '<p style="margin:0 0 8px"><button class="btn sm ghost" data-act="pmSoloExit">← 처음 화면</button></p>'}
    ${pageHead('기안품의서 작성', '양식에 바로 쓰고, 표는 세부내역에 아무렇게나 — 인쇄·엑셀은 회사 양식 모양',
      BTN('pwNew', '+ 새 품의', '', 'primary') + BTN('pwAi', '✨ AI로 작성', 'title="메모·견적서 사진을 넣으면 제목·본문·세부내역을 채움"') + BTN('pwCopy', '복사해서 새 품의', 'title="지금 품의를 복사해 새 번호로 (다음 회차: (9차)→(10차))"')
      + BTN('pwPrint', '인쇄 · PDF') + BTN('pwXl', '엑셀로 저장')
      + MORE([MI('pwOpenXl', '엑셀 품의서 열기', '', '이 프로그램에서 저장한 품의서 엑셀을 다시 열어 고치기'), MI('pwBak', '백업 저장', '', '품의 목록 전체를 파일 하나로'), MI('pwRes', '백업 불러오기', '', '백업 파일의 품의를 목록에 더함')]))}
    ${noSite && sub !== 'info' ? '<div class="banner warn small">기본정보(프로젝트명·결재라인)를 먼저 넣으세요. <button class="btn sm" data-act="pwSub" data-v="info">기본정보 넣기</button></div>' : ''}
    ${(d.aiWarn || []).length && sub === 'cover' ? `<div class="banner warn small"><b>AI가 확인해 달라는 것</b> <button class="lnk" data-act="pwAiWarnOff">닫기</button><ul style="margin:4px 0 0;padding-left:18px">${d.aiWarn.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
    <div class="pw-tabs"><div class="subtabs" style="margin:0">${PW_SUBS.map(([k, l]) => `<button class="${k === sub ? 'active' : ''}" data-act="pwSub" data-v="${k}">${l}${k === 'list' ? ` (${pwDocs().length})` : ''}</button>`).join('')}</div>
      ${sub === 'cover' || sub === 'detail' ? '<span class="pw-legend"><i class="in"></i>입력 칸 <i class="auto"></i>자동 칸</span>' : ''}
      <span class="pw-curdoc muted small">${sub === 'info' || sub === 'list' ? '' : `지금 품의: <b>${esc(pwDocNo(d))}</b> ${esc(d.title || '(제목 없음)')}`}</span></div>
    ${body}</div>`;
}

/* ---------- 입력 (화면 전체에 한 번 붙임: view 는 01 에서 만듦) ---------- */
function pwSetField(d, f, v) { if (f.startsWith('biz.')) d.biz[f.slice(4)] = v; else d[f] = v; }
view.addEventListener('input', ev => {
  const t = ev.target; if (!t.closest || !t.closest('.pw')) return;
  const d = pwCur();
  if (t.dataset.pw && t.type !== 'checkbox' && t.tagName !== 'SELECT') {
    const f = t.dataset.pw;
    pwSetField(d, f, f === 'no' ? toNum(t.value) : t.value); pwSave();
    if (f === 'no' || f === 'date') { const n = $('#pwNo'); if (n) n.textContent = pwDocNo(d); }
    if (t.tagName === 'TEXTAREA') t.rows = Math.max(+t.rows, t.value.split('\n').length + 1);
    return;
  }
  if (t.dataset.pwan !== undefined) { d.att[+t.dataset.pwan].name = t.value; pwSave(); return; }
  if ((t.dataset.gh !== undefined || t.dataset.gr !== undefined) && !t._snap) { t._snap = true; pwSnap(d); }   // 14b 되돌리기: 칸마다 처음 고칠 때 한 번
  if (t.dataset.gh !== undefined) { d.cols[+t.dataset.gh] = t.value; pwSave(); return; }
  if (t.dataset.gr !== undefined) { d.rows[+t.dataset.gr][+t.dataset.gc] = pwIsNum(t.value) ? t.value.replace(/[,\s원₩]/g, '') : t.value; pwSave(); }
});
view.addEventListener('change', ev => {
  const t = ev.target; if (!t.closest || !t.closest('.pw') || t.dataset.ch) return;
  const d = pwCur();
  if (t.dataset.pw === 'jOn') d.jOff = !t.checked;
  else if (t.dataset.pw === 'jDetail') d.jDetail = t.checked;
  else if (t.dataset.pw && (t.tagName === 'SELECT' || t.type === 'date')) pwSetField(d, t.dataset.pw, t.value);
  else if (t.dataset.pwav !== undefined) d.att[+t.dataset.pwav].v = t.value;
  else if (t.dataset.pwan !== undefined) pwAttNorm(d);   // 서류 이름을 다 쓰면 빈 칸을 하나 더
  else if (t.dataset.gr === undefined && t.dataset.gh === undefined) return;   // 글칸은 input 에서 이미 반영 (다시 그리지 않음)
  pwSave(); render();   // 쉼표·합계·자동 금액 다시 (render 가 커서 칸을 되살림)
});
// 세부내역 표의 키보드·마우스·복사·붙여넣기·되돌리기는 14b_pwgrid.js

/* ---------- 버튼 (17 ACT 에 합침) ---------- */
function pwAsk(d) { const w = pwWarns(d); return !w.length || confirm(`확인하세요 (경영지원 기준):\n- ${w.join('\n- ')}\n\n그래도 계속할까요?`); }
const pmBump = t => String(t || '').replace(/\((\d+)차\)/, (m, n) => `(${+n + 1}차)`).replace(/\((\d+)월분\)/, (m, n) => `(${+n % 12 + 1}월분)`);
async function pwSaveXl(d) {
  const sheets = [['기안품의서', docPumui(pwConv(d))], ...(d.jOff ? [] : [['지출결의서', pwJDoc(d)]])];
  const json = JSON.stringify({ v: 2, doc: d }), aoa = [['유성 현장 관리 프로그램 품의서 데이터 — 이 시트를 지우면 프로그램에서 다시 열 수 없습니다']];
  for (let i = 0; i < json.length; i += 30000) aoa.push([json.slice(i, i + 30000)]);   // 엑셀 한 칸 32,767자 한도
  await saveXl(sheets, `${safeName(`${pwDocNo(d)} ${d.title || '기안품의서'}`)}.xlsx`, [{ name: PM_XL_SHEET, aoa }]);
}
function pwAdd(doc, msg) {   // 목록에 넣고 연다 (같은 id 가 있으면 새 id)
  if (pwDocs().some(x => x.id === doc.id)) doc.id = uid();
  pwDocs().push(doc); state.pwCur = doc.id; state.pwSub = 'cover'; pwSave(); render(); window.scrollTo(0, 0); if (msg) toast(msg);
}
const PW_ACT = {
  pwSub: el => { state.pwSub = el.dataset.v; render(); },
  pwNew: () => { const d = pwNewDoc(); pwAdd(d, `새 품의 ${pwDocNo(d)}`); },
  pwCopy: () => {
    const s = pwCur(), c = JSON.parse(JSON.stringify(s));
    Object.assign(c, { id: uid(), no: pwNextNo(), date: todayStr(), title: pmBump(s.title), firstNo: s.firstNo || pwDocNo(s), lateWhy: '' }); delete c.aiWarn;
    c.att.forEach(a => { if (a.v === '후첨') a.v = ''; });
    pwAdd(c, `복사했습니다. 새 번호 ${pwDocNo(c)} — 금액·기간을 이번 회차로 고치세요.`);
  },
  pwOpen: el => { state.pwCur = el.dataset.id; state.pwSub = 'cover'; render(); window.scrollTo(0, 0); },
  pwDel: el => {
    const L = pwDocs(), i = L.findIndex(x => x.id === el.dataset.id); if (i < 0) return;
    if (!confirm(`"${pwDocNo(L[i])} ${L[i].title || '(제목 없음)'}" 품의를 목록에서 삭제할까요?\n(저장해 둔 엑셀 파일은 그대로 남습니다)`)) return;
    L.splice(i, 1); if (state.pwCur === el.dataset.id) state.pwCur = ''; pwSave(); render(); toast('삭제했습니다.');
  },
  pwAttDel: el => {   // 첨부서류 한 칸 삭제 (기본 서류도)
    const d = pwCur(), n = +el.dataset.n, x = d.att[n]; if (!x) return;
    d.att.splice(n, 1); pwAttNorm(d); pwSave(); render(); toast(`첨부서류 "${x.name}"을 삭제했습니다.`);
  },
  pwGrid: el => {
    const d = pwCur(), k = el.dataset.v, R = pwRect(d), blank = () => d.cols.map(() => '');
    if (k === 'undo' || k === 'redo') { pwUndo(k === 'redo'); return; }
    if (['insRow', 'delRow', 'insCol', 'delCol'].includes(k) && !R) { toast('표에서 칸(또는 행 번호·열 글자)을 먼저 누르세요.'); return; }
    if (k !== 'clear') pwSnap(d);
    if (k === 'addRow') for (let i = 0; i < 5; i++) d.rows.push(blank());
    if (k === 'insRow') pwRowsIns(d, Math.max(0, R.r0), R.r1 - Math.max(0, R.r0) + 1);
    if (k === 'delRow') pwRowsDel(d, Math.max(0, R.r0), R.r1);
    if (k === 'addCol') { d.cols.push(`열${d.cols.length + 1}`); d.rows.forEach(r => r.push('')); }
    if (k === 'insCol') pwColsIns(d, R.c0, R.c1 - R.c0 + 1);
    if (k === 'delCol') pwColsDel(d, R.c0, R.c1);
    if (k === 'cmp') {   // 비고 열 앞에 "업체N|단가 · 업체N|금액"
      let n = 1; const gs = pmCmpVendors(d); while (gs.includes(`업체${n}`)) n++;
      let at = d.cols.findIndex(c => /^확정/.test(String(c)) && String(c).includes('|')); if (at < 0) at = d.cols.findIndex(c => /^비고/.test(pwNorm(c))); if (at < 0) at = d.cols.length;
      d.cols.splice(at, 0, `업체${n}|단가`, `업체${n}|금액`); d.rows.forEach(r => r.splice(at, 0, '', ''));
      toast(`"업체${n}" 열을 넣었습니다. 1행 열 이름의 "업체${n}"을 업체명으로 고치세요.`);
    }
    if (k === 'clear') { if (!confirm('세부내역 표를 처음 모양(빈 표)으로 되돌릴까요? (Ctrl+Z 로 되돌릴 수 있음)')) return; pwSnap(d); d.cols = PW_COLS.slice(); d.rows = pwBlankRows(10, PW_COLS.length); state.pwSel = null; }
    pwSave(); render();
  },
  pwPrint: async () => { const d = pwCur(); if (!pwAsk(d)) return; await printDocs([pwPrintHtml(d)]); },
  pwXl: async () => { const d = pwCur(); if (!pwAsk(d)) return; await pwSaveXl(d); },
  pwOpenXl: async () => {
    const [file] = await pickFile('.xlsx', false); if (!file) return;
    let j = null;
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }), ws = wb.Sheets[PM_XL_SHEET];
      if (!ws) { toast('이 프로그램에서 저장한 품의서 엑셀이 아닙니다 (숨은 시트 _품의데이터가 없음).'); return; }
      j = JSON.parse(XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }).slice(1).map(r => String(r[0] ?? '')).join(''));
    } catch (e) { toast('엑셀을 읽지 못했습니다: ' + e.message); return; }
    if (!j || !j.doc) { toast('품의서 내용을 찾지 못했습니다.'); return; }
    pwAdd(Object.assign(pwNewDoc(), j.doc), `${pwDocNo(j.doc)} 품의를 열었습니다.`);
  },
  pwBak: () => download(`품의작성기_백업_${todayStr().replace(/-/g, '').slice(2)}.json`, JSON.stringify({ docs: pwDocs() }, null, 1)),
  pwRes: async () => {
    const [f] = await pickFile('.json', false); if (!f) return;
    let j; try { j = JSON.parse(await f.text()); if (!Array.isArray(j.docs)) throw new Error('품의 목록이 없습니다'); } catch (e) { toast('백업 파일을 읽지 못했습니다: ' + e.message); return; }
    const have = new Set(pwDocs().map(d => d.id)), add = j.docs.filter(d => d && d.id && !have.has(d.id));
    if (!add.length) { toast('새로 더할 품의가 없습니다 (이미 목록에 있음).'); return; }
    pwDocs().push(...add.map(d => Object.assign(pwNewDoc(), d))); pwSave(); state.pwSub = 'list'; render(); toast(`품의 ${add.length}건을 목록에 더했습니다.`);
  },
  pwAi: () => {
    const d = pwCur(), has = String(d.title || d.body || '').trim() || pwView(d).rows.length;
    pwAiDialog(d, has);
  },
  pwAiWarnOff: () => { delete pwCur().aiWarn; pwSave(); render(); },
  pmSolo: () => { state.pmSolo = true; state.pwSub = ''; render(); window.scrollTo(0, 0); },   // 첫 화면 [📝 품의서 작성 (폴더 없이)]
  pmSoloExit: () => { state.pmSolo = false; render(); },
  pmSignDel: () => { if (!confirm('서명 그림을 지울까요?')) return; pmSoloSet({ sign: '' }); render(); },
};

/* ================= AI 품의서 초안 (03 aiAsk) =================
 * 메모 + 견적서·계약서(사진·PDF) → 제목·본문·세부내역 표·첨부서류 · 금액·날짜·업체는 메모/서류에 있는 것만 (지어내지 않음) · 서류 파일은 보관하지 않음 */
const PM_AI_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['title', 'vendor', 'period', 'payMethod', 'payDate', 'body', 'table', 'attachments', 'warnings'],
  properties: {
    title: { type: 'string', description: '품의 제목. "~의 건"으로 끝남' },
    vendor: { type: 'string', description: '업체명 (확정 업체 하나, 모르면 빈 문자열)' },
    period: { type: 'string', description: '시행기간 예) 2026.12.01.~PJT 종료 시, 모르면 빈 문자열' },
    payMethod: { type: 'string', enum: ['', '계좌이체', '법인카드', '전도금', '현금', '기타'] },
    payDate: { type: 'string', description: '결제일 예) 매월 25일, 모르면 빈 문자열' },
    body: { type: 'string', description: '본문. 첫 줄 "{현장명} 현장 {내용}에 관하여 아래와 같이 품의합니다." 다음 줄부터 "가. …". 줄마다 \\n 으로 구분' },
    table: {
      type: 'object', additionalProperties: false, required: ['cols', 'rows', 'vat', 'note'],
      properties: {
        cols: { type: 'array', items: { type: 'string' }, description: '열 이름. 서로 다른 업체 견적서가 2곳 이상이면 비교견적: "업체A|단가","업체A|금액",…,"확정(업체A)|단가","확정(업체A)|금액"' },
        rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
        vat: { type: 'string', enum: ['ex', 'in', 'no'], description: '금액이 부가세 별도면 ex, 포함이면 in, 면세·해당 없음이면 no (모르면 in)' },
        note: { type: 'string', description: '표 아래 메모 (※ 업체 선정 사유 등), 없으면 빈 문자열' },
      },
    },
    attachments: { type: 'array', items: { type: 'string' }, description: '넣은 파일 순서대로 각 파일의 서류 이름 예) 견적서(○○상사)' },
    warnings: { type: 'array', items: { type: 'string' }, description: '작성자가 확인하거나 보완할 것' },
  },
};
/* AI 작성 지침 (고정 · 요금 절약용): 회사 샘플 품의서에서 뽑은 문체·항목 순서·첨부서류. system 으로 보냄 (캐시됨) */
const PM_AI_GUIDE = `당신은 분양대행사 (주)유성 현장의 경리 담당자로, 회사 "기안품의서" 초안을 씁니다. 결과는 JSON 형식으로만.

[문체]
- 본문 첫 줄: "{현장명} 현장 {내용}에 관하여(관해/관련하여) 아래와 같이 품의합니다."
- 다음 줄부터 "가. 항목 : 값", "나. …", "다. …" (보통 2~5줄). 끝에 "※ …" 줄로 변동 가능성·참고 (예: "※ 현장 상황에 따라 일정 변동 가능성 있음.").
- 공문체, 짧게: ~함 / ~예정 / ~조건임 / ~가능성 있음. 꾸밈말·인사말 없음.
- 날짜는 2025.12.22.(월) 형식, 기간은 2025.10.27.~2026.04.26.(6개월) 또는 "~ PJT 종료 시". 금액은 1250000 처럼 숫자만.
- 제목은 "~의 건" (예: 현장 초기 세팅의 건, 미화 용품 및 소모품 구입의 건, 주유업체 선정 및 영업팀 유류비 지원의 건). 회차가 있으면 끝에 (2차).
- 업체가 여럿이면 업체명 칸에 쉼표로 (예: 동해유통, 리레코, 코파스).
- 결제방법은 계좌이체 또는 법인카드. 결제일은 "매월 25일"(월 결제), "자금집행일"(일시 지급), "매월 10일"(인건비), 또는 날짜.

[종류별 본문 항목 — 샘플 그대로의 순서]
- 업체 섭외·구입·렌탈: 가. 목적(구입 사유) / 나. 업체명 / 다. 이용(렌탈) 기간 / 라. 입고·설치일자. 업체 선정 사유 필수(최저가·위치·대응 용이 등) → 표 아래 메모. 첨부: 견적서, (신규 업체) 사업자등록증·통장사본, 비교견적서.
- 임차(숙소·사무실·홍보관): 가. 사용인원(용도) / 나. 소재지(호실, 총 n개 호실) / 다. 계약일자 / 라. 임차기간. ※ 줄: 계약 조건(중도퇴실·연장), 관리비 포함 여부 등. 표: 호실별 보증금·임차료 + 중개수수료. 첨부: 임대차계약서, 등기사항전부증명서, 건축물대장, 임대인 사업자등록증·통장사본, 중개수수료 세금계산서.
- 채용·영업팀 단가: 가. 채용인원(총 n명) : 이름 / 나. 근무지 / 다. 근무기간 : 0000.00.00.(예정)~당 PJT 종료 시. ※ 석식 : 야근 시에 한해 제공함. 첨부: 이력서(사람), 견적서(업체).
- 오픈기간 법인카드: 가. 사용기간 : 0000.00.00.~0000.00.00.(00/00 오픈) / 나. 간식(상담사, TM, 도우미, 탕비실 간식 포함) 및 필요비품 구입. 결제방법 법인카드, 결제일 "-". 첨부: 영수증.
- 시행 후에 올리는 품의면 본문 끝에 "※ 후품의사유 : …". 시행사 부담 비용이면 "당사 선집행 후 청구 예정" 문장.

[세부내역 표]
- 열은 이 중에서 내용에 맞는 것만: 구분 | 업체·대상 | 품명·내용 | 규격 | 기간 | 수량 | 단위 | 단가 | 금액 | 보증금·일시금 | 비고. 업체가 여러 곳이면 "업체·대상" 열에 줄마다 업체.
- 수량·단가가 있으면 금액은 수량×단가 (프로그램이 다시 계산). 계·부가세·합계 줄은 넣지 않음(프로그램이 붙임). 각 줄의 칸 수 = 열 수. 숫자 칸은 숫자만 (쉼표·원 없이).
- 견적서가 2곳 이상이면 비교견적: 구분 | 규격 | 수량 | 단위 | 업체A|단가 | 업체A|금액 | 업체B|단가 | 업체B|금액 | … | 확정(확정업체)|단가 | 확정(확정업체)|금액 | 비고. 확정 = 메모에서 정한 곳, 없으면 합계 최저가. 표 아래 메모 "※ 업체 선정 사유 : …", vendor = 확정 업체.
- vat: 견적 금액이 부가세 별도면 ex, 포함이면 in, 면세면 no.

[반드시]
- 서로 다른 업체의 견적서가 2개 이상이면 세부내역 표는 꼭 비교견적 모양. 견적서마다 품목이 조금 달라도 같은 품목끼리 한 줄에 맞추고 없는 칸은 "-".
- 비교견적의 앞쪽 업체 열에는 확정 업체를 포함한 모든 견적 업체가 들어가고, 맨 끝 "확정(업체)" 열에 확정 업체 값이 한 번 더 들어감.
- 업체명은 견적서 안에 적힌 상호(공급자·회사명·도장·사업자등록증 이름)로. 파일 이름(예: abc20261019.pdf, scan_001)은 업체명이 아님 — 상호를 못 찾으면 "업체A"·"업체B"로 쓰고 warnings 에 적음.
- 금액·수량·날짜·업체명·소재지·이름은 메모나 첨부 서류에 있는 것만. 없으면 ○○ 또는 빈칸 — 절대 지어내지 않음.
- 메모에 없는 칸은 "지금 내용"이 있으면 살리고, 없으면 "".
- attachments: 첨부한 파일 순서대로 각 서류 이름 (예: 견적서(○○상사), 임대차계약서). 파일이 없으면 [].
- warnings: 경영지원팀이 지적할 것만 짧게 — 비교견적 3곳 미만, 업체 선정 사유 없음, 시행기간·결제일 없음, 신규 업체 사업자등록증·통장사본, 흐려서 확실하지 않은 금액(어느 칸), 메모와 서류 금액이 다름, 시행 후 품의(후품의 사유). 없으면 [].`;
function pmAiPrompt(d, memo, files, has) {
  const s = pmSite(), v = pwView(d);
  const now = has ? Object.fromEntries(Object.entries({ 제목: d.title, 업체명: d.vendor, 시행기간: d.period, 결제방법: d.pay, 결제일: d.payDate, 본문: d.body, 표: v.rows.length ? { 열: v.cols.map(c => c.name), 줄: v.rows } : null }).filter(([, x]) => x && String(x).trim())) : null;
  return `현장명: ${s.fullName || s.name || '○○'}
${files.length ? `첨부 파일: ${files.map((f, i) => `${i + 1}. ${f.name}`).join(' / ')} (파일 이름은 업체명이 아님 — 업체명은 서류 안의 상호)\n` : ''}${files.length >= 2 ? `※ 서류가 ${files.length}개입니다. 서로 다른 업체의 견적서가 2개 이상이면 세부내역 표를 비교견적으로 쓰고, 표 아래 메모에 "※ 업체 선정 사유 : …".\n` : ''}
[메모]
${memo || '(메모 없음 — 첨부 서류만 보고 작성)'}
${now && Object.keys(now).length ? `\n[지금 내용]\n${JSON.stringify(now)}\n` : ''}`;
}
const pmAiModel = files => files.length ? aiCfg.model : 'claude-haiku-5-5';   // 서류 없이 메모만이면 Haiku (요금 약 1/5)
/* 비교견적 표: 확정 업체도 앞쪽 비교 업체 열에 있어야 함 — AI 가 확정 열에만 넣었으면 같은 값으로 앞에 넣음 */
function pmCmpFixPick(tb) {
  const gs = pmCmpVendors(tb), fixG = gs.find(g => /^확정/.test(g)); if (!fixG) return;
  const name = ((fixG.match(/^확정\s*\((.+)\)\s*$/) || [])[1] || '').trim(), key = s => String(s).replace(/\s|\(주\)|㈜|주식회사/g, '');
  if (!name || /^업체명$/.test(name) || gs.some(g => g !== fixG && key(g) === key(name))) return;
  const fj = tb.cols.map((c, j) => [String(c), j]).filter(([c]) => c.startsWith(fixG + '|')).map(([, j]) => j);
  const at = tb.cols.findIndex(c => String(c).includes('|'));
  tb.cols.splice(at, 0, ...fj.map(j => `${name}|${String(tb.cols[j]).split('|')[1]}`));
  tb.rows.forEach(r => { const vals = fj.map(j => r[j] ?? ''); r.splice(at, 0, ...vals); });
}
function pwAiApply(d, out, files) {
  const str = v => String(v ?? '').trim();
  ['title', 'vendor', 'period', 'payDate'].forEach(k => { if (str(out[k])) d[k] = str(out[k]); });
  if (str(out.payMethod)) d.pay = out.payMethod;
  if (str(out.body)) {   // 첫 줄 "…아래와 같이 품의합니다." → 내용 첫 줄 칸(d.lead), 나머지 → 본문
    const ls = String(out.body).replace(/\r/g, '').split('\n'), first = (ls[0] || '').trim();
    if (/품의합니다\.?$/.test(first)) { d.lead = first; ls.shift(); }
    d.body = ls.join('\n').trim();
  }
  const t = out.table || {}, cols = (t.cols || []).map(str);
  if (cols.length) {
    const tb = { cols, rows: (t.rows || []).map(r => cols.map((c, j) => str((r || [])[j]).replace(/^₩/, ''))).filter(r => r.some(Boolean)).filter(r => !/^(계|소계|합계|합\s*계|총계|부가세)$/.test(r[0])) };
    pmCmpFixPick(tb);
    tb.rows = tb.rows.map(r => r.map(v => pwIsNum(v) ? v.replace(/[,\s원]/g, '') : v));
    while (tb.rows.length < 10) tb.rows.push(tb.cols.map(() => ''));
    d.cols = tb.cols; d.rows = tb.rows;
    if (['ex', 'in', 'no'].includes(t.vat)) d.vat = t.vat;
    if (str(t.note)) d.note = str(t.note);
  }
  files.forEach((f, i) => {   // 넣은 서류 → 첨부서류 칸 (기본 서류 이름과 맞으면 그 칸에 O, 아니면 빈 칸에 이름)
    const name = str((out.attachments || [])[i]) || f.name.replace(/\.[^.]+$/, ''), base = name.replace(/\(.*\)$/, '').trim();
    let a = d.att.find(x => x.name && x.name.split('/').some(p => p && (base.startsWith(p) || p.startsWith(base))));
    if (!a) { a = d.att.find(x => !x.name); if (a) a.name = name; else d.att.push(a = { name, v: '' }); }
    a.v = 'O';
  });
  while (d.att.length % 3 || !d.att.some(x => !x.name)) d.att.push({ name: '', v: '' });
}
function pwAiDialog(d, has) {
  if (!aiCfg.key) { toast('프로그램 설정의 "Claude API 키"를 먼저 넣으세요 (영수증 AI 인식과 같은 키).'); return; }
  let files = [];
  const root = modal('✨ AI 품의서 초안', `<div class="banner warn small" style="margin-bottom:10px">⚠ <b>AI는 초안 작성을 돕는 보조 기능입니다. 결재 올리기 전에 내용을 반드시 직접 확인하고 고쳐 주세요.</b><br>금액·날짜·업체명이 틀릴 수 있으니 견적서 등 원본 서류와 꼭 대조해 주세요.</div>
      ${has ? '<p class="small" style="margin:0 0 8px"><b>지금 품의</b>의 제목·본문·세부내역이 초안으로 바뀝니다. 새 품의로 쓰려면 먼저 [+ 새 품의]를 누르세요.</p>' : ''}
      <label class="small muted" for="pmAiMemo">무엇을, 왜, 얼마에, 언제부터 — 생각나는 대로 적으세요</label>
      <textarea id="pmAiMemo" rows="6" style="width:100%;box-sizing:border-box;font:inherit;font-size:14px;line-height:1.5;padding:8px 10px;border:1px solid var(--line);border-radius:6px;margin-top:4px" placeholder="예) 숙소 2호실 추가 임차. 보증금 500만, 월세 60만, 부동산 수수료 30만. 12월 1일부터 PJT 종료까지&#10;예) 사무용 의자 10개 구입. 견적 3곳 받음, 제일 싼 곳으로">${esc(d.aiMemo || '')}</textarea>
      <div class="row small" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn sm" id="pmAiAdd">📎 견적서·계약서 넣기 (사진·PDF)</button><span id="pmAiFiles" class="muted">넣은 서류 없음</span></div>
      <p class="small muted" style="margin:10px 0 0">넣은 서류는 읽기만 하고 첨부서류 칸에 이름을 적습니다 (파일은 보관하지 않음). 사진은 Ctrl+V 로 붙여넣어도 됩니다. 주민번호·계좌번호는 적지 마세요.<br>요금: 메모만 = 저렴한 모델, 서류를 넣으면 정확한 모델로 서류 한 장(PDF는 앞 3쪽까지)마다 영수증 인식 정도가 더 듭니다.</p>`, [
    { label: '취소' },
    { label: '초안 만들기', cls: 'primary', onClick: async r => {
      const memo = r.querySelector('#pmAiMemo').value.trim();
      if (!memo && !files.length) { toast('메모를 적거나 서류를 넣으세요.'); return true; }
      const go = [...r.querySelectorAll('.actions button')].pop(); go.disabled = true; go.textContent = '만드는 중… (10~40초)';
      try {
        const parts = []; for (const f of files) parts.push(...await aiFileParts(f));
        const out = await aiAsk([...parts, { type: 'text', text: pmAiPrompt(d, memo, files, has) }], PM_AI_SCHEMA, { maxTokens: 3000, effort: 'low', model: pmAiModel(files), system: PM_AI_GUIDE });
        d.aiMemo = memo; pwAiApply(d, out, files);
        const ws = (out.warnings || []).map(w => String(w).trim()).filter(Boolean);
        const quotes = (out.attachments || []).filter(a => /견적/.test(a) && !/비교견적/.test(a)).length;
        if (quotes >= 2 && !pmCmpVendors(d).length) ws.unshift(`견적서가 ${quotes}개인데 세부내역 표가 비교견적 모양(업체별 단가·금액 + 확정 업체)이 아닙니다 — 표를 고치거나 메모에 "비교견적으로" 적고 다시 [✨ AI로 작성]`);
        const fbase = files.map(f => f.name.replace(/\.[^.]+$/, '').replace(/\s/g, '').toLowerCase()), fileLike = n => { const k = String(n || '').replace(/^확정\s*\(?|\)$/g, '').replace(/\s/g, ''); return k && (fbase.includes(k.toLowerCase()) || /^[A-Za-z_\-]*\d{6,}/.test(k) || /^(scan|img|image|kakaotalk|photo|document)[_\-\d]/i.test(k)); };
        const bad = [...new Set([...pmCmpVendors(d), d.vendor].filter(fileLike))];
        if (bad.length) ws.unshift(`업체명이 파일 이름처럼 보입니다 (${bad.join(', ')}) — 견적서의 상호로 고치세요`);
        d.aiWarn = ws; pwSave(); state.pwSub = 'cover'; closeModal(); render();
        toast('AI 초안을 넣었습니다. 결재 올리기 전에 내용을 직접 확인해 주세요.');
      } catch (e) { toast('AI 초안을 만들지 못했습니다: ' + e.message); go.disabled = false; go.textContent = '초안 만들기'; }
      return true;
    } }], 'm');
  const q = s => root.querySelector(s), showFiles = () => { q('#pmAiFiles').innerHTML = files.length ? files.map((f, i) => `<span class="badge" style="margin-right:4px">${esc(f.name)} <button class="lnk" data-rm="${i}">빼기</button></span>`).join('') : '넣은 서류 없음'; root.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { files.splice(+b.dataset.rm, 1); showFiles(); }); };
  q('#pmAiMemo').focus();
  q('#pmAiAdd').onclick = async () => { const fs = await pickFile('image/*,.pdf', true); files.push(...fs); showFiles(); };
  root.addEventListener('paste', ev => { const fs = [...(ev.clipboardData || {}).items || []].filter(x => x.kind === 'file').map(x => x.getAsFile()).filter(Boolean); if (fs.length) { ev.preventDefault(); ev.stopPropagation(); files.push(...fs); showFiles(); } });
}
