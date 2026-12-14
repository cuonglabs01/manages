/* Dùng chung cho mọi trang: kết nối Supabase, xác thực, điều hướng, tiện ích, MTTR/MTBF */
try { const t0 = localStorage.getItem('theme'); if (t0 === 'dark' || t0 === 'light') document.documentElement.dataset.theme = t0; } catch (e) {}
const CFG = window.CFG;
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const SEV = { low: 'Thấp', medium: 'Trung bình', high: 'Cao', critical: 'Nghiêm trọng' };
const SEV_CLS = { low: 'b-info', medium: 'b-warn', high: 'b-bad', critical: 'b-crit' };
const APPR = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Bị từ chối' };
const APPR_CLS = { pending: 'b-warn', approved: 'b-ok', rejected: 'b-bad' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => d ? new Date(d).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const toInput = d => { if (!d) return ''; const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
const fromInput = v => v ? new Date(v).toISOString() : null;
const hoursBetween = (a, b) => (new Date(b) - new Date(a)) / 36e5;
const fmtDur = h => h == null || isNaN(h) ? '—' : h < 1 ? Math.round(h * 60) + ' phút' : h < 48 ? h.toFixed(1) + ' giờ' : (h / 24).toFixed(1) + ' ngày';
const badge = (cls, txt) => `<span class="badge ${cls}">${esc(txt)}</span>`;
const sevBadge = s => badge(SEV_CLS[s] || '', SEV[s] || s);
const apprBadge = a => badge(APPR_CLS[a] || '', APPR[a] || a);
const stateBadge = r => r.resolved_at ? badge('b-ok', 'Đã khắc phục') : badge('b-bad', 'Còn tồn');
const fmtSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const qs = k => new URLSearchParams(location.search).get(k);
const never = () => new Promise(() => {});

function toast(msg) {
  if (window.GH) return GH.toast(msg);
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2800);
}

function applyTheme(t) {
  if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  try { if (t === 'dark' || t === 'light') localStorage.setItem('theme', t); else localStorage.removeItem('theme'); } catch (e) {}
}

function configBanner() {
  if (/YOUR-/.test(CFG.SUPABASE_URL)) {
    const d = document.createElement('div');
    d.className = 'notice';
    d.textContent = 'Chưa cấu hình Supabase. Mở incidents/config.js và điền SUPABASE_URL, SUPABASE_ANON_KEY.';
    (document.querySelector('main') || document.body).prepend(d);
    return true;
  }
  return false;
}

function pageKey() {
  const f = location.pathname.split('/').pop() || 'index.html';
  return { 'index.html': 'index', 'incidents.html': 'list', 'incident-detail.html': 'list', 'approvals.html': 'approvals', 'parts.html': qs('tab') === 'catalog' ? 'partscat' : 'partsuse', 'machines.html': 'machines', 'users.html': 'users', 'profile.html': 'profile', 'activity.html': 'index' }[f] || '';
}

/* Trạng thái tài khoản lần trước được nhớ trong trình duyệt (chỉ dùng khi đúng người đang đăng nhập).
   Đã kích hoạt: hiện trang ngay. Đang chờ duyệt hoặc bị khóa: hiện thẳng màn hình chờ, không hiện trang nền.
   Chưa rõ: giữ trang ẩn cho đến khi máy chủ xác nhận. */
function sessUid() { try { const k = 'sb-' + new URL(CFG.SUPABASE_URL).hostname.split('.')[0] + '-auth-token'; const t = JSON.parse(localStorage.getItem(k) || 'null'); return t && t.user ? t.user.id : null; } catch (e) { return null; } }
function navCache() { try { const c = JSON.parse(localStorage.getItem('navp') || 'null'); return c && c.u && c.u === sessUid() ? c : null; } catch (e) { return null; } }
(function () { const c = navCache(); if (c && c.s === 'active') document.documentElement.classList.remove('gh-wait'); setTimeout(() => document.documentElement.classList.remove('gh-wait'), 10000); })();

/* Vẽ header và menu ngay khi trang tải, dùng thông tin đã lưu lần trước, để nội dung không bị giật */
document.addEventListener('DOMContentLoaded', () => {
  if (!window.GH || !$('.shell')) return;
  const c = navCache();
  if (c && c.s && c.s !== 'active') { GH.gate(c.s, sb); return; }
  if (c && c.s === 'active') GH.mount({ client: null, profile: { full_name: c.n, role: c.r }, active: pageKey() });
});

/* Bảng trên điện thoại: tự gắn nhãn cột cho từng ô để hiển thị dạng thẻ */
(function () {
  const label = t => {
    const h = [...t.querySelectorAll('thead th')].map(x => x.textContent.trim());
    t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => {
      if (td.hasAttribute('colspan')) return;
      if (h[i] && td.getAttribute('data-label') !== h[i]) td.setAttribute('data-label', h[i]);
      const f = td.firstElementChild;
      if (td.childNodes.length && !(td.childNodes.length === 1 && f && f.classList.contains('v'))) { const v = document.createElement('div'); v.className = 'v'; while (td.firstChild) v.appendChild(td.firstChild); td.appendChild(v); }
    }));
  };
  const run = () => document.querySelectorAll('table.rt').forEach(label);
  document.addEventListener('DOMContentLoaded', () => { run(); new MutationObserver(run).observe(document.body, { childList: true, subtree: true }); });
})();

