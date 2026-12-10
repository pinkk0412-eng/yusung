/* 유성 현장 관리 프로그램 — 버튼 동작(ACT)·현장 합치기
 * (원래 app.js 의 화면 부분. 모든 js/*.js 는 같은 전역 공간을 공유하며 html 에 적힌 순서대로 읽힘) */
'use strict';

/* [+ 지출]·엔터로 만들고 아무것도 안 적은 줄(금액·거래처·사용내역·세목·영수증 없음) 빼기 — 새 줄 만들 때·탭 옮길 때 (18 #tabs) */
function dropBlankTx() {
  const blank = t => t.siteId === db.cur && !t.amount && !String(t.merchant || '').trim() && !String(t.memo || '').trim() && !t.cat && !(t.receipts || []).length && !(t.photos || []).length && (t.memo !== '전도금 입금');
  const n = db.tx.length; db.tx = db.tx.filter(t => !blank(t));
  if (db.tx.length !== n) save();
}

/* ================= 이벤트: 클릭 ================= */
const ACT = {
  cardIssue: el => { state.cardIssue = el.dataset.v || ''; render(); },
  cardCal: el => { state.cardCal = !!el.dataset.v; render(); },   // 법인카드 탭: [3일~익월2일(정산)] ↔ [1일~말일] 보기
  setSub: el => { state.setSub = el.dataset.v; render(); window.scrollTo(0, 0); },
  rowMenu: el => { const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left, clientY: r.bottom })); },   // 줄 끝 [⋯] (04 ROW_MORE) → 18 오른쪽 클릭 메뉴
  hintToggle: () => { const on = document.body.classList.contains('nohint'); document.body.classList.toggle('nohint', !on); try { localStorage.setItem('ys-hint', on ? '1' : ''); } catch (e) { } render(); },   // 제목 옆 [사용법]: 안내 글 펴기·접기
  goto: (el, ev) => { if (ev && el.tagName === 'A') ev.preventDefault(); if (el.dataset.sub) state.setSub = el.dataset.sub; if (el.dataset.msub) state.mealSub = el.dataset.msub; if (el.dataset.csub) state.caterSub = el.dataset.csub; if (el.dataset.issue !== undefined) state.cardIssue = el.dataset.issue; else if (el.dataset.tab === 'card') state.cardIssue = ''; state.tab = el.dataset.tab; if (el.dataset.ym) state.ym = el.dataset.ym; render(); },
  importCard: () => importCardFiles(),
  addTx: el => {
    const src = el.dataset.src, ym = state.ym;
    dropBlankTx();   // 앞서 만들고 비워 둔 줄은 정리 (빈 줄이 쌓이지 않게)
    const lastDate = (txOf(ym, src).map(t => t.date).sort().pop()) || (todayStr().startsWith(ym) ? todayStr() : `${ym}-01`);
    const t = { id: uid(), siteId: db.cur, src, kind: el.dataset.kind || 'out', date: lastDate, time: '', card: src === 'card' ? (state.cardFilter || (siteCards()[0] || {}).last4 || '') : '', merchant: '', amount: 0, cat: '', memo: el.dataset.kind === 'in' ? '전도금 입금' : '' };
    db.tx.push(t); save(); render();
    const inp = view.querySelector(`[data-fid="${t.kind === 'in' ? 'a' : 'm'}${t.id}"]`) || view.querySelector(`[data-fid="m${t.id}"]`); if (inp) inp.focus();   // 전도금 입금은 금액 칸부터
    return t;   // 빠른 입력(chip)이 새 줄을 만들 때 씀
  },
  qbSet: () => {   // 빠른 입력 버튼 고치기 — 이 PC 브라우저에만 저장 (04 qbOpt)
    const o = qbOpt() || { tpls: ['중식/', '석식/', '간식/'], names: true };
    modal('빠른 입력 버튼 (나만 쓰는 설정)', `<p class="small">한 줄에 버튼 하나씩 적으세요. 끝에 <b>/</b> 를 붙이면 말머리가 됩니다 (예: <b>중식/</b> → "중식/홍길동,김철수").<br>이 PC에서만 바뀌고, 다른 사람 화면에는 영향이 없습니다.</p>
      <textarea id="qbT" rows="8" style="width:100%;font:inherit;padding:8px;border:1px solid var(--line);border-radius:6px">${esc(o.tpls.join('\n'))}</textarea>
      <label class="small" style="display:block;margin-top:8px"><input type="checkbox" id="qbN" ${o.names !== false ? 'checked' : ''}> 직원 이름 버튼도 보이기 (설정 → 직원에서 "빠른입력" 체크한 사람)</label>`, [
      { label: '기본값으로', onClick: () => { qbSave(null); render(); toast('빠른 입력 버튼을 기본값으로 되돌렸습니다.'); } },
      { label: '취소' },
      { label: '저장', cls: 'primary', onClick: root => {
        const tpls = [...new Set($('#qbT', root).value.split('\n').map(x => x.trim()).filter(Boolean))];
        qbSave({ tpls, names: $('#qbN', root).checked }); render(); toast('빠른 입력 버튼을 저장했습니다 (이 PC).');
      } }], 's');
  },
  delTx: async el => { const t = db.tx.find(x => x.id === el.dataset.id); if (!t) return; const n = (t.receipts || []).length; if (!el.noAsk && !confirm(`삭제할까요?\n${t.date} ${t.merchant} ${fmt(t.amount)}원${n ? `\n(영수증 파일 ${n}개도 함께 삭제됩니다)` : ''}`)) return; for (const r of t.receipts || []) await removeFile(r); db.tx = db.tx.filter(x => x.id !== t.id); save(); render(); },
  delSelTx: async () => {   // 법인카드·전도금: 체크한 내역 한 번에 삭제
    const ids = new Set(state.cardSel || []), list = db.tx.filter(x => ids.has(x.id)); if (!list.length) return;
    const n = sum(list, t => (t.receipts || []).length);
    if (!confirm(`선택한 ${list.length}건을 삭제할까요?\n합계 ${fmt(sum(list, t => t.amount))}원${n ? `\n(영수증 파일 ${n}개도 함께 삭제됩니다)` : ''}`)) return;
    for (const t of list) for (const r of t.receipts || []) await removeFile(r);
    db.tx = db.tx.filter(x => !ids.has(x.id)); state.cardSel = new Set(); save(); render(); toast(`${list.length}건을 삭제했습니다.`);
  },
  autoCat: () => {
    let n = 0; const rules = parseMemoRules(db.settings.memoRules);
    txOf(state.ym, 'card').forEach(t => {
      if (applyMemoRule(t, rules)) n++;
      if (!t.cat) { const c = guessCat(t, db.merchantMap); if (c) { t.cat = c; n++; } }
      if (t.cat === '식대' && !t.memo && t.time) t.memo = Number(t.time.slice(0, 2)) < 15 ? '중식/' : '석식/';
    });
    save(); render(); toast(n ? `${n}건 자동 분류했습니다. 확인해 주세요.` : '자동으로 분류할 수 있는 내역이 없습니다.');
  },
  chip: el => {   // 사용내역 칸에 커서가 있으면 그 줄에, 없으면 새 지출(법인카드·전도금 탭)을 만들어 넣음 (칩 mousedown 은 18 에서 커서를 안 뺏게 막음)
    const ae = document.activeElement;
    let inp = ae && ae.dataset && ae.dataset.memo ? ae : null;
    if (!inp) {
      const src = state.tab === 'cash' ? 'cash' : state.tab === 'card' ? 'card' : '';
      if (!src) { toast('먼저 사용내역 칸을 클릭하세요.'); return; }
      const t = ACT.addTx({ dataset: { src, kind: 'out' } });
      inp = view.querySelector(`[data-fid="o${t.id}"]`); if (!inp) return;
    }
    const v = el.dataset.v; let cur = inp.value;
    if (v.endsWith('/')) {   // 말머리 칩 → 세목도 자동: 중식/·석식/ = 식대, 간식/ = 간식대 (00 CAT_ALIAS · 세목 이름 그대로도 됨). 비었거나 같은 묶음(복리후생비)일 때만 바꿈
      const p = v.slice(0, -1).trim(), cat = SUBS.includes(p) ? p : CAT_ALIAS[p], t = cat && db.tx.find(x => x.id === inp.dataset.id);
      if (t && t.kind !== 'in' && t.cat !== cat && (!t.cat || GROUP_OF[t.cat] === GROUP_OF[cat])) t.cat = cat;
    }
    if (v.endsWith('/')) cur = v + cur.replace(/^[^/]{1,6}\//, '');
    else cur = cur + (cur && !cur.endsWith('/') && !cur.endsWith(',') ? ',' : '') + v;
    inp.value = cur; inp.focus();
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  },
  exportCard: () => exportCard(),
  printCard: () => modal('집계표 인쇄', `<p class="small">카드마다 <b>월별 사용집계표</b>(A4 세로) 한 장씩 인쇄합니다.</p>
      <label class="small"><input type="checkbox" id="pcDet" checked> 카드별 <b>사용내역 명세</b>(A4 가로)도 함께 인쇄 (집계표 바로 뒤)</label>`, [{ label: '취소' }, { label: '인쇄', cls: 'primary', onClick: root => { printCardDocs($('#pcDet', root).checked); } }], 's'),
  addStaff: () => {
    const names = $('#newStaff').value.split(/[,，\s]+/).map(x => x.trim()).filter(Boolean); const team = $('#newStaffTeam').value.trim();
    const existing = new Set(siteStaff(true).map(s => s.name));
    names.filter(n => !existing.has(n)).forEach(n => db.staff.push({ id: uid(), siteId: db.cur, name: n, team, title: '', active: true, kind: '현장' }));
    save(); render();
  },
  delStaff: el => { if (!confirm('직원을 삭제할까요? (출근부 기록도 보이지 않게 됩니다. 퇴사자는 "사용" 체크 해제를 권장)')) return; db.staff = db.staff.filter(s => s.id !== el.dataset.id); save(); render(); },
  addCard: () => { db.cards.push({ id: uid(), siteId: db.cur, last4: '', issuer: '', holder: '' }); save(); render(); },
  delCard: el => { if (!confirm('카드를 목록에서 삭제할까요? (사용 내역은 남습니다)')) return; db.cards = db.cards.filter(c => c.id !== el.dataset.id); save(); render(); },
  apprAdd: () => { site().approvers.push({ title: '', name: '' }); save(); render(); },
  apprDel: () => { site().approvers.pop(); save(); render(); },
  siteAdd: () => folderDialog('새 현장 추가', '회사에서 만들어 둔 <b>현장 폴더</b>를 고르세요. 자료는 그 폴더 안(A. 기안품의 · B. 자금관련 …)에 저장됩니다.', '',
    (f, nm) => { const s = newSite(nm); s.folder = f; db.sites.push(s); db.cur = s.id; save(); render(); toast(`'${nm}' 현장을 추가했습니다 → 📁 ${f}`); }, true),
  siteCopy: () => {
    const src = site();
    folderDialog('현재 현장 설정 복사해서 새 현장', `<b>${esc(src.name)}</b>의 결재라인·거래처 목록을 복사합니다. 새 현장의 회사 폴더를 고르세요.`, '', (f, nm) => {
      const s = { ...JSON.parse(JSON.stringify(src)), id: uid(), name: nm, fullName: '', folder: f };
      delete s.sec; delete s.secretBlob;   // 관리자 비밀번호·암호문은 현장별 → 복사하지 않음 (새 현장은 잠금 없음)
      db.sites.push(s);
      db.vendors.filter(v => v.siteId === src.id && v.active !== false).forEach(v => db.vendors.push({ ...v, id: uid(), siteId: s.id }));
      db.cur = s.id; save(); render(); toast('결재라인·거래처 목록을 복사했습니다.');
    });
  },
  siteRelink: () => {
    const s = site();
    folderDialog(`'${s.name}' 현장 폴더 ${s.folder ? '바꾸기' : '연결'}`, s.folder ? `지금 폴더: 📁 <b>${esc(s.folder)}</b><br>새 폴더를 고르면 지금 폴더의 자료·영수증을 그 폴더로 복사하고 연결을 옮깁니다.` : '이 현장의 자료를 저장할 회사 현장 폴더를 고르세요.', s.name, (f, nm) => linkSite(s, f, nm));
  },
  dedupe: () => dedupeDialog(),
  storage: () => storageDialog(),
  siteMerge: async () => {
    const fromId = $('#mergeFrom').value, from = db.sites.find(x => x.id === fromId), to = site(); if (!from) return;
    if (!confirm(`'${from.name}' 현장의 모든 자료(내역 ${db.tx.filter(t => t.siteId === fromId).length}건, 영수증 포함)를 '${to.name}' 현장으로 옮깁니다.\n옮긴 뒤 '${from.name}' 현장은 없어집니다 (폴더와 영수증 원본은 남음). 계속할까요?`)) return;
    toast('합치는 중…');
    const r = await mergeSiteInto(fromId, to.id);
    toast(`'${from.name}' 현장을 '${to.name}' 현장으로 합쳤습니다${r.copied ? ` · 영수증 ${r.copied}개 이동` : ''}${r.failed ? ` · 파일 ${r.failed}개 실패(옛 폴더 '${r.folder}'를 남겨 둠)` : ''}`);
  },
  siteDel: () => {
    if (db.sites.length < 2) { toast('현장이 하나뿐이라 삭제할 수 없습니다.'); return; }
    const s = site(); if (prompt(`'${s.name}' 현장의 모든 자료가 삭제됩니다. 확인을 위해 현장 약칭을 입력하세요.`) !== s.name) return;
    removeSiteData(s.id); db.sites = db.sites.filter(x => x.id !== s.id); db.cur = db.sites[0].id;
    if (s.folder && confirm(`'${s.folder}' 폴더의 프로그램 자료 파일(현장설정·월별 데이터)도 삭제할까요?\n회사 폴더와 영수증·서류 파일은 그대로 둡니다.\n[취소]를 누르면 자료 파일도 남겨둡니다(다시 불러오면 현장이 되살아납니다).`)) unlinkFolder(s.folder);
    save(); render();
  },
  backup: () => download(`유성 현장 관리_전체백업_${todayStr()}.json`, JSON.stringify(db)),
  exportSite: () => download(`유성 현장 관리_${site().name}현장_${todayStr()}.json`, JSON.stringify(siteSubset(db.cur))),
  importSite: async () => {
    const [f] = await pickFile('.json'); if (!f) return;
    try { const data = JSON.parse(await f.text()); mergeSites.skipped = 0; const n = mergeSites(data);
      if (mergeSites.skipped) { const sk = mergeSites.skipped; const emptyNew = data.sites.filter(s => !db.tx.some(t => t.siteId === s.id)); emptyNew.forEach(s => { removeSiteData(s.id); db.sites = db.sites.filter(x => x.id !== s.id); }); if (!db.sites.find(x => x.id === db.cur)) db.cur = db.sites[0].id; save(); render(); toast(`이미 들어와 있는 내역 ${sk}건은 건너뛰었습니다${emptyNew.length ? ' (새로 넣을 자료가 없어 현장을 만들지 않음)' : ''}.`); return; } if (data.sites && data.sites[0]) db.cur = data.sites[0].id; save(); render(); toast(`${n}개 현장 자료를 합쳤습니다. (상단 "현장"에서 전환)`); }
    catch (e) { toast('파일을 읽을 수 없습니다: ' + e.message); }
  },
  restore: async () => {
    const [f] = await pickFile('.json'); if (!f) return;
    try { const data = JSON.parse(await f.text()); if (!data.sites) throw new Error('이 프로그램의 백업 파일이 아닙니다'); if (!confirm('데이터 폴더의 자료를 이 백업 내용으로 바꿉니다. 계속할까요?')) return; db = data; normalizeDb(); save(); render(); toast('복원했습니다.'); }
    catch (e) { toast('파일을 읽을 수 없습니다: ' + e.message); }
  },
  fsPick: () => pickRoot(),
  rcPick: () => rcPick(),
  rcReopen: () => rcReopen(),
  rcOff: () => rcOff(),
  rcMove: () => { if (confirm('드롭박스에 있는 영수증·증빙·입고사진을 영수증 폴더로 옮깁니다 (큰 사진은 줄여서). 옮긴 파일은 드롭박스에서 지워집니다. 계속할까요?')) rcMove(); },
  fsReopen: () => reopenRoot(),
  fsReload: async () => { if (FS.dirty && !confirm('저장되지 않은 변경이 있을 수 있습니다. 폴더에서 다시 불러올까요?')) return; await openRoot(FS.root); toast('폴더에서 다시 불러왔습니다.'); },
  fsForce: async () => { if (!confirm('다른 PC에서 고친 내용을 지우고 이 화면의 내용으로 덮어씁니다. 계속할까요?')) return; FS.conflict.forEach(p => { FS.mtime.delete(p); FS.written.delete(p); }); FS.conflict = []; await flush(); render(); },
  ocrRc: el => ocrReceipts(el.dataset.src),
  aiSave: () => { aiCfg.key = ($('#aiKey').value || '').trim(); aiCfg.model = $('#aiModel').value; render(); toast(aiCfg.key ? 'AI 인식 설정을 저장했습니다.' : 'API 키를 삭제했습니다. 오프라인 인식을 사용합니다.'); },
  aiClear: () => { aiCfg.key = ''; render(); toast('API 키를 삭제했습니다.'); },
  aiTest: async () => { const k = ($('#aiKey').value || '').trim(); if (k) { aiCfg.key = k; aiCfg.model = $('#aiModel').value; } const r = await aiTest(); toast(r === 'ok' ? '연결 성공 — AI 인식을 사용할 수 있습니다.' : r); render(); },
  rcAdd: async el => { const t = db.tx.find(x => x.id === el.dataset.id); const files = await pickFile('image/*,.pdf', true); if (t && files.length) addReceipts(t, files); },
  rcView: el => { const t = db.tx.find(x => x.id === el.dataset.id); if (t) viewReceipts(t); },
  rcPrint: el => printReceipts(el.dataset.src),
  // 경영지원 점검: 사용내역 · 식대 초과 · 캐터링 중복 · 입고사진 · 20만원 이상
  txWarnOk: el => { const t = txById(el.dataset.id); if (t) { t.warnOk = true; save(); render(); } },
  u200Edit: el => { const t = txById(el.dataset.id); if (t) u200Dialog(t); },
  u200One: el => { const t = txById(el.dataset.id); if (!t) return; if (!u200Done(t) && !confirm(`사용목적·참석자가 비어 있습니다.\n${t.date.slice(5)} ${t.merchant} ${fmt(t.amount)}원\n\n그대로 인쇄할까요?`)) return; printU200([t]); },   // 법인카드 탭 아래 20만원↑ 목록: 한 건만 인쇄
  signSet: () => signSet(),
  signClear: () => { if (!confirm(`${site().name}현장 서명을 삭제할까요?`)) return; delete site().sign; save(); render(); },
  attAdd: async el => { const files = await pickFile('', true); if (files.length) addAttach(state.ym, el.dataset.kind, files); },
  attView: el => {
    const ym = state.ym, list = attachOf(ym).filter(a => a.kind === el.dataset.kind);
    showFiles(`${ymLabel(ym)} 증빙 파일`, list.map(a => a.rel), async rel => { await removeFile(rel); db.attach[db.cur][ym] = attachOf(ym).filter(a => a.rel !== rel); save(); render(); },
      async () => { const files = await pickFile('', true); if (files.length) addAttach(ym, el.dataset.kind, files); });
  },
};
Object.assign(ACT, PW_ACT);   // 14 품의서 작성기 버튼Object.assign(ACT, MB_ACT);   // 10c 휴대폰 영수증 앱

