/* Khung chung: header, menu, thông báo thời gian thực, màn hình chờ kích hoạt, đăng ký service worker. Không phụ thuộc thư viện nào. */
(function () {
  const SRC = document.currentScript && document.currentScript.src;
  const rel = f => SRC ? new URL(f, SRC).href : f;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r = document) => r.querySelector(s);
  const NOIMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240"><rect width="320" height="240" fill="#e9edf1"/><g fill="none" stroke="#9aa7b4" stroke-width="8" stroke-linejoin="round"><rect x="90" y="70" width="140" height="100" rx="10"/><circle cx="130" cy="105" r="12"/><path d="M96 160l45-38 30 24 22-18 31 32"/></g><text x="160" y="205" font-family="Arial,sans-serif" font-size="22" fill="#7d8a97" text-anchor="middle">No image</text></svg>');
  document.addEventListener('error', e => { const i = e.target; if (i && i.tagName === 'IMG' && !i.dataset.fb) { i.dataset.fb = '1'; i.src = NOIMG; } }, true);   // ảnh lỗi hoặc link hỏng: thay bằng ảnh mặc định
  const ICON = { report_created: '➕', report_approved: '✅', report_rejected: '⛔', report_updated: '✏️', report_resubmitted: '🔁', report_deleted: '🗑️', parts_changed: '🔧', machines_changed: '🏭', user_pending: '👤', user_activated: '🎉' };
  const ago = d => { const s = (Date.now() - new Date(d)) / 1000; if (s < 60) return 'vừa xong'; if (s < 3600) return Math.floor(s / 60) + ' phút trước'; if (s < 86400) return Math.floor(s / 3600) + ' giờ trước'; if (s < 604800) return Math.floor(s / 86400) + ' ngày trước'; return new Date(d).toLocaleDateString('vi-VN'); };
  let state = { feedTimer: 0, channel: null, onclose: [] };

  function toast(msg, ms = 3200) {
    let t = $('#gh-toast');
    if (!t) { t = document.createElement('div'); t.id = 'gh-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms);
  }
  function setTheme(t) {
    if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    try { t ? localStorage.setItem('theme', t) : localStorage.removeItem('theme'); } catch (e) {}
  }
  function items(admin) {
    return [
      ['index.html', 'Tổng quan', '📊', 'index'], ['incidents.html', 'Danh sách sự cố', '📋', 'list'], ['bao-cao-ky-thuat.html', 'Báo cáo mới', '➕', 'new'],
      ...(admin ? [['approvals.html', 'Duyệt báo cáo', '✅', 'approvals'], ['parts.html?tab=catalog', 'Danh mục linh kiện', '🔧', 'partscat'], ['parts.html?tab=usage', 'Chi phí linh kiện', '💰', 'partsuse'], ['machines.html', 'Danh mục máy', '🏭', 'machines'], ['users.html', 'Người dùng và nhật ký', '👥', 'users']] : []),
      ['profile.html', 'Hồ sơ của tôi', '👤', 'profile']];
  }
  function closeMenus() { document.querySelectorAll('.gh-menu').forEach(m => m.hidden = true); }
  function mount(o) {
    const { client, profile = {}, active = '', tool = false } = o;
    document.documentElement.classList.remove('gh-wait');
    document.body.classList.add('gh-boot');   // dựng menu ngay, không chạy hiệu ứng trượt
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('gh-boot')));
    const admin = profile.role === 'admin', me = o.user && o.user.id;
    document.body.classList.add('gh'); document.body.classList.toggle('gh-tool', !!tool);
    ['gh-top', 'gh-side', 'gh-tabs', 'gh-ov'].forEach(c => { const e = document.querySelector('.' + c); if (e) e.remove(); });
    const name = profile.full_name || profile.email || '';
    const ini = (name.trim().split(/\s+/).slice(-1)[0] || '?').charAt(0).toUpperCase();
    const nav = items(admin);
    const top = document.createElement('header'); top.className = 'gh-top'; top.setAttribute('role', 'banner');
    top.innerHTML = `<button class="gh-burger" type="button" aria-label="Mở menu" aria-expanded="false">☰</button>
      <a class="gh-brand" href="index.html"><span>Quản lý sự cố</span></a>
      <div class="gh-title">${esc(o.title || '')}</div>
      <div class="gh-right"><span class="gh-net" hidden>Ngoại tuyến</span>${o.anon ? `<a class="gh-ib" href="signin.html?next=${encodeURIComponent(location.pathname.split('/').pop() + location.search)}" style="text-decoration:none;color:inherit;font-size:14px">Đăng nhập</a>` : `
        <div class="gh-dd"><button class="gh-ib" id="gh-bell" type="button" aria-label="Thông báo" aria-haspopup="true">🔔<b class="gh-badge" hidden>0</b></button>
          <div class="gh-menu gh-feed" id="gh-feedm" hidden><div class="gh-fh"><span>Thông báo</span><span><button type="button" id="gh-allread">Đánh dấu đã đọc</button></span></div><div id="gh-flist"><div class="gh-empty">Đang tải...</div></div>
            <hr><button class="gh-mi" type="button" id="gh-notify" hidden>Bật thông báo trên trình duyệt</button><a href="activity.html">Xem tất cả hoạt động</a></div></div>
        <div class="gh-dd"><button class="gh-ib" id="gh-ubtn" type="button" aria-label="Tài khoản" aria-haspopup="true"><span class="gh-av">${esc(ini)}</span><span class="gh-uname">${esc(name)}</span></button>
          <div class="gh-menu" id="gh-um" hidden><span class="gh-lbl">${esc(name)}<br>${admin ? 'Quản trị viên' : 'Nhân viên'}</span><a href="profile.html">Hồ sơ và cài đặt</a><hr><span class="gh-lbl">Giao diện</span>
            <div class="gh-theme"><button type="button" data-t="">Hệ thống</button><button type="button" data-t="light">Sáng</button><button type="button" data-t="dark">Tối</button></div><hr>
            <button class="gh-mi" type="button" id="gh-out">Đăng xuất</button></div></div>`}</div>`;
    const side = document.createElement('nav'); side.className = 'gh-side'; side.setAttribute('aria-label', 'Điều hướng chính');
    side.innerHTML = nav.map(([h, t, ic, k]) => `<a href="${h}" data-k="${k}" class="${k === active ? 'on' : ''}"${k === active ? ' aria-current="page"' : ''}><span class="gh-ic">${ic}</span><span class="t">${t}</span></a>`).join('') +
      `<div class="gh-sp"></div><a href="../"><span class="gh-ic">🏠</span><span class="t">Về trang Manages</span></a><div class="gh-sub">${esc(name)}</div>`;
    const ov = document.createElement('div'); ov.className = 'gh-ov';
    const tabs = document.createElement('nav'); tabs.className = 'gh-tabs'; tabs.setAttribute('aria-label', 'Điều hướng nhanh');
    const t4 = admin ? ['approvals.html', 'Duyệt', '✅', 'approvals'] : ['profile.html', 'Hồ sơ', '👤', 'profile'];
    tabs.innerHTML = [['index.html', 'Tổng quan', '📊', 'index'], ['incidents.html', 'Danh sách', '📋', 'list']].map(([h, t, ic, k]) => `<a href="${h}" data-k="${k}" class="${k === active ? 'on' : ''}"><span class="gh-ic">${ic}</span>${t}</a>`).join('') +
      `<a class="gh-plus" href="bao-cao-ky-thuat.html" aria-label="Báo cáo mới"><span class="gh-ic">＋</span></a>` +
      `<a href="${t4[0]}" data-k="${t4[3]}" class="${t4[3] === active ? 'on' : ''}"><span class="gh-ic">${t4[2]}</span>${t4[1]}</a><button type="button" id="gh-more"><span class="gh-ic">☰</span>Menu</button>`;
    document.body.prepend(top); document.body.append(side, ov, tabs);
    // sự kiện
    const open = v => { document.body.classList.toggle('gh-open', v); $('.gh-burger').setAttribute('aria-expanded', v); };
    let hideT = 0; const wide = () => matchMedia('(min-width:1024px)').matches;
    const docked = () => matchMedia('(min-width:1280px)').matches;   // màn hình đủ rộng: mọi trang, kể cả trang báo cáo, ghim menu bên trái
    const collapsedKey = 'gh-collapsed';
    const readCollapsed = () => { try { return localStorage.getItem(collapsedKey) === '1'; } catch (e) { return false; } };
    const arm = ms => { clearTimeout(hideT); if (tool && wide() && !docked()) hideT = setTimeout(() => { if (!side.matches(':hover') && !document.querySelector('.gh-menu:not([hidden])')) open(false); }, ms); };
    const refit = () => { window.dispatchEvent(new Event('resize')); setTimeout(() => window.dispatchEvent(new Event('resize')), 260); };   // để tờ A4 co giãn theo chỗ còn lại
    const layout = () => {
      const b = document.body;
      if (wide() && (!tool || docked())) open(false);
      if (!tool) b.classList.toggle('gh-collapsed', wide() && readCollapsed());
      else b.classList.toggle('gh-docked', docked() && !readCollapsed());
    };
    layout();
    $('.gh-burger').onclick = () => {
      if (wide() && (!tool || docked())) {   // máy tính: ghim hoặc thu gọn menu (nhớ lựa chọn, dùng chung cho mọi trang)
        const c = tool ? document.body.classList.contains('gh-docked') : !document.body.classList.contains('gh-collapsed');
        try { localStorage.setItem(collapsedKey, c ? '1' : ''); } catch (e) {}
        layout(); refit(); return;
      }
      const v = !document.body.classList.contains('gh-open'); open(v); if (v) arm(4000);
    };
    $('#gh-more').onclick = () => open(true); ov.onclick = () => open(false);
    window.addEventListener('resize', layout);
    if (tool) {   // màn hình 1024 đến 1279px: menu hiện khi vào trang rồi tự ẩn, di chuột sát mép trái để hiện lại. Máy tính bảng, điện thoại: bấm ☰
      const edge = document.createElement('div'); edge.className = 'gh-edge'; document.body.appendChild(edge);
      edge.addEventListener('mouseenter', () => { if (wide() && !docked()) { open(true); arm(4000); } });
      side.addEventListener('mouseenter', () => clearTimeout(hideT)); side.addEventListener('mouseleave', () => arm(900));
      document.addEventListener('click', e => { if (wide() && !docked() && !e.target.closest('.gh-side,.gh-burger')) open(false); });
      if (wide() && !docked()) { open(true); arm(3500); }
    }
    side.addEventListener('click', e => { if (e.target.closest('a')) open(false); });
    if (o.anon) { const n = () => { $('.gh-net').hidden = navigator.onLine; }; window.addEventListener('online', n); window.addEventListener('offline', n); n(); return; }
    const dd = (btn, menu) => { $(btn).onclick = e => { e.stopPropagation(); const m = $(menu), was = m.hidden; closeMenus(); m.hidden = !was; }; };
    dd('#gh-bell', '#gh-feedm'); dd('#gh-ubtn', '#gh-um');
    document.addEventListener('click', e => { if (!e.target.closest('.gh-menu')) closeMenus(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenus(); open(false); } });
    const cur = (profile.settings && profile.settings.theme) || (function () { try { return localStorage.getItem('theme') || ''; } catch (e) { return ''; } })();
    document.querySelectorAll('.gh-theme button').forEach(b => { b.classList.toggle('on', b.dataset.t === cur); b.onclick = async () => {
      setTheme(b.dataset.t); document.querySelectorAll('.gh-theme button').forEach(x => x.classList.toggle('on', x === b));
      if (client && me) { const s = Object.assign({}, profile.settings || {}, { theme: b.dataset.t }); profile.settings = s; client.from('profiles').update({ settings: s }).eq('id', me).then(() => {}); } }; });
    $('#gh-out').onclick = async () => { try { localStorage.removeItem('navp'); } catch (e) {} if (client) await client.auth.signOut(); location.href = 'signin.html'; };
    const net = () => { $('.gh-net').hidden = navigator.onLine; };
    window.addEventListener('online', () => { net(); toast('Đã có mạng trở lại'); }); window.addEventListener('offline', () => { net(); toast('Mất kết nối mạng. Bản nháp vẫn được lưu trên máy.', 5000); }); net();
    if (client && me) { feed(client, me, profile); if (admin) pendingBadge(client); }
  }
  async function pendingBadge(client) {
    const { count } = await client.from('incidents').select('id', { count: 'exact', head: true }).eq('approval', 'pending');
    if (!count) return;
    document.querySelectorAll('.gh-side a[data-k="approvals"]').forEach(a => a.insertAdjacentHTML('beforeend', `<b class="gh-b">${count}</b>`));
    document.querySelectorAll('.gh-tabs a[data-k="approvals"]').forEach(a => a.insertAdjacentHTML('beforeend', `<b class="gh-b">${count}</b>`));
  }
  function feed(client, me, profile) {
    let list = [], seen = new Date(profile.notif_seen_at || 0);
    const badge = $('#gh-bell .gh-badge');
    const render = () => {
      const un = list.filter(i => new Date(i.at) > seen && i.actor !== me).length;
      badge.hidden = !un; badge.textContent = un > 99 ? '99+' : un;
      $('#gh-flist').innerHTML = list.length ? list.slice(0, 20).map(i => `<a class="gh-fi ${new Date(i.at) > seen && i.actor !== me ? 'new' : ''}" href="${esc(i.url || 'activity.html')}"><span class="gh-ic">${ICON[i.kind] || '🔔'}</span><div><b>${esc(i.title)}</b><span>${esc(i.body || '')}</span><small>${ago(i.at)}</small></div></a>`).join('') : '<div class="gh-empty">Chưa có thông báo.</div>';
    };
    const load = async () => { const { data } = await client.from('activity_feed').select('id,at,kind,actor,actor_name,title,body,url').order('at', { ascending: false }).limit(30); if (data) { list = data; render(); } };
    const upsert = r => { list = [r, ...list.filter(x => x.id !== r.id)].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 30); render(); };
    $('#gh-allread').onclick = async () => { seen = new Date(); render(); await client.from('profiles').update({ notif_seen_at: seen.toISOString() }).eq('id', me); };
    $('#gh-bell').addEventListener('click', () => { if (!$('#gh-feedm').hidden) load(); });
    const nb = $('#gh-notify');
    if ('Notification' in window && Notification.permission === 'default') { nb.hidden = false; nb.onclick = async () => { const p = await Notification.requestPermission(); nb.hidden = p !== 'default'; if (p === 'granted') toast('Đã bật thông báo trên trình duyệt'); }; }
    load();
    try {
      if (state.channel) client.removeChannel(state.channel);
      state.channel = client.channel('gh-feed-' + me).on('postgres_changes', { event: '*', schema: 'public', table: 'activity_feed' }, p => {
        const r = p.new; if (!r || !r.id || !r.title) return; upsert(r);
        if (r.actor !== me) { toast('🔔 ' + r.title); if ('Notification' in window && Notification.permission === 'granted' && document.hidden) try { new Notification(r.title, { body: r.body || '' }); } catch (e) {} }
      }).subscribe();
    } catch (e) {}
    clearInterval(state.feedTimer); state.feedTimer = setInterval(() => { if (!document.hidden && navigator.onLine) load(); }, 90000);
  }
  function gate(status, client) {
    document.documentElement.classList.remove('gh-wait');
    document.body.innerHTML = '';
    const g = document.createElement('div'); g.className = 'gh-gate';
    const dis = status === 'disabled';
    g.innerHTML = `<div><h1>${dis ? 'Tài khoản đã bị khóa' : 'Tài khoản đang chờ duyệt'}</h1>
      <p>${dis ? 'Hãy liên hệ quản trị viên để được hỗ trợ.' : 'Tài khoản của bạn đã được tạo thành công. Quản trị viên sẽ kiểm tra và cấp quyền sử dụng. Bạn không cần làm gì thêm và không cần xác nhận email.'}</p>
      ${dis ? '' : '<p class="gh-sm">Trang tự kiểm tra mỗi 15 giây và sẽ vào hệ thống ngay khi tài khoản được duyệt.</p>'}
      <p class="gh-sm" id="g-who"></p>
      ${dis ? '' : '<button class="p" id="g-re" type="button">Kiểm tra lại</button>'}<button id="g-out" type="button">Đăng xuất</button></div>`;
    document.body.appendChild(g); document.body.classList.remove('gh');
    const re = $('#g-re'); if (re) re.onclick = () => location.reload();
    $('#g-out').onclick = async () => { try { localStorage.removeItem('navp'); } catch (e) {} if (client) await client.auth.signOut(); location.href = 'signin.html'; };
    if (client) {
      client.auth.getUser().then(({ data }) => { const u = data && data.user; if (u && u.email) $('#g-who').textContent = 'Tài khoản: ' + u.email; });
      const check = async () => {   // được duyệt thì vào hệ thống ngay
        try { const { data: { user } } = await client.auth.getUser(); if (!user) return;
          const { data } = await client.from('profiles').select('status').eq('id', user.id).maybeSingle();
          if (data && data.status === 'active') { try { const c = JSON.parse(localStorage.getItem('navp') || 'null'); if (c) { c.s = 'active'; localStorage.setItem('navp', JSON.stringify(c)); } } catch (e) {} location.reload(); } } catch (e) {}
      };
      setTimeout(check, 1200); setInterval(check, 15000);
    }
  }
  // PWA: manifest và service worker (chạy được khi mạng yếu hoặc mất mạng)
  (function pwa() {
    const h = document.head;
    if (!$('link[rel="manifest"]')) { const l = document.createElement('link'); l.rel = 'manifest'; l.href = rel('manifest.webmanifest'); h.appendChild(l); }
    if (!$('meta[name="theme-color"]')) { const m = document.createElement('meta'); m.name = 'theme-color'; m.content = '#1d4f91'; h.appendChild(m); }
    if (!$('link[rel="apple-touch-icon"]')) { const l = document.createElement('link'); l.rel = 'apple-touch-icon'; l.href = rel('icon-192.png'); h.appendChild(l); }
    if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost')
      window.addEventListener('load', () => navigator.serviceWorker && navigator.serviceWorker.register(rel('sw.js')).catch(() => {}));
  })();
  function setActive(k) { document.querySelectorAll('.gh-side a[data-k],.gh-tabs a[data-k]').forEach(a => { const on = a.dataset.k === k; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }); }
  window.NOIMG = NOIMG;
  window.GH = { mount, gate, toast, setTheme, esc, ago, setActive, NOIMG };
})();
