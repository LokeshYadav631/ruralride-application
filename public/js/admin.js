'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = (p) => '₹' + ((p || 0) / 100).toFixed(2);
const RR = window.RR;
let token = localStorage.atoken, tab = 'dash', timer, cfg = {}, liveMap = null;
const toast = (m) => { const e = $('#toast'); e.textContent = m; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 3200); };
async function raw(method, url, body, auth = true) {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json', ...(auth && token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return r;
}
async function api(method, path, body) {
  const r = await raw(method, '/api/admin' + path, body), d = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 || r.status === 403) { localStorage.removeItem('atoken'); token = null; if (!$('.login')) loginView(); } toast(d.error || 'Error'); throw new Error(d.error); }
  return d;
}

// ---------- login: email OTP (or phone) + admin password ----------
function loginView(step = 1, ctx = {}) {
  clearInterval(timer);
  const tab_ = ctx.tab || (cfg.email_login === false ? 'phone' : 'email');
  $('#root').innerHTML = `<div class="login card"><div class="brand"><div class="logo" style="font-size:48px">🛡️</div><h1>Admin sign in</h1></div>
  ${step === 1 ? `<div class="tabs"><button class="${tab_ === 'email' ? 'on' : ''}" onclick="loginView(1,{tab:'email'})">✉️ Email</button><button class="${tab_ === 'phone' ? 'on' : ''}" onclick="loginView(1,{tab:'phone'})">📱 Mobile</button></div>
    <input id="id" placeholder="${tab_ === 'email' ? 'Admin email' : 'Admin mobile'}" ${tab_ === 'email' ? 'type="email"' : 'inputmode="numeric"'}><button class="btn" onclick="sendOtp('${tab_}')">Send code</button>`
    : `<p class="muted">Code sent to <b>${esc(ctx.id)}</b></p><input id="cd" placeholder="6-digit code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"><input id="pw" type="password" placeholder="Admin password">
    ${ctx.dev ? `<div class="devhint" onclick="$('#cd').value='${ctx.dev}'">🧪 DEV code: ${ctx.dev}</div>` : ''}<button class="btn" onclick="verify('${ctx.tab}','${esc(ctx.id)}')">Sign in</button>`}</div>`;
}
async function sendOtp(tb) {
  const id = $('#id').value.trim(), r = await raw('POST', tb === 'email' ? '/api/auth/email/otp' : '/api/auth/otp', tb === 'email' ? { email: id } : { phone: id }, false), d = await r.json();
  if (!r.ok) return toast(d.error); loginView(2, { tab: tb, id, dev: d.dev_otp });
}
async function verify(tb, id) {
  const body = { code: $('#cd').value.trim(), admin_password: $('#pw').value, ...(tb === 'email' ? { email: id } : { phone: id }) };
  const r = await raw('POST', tb === 'email' ? '/api/auth/email/verify' : '/api/auth/verify', body, false), d = await r.json();
  if (!r.ok) return toast(d.error); if (!d.user || d.user.role !== 'admin') return toast('Not an admin account');
  token = d.token; localStorage.atoken = token; shell();
}