/* Nạp thư viện lớn khi cần (giảm thời gian mở trang) */
const _libs = {};
function loadLib(url) { return _libs[url] || (_libs[url] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = url; s.onload = ok; s.onerror = () => { delete _libs[url]; no(new Error('Không tải được thư viện, kiểm tra kết nối mạng')); }; document.head.appendChild(s); })); }
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

/* Hiển thị dữ liệu đã lưu ngay, rồi cập nhật khi có dữ liệu mới (hữu ích khi mạng yếu) */
async function swr(key, fetcher, render) {
  let had = false;
  try { const c = JSON.parse(localStorage.getItem('swr:' + key) || 'null'); if (c) { render(c, true); had = true; } } catch (e) {}
  try { const v = await fetcher(); try { localStorage.setItem('swr:' + key, JSON.stringify(v)); } catch (e) {} render(v, false); }
  catch (e) { if (!had) throw e; GH.toast('Đang hiển thị dữ liệu đã lưu (không kết nối được máy chủ)'); }
}

async function requireAuth(opts = {}) {
  if (configBanner()) { document.documentElement.classList.remove('gh-wait'); return never(); }
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    location.href = 'signin.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search);
    return never();
  }
  const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  const profile = data || { id: session.user.id, email: session.user.email, role: 'staff', status: 'pending', settings: {} };
  profile.settings = profile.settings || {};
  applyTheme(profile.settings.theme);
  try { localStorage.setItem('navp', JSON.stringify({ n: profile.full_name || profile.email || '', r: profile.role, s: profile.status, u: session.user.id })); } catch (e) {}
  if (profile.status !== 'active') { GH.gate(profile.status, sb); return never(); }
  if (opts.admin && profile.role !== 'admin') { location.href = 'index.html'; return never(); }
  GH.mount({ client: sb, user: session.user, profile, active: opts.active || pageKey() });
  return { user: session.user, profile };
}

async function logEvent(incident_id, action, note) {
  const { data: { user } } = await sb.auth.getUser();
  await sb.from('incident_events').insert({ incident_id, actor: user.id, action, note: note || null });
}

/* MTTR = trung bình (khắc phục - bắt đầu hỏng) của sự cố đã khắc phục.
   MTBF = trung bình khoảng chạy ổn định giữa hai sự cố liên tiếp của cùng hệ thống
          (bắt đầu hỏng lần sau - khắc phục lần trước). Cần ít nhất 2 sự cố/hệ thống. */
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
function computeMetrics(rows) {
  const done = rows.filter(r => r.resolved_at && r.started_at);
  const by = {};
  done.forEach(r => (by[r.system_name] = by[r.system_name] || []).push(r));
  const allGaps = [];
  const systems = Object.entries(by).map(([name, list]) => {
    list.sort((a, b) => new Date(a.started_at) - new Date(b.started_at));
    const gaps = [];
    for (let i = 0; i < list.length - 1; i++) {
      const g = hoursBetween(list[i].resolved_at, list[i + 1].started_at);
      if (g > 0) gaps.push(g);
    }
    allGaps.push(...gaps);
    return { name, count: list.length, mttr: avg(list.map(r => hoursBetween(r.started_at, r.resolved_at))), mtbf: avg(gaps) };
  }).sort((a, b) => b.count - a.count);
  return { mttr: avg(done.map(r => hoursBetween(r.started_at, r.resolved_at))), mtbf: avg(allGaps), systems, resolvedCount: done.length };
}

