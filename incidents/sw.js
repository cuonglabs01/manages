/* Service worker: mở nhanh và chạy được khi mạng yếu. Không lưu dữ liệu từ Supabase (luôn lấy mới, có quyền theo người dùng). */
const V = 'sc-v11';
const SHELL = ['index.html', 'incidents.html', 'approvals.html', 'profile.html', 'parts.html', 'machines.html', 'machine.html', 'part.html', 'users.html', 'forgot.html', 'reset.html', 'activity.html', 'bao-cao-ky-thuat.html', 'signin.html',
  'app.css', 'shell.css', 'shell.js', 'common.js', 'config.js', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
const CDN = /^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;
function timeout(p, ms) { return new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); }); }
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.hostname.endsWith('.supabase.co') || u.hostname.includes('translate.googleapis.com')) return;   // dữ liệu: không lưu
  if (u.origin === location.origin) {
    // trang, mã nguồn: ưu tiên mạng (luôn mới), quá 4 giây hoặc mất mạng thì dùng bản đã lưu
    e.respondWith((async () => {
      const c = await caches.open(V);
      try { const res = await timeout(fetch(r), 4000); if (res.ok) c.put(r, res.clone()); return res; }
      catch (err) { const hit = await c.match(r, { ignoreSearch: true }); if (hit) return hit; throw err; }
    })());
  } else if (CDN.test(r.url)) {
    // thư viện ngoài: dùng bản đã lưu, cập nhật ngầm
    e.respondWith((async () => {
      const c = await caches.open(V), hit = await c.match(r);
      const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })());
  }
});