// ---------- shell ----------
const TABS = { dash: ['📊', 'Dashboard'], kyc: ['🪪', 'KYC'], veh: ['🏍', 'Vehicles'], users: ['👥', 'Users'], trips: ['🗓', 'Trips'], orders: ['🎫', 'Orders'], pay: ['💳', 'Payments'], inc: ['🚨', 'Safety'], dis: ['⚖️', 'Disputes'], promo: ['🎁', 'Promo codes'], set: ['⚙️', 'Settings'], audit: ['📜', 'Audit'], bc: ['📣', 'Broadcast'] };
function shell() {
  $('#root').innerHTML = `<div class="shell"><aside><h1>🏍 RuralRide Admin</h1>${Object.entries(TABS).map(([k, [i, v]]) => `<button data-t="${k}" onclick="go('${k}')"><span>${i}</span>${v}<span class="dot" id="d_${k}" style="display:none"></span></button>`).join('')}<button onclick="localStorage.removeItem('atoken');location.reload()">🚪 Logout</button></aside><div class="content" id="m"></div></div>`;
  go(tab);
}
function go(t) { tab = t; document.querySelectorAll('aside button[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === t)); clearInterval(timer); liveMap = null; views[t](); if (t === 'dash') timer = setInterval(() => views.dash(true), 15000); }
const table = (cols, rows, act) => `<div class="wrap"><table><tr>${cols.map((c) => `<th>${c[0]}</th>`).join('')}${act ? '<th></th>' : ''}</tr>${rows.map((r) => `<tr>${cols.map((c) => `<td>${c[2] ? c[2](r) : esc(r[c[1]])}</td>`).join('')}${act ? `<td>${act(r)}</td>` : ''}</tr>`).join('') || '<tr><td>Nothing here</td></tr>'}</table></div>`;
const set = (h) => ($('#m').innerHTML = h);
const pill = (v, ok) => `<span class="pill ${ok ? '' : 'w'}">${esc(v)}</span>`;
async function download(what) {
  const r = await raw('GET', '/api/admin/export/' + what); if (!r.ok) return toast('Export failed');
  const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = `ruralride-${what}.csv`; a.click(); URL.revokeObjectURL(a.href);
}

// ---------- charts (dependency-free SVG) ----------
function lineChart(days, series) {
  const W = 640, H = 200, p = { l: 34, r: 10, t: 12, b: 24 }, n = days.length, mx = Math.max(1, ...series.flatMap((s) => days.map((d) => d[s.k] / (s.div || 1))));
  const x = (i) => p.l + (i * (W - p.l - p.r)) / Math.max(1, n - 1), y = (v) => H - p.b - (v / mx) * (H - p.t - p.b);
  const grid = [0, 0.5, 1].map((f) => `<line class="grid" x1="${p.l}" x2="${W - p.r}" y1="${y(mx * f)}" y2="${y(mx * f)}"/><text x="2" y="${y(mx * f) + 3}">${Math.round(mx * f)}</text>`).join('');
  const lines = series.map((s, si) => { const pts = days.map((d, i) => [x(i), y(d[s.k] / (s.div || 1))]), path = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
    return `<defs><linearGradient id="g${si}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.c}" stop-opacity=".35"/><stop offset="1" stop-color="${s.c}" stop-opacity="0"/></linearGradient></defs><path d="${path} L${x(n - 1)} ${H - p.b} L${x(0)} ${H - p.b} Z" fill="url(#g${si})"/><path d="${path}" fill="none" stroke="${s.c}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${pts.map((q) => `<circle cx="${q[0]}" cy="${q[1]}" r="3" fill="${s.c}"/>`).join('')}`; }).join('');
  const ticks = days.map((d, i) => (i % Math.ceil(n / 7) === 0 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${d.d.slice(5)}</text>` : '')).join('');
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" width="100%">${grid}${lines}${ticks}</svg><div class="legend">${series.map((s) => `<span><i style="background:${s.c}"></i>${s.n}</span>`).join('')}</div>`;
}
const hbars = (rows, label, val, fmt = (v) => v) => { const mx = Math.max(1, ...rows.map((r) => r[val])); return `<div class="bars">${rows.map((r) => `<div class="row"><span style="background:none;height:auto;animation:none;margin:0;font-size:14px">${esc(label(r))}</span><b>${fmt(r[val])}</b></div><span style="width:${(r[val] / mx) * 100}%"></span>`).join('') || '<p class="muted">No data yet</p>'}</div>`; };

const views = {
  async dash(quiet) {
    const [s, a] = await Promise.all([api('GET', '/stats'), api('GET', '/analytics?days=14')]);
    const k = (c, i, n, l) => `<div class="kpi ${c}" data-i="${i}"><b>${n}</b><span>${l}</span></div>`;
    for (const [id, n] of [['kyc', s.pending_kyc + s.pending_vehicles], ['inc', s.open_incidents], ['dis', s.open_disputes]]) { const d = $('#d_' + id); if (d) { d.style.display = n ? '' : 'none'; d.textContent = n; } }
    if (quiet && liveMap) return updateLive(s);
    set(`<div class="kpis">${k('k1', '👥', s.users, 'Users')}${k('k2', '🏍', s.riders, 'Riders')}${k('k3', '🧍', s.passengers, 'Passengers')}${k('k4', '🚨', s.open_incidents, 'Open SOS')}${k('k5', '🛣️', s.active_trips, 'Live trips')}${k('k6', '✅', s.completed_orders, 'Completed')}${k('k1', '💰', rs(s.gmv), 'GMV')}${k('k2', '🏦', rs(s.revenue), 'Platform revenue')}${k('k3', '🪪', s.pending_kyc, 'KYC pending')}${k('k4', '⚖️', s.open_disputes, 'Open disputes')}</div>
    <div class="two"><div class="card"><h3>Bookings per day</h3>${lineChart(a.days, [{ k: 'rides', n: 'Rides', c: '#10b981' }, { k: 'parcels', n: 'Parcels', c: '#f59e0b' }, { k: 'passengers', n: 'New passengers', c: '#6366f1' }, { k: 'riders', n: 'New riders', c: '#ec4899' }])}</div>
    <div class="card"><h3>Revenue per day (₹)</h3>${lineChart(a.days, [{ k: 'revenue', n: 'Platform revenue', c: '#8b5cf6', div: 100 }, { k: 'gmv', n: 'GMV', c: '#06b6d4', div: 100 }])}<p class="muted">Request acceptance rate: <b>${a.accept_rate}%</b></p></div></div>
    <div class="card"><h3>🗺 Live operations</h3><div id="lmap" class="map"></div><p class="muted">🏍 live trips • 🚨 open SOS <span id="lcount"></span></p></div>
    <div class="two"><div class="card"><h3>🏆 Top riders</h3>${hbars(a.top_riders, (r) => r.name || 'Rider', 'n', (v) => v + ' trips')}</div><div class="card"><h3>🛣 Popular routes</h3>${hbars(a.top_routes, (r) => r.src_name + ' → ' + r.dst_name, 'n', (v) => v + ' bookings')}</div></div>
    <h3>Live trips</h3>${table([['Trip', 'id'], ['Rider', 'rider'], ['Route', null, (r) => esc(r.src_name + ' → ' + r.dst_name)], ['Status', 'status'], ['Last position', null, (r) => (r.lat ? `<a target="_blank" rel="noopener" href="${RR.maps.pinUrl(r)}">${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}</a> ${esc(r.last_ts || '')}` : '-')]], s.live)}`);
    initLive(s);
  },
  async kyc() {
    const us = await api('GET', '/users?kyc=pending'), details = await Promise.all(us.map((u) => api('GET', '/users/' + u.id)));
    set(`<h2>🪪 KYC review</h2>${details.map((u) => `<div class="card"><b>${esc(u.name)}</b> • ${esc(u.role)} • ${esc(u.email || '')} ${esc(u.phone || '')} • ${esc(u.kyc_doc_type)} ****${esc(u.kyc_doc_last4)}<br>${u.kyc_photo ? `<img class="doc" src="${esc(u.kyc_photo)}">` : ''}
      ${u.vehicles.map((v) => `<div>🏍 ${esc(v.reg_no)} ${esc(v.model)} ${pill(v.status)}</div>`).join('')}
      <div class="bar2"><input id="n${u.id}" placeholder="Note (shown on reject)"><button class="a" onclick="kyc(${u.id},true)">Approve</button><button class="a d" onclick="kyc(${u.id},false)">Reject</button></div></div>`).join('') || '<div class="card">No pending KYC 🎉</div>'}`);
  },
  async veh() { set(`<h2>🏍 Vehicles</h2>${table([['ID', 'id'], ['Reg no', 'reg_no'], ['Model', 'model'], ['Owner', 'owner'], ['Licence', 'licence_no'], ['Status', 'status', (r) => pill(r.status, r.status === 'verified')], ['Docs', null, (r) => (r.doc_photo ? `<img class="doc" src="${esc(r.doc_photo)}">` : '-')]], await api('GET', '/vehicles'), (r) => `<button class="a" onclick="veh(${r.id},true)">Approve</button><button class="a d" onclick="veh(${r.id},false)">Reject</button>`)}`); },
  async users() {
    const q = window.__q || '', role = window.__role || '';
    const u = await api('GET', `/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(role ? { role } : {}) })}`);
    set(`<h2>👥 Users</h2><div class="bar2"><input id="uq" placeholder="Search name / email / phone" value="${esc(q)}" onkeydown="if(event.key==='Enter')searchUsers()"><select id="ur" onchange="searchUsers()"><option value="">All roles</option><option value="rider" ${role === 'rider' ? 'selected' : ''}>Riders</option><option value="passenger" ${role === 'passenger' ? 'selected' : ''}>Passengers</option></select><button class="a" onclick="searchUsers()">Search</button><button class="a v" onclick="download('users')">⬇ Export CSV</button></div>
    ${table([['ID', 'id'], ['Name', 'name'], ['Email', null, (r) => (r.email ? esc(r.email) + (r.email_verified ? ' ✔' : '') : '-')], ['Phone', null, (r) => (r.phone ? esc(r.phone) + (r.phone_verified ? ' ✔' : '') : '-')], ['Role', 'role'], ['KYC', 'kyc_status'], ['Rating', null, (r) => (r.rating_cnt ? (r.rating_sum / r.rating_cnt).toFixed(1) : '-')], ['Blocked', null, (r) => (r.blocked ? 'YES' : '')]], u, (r) => (r.role === 'admin' ? '' : `<button class="a ${r.blocked ? '' : 'd'}" onclick="block(${r.id},${!r.blocked})">${r.blocked ? 'Unblock' : 'Block'}</button>`))}`);
  },
  async trips() { set(`<h2>🗓 Trips</h2><div class="bar2"><button class="a v" onclick="download('trips')">⬇ Export CSV</button></div>${table([['ID', 'id'], ['Rider', 'rider'], ['Route', null, (r) => esc(r.src_name + ' → ' + r.dst_name)], ['Departure', 'depart_at'], ['Seats left', 'seats_left'], ['Status', 'status']], await api('GET', '/trips'))}`); },
  async orders() { set(`<h2>🎫 Bookings & parcels</h2><div class="bar2"><button class="a v" onclick="download('orders')">⬇ Export CSV</button></div>${table([['ID', 'id'], ['Type', 'kind'], ['Customer', 'customer'], ['Route', null, (r) => esc(r.pickup_name + ' → ' + r.drop_name)], ['Fare', null, (r) => rs(r.fare)], ['Fees', null, (r) => rs(r.pfee + r.rfee)], ['Pay', null, (r) => esc(r.pay_mode + '/' + r.pay_status)], ['Status', 'status']], await api('GET', '/orders'))}`); },
  async pay() { set(`<h2>💳 Payments & transaction log</h2><div class="bar2"><button class="a v" onclick="download('payments')">⬇ Export CSV</button></div>${table([['ID', 'id'], ['Order', 'order_id'], ['Kind', 'kind'], ['Amount', null, (r) => rs(r.amount)], ['Status', 'status'], ['Provider', 'provider'], ['Ref', 'provider_ref'], ['Time', 'created_at']], await api('GET', '/payments'))}`); },
  async inc() { set(`<h2>🚨 Safety incidents (SOS)</h2>${table([['ID', 'id'], ['User', 'name'], ['Phone', 'phone'], ['Note', 'note'], ['Location', null, (r) => (r.lat ? `<a target="_blank" rel="noopener" href="${RR.maps.pinUrl(r)}">open in Google Maps</a>` : '-')], ['Status', 'status'], ['Time', 'ts']], await api('GET', '/incidents'), (r) => (r.status === 'open' ? `<button class="a" onclick="resolveInc(${r.id})">Resolve</button>` : ''))}`); },
  async dis() { set(`<h2>⚖️ Disputes</h2>${table([['ID', 'id'], ['Order', 'order_id'], ['User', 'name'], ['Complaint', 'note'], ['Status', 'status'], ['Resolution', 'resolution']], await api('GET', '/disputes'), (r) => (r.status === 'open' ? `<button class="a" onclick="resolveDis(${r.id})">Resolve</button>` : ''))}`); },
  async promo() {
    const p = await api('GET', '/promos');
    set(`<h2>🎁 Promo codes</h2><div class="card"><h3>Create a code</h3><div class="bar2"><input id="pc" placeholder="CODE e.g. WELCOME20" style="text-transform:uppercase"><input id="pp" type="number" placeholder="% off" min="1" max="100" style="width:100px"><input id="pm" type="number" placeholder="Max ₹ off" style="width:120px"><input id="pu" type="number" placeholder="Max uses" value="100" style="width:120px"><input id="pe" type="date" title="Expiry (optional)"><input id="pn" placeholder="Note"><button class="a" onclick="addPromo()">Create</button></div><p class="muted">Each passenger can use a code once. The discount is funded by the platform; riders still receive their full fare.</p></div>
    ${table([['Code', 'code'], ['Off', null, (r) => r.pct + '% (max ' + rs(r.max_off) + ')'], ['Used', null, (r) => r.used + ' / ' + r.max_uses], ['Expires', null, (r) => esc(r.expires || '—')], ['Note', 'note'], ['Status', null, (r) => pill(r.active ? 'active' : 'off', r.active)]], p, (r) => `<button class="a ${r.active ? 'd' : ''}" onclick="togglePromo('${esc(r.code)}')">${r.active ? 'Disable' : 'Enable'}</button>`)}`);
  },
  async set() {
    const s = await api('GET', '/settings');
    set(`<h2>⚙️ Commission & system settings</h2><div class="card">${Object.entries(s).map(([k, v]) => `<div class="bar2"><label style="width:240px;margin:0">${k}</label><input data-k="${k}" value="${v}" size="8" style="width:120px"></div>`).join('')}<p class="muted">Platform fee is limited to 0–2% per side.</p><button class="a" onclick="saveSet()">Save</button></div>`);
  },
  async audit() { set(`<h2>📜 Audit log</h2>${table([['ID', 'id'], ['Actor', 'actor_id'], ['Action', 'action'], ['Entity', 'entity'], ['Entity ID', 'entity_id'], ['Detail', 'detail'], ['Time', 'ts']], await api('GET', '/audit'))}`); },
  bc() { set(`<h2>📣 Send notification</h2><div class="card"><select id="br"><option value="">Everyone</option><option value="rider">Riders</option><option value="passenger">Passengers</option></select><input id="bt" placeholder="Title"><textarea id="bb" rows="3" placeholder="Message"></textarea><button class="a" onclick="bcast()">Send</button></div>`); },
};

// ---------- live operations map ----------
let liveMarks = [];
async function initLive(s) {
  try {
    cfg = cfg.google_map_id ? cfg : await (await fetch('/api/config')).json(); RR.maps.init(cfg);
    liveMap = await RR.maps.create($('#lmap'), { center: [27.5665, 76.61], zoom: 9 }); updateLive(s, true);
  } catch (e) { console.warn(e); }
}
function updateLive(s, fit) {
  if (!liveMap) return; liveMarks.forEach((m) => m.remove()); liveMarks = [];
  const pts = [];
  for (const r of s.live) if (r.lat != null) { liveMarks.push(liveMap.marker({ lat: r.lat, lng: r.lng, emoji: '🏍', color: '#6366f1', pulse: true, title: r.rider })); pts.push([r.lat, r.lng]); }
  for (const r of s.sos) { liveMarks.push(liveMap.marker({ lat: r.lat, lng: r.lng, emoji: '🚨', color: '#ef4444', pulse: true, title: 'SOS ' + r.name })); pts.push([r.lat, r.lng]); }
  const c = $('#lcount'); if (c) c.textContent = `— ${s.live.length} live, ${s.sos.length} SOS`;
  if (fit && pts.length) liveMap.fit(pts);
}

// ---------- actions ----------
function searchUsers() { window.__q = $('#uq').value.trim(); window.__role = $('#ur').value; views.users(); }
async function kyc(id, approve) { await api('POST', `/users/${id}/kyc`, { approve, note: $('#n' + id).value }); toast('Done'); views.kyc(); }
async function veh(id, approve) { await api('POST', `/vehicles/${id}/verify`, { approve }); views.veh(); }
async function block(id, blocked) { if (blocked && !confirm('Block this user?')) return; await api('POST', `/users/${id}/block`, { blocked }); views.users(); }
async function resolveInc(id) { await api('POST', `/incidents/${id}/resolve`); views.inc(); }
async function resolveDis(id) { const resolution = prompt('Resolution note'); if (!resolution) return; const amt = prompt('Refund amount in rupees (blank for none)'); await api('POST', `/disputes/${id}/resolve`, { resolution, refund_amount: amt || undefined }); views.dis(); }
async function saveSet() { const b = {}; document.querySelectorAll('[data-k]').forEach((i) => (b[i.dataset.k] = Number(i.value))); await api('PUT', '/settings', b); toast('Saved'); }
async function bcast() { const r = await api('POST', '/broadcast', { role: $('#br').value || undefined, title: $('#bt').value, body: $('#bb').value }); toast('Sent to ' + r.sent); }
async function addPromo() { await api('POST', '/promos', { code: $('#pc').value, pct: Number($('#pp').value), max_off: Number($('#pm').value), max_uses: Number($('#pu').value), expires: $('#pe').value || undefined, note: $('#pn').value || undefined }); toast('Promo created 🎁'); views.promo(); }
async function togglePromo(code) { await api('POST', `/promos/${encodeURIComponent(code)}/toggle`); views.promo(); }

(async () => { try { cfg = await (await fetch('/api/config')).json(); } catch { cfg = {}; } token ? shell() : loginView(); })();