/* Danh mục máy lấy từ cơ sở dữ liệu (bảng machines) */
let _machines = null;
function parseCSV(t) {
  t = t.replace(/^\uFEFF/, ''); const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); if (row.some(x => x.trim() !== '')) rows.push(row); }
  return rows;
}
async function loadMachines() {
  if (_machines) return _machines;
  _machines = { list: [], byCode: new Map(), sections: [] };
  let rows = null;
  try {   // danh mục máy trong cơ sở dữ liệu (chỉ xem được sau khi đăng nhập), gồm cả máy đã ngừng dùng để tra tên cho báo cáo cũ
    const { data, error } = await sb.from('machines').select('code,name,section,active,images').order('code').limit(5000);
    if (!error && data) { rows = data; try { localStorage.setItem('machines_v4', JSON.stringify(data)); } catch (e) {} }
  } catch (e) {}
  if (!rows) { try { rows = JSON.parse(localStorage.getItem('machines_v4') || 'null'); } catch (e) {} }   // bản đã lưu khi mạng yếu
  (rows || []).forEach(m => { if (m.code && !_machines.byCode.has(m.code.toUpperCase())) { _machines.byCode.set(m.code.toUpperCase(), m); if (m.active !== false) _machines.list.push(m); } });
  _machines.sections = [...new Set(_machines.list.map(m => m.section).filter(Boolean))].sort();
  return _machines;
}
const mInfo = code => _machines ? _machines.byCode.get(String(code || '').trim().toUpperCase()) : undefined;
/* Tên máy và bộ phận lưu sẵn trong báo cáo; nếu thiếu thì tra theo danh mục hiện tại */
const mName = r => r.machine_name || (mInfo(r.system_name) && mInfo(r.system_name).name) || '';
const mSect = r => r.section || (mInfo(r.system_name) && mInfo(r.system_name).section) || '';
const machLabel = code => { const m = mInfo(code); return m ? `${code} — ${m.name}` : code; };

async function signedUrl(path) {
  const { data, error } = await sb.storage.from(CFG.BUCKET).createSignedUrl(path, 600);
  return error ? null : data.signedUrl;
}

/* Mật khẩu: tối thiểu 10 ký tự; thanh đo độ mạnh */
const PW_MIN = 10;
function pwScore(p) { let n = 0; if (p.length >= PW_MIN) n++; if (p.length >= 14) n++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++; if (/\d/.test(p)) n++; if (/[^A-Za-z0-9]/.test(p)) n++; return Math.min(n, 4); }
function pwMeter(input, bar) {
  const upd = () => { const sc = pwScore(input.value), w = input.value ? Math.max(sc, 1) * 25 : 0; bar.style.width = w + '%'; bar.style.background = sc <= 1 ? 'var(--bad)' : sc === 2 ? 'var(--warn)' : 'var(--ok)'; };
  input.addEventListener('input', upd); upd();
}
const pwError = p => p.length < PW_MIN ? `Mật khẩu cần ít nhất ${PW_MIN} ký tự.` : (/^\d+$/.test(p) || /^(.)\1+$/.test(p)) ? 'Mật khẩu quá dễ đoán.' : '';

/* Đường dẫn ảnh (https tuyệt đối). Cách nhau bằng | (khuyên dùng), dấu ; hoặc xuống dòng; vẫn nhận dấu phẩy nếu ngay sau là https:// */
function splitUrls(s) {
  const raw = String(s || '').split(/\s*[|;\n\r]+\s*|\s*,\s*(?=https?:\/\/)|\s+(?=https?:\/\/)/).map(x => x.trim()).filter(Boolean);
  const ok = [], bad = [];
  raw.forEach(u => { if (/^https:\/\/[^\s]+$/i.test(u) && u.length <= 2000) { if (!ok.includes(u)) ok.push(u); } else bad.push(u); });
  return { ok: ok.slice(0, 10), bad, over: Math.max(0, ok.length - 10) };
}
const mLink = c => `<a href="machine.html?code=${encodeURIComponent(c)}" onclick="event.stopPropagation()">${esc(c)}</a>`;
const pLink = c => c ? `<a href="part.html?code=${encodeURIComponent(c)}" onclick="event.stopPropagation()">${esc(c)}</a>` : '—';
const thumb = (urls, alt) => `<img class="thumb" loading="lazy" referrerpolicy="no-referrer" src="${esc((urls && urls[0]) || NOIMG)}" alt="${esc(alt || '')}">`;
const likeEsc = s => String(s || '').replace(/[\\%_]/g, c => '\\' + c);
function csvDownload(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
/* Thư viện ảnh có ảnh lớn, ảnh nhỏ và xem toàn màn hình */
function gallery(el, urls, alt) {
  const L = urls && urls.length ? urls : [];
  const first = L[0] || NOIMG;
  el.innerHTML = `<img class="main" referrerpolicy="no-referrer" src="${esc(first)}" alt="${esc(alt || '')}">` + (L.length > 1 ? `<div class="thumbs">${L.map((u, i) => `<img referrerpolicy="no-referrer" loading="lazy" class="${i ? '' : 'on'}" data-i="${i}" src="${esc(u)}" alt="Ảnh ${i + 1}">`).join('')}</div>` : '');
  const main = el.querySelector('.main');
  el.querySelectorAll('.thumbs img').forEach(t => t.onclick = () => { main.src = L[+t.dataset.i]; main.dataset.fb = ''; el.querySelectorAll('.thumbs img').forEach(x => x.classList.toggle('on', x === t)); });
  main.onclick = () => { let lb = document.querySelector('.lightbox'); if (!lb) { lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = '<img alt="">'; lb.onclick = () => lb.classList.remove('show'); document.body.appendChild(lb); document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('show'); }); } const im = lb.querySelector('img'); im.dataset.fb = ''; im.src = main.src; lb.classList.add('show'); };
}