function siteSubset(sid) {
  const pick = o => (o[sid] ? { [sid]: o[sid] } : {});
  return {
    version: 1, kind: 'site', settings: db.settings, sites: db.sites.filter(s => s.id === sid), cur: sid,
    cards: db.cards.filter(x => x.siteId === sid), staff: db.staff.filter(x => x.siteId === sid), tx: db.tx.filter(x => x.siteId === sid), vendors: db.vendors.filter(x => x.siteId === sid),
    monthly: pick(db.monthly), attendance: pick(db.attendance), catering: pick(db.catering), cashClaim: pick(db.cashClaim), done: pick(db.done), docs: pick(db.docs), payroll: pick(db.payroll), pl: pick(db.pl), attach: pick(db.attach), pumui: pick(db.pumui || {}), fuel: pick(db.fuel || {}), billing: pick(db.billing || {}), merchantMap: db.merchantMap,
  };
}
/* 다른 현장(from)의 자료를 이 현장(to)으로 합치기 — 내역·카드·직원·거래처·월별 자료·영수증 파일까지 옮기고 from 현장은 없앰 */
async function mergeSiteInto(fromId, toId) {
  const from = db.sites.find(x => x.id === fromId), to = db.sites.find(x => x.id === toId);
  if (!from || !to || from === to) return;
  if (!isAdmin(fromId) || !isAdmin(toId)) { toast(`잠긴 현장(${[from, to].filter(x => !isAdmin(x.id)).map(x => x.name).join(', ')})이 있습니다. 두 현장 관리자 잠금을 먼저 푸세요 (비공개 급여·손익이 빠지지 않도록).`); return; }
  // 1) 영수증·증빙 파일 복사 (from 폴더 → to 폴더, 같은 이름이 있으면 _2 붙임)
  const relMap = {}; let copied = 0, failed = 0;
  const rels = new Set();
  db.tx.filter(t => t.siteId === fromId).forEach(t => (t.receipts || []).forEach(r => rels.add(r)));
  Object.values((db.attach[fromId]) || {}).forEach(list => (list || []).forEach(a => rels.add(a.rel)));
  for (const rel of rels) {
    try {
      const f = await (await fileAt(`${from.folder}/${rel}`, false)).getFile();
      const parts = rel.split('/'), name = parts.pop(), dir = await dirAt([to.folder, ...parts]);
      const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
      let nm = name, i = 2; for (; ;) { try { await dir.getFileHandle(nm); nm = `${base}_${i++}${ext}`; } catch (e) { break; } }
      const h = await dir.getFileHandle(nm, { create: true }); const w = await h.createWritable(); await w.write(f); await w.close();
      relMap[rel] = [...parts, nm].join('/'); copied++;
    } catch (e) { failed++; }
  }
  // 2) 카드·직원(같은 이름은 하나로)·거래처·내역 옮기기
  db.cards.filter(c => c.siteId === fromId).forEach(c => { if (db.cards.some(x => x.siteId === toId && x.last4 === c.last4)) db.cards = db.cards.filter(x => x !== c); else c.siteId = toId; });
  const staffMap = {};
  db.staff.filter(p => p.siteId === fromId).forEach(p => { const same = db.staff.find(x => x.siteId === toId && x.name === p.name); if (same) { staffMap[p.id] = same.id; db.staff = db.staff.filter(x => x !== p); } else p.siteId = toId; });
  db.vendors.filter(v => v.siteId === fromId).forEach(v => { v.siteId = toId; });
  db.tx.filter(t => t.siteId === fromId).forEach(t => { t.siteId = toId; if (t.receipts) t.receipts = t.receipts.map(r => relMap[r] || r); });
  // 3) 월별 자료: 그 달에 to 자료가 없으면 그대로, 둘 다 있으면 합침 (같은 항목은 to 쪽 우선)
  const remapStaff = o => { if (!o || typeof o !== 'object') return o; const n = {}; Object.entries(o).forEach(([k, v]) => { n[staffMap[k] || k] = v; }); return n; };
  for (const k of MONTH_KEYS) {
    const src = (db[k] || {})[fromId]; if (!src) continue;
    const dst = nest(db[k], toId);
    Object.entries(src).forEach(([ym, v]) => {
      if (k === 'attach') v = (v || []).map(a => ({ ...a, rel: relMap[a.rel] || a.rel, name: (relMap[a.rel] || a.rel).split('/').pop() }));
      if (k === 'attendance' || k === 'payroll') v = remapStaff(v);
      if (dst[ym] === undefined) { dst[ym] = v; return; }
      if (Array.isArray(dst[ym])) dst[ym] = dst[ym].concat(v || []);
      else if (k === 'monthly') { dst[ym].rows = Object.assign({}, (v || {}).rows, dst[ym].rows); }
      else if (typeof dst[ym] === 'object') dst[ym] = Object.assign({}, v, dst[ym]);
    });
    delete db[k][fromId];
  }
  // 4) 현장 정보: 이 현장에 비어 있는 칸만 채움
  Object.entries(from).forEach(([k, v]) => { if (['id', 'name', 'folder', 'approvers'].includes(k)) return; if (to[k] === undefined || to[k] === '' || to[k] === null || (k === 'cardStartDay' && (!to[k] || to[k] === 1))) to[k] = v; });
  if (from.startYm && (!to.startYm || from.startYm < to.startYm)) to.startYm = from.startYm;
  if (!(to.approvers || []).some(a => a.name) && (from.approvers || []).some(a => a.name)) to.approvers = from.approvers;
  db.sites = db.sites.filter(x => x !== from); db.cur = toId;
  // 5) from 폴더 정리 (복사 실패가 없을 때만 지움 — 남아 있으면 다시 불러올 때 현장이 되살아나므로)
  let removed = false;
  if (from.folder && !failed) { await unlinkFolder(from.folder); removed = true; }   // 회사 폴더는 지우지 않고 프로그램 자료 파일만
  save(); render();
  return { copied, failed, removed, folder: from.folder };
}
function removeSiteData(sid) {
  for (const k of ['cards', 'staff', 'tx', 'vendors']) db[k] = db[k].filter(x => x.siteId !== sid);
  for (const k of MONTH_KEYS) delete db[k][sid];
}
function mergeSites(data) {
  if (!data || !Array.isArray(data.sites)) throw new Error('이 프로그램에서 내보낸 파일이 아닙니다');
  data.sites.forEach(s => {
    removeSiteData(s.id);
    db.sites = db.sites.filter(x => x.id !== s.id); db.sites.push(s);
    for (const k of ['cards', 'staff', 'tx', 'vendors']) (data[k] || []).filter(x => x.siteId === s.id).forEach(x => {
      if (k === 'tx' && x.id && db.tx.some(t => t.id === x.id)) { mergeSites.skipped = (mergeSites.skipped || 0) + 1; return; }   // 이미 다른 현장으로 합쳐 둔 내역
      db[k].push(x);
    });
    for (const k of MONTH_KEYS) if (data[k] && data[k][s.id]) db[k][s.id] = data[k][s.id];
  });
  Object.entries(data.merchantMap || {}).forEach(([k, v]) => { if (!db.merchantMap[k]) db.merchantMap[k] = v; });
  // 첫 실행 때 자동으로 생긴 빈 현장 정리
  db.sites = db.sites.filter(s => !(s.name === '새 현장' && !s.fullName && !db.tx.some(t => t.siteId === s.id) && data.sites.every(d => d.id !== s.id) && db.sites.length > 1));
  if (!db.sites.find(s => s.id === db.cur)) db.cur = data.sites[0].id;
  return data.sites.length;
}
