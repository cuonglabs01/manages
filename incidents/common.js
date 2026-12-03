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
  if (f === 'index.html') return 'index';
  if (f === 'bao-cao-ky-thuat.html') return 'new';
  if (f === 'incidents.html' || f === 'incident-detail.html') return 'list';
  if (f === 'approvals.html') return 'approvals';
  if (f === 'parts.html') return 'parts';
  if (f === 'profile.html') return 'profile';
  return '';
}

function renderNav(profile, active) {
  const shell = $('.shell');
  if (!shell) return;
  const old = $('.side'); if (old) old.remove();
  active = active || pageKey();
  const items = [
    ['index.html', 'Tổng quan', 'index'],
    ['incidents.html', 'Danh sách sự cố', 'list'],
    ['bao-cao-ky-thuat.html', 'Báo cáo sự cố mới', 'new'],
    ...(profile.role === 'admin' ? [['approvals.html', 'Duyệt và tồn đọng', 'approvals'], ['parts.html', 'Linh kiện và chi phí', 'parts']] : []),
    ['profile.html', 'Hồ sơ của tôi', 'profile']
  ];
  const el = document.createElement('nav');
  el.className = 'side';
  el.setAttribute('aria-label', 'Điều hướng chính');
  el.innerHTML = `<div class="brand">Quản lý sự cố</div>` +
    items.map(([h, t, k]) => `<a href="${h}" class="${k === active ? 'on' : ''}">${t}</a>`).join('') +
    `<a href="../">Về trang Manages</a>
     <div class="who"><b>${esc(profile.full_name || profile.email || '')}</b>${profile.role === 'admin' ? 'Quản trị viên' : profile.role ? 'Nhân viên' : ''}
     <button id="signout" type="button">Đăng xuất</button></div>`;
  shell.prepend(el);
  $('#signout').onclick = async () => { try { localStorage.removeItem('navp'); } catch (e) {} await sb.auth.signOut(); location.href = 'signin.html'; };
}

/* Vẽ menu ngay khi trang tải, dùng thông tin đã lưu lần trước, để nội dung không bị giật */
document.addEventListener('DOMContentLoaded', () => {
  if (!$('.shell') || $('.side')) return;
  let c = null; try { c = JSON.parse(localStorage.getItem('navp') || 'null'); } catch (e) {}
  renderNav(c ? { full_name: c.n, role: c.r } : { role: 'staff' }, pageKey());
});

async function requireAuth(opts = {}) {
  if (configBanner()) return never();
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    location.href = 'signin.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search);
    return never();
  }
  const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  const profile = data || { id: session.user.id, email: session.user.email, role: 'staff', settings: {} };
  if (opts.admin && profile.role !== 'admin') { location.href = 'index.html'; return never(); }
  profile.settings = profile.settings || {};
  applyTheme(profile.settings.theme);
  try { localStorage.setItem('navp', JSON.stringify({ n: profile.full_name || profile.email || '', r: profile.role })); } catch (e) {}
  renderNav(profile, opts.active);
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

/* Danh sách máy: ../data/machine-list.csv (cột: Machine code, Machine name, Section) */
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
  try {
    const res = await fetch('../data/machine-list.csv', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    const rows = parseCSV(await res.text());
    const h = rows.shift().map(x => x.trim().toLowerCase());
    const ic = Math.max(0, h.indexOf('machine code')), inm = h.indexOf('machine name') < 0 ? 1 : h.indexOf('machine name'), isc = h.indexOf('section') < 0 ? 2 : h.indexOf('section');
    rows.forEach(r => {
      const m = { code: (r[ic] || '').trim(), name: (r[inm] || '').trim(), section: (r[isc] || '').trim() };
      if (m.code && !_machines.byCode.has(m.code.toUpperCase())) { _machines.list.push(m); _machines.byCode.set(m.code.toUpperCase(), m); }
    });
    _machines.sections = [...new Set(_machines.list.map(m => m.section).filter(Boolean))].sort();
  } catch (e) { console.warn('Không đọc được data/machine-list.csv', e); }
  return _machines;
}
const mInfo = code => _machines ? _machines.byCode.get(String(code || '').trim().toUpperCase()) : undefined;
const machLabel = code => { const m = mInfo(code); return m ? `${code} — ${m.name}` : code; };

async function signedUrl(path) {
  const { data, error } = await sb.storage.from(CFG.BUCKET).createSignedUrl(path, 600);
  return error ? null : data.signedUrl;
}
