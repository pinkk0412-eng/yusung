/* 의정부현장 차량 운행 — 휴대폰 앱 (로그인 없이 출발·도착 계기판 사진과 키로수 보내기)
 * 설치 링크: …/car/#k=<열쇠>  (PC 프로그램 → 차량 운행 → [링크 복사]. # 뒤는 인터넷 서버로 전송되지 않고 이 휴대폰에만 저장)
 * 열쇠 = { v, a: 드롭박스 앱 키, t: 올리기 전용 토큰, l: 링크 id, s: [[현장 id, 이름]], c: [[차량 id, 이름], …] }
 * 영수증 앱(m/)과 같은 드롭박스 사진함의 /car 폴더로 올라감: 사진(원본 그대로) + 같은 이름의 정보(.json).
 * 한 번 운행 = [출발] 사진·키로수 보내기 → [도착] 사진·키로수 보내기 (같은 운행 id 로 PC 가 한 줄로 합침)
 * 신호가 없으면 휴대폰에 모아 두었다가 앱을 다시 열거나 인터넷이 연결되면 다시 보냄. */
'use strict';
const C_VER = '2026.12.10d';
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const hm = d => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const stampOf = d => `${ymd(d)} ${hm(d)}:${pad2(d.getSeconds())}`;
const fmt = n => Math.round(n || 0).toLocaleString('ko-KR');
const kmOf = v => Math.round(+String(v ?? '').replace(/[^\d.]/g, '') || 0);
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const UA = navigator.userAgent;
const IS_IOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IN_KAKAO = /KAKAOTALK/i.test(UA);

/* ---------- 설치 열쇠 ---------- */
function b64urlText(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(u);
}
function parseKey(text) {
  const m = String(text || '').match(/[#&?]k=([A-Za-z0-9_-]{20,})/); if (!m) return null;
  try { const o = JSON.parse(b64urlText(m[1])); if (o && o.a && o.t && o.l && Array.isArray(o.s) && Array.isArray(o.c)) return o; } catch (e) { }
  return null;
}
let cfg = lsGet('ysc.cfg', null);
let me = lsGet('ysc.me', { name: '', car: '', work: '부동산 영업', keep: true });
if (!Array.isArray(me.extra)) me.extra = [];   // 목록에 없어 직접 적은 차량 (PC 가 이름으로 맞춤 — 링크를 다시 안 받아도 됨)
let trip = lsGet('ysc.trip', null);   // 출발을 보내고 아직 도착을 안 보낸 운행
const S = { mode: '', page: 'main', busy: false, photo: null, f: {}, linkBad: lsGet('ysc.bad', false), net: false, q: 0, pasteErr: '' };
function adoptHash() {
  const h = location.hash; if (!/k=/.test(h)) return;
  if (h === lsGet('ysc.hash', '')) return;
  const k = parseKey(h); if (!k) return;
  setCfg(k); lsSet('ysc.hash', h);
  if (!IS_IOS) history.replaceState(null, '', location.pathname);
}
function setCfg(k) {
  cfg = k; TOK = null; lsSet('ysc.cfg', k); S.linkBad = false; lsSet('ysc.bad', false);
  if (!k.c.some(x => x[0] === me.car) && !/^n:/.test(me.car || '')) { me.car = k.c.length === 1 ? k.c[0][0] : ''; saveMe(); }
  me.extra = me.extra.filter(n => !k.c.some(x => x[1] === n)); saveMe();   // 새 링크에 들어온 차량은 직접 적은 목록에서 뺌
}
/* 차량 목록 새로 받기: PC 가 공유폴더 데이터/차량목록.json 에 씀 → 그 파일의 드롭박스 공유 링크로 읽음 (링크를 다시 안 보내도 새 차량이 뜸) */
const LIST_URL = '';
async function pullCars() {
  if (!cfg || !LIST_URL) return;
  let j; try { const r = await fetch(LIST_URL, { cache: 'no-store' }); if (!r.ok) return; j = await r.json(); } catch (e) { return; }
  if (!j || !Array.isArray(j.c) || !j.c.length || (cfg.s[0] && j.s !== cfg.s[0][0]) || JSON.stringify(j.c) === JSON.stringify(cfg.c)) return;
  readForm(); cfg.c = j.c; lsSet('ysc.cfg', cfg);
  const to = k => { const x = /^n:/.test(k || '') && j.c.find(c => c[1] === k.slice(2)); return x ? x[0] : k; };   // 직접 적은 차량이 목록에 들어왔으면 그 차량으로
  me.car = to(me.car); me.extra = me.extra.filter(n => !j.c.some(x => x[1] === n)); saveMe();
  if (trip && trip.key !== to(trip.key)) { trip.key = to(trip.key); saveTrip(); }
  render();
}
const saveMe = () => lsSet('ysc.me', me);
const saveTrip = () => lsSet('ysc.trip', trip);
const carName = id => (/^n:/.test(id || '') ? id.slice(2) : ((cfg && cfg.c.find(x => x[0] === id)) || [, ''])[1]);

/* ---------- 보낼 사진 모아 두기 (IndexedDB) ---------- */
const qdb = {
  open() { return new Promise((ok, no) => { const r = indexedDB.open('ysc', 1); r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async tx(mode, fn) { const d = await this.open(); return new Promise((ok, no) => { const t = d.transaction('q', mode); const r = fn(t.objectStore('q')); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); },
  add(v) { return this.tx('readwrite', s => s.put(v)); },
  del(id) { return this.tx('readwrite', s => s.delete(id)); },
  all() { return this.tx('readonly', s => s.getAll()); },
};

/* ---------- 드롭박스 (영수증 앱과 같음) ---------- */
let TOK = null, TOKP = null;
function token(force) {
  if (!force && TOK && TOK.exp > Date.now() + 60000) return Promise.resolve(TOK.v);
  return TOKP || (TOKP = tokenGet().finally(() => { TOKP = null; }));
}
async function tokenGet() {
  let r;
  try { r = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: cfg.t, client_id: cfg.a }) }); }
  catch (e) { throw new Error('NET'); }
  if (r.status === 400 || r.status === 401) throw new Error('LINK');
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json(); TOK = { v: j.access_token, exp: Date.now() + (j.expires_in || 14400) * 1000 };
  return TOK.v;
}
async function upload(path, body) {
  for (let a = 0, re401 = false; a < 6; a++) {
    let r;
    try {
      r = await fetch('https://content.dropboxapi.com/2/files/upload', { method: 'POST', body, headers: {
        Authorization: 'Bearer ' + await token(),
        'Dropbox-API-Arg': JSON.stringify({ path, mode: 'add', autorename: true, mute: true }),   // 경로는 영문·숫자만 (헤더에 한글 불가)
        'Content-Type': 'application/octet-stream' } });
    } catch (e) { if (e.message === 'LINK') throw e; throw new Error('NET'); }
    if (r.ok) return;
    if (r.status === 401 && !re401) { re401 = true; TOK = null; continue; }
    if ((r.status === 429 || r.status >= 500) && a < 5) {
      const s = Math.min(10, +r.headers.get('Retry-After') || a + 1);
      await new Promise(ok => setTimeout(ok, s * 1000 + Math.random() * 700)); continue;
    }
    throw new Error(r.status === 401 ? 'LINK' : r.status === 429 || r.status >= 500 ? 'NET' : 'HTTP ' + r.status);
  }
  throw new Error('NET');
}

/* ---------- 사진: 원본 그대로 (계기판 글자가 잘 보이게) · 찍은 시각 ---------- */
// 찍은 시각 = 사진 안 촬영 정보(EXIF DateTimeOriginal) → 없으면 파일 시각
async function exifTime(file) {
  try {
    const b = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (b.getUint16(0) !== 0xFFD8) return '';
    for (let o = 2; o + 10 < b.byteLength;) {
      const mk = b.getUint16(o), len = b.getUint16(o + 2);
      if (mk === 0xFFE1 && b.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = b.getUint16(t) === 0x4949, u16 = p => b.getUint16(t + p, le), u32 = p => b.getUint32(t + p, le);
        const tag = (ifd, want) => { const n = u16(ifd); for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (u16(e) === want) return e; } return -1; };
        const str = e => { const n = u32(e + 4), off = u32(e + 8); let s = ''; for (let i = 0; i < n - 1; i++) s += String.fromCharCode(b.getUint8(t + off + i)); return s; };
        const ifd0 = u32(4), ex = tag(ifd0, 0x8769);
        let e = ex >= 0 ? tag(u32(ex + 8), 0x9003) : -1;
        if (e < 0) e = tag(ifd0, 0x0132);
        const m = e >= 0 && str(e).match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
        return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}` : '';
      }
      if ((mk & 0xFF00) !== 0xFF00) break;
      o += 2 + len;
    }
  } catch (e) { }
  return '';
}
async function prepPhoto(file) {   // JPG 는 원본 그대로 · 그 밖(HEIC 등)은 큰 크기 JPG 로
  if (/jpe?g/i.test(file.type) || /\.jpe?g$/i.test(file.name || '')) return { blob: file, ext: 'jpg' };
  try {
    const u = URL.createObjectURL(file), im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
    const sc = Math.min(1, 4000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); if (b && b.size > 1000) return { blob: b, ext: 'jpg' };
  } catch (e) { }
  return { blob: file, ext: /png/.test(file.type) ? 'png' : /hei[cf]/i.test(file.type + file.name) ? 'heic' : 'jpg' };
}
/* ---------- 사진 맞추기: 엑셀 차량운행기록의 사진 칸 모양 틀 안에서 끌어 옮기기·확대·돌리기 (PC 12_car.js 와 같은 코드) ----------
 * crop = { r: 돌린 각도(0·90·180·270), x, y, w, h: 돌린 사진 기준 0~1 } — 원본 사진은 그대로 두고 범위만 기억 */
async function cropSrc(file, r) {   // 사진 → 돌린 캔버스 (긴 변 2000)
  const bmp = await createImageBitmap(file), sc = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc), q = r % 180 !== 0, c = document.createElement('canvas');
  c.width = q ? h : w; c.height = q ? w : h; const x = c.getContext('2d');
  x.translate(c.width / 2, c.height / 2); x.rotate(r * Math.PI / 180); x.drawImage(bmp, -w / 2, -h / 2, w, h); if (bmp.close) bmp.close();
  return c;
}
const cropCover = (W, H, R) => { const w = Math.min(1, H * R / W), h = Math.min(1, W / R / H); return { x: (1 - w) / 2, y: (1 - h) / 2, w, h }; };   // 틀을 꽉 채우는 가장 큰 범위 (가운데)
async function cropCanvas(file, crop, w, h) {   // 맞춘 범위 → w×h 캔버스 (범위가 없으면 가운데)
  const src = await cropSrc(file, (crop && crop.r) || 0), W = src.width, H = src.height, c = crop && crop.w ? crop : cropCover(W, H, w / h), o = document.createElement('canvas');
  o.width = w; o.height = h; o.getContext('2d').drawImage(src, c.x * W, c.y * H, c.w * W, c.h * H, 0, 0, w, h);
  return o;
}
function cropEditor(cv, file, crop0) {
  const ed = { r: 0, src: null, z: 1, cx: 0.5, cy: 0.5 };
  const cover = () => cropCover(ed.src.width, ed.src.height, CROP_R);
  const rect = () => { const m = cover(), w = m.w / ed.z, h = m.h / ed.z; ed.cx = Math.min(Math.max(ed.cx, w / 2), 1 - w / 2); ed.cy = Math.min(Math.max(ed.cy, h / 2), 1 - h / 2); return { r: ed.r, x: ed.cx - w / 2, y: ed.cy - h / 2, w, h }; };
  const draw = () => {
    if (!ed.src) return; const d = window.devicePixelRatio || 1, c = rect(), W = ed.src.width, H = ed.src.height;
    cv.width = Math.round(cv.clientWidth * d); cv.height = Math.round(cv.clientHeight * d); cv.getContext('2d').drawImage(ed.src, c.x * W, c.y * H, c.w * W, c.h * H, 0, 0, cv.width, cv.height);
  };
  const load = async (r, c0) => { ed.r = r; ed.src = await cropSrc(file, r); const m = cover(); if (c0 && c0.w) { ed.z = Math.max(1, m.w / c0.w); ed.cx = c0.x + c0.w / 2; ed.cy = c0.y + c0.h / 2; } else { ed.z = 1; ed.cx = ed.cy = 0.5; } draw(); };
  const zoom = f => { ed.z = Math.min(8, Math.max(1, ed.z * f)); draw(); };
  const pts = new Map(); let last = 0;
  cv.style.touchAction = 'none';
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = 0; };
  cv.onpointermove = e => {
    const p = pts.get(e.pointerId); if (!p || !ed.src) return;
    if (pts.size === 1) { const c = rect(); ed.cx -= (e.clientX - p[0]) / cv.clientWidth * c.w; ed.cy -= (e.clientY - p[1]) / cv.clientHeight * c.h; }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], dd = Math.hypot(a[0] - b[0], a[1] - b[1]); if (last) ed.z = Math.min(8, Math.max(1, ed.z * dd / last)); last = dd; }
    draw();
  };
  cv.onpointerup = cv.onpointercancel = e => { pts.delete(e.pointerId); last = 0; };
  cv.onwheel = e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1); };
  return { ready: load((crop0 && crop0.r) || 0, crop0), get: () => (ed.src ? rect() : crop0 || null), rotate: () => load((ed.r + 90) % 360), zoom, reset: () => load(0) };
}
const CROP_R = 520 / 247;   // 엑셀 차량운행기록 사진 칸 (가로 520 · 세로 247 픽셀) — PC 12_car.js REC 와 맞춤
function cropOpen(file, crop0) {   // 전체 화면 편집 → 맞춘 범위 (취소 = null)
  return new Promise(res => {
    const ov = document.createElement('div'); ov.className = 'crop-ov';
    ov.innerHTML = `<div class="crop-t">계기판 숫자가 잘 보이게 맞춰 주세요</div><canvas class="crop-cv"></canvas>
      <div class="crop-b"><button class="btn" type="button" data-c="rot">⟳ 돌리기</button><button class="btn" type="button" data-c="out">－ 축소</button><button class="btn" type="button" data-c="in">＋ 확대</button></div>
      <p class="crop-h">끌면 옮겨지고, 두 손가락으로 벌리면 커집니다. 엑셀에는 이 틀 모양 그대로 들어갑니다.</p>
      <div class="crop-b"><button class="btn" type="button" data-c="no">취소</button><button class="btn pri" type="button" data-c="ok">확인</button></div>`;
    document.body.appendChild(ov);
    const ed = cropEditor(ov.querySelector('canvas'), file, crop0);
    ov.onclick = e => {
      const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c;
      if (c === 'rot') ed.rotate(); else if (c === 'in') ed.zoom(1.25); else if (c === 'out') ed.zoom(0.8);
      else { const v = c === 'ok' ? ed.get() : null; ov.remove(); res(v); }
    };
  });
}
async function cropPhoto() {   // 찍은 사진 맞추기 → 미리보기
  const ph = S.photo; if (!ph) return;
  const c = await cropOpen(ph.file, ph.crop); if (c) ph.crop = c;
  try { ph.prev = (await cropCanvas(ph.file, ph.crop, 640, Math.round(640 / CROP_R))).toDataURL('image/jpeg', 0.85); } catch (e) { }
  render();
}
async function takePhoto(file) {
  if (!file) return;
  if (S.photo) URL.revokeObjectURL(S.photo.url);
  const ex = await exifTime(file);
  S.photo = { file, url: URL.createObjectURL(file), shotAt: ex || stampOf(new Date(file.lastModified || Date.now())), shotSrc: ex ? '사진 촬영 정보' : '파일 시각', crop: null };
  render(); await cropPhoto();   // 찍자마자 엑셀 칸 모양으로 맞추기
}
// 휴대폰에도 저장 (보험): 안드로이드 = 다운로드 폴더(갤러리 "Download") · 아이폰 = 공유 창 → [이미지 저장]
// 누른 순간에 불러야 함 (브라우저 규칙) → 보내기 단추를 누르자마자 가장 먼저
function keepCopy(file, name) {
  try {
    const f = new File([file], name, { type: file.type || 'image/jpeg' });
    if (IS_IOS && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch(() => { }); return; }
    const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 4000);
  } catch (e) { }
}

/* ---------- 보내기 ---------- */
const stamp = () => { const d = new Date(); return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`; };
const rand = () => Math.random().toString(36).slice(2, 8);
function readForm() { ['rider', 'dest', 'work', 'driver', 'km', 'carNew'].forEach(k => { const el = $('#f_' + k); if (el) S.f[k] = el.value; }); const c = $('#f_car'); if (c) { me.car = c.value; saveMe(); } }
const mineTrip = () => !!trip && me.car === (trip.key || trip.car);   // 고른 차량이 이 휴대폰에서 보낸 출발과 같음 → 그 운행에 바로 붙임
async function send(step) {
  if (S.busy) return;
  readForm();
  const f = S.f, km = kmOf(f.km), ph = S.photo;
  if (!me.car) { toast('차량을 고르세요.'); return; }
  if (me.car === '__new') {
    const n = String(f.carNew || '').trim(); if (!n) { toast('차량 이름이나 번호를 적어 주세요. (예: 레이2호 1234)'); return; }
    me.car = 'n:' + n; me.extra = [n, ...me.extra.filter(x => x !== n)].slice(0, 10); S.f.carNew = ''; saveMe();
  }
  if (!String(f.driver || '').trim()) { toast('운전자를 적어 주세요.'); return; }
  if (!km) { toast('계기판 키로수를 적어 주세요.'); return; }
  if (!ph) { toast('계기판 사진을 찍어 주세요.'); return; }
  const own = step === 'end' && mineTrip();
  if (own && km < trip.km0 && !confirm(`도착 키로수(${fmt(km)})가 출발(${fmt(trip.km0)})보다 작습니다. 그대로 보낼까요?`)) return;
  if (step === 'start' && trip && !confirm(`이 휴대폰에서 보낸 출발(${trip.carName} ${trip.date} ${trip.time})이 아직 도착 전입니다.\n새 출발을 보낼까요? (그 운행의 도착은 [도착]에서 누구든 보낼 수 있습니다)`)) return;
  const now = new Date(), shot = ph.shotAt ? new Date(ph.shotAt.replace(' ', 'T')) : now;
  const car = /^n:/.test(me.car) ? '' : me.car, cname = carName(me.car) || '';
  if (me.keep) keepCopy(ph.file, `차량_${ph.shotAt.replace(/[-: ]/g, '').slice(0, 12)}_${step === 'start' ? '출발' : '도착'}_${cname.replace(/[\\/:*?"<>|]/g, '')}.jpg`);
  S.busy = true; render();
  const val = k => String(f[k] || '').trim(), id = `${stamp()}_${rand()}`;
  let t;
  if (step === 'start') {
    t = trip = { id: `${stamp()}_${rand()}`, key: me.car, car, carName: cname, driver: val('driver'), rider: val('rider'), dest: val('dest'), work: val('work'), km0: km, date: ymd(shot), time: hm(shot) };
    me.work = t.work; saveMe();
  } else if (own) { t = trip; Object.assign(t, { rider: val('rider'), dest: val('dest'), work: val('work') }); }
  else t = { id: `e_${id}`, car, carName: cname, driver: val('driver'), rider: val('rider'), dest: val('dest'), work: val('work'), km0: 0, date: ymd(shot), time: hm(shot) };   // 다른 사람이 출발을 보낸 운행 → PC 가 그 차량의 도착 안 된 출발에 붙임
  try {
    const { blob, ext } = await prepPhoto(ph.file);
    const meta = { v: 1, kind: 'car', l: cfg.l, site: cfg.s[0] ? cfg.s[0][0] : '', step, trip: t.id, car, carName: cname, date: step === 'end' ? ymd(shot) : t.date, time: step === 'end' ? hm(shot) : t.time,
      driver: t.driver, rider: t.rider, dest: t.dest, work: t.work, km, shotAt: ph.shotAt, shotSrc: ph.shotSrc, crop: ph.crop || null, at: now.toISOString(), by: me.name, ext };
    await qdb.add({ id, blob, meta });
  } catch (e) { S.busy = false; toast('사진을 저장하지 못했습니다: ' + e.message); render(); return; }
  const log = lsGet('ysc.log', []);
  if (step === 'start') log.unshift({ trip: t.id, date: t.date, car: cname, km0: km, km1: 0, ok: 0, n: 1 });
  else { const lg = own && log.find(x => x.trip === t.id); if (lg) { lg.km1 = km; lg.n = 2; } else log.unshift({ trip: t.id, date: ymd(shot), car: cname, km0: own ? t.km0 : 0, km1: km, ok: 0, n: 1 }); }
  lsSet('ysc.log', log.slice(0, 30));
  if (step === 'start') saveTrip(); else if (own) { trip = null; saveTrip(); }
  URL.revokeObjectURL(ph.url); S.photo = null; S.f = {}; S.busy = false; S.mode = ''; render();
  toast(step === 'start' ? '출발을 기록했습니다. 도착은 [도착]에서 보내세요. (다른 사람이 보내도 됩니다)' : '도착을 기록했습니다.');
  await flushQ(true);
}
const SEND_PAR = 2;
let flushing = false, flushAgain = false;
async function flushQ(loud) {
  if (!cfg) return;
  if (flushing) { flushAgain = true; return; }
  flushing = true; flushAgain = false;
  let items = []; try { items = await qdb.all(); } catch (e) { }
  items.sort((a, b) => a.id.localeCompare(b.id));
  let ok = 0, err = '', next = 0;
  const one = async it => {
    await upload(`/car/${it.id}.${it.meta.ext || 'jpg'}`, it.blob);
    await upload(`/car/${it.id}.json`, new Blob([JSON.stringify(it.meta)], { type: 'application/json' }));   // 정보는 사진 다음에 (PC 는 정보 파일을 보고 가져감)
    await qdb.del(it.id); ok++;
    const log = lsGet('ysc.log', []), lg = log.find(x => x.trip === it.meta.trip); if (lg) { lg.ok++; lsSet('ysc.log', log); }
  };
  if (items.length) setBusy(`보내는 중 0 / ${items.length}장`);
  await Promise.all(Array.from({ length: Math.min(SEND_PAR, items.length) }, async () => {
    while (!err && next < items.length) { const it = items[next++]; try { await one(it); setBusy(`보내는 중 ${ok} / ${items.length}장`); } catch (e) { err = err || e.message; } }
  }));
  flushing = false; setBusy('');
  if (flushAgain && !err) return flushQ(loud);
  S.q = items.length - ok;
  if (err === 'LINK') { S.linkBad = true; lsSet('ysc.bad', true); }
  S.net = err === 'NET';
  if (ok && !err && loud) toast(`사진 ${ok}장을 보냈습니다.`);
  else if (err === 'NET' && loud) toast(`인터넷이 안 돼서 ${S.q}장을 휴대폰에 모아 두었습니다. 연결되면 자동으로 보냅니다.`);
  else if (err === 'LINK') toast('설치 링크가 막혔습니다. 경리에게 새 링크를 받으세요.');
  else if (err) toast('보내지 못했습니다: ' + err);
  render();
}
let busyT = '';
function setBusy(t) { busyT = t; const n = $('#sendNote'); if (n) { n.textContent = t; n.classList.toggle('hide', !t); } }

/* ---------- 화면 ---------- */
let toastT = null;
function toast(msg) { let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); } el.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 3200); }
function setupView(msg) {
  return `${msg ? `<div class="note bad">${esc(msg)}</div>` : ''}<div class="card"><h2>처음 한 번</h2>
    <p>경리에게 받은 <b>차량 운행 링크</b>를 눌러 열어 주세요. 이미 열었는데 이 화면이 보이면 링크 글 전체를 복사해 아래에 붙여 넣으세요.</p>
    <textarea id="pasteIn" rows="3" placeholder="링크 붙여 넣기"></textarea>${S.pasteErr ? `<p class="muted" style="color:var(--bad)">${esc(S.pasteErr)}</p>` : ''}
    <button class="btn pri" id="pasteBtn" type="button" style="margin-top:10px">확인</button></div>
    ${IN_KAKAO ? '<div class="note warn">카카오톡 안에서 열렸습니다. 오른쪽 위 ⋮ → <b>다른 브라우저로 열기</b>(크롬·Safari)를 눌러 주세요.</div>' : ''}`;
}
function nameView() {
  return `<div class="card"><h2>내 이름</h2><p class="muted">운전자 칸에 미리 들어갑니다.</p>
    <input id="nameIn" value="${esc(me.name)}" placeholder="예: 홍길동" autocomplete="name"><button class="btn pri" id="nameBtn" type="button" style="margin-top:10px">저장</button></div>`;
}
const shotHtml = () => (S.photo ? `<div class="shot"><img src="${S.photo.prev || S.photo.url}" alt="" id="cropBtn" title="눌러서 다시 맞추기"><div>찍은 시각 ${esc(S.photo.shotAt)} <span class="muted">(${esc(S.photo.shotSrc)})</span> · 사진을 누르면 다시 맞춤</div></div>` : '');
const photoBtns = () => `<button class="btn ${S.photo ? '' : 'big'}" id="camBtn" type="button" style="margin-top:12px">📷 계기판 ${S.photo ? '다시 찍기' : '사진 찍기'}</button>${shotHtml()}
  <button class="lnk" id="picBtn" type="button">사진첩에서 고르기</button>`;
const keepBox = () => `<label class="chk"><input type="checkbox" id="keepIn" ${me.keep ? 'checked' : ''}> 보낼 때 이 휴대폰에도 사진 저장${IS_IOS ? ' (공유 창에서 [이미지 저장])' : ''}</label>`;
function formView(step) {   // 출발·도착 같은 칸 — 도착은 누구든 보낼 수 있음 (이 휴대폰에서 보낸 출발과 같은 차량이면 그 운행에 바로 붙음)
  const f = S.f, cars = cfg.c, end = step === 'end', own = end && mineTrip(), t = own ? trip : {}, km = kmOf(f.km);
  return `${trip && !own ? `<div class="note info">이 휴대폰에서 보낸 출발: ${esc(trip.carName)} ${esc(trip.date.slice(5).replace('-', '/'))} ${esc(trip.time)} · ${fmt(trip.km0)} km${end ? '' : ' — 도착은 [도착]에서'}</div>` : ''}
    <div class="card"><h2>${end ? '도착' : '출발'}</h2>
    ${own ? `<div class="sum"><b>출발</b><span>${esc(t.date)} ${esc(t.time)} · ${fmt(t.km0)} km</span><b>운전자</b><span>${esc(t.driver)}</span></div>` : ''}
    <label>차량</label><select id="f_car"><option value="">— 차량 고르기 —</option>${[...cars, ...me.extra.map(n => ['n:' + n, n])].map(([id, n]) => `<option value="${esc(id)}" ${id === me.car ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="__new" ${me.car === '__new' ? 'selected' : ''}>＋ 목록에 없는 차량 (직접 적기)</option></select>
    ${me.car === '__new' ? `<input id="f_carNew" value="${esc(f.carNew || '')}" placeholder="차량 이름·번호 (예: 레이2호 1234)" style="margin-top:6px">` : ''}
    <label>운전자</label><input id="f_driver" value="${esc(f.driver ?? (t.driver || me.name))}">
    <label>동승자</label><input id="f_rider" value="${esc(f.rider ?? (t.rider || ''))}" placeholder="없으면 비워 두기">
    <label>행선지</label><input id="f_dest" value="${esc(f.dest ?? (t.dest || ''))}" placeholder="예: 민락동 부동산">
    <label>업무내용</label><input id="f_work" value="${esc(f.work ?? (t.work || me.work))}">
    <label>${end ? '도착' : '출발'} 키로수 (계기판 누적 km)</label><input id="f_km" class="km" inputmode="numeric" value="${esc(f.km || '')}" placeholder="${own ? `출발 ${fmt(t.km0)}` : '예: 47262'}">
    ${own ? `<div class="dist" id="distOut">${km > t.km0 ? `운행거리 ${fmt(km - t.km0)} km` : ''}</div>` : ''}
    ${photoBtns()}${keepBox()}
    <button class="btn pri big" id="sendBtn" type="button" ${S.busy ? 'disabled' : ''} style="margin-top:12px">${end ? '도착' : '출발'} 보내기</button>
    ${trip && end ? '<button class="lnk" id="dropTrip" type="button">이 휴대폰의 출발 기록 지우기 (잘못 보낸 때)</button>' : ''}</div>`;
}
const curMode = () => S.mode || (trip ? 'end' : 'start');
function mainView() {
  const log = lsGet('ysc.log', []);
  return `${S.linkBad ? '<div class="note bad">설치 링크가 막혔습니다. 경리에게 새 링크를 받아 열어 주세요.</div>' : ''}
    ${S.q ? `<div class="note warn">보내지 못한 사진 ${S.q}장이 휴대폰에 있습니다.<button class="btn" id="retryBtn" type="button">지금 다시 보내기</button></div>` : ''}
    <div class="note info ${busyT ? '' : 'hide'}" id="sendNote">${esc(busyT)}</div>
    <div class="seg"><button class="btn ${curMode() === 'start' ? 'pri' : ''}" id="modeS" type="button">출발</button><button class="btn ${curMode() === 'end' ? 'pri' : ''}" id="modeE" type="button">도착</button></div>
    ${formView(curMode())}
    ${log.length ? `<div class="card"><h2>최근 운행</h2><ul class="log">${log.slice(0, 10).map(x => `<li><span>${esc(x.date.slice(5).replace('-', '/'))} ${esc(x.car)} · ${x.km0 ? fmt(x.km0) : ''}${x.km1 ? `${x.km0 ? ' → ' : '도착 '}${fmt(x.km1)}${x.km0 ? ` (${fmt(x.km1 - x.km0)}km)` : ''}` : ' 출발'}</span>
      <b style="white-space:nowrap;color:${x.ok >= x.n ? 'var(--ok)' : 'var(--warn)'}">${x.ok >= x.n ? '✓ 보냄' : '대기'}</b></li>`).join('')}</ul></div>` : ''}`;
}
function settingsView() {
  return `<div class="card"><h2>설정</h2><label>내 이름</label><input id="nameIn" value="${esc(me.name)}"><button class="btn" id="nameBtn" type="button" style="margin-top:10px">이름 저장</button>
    <label style="margin-top:16px">새 링크 붙여 넣기 (차량이 바뀌었거나 링크를 새로 받은 때)</label><textarea id="pasteIn" rows="3"></textarea>${S.pasteErr ? `<p class="muted" style="color:var(--bad)">${esc(S.pasteErr)}</p>` : ''}
    <button class="btn" id="pasteBtn" type="button" style="margin-top:10px">링크 바꾸기</button>
    <button class="btn" id="backBtn" type="button" style="margin-top:16px">돌아가기</button><p class="muted">버전 ${C_VER}</p></div>`;
}
function render() {
  const app = $('#app'), menu = $('#menuBtn');
  menu.classList.toggle('hide', !cfg);
  app.innerHTML = !cfg ? setupView() : S.page === 'set' ? settingsView() : !me.name ? nameView() : mainView();
  bind();
}
function bind() {
  const on = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
  on('pasteBtn', () => { const k = parseKey($('#pasteIn').value); if (!k) { S.pasteErr = '링크를 알아볼 수 없습니다. 받은 글 전체를 붙여 넣어 주세요.'; render(); return; } S.pasteErr = ''; setCfg(k); S.page = 'main'; render(); toast('링크를 저장했습니다.'); flushQ(); });
  on('nameBtn', () => { const v = $('#nameIn').value.trim(); if (v.length < 2) { toast('이름을 적어 주세요.'); return; } me.name = v; saveMe(); S.page = 'main'; render(); toast('저장했습니다.'); });
  on('backBtn', () => { S.page = 'main'; render(); });
  on('camBtn', () => { readForm(); const i = $('#camIn'); i.value = ''; i.click(); });
  on('cropBtn', () => { readForm(); cropPhoto(); });
  on('picBtn', () => { readForm(); const i = $('#picIn'); i.value = ''; i.click(); });
  on('sendBtn', () => send(curMode()));
  on('modeS', () => { readForm(); S.mode = 'start'; S.f.km = ''; render(); });
  on('modeE', () => { readForm(); S.mode = 'end'; S.f.km = ''; if (trip) { me.car = trip.key || trip.car; saveMe(); } render(); });
  on('retryBtn', () => flushQ(true));
  on('dropTrip', () => { if (!confirm('출발 기록을 지울까요? (이미 보낸 출발 사진은 경리 PC에서 지워야 합니다)')) return; trip = null; saveTrip(); S.f = {}; render(); });
  const keep = $('#keepIn'); if (keep) keep.onchange = () => { me.keep = keep.checked; saveMe(); };
  const cs = $('#f_car'); if (cs) cs.onchange = () => { readForm(); render(); if (cs.value === '__new') { const n = $('#f_carNew'); if (n) n.focus(); } };
  const km = $('#f_km'), dist = $('#distOut'); if (km && dist && mineTrip()) km.oninput = () => { const v = kmOf(km.value); dist.textContent = v > trip.km0 ? `운행거리 ${fmt(v - trip.km0)} km` : ''; };
}
$('#menuBtn').onclick = () => { readForm(); S.page = S.page === 'set' ? 'main' : 'set'; render(); };
$('#camIn').onchange = e => takePhoto(e.target.files[0]);
$('#picIn').onchange = e => takePhoto(e.target.files[0]);
window.addEventListener('online', () => flushQ());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { flushQ(); pullCars(); } });
adoptHash(); render(); flushQ(); pullCars();
