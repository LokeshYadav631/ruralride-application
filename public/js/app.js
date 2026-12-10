'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = (p) => '₹' + (p % 100 ? (p / 100).toFixed(2) : p / 100);
const L = {
  hi: { app: 'ग्रामीण सवारी', phone: 'मोबाइल नंबर', getotp: 'OTP भेजें', otp: 'OTP दर्ज करें', verify: 'लॉगिन करें', name: 'आपका नाम', iam: 'मैं हूँ', passenger: 'यात्री', rider: 'राइडर (चालक)', findride: 'सवारी खोजें', parcel: 'पार्सल भेजें', mybook: 'मेरी बुकिंग', alerts: 'सूचनाएँ', profile: 'प्रोफ़ाइल', back: '← वापस', from: 'कहाँ से', to: 'कहाँ तक', pick: 'जगह चुनें', myloc: '📍 मेरी लोकेशन', onmap: '🗺 नक्शे पर', search: 'खोजें', none: 'कोई नहीं मिला', book: 'बुक करें', cash: 'नकद', online: 'ऑनलाइन (UPI)', seats: 'सीट', when: 'समय', fare: 'किराया', fee: 'सेवा शुल्क', total: 'कुल', cancel: 'रद्द करें', pay: 'भुगतान करें', track: 'लाइव ट्रैक', share: 'परिवार को भेजें', chat: 'चैट', rate: 'रेटिंग दें', dispute: 'शिकायत', save: 'सेव करें', kyc: 'पहचान सत्यापन (KYC)', doc: 'दस्तावेज़', last4: 'दस्तावेज़ के आख़िरी 4 अंक', photo: 'फोटो', vehicles: 'वाहन', addveh: 'वाहन जोड़ें', regno: 'वाहन नंबर (RJ02AB1234)', model: 'मॉडल', newtrip: 'नई ट्रिप बनाएँ', mytrips: 'मेरी ट्रिप', earn: 'कमाई', depart: 'रवानगी', price: 'रुपये प्रति किमी', kg: 'पार्सल क्षमता (किग्रा)', weight: 'वज़न (किग्रा)', ptype: 'पार्सल का प्रकार', rname: 'पाने वाले का नाम', rphone: 'पाने वाले का मोबाइल', notes: 'विशेष निर्देश', accept: 'स्वीकार', reject: 'मना करें', start: 'ट्रिप शुरू', done: 'ट्रिप पूरी', pickup: 'पिकअप कोड डालें', deliver: 'डिलीवरी / उतारें', code: 'आपका पिकअप कोड (राइडर को बताएँ)', dcode: 'डिलीवरी कोड (पाने वाले के पास)', emerg: 'आपातकालीन संपर्क', ename: 'संपर्क का नाम', ephone: 'संपर्क का मोबाइल', locneed: 'इस ऐप के लिए लोकेशन चालू करना ज़रूरी है।', allow: 'लोकेशन की अनुमति दें', logout: 'लॉग आउट', sent: 'भेजा गया', sosq: 'SOS भेजें? आपके आपातकालीन संपर्क और टीम को सूचना जाएगी।', shareloc: 'मेरी लोकेशन शेयर करना शुरू करें', stopshare: 'शेयरिंग बंद', requests: 'अनुरोध', status: { requested: 'अनुरोध भेजा', accepted: 'स्वीकृत', ongoing: 'चल रही', completed: 'पूरी हुई', cancelled: 'रद्द', rejected: 'मना किया', scheduled: 'निर्धारित', started: 'शुरू' }, kycs: { none: 'जमा नहीं', pending: 'जाँच जारी', verified: 'सत्यापित ✔', rejected: 'अस्वीकृत' }, empty: 'कुछ नहीं है', gross: 'कुल कमाई', net: 'आपको मिलेगा', dues: 'नकद पर देय शुल्क', trips: 'ट्रिप', dest: 'नई ट्रिप में मार्ग नक्शे से बनता है', age: 'उम्र', addr: 'पता', ok: 'ठीक है', reason: 'लिखें', logoutq: 'लॉग आउट करें?' },
  en: { app: 'Rural Ride', phone: 'Mobile number', getotp: 'Send OTP', otp: 'Enter OTP', verify: 'Login', name: 'Your name', iam: 'I am a', passenger: 'Passenger', rider: 'Rider (driver)', findride: 'Find a ride', parcel: 'Send parcel', mybook: 'My bookings', alerts: 'Alerts', profile: 'Profile', back: '← Back', from: 'From', to: 'To', pick: 'Choose place', myloc: '📍 My location', onmap: '🗺 On map', search: 'Search', none: 'Nothing found', book: 'Book', cash: 'Cash', online: 'Online (UPI)', seats: 'Seats', when: 'Time', fare: 'Fare', fee: 'Service fee', total: 'Total', cancel: 'Cancel', pay: 'Pay now', track: 'Live track', share: 'Share with family', chat: 'Chat', rate: 'Rate', dispute: 'Report problem', save: 'Save', kyc: 'ID verification (KYC)', doc: 'Document', last4: 'Last 4 characters of document no.', photo: 'Photo', vehicles: 'Vehicles', addveh: 'Add vehicle', regno: 'Vehicle no. (RJ02AB1234)', model: 'Model', newtrip: 'Create trip', mytrips: 'My trips', earn: 'Earnings', depart: 'Departure', price: 'Rupees per km', kg: 'Parcel capacity (kg)', weight: 'Weight (kg)', ptype: 'Parcel type', rname: 'Receiver name', rphone: 'Receiver mobile', notes: 'Special instructions', accept: 'Accept', reject: 'Decline', start: 'Start trip', done: 'Complete trip', pickup: 'Enter pickup code', deliver: 'Deliver / drop', code: 'Your pickup code (tell the rider)', dcode: 'Delivery code (receiver has it)', emerg: 'Emergency contact', ename: 'Contact name', ephone: 'Contact mobile', locneed: 'Location access is required to use this app.', allow: 'Allow location', logout: 'Logout', sent: 'Sent', sosq: 'Send SOS? Your emergency contact and our team will be alerted.', shareloc: 'Start sharing my location', stopshare: 'Stop sharing', requests: 'Requests', status: { requested: 'Requested', accepted: 'Accepted', ongoing: 'In progress', completed: 'Completed', cancelled: 'Cancelled', rejected: 'Declined', scheduled: 'Scheduled', started: 'Started' }, kycs: { none: 'Not submitted', pending: 'Under review', verified: 'Verified ✔', rejected: 'Rejected' }, empty: 'Nothing here', gross: 'Gross earnings', net: 'You receive', dues: 'Fees due on cash trips', trips: 'Trips', dest: 'Route is drawn from the map for new trips', age: 'Age', addr: 'Address', ok: 'OK', reason: 'Write here', logoutq: 'Logout?' },
};
Object.assign(L.hi, {
  tagline: 'गाँव से शहर तक, सबके साथ', email: 'ईमेल', emailhelp: 'आपके ईमेल पर 6 अंकों का कोड आएगा (स्पैम फ़ोल्डर भी देखें)।', phonehelp: 'आपके मोबाइल पर OTP आएगा।',
  nologin: 'इस सर्वर पर लॉगिन अभी चालू नहीं है। एडमिन से संपर्क करें।', resend: 'दोबारा भेजें', resendin: '{s} सेकंड में दोबारा भेजें', codesent: 'कोड भेजा गया', change: 'बदलें', newhere: 'पहली बार आए हैं? नाम और भूमिका चुनें',
  cont: 'आगे बढ़ें', home: 'होम', hello: 'नमस्ते', done_: 'पूरी यात्राएँ', km: 'किमी', spent: 'खर्च', earned: 'कमाई', last7: 'पिछले 7 दिन', activeb: 'चालू बुकिंग', saved: 'सेव की हुई जगहें', addplace: 'जगह जोड़ें',
  homeL: 'घर', workL: 'काम', otherL: 'अन्य', promo: 'प्रोमो कोड', apply: 'लगाएँ', promoOk: 'छूट लागू', receipt: 'रसीद', print: 'प्रिंट / PDF', navigate: 'गूगल मैप में चलें', viewroute: 'रूट देखें', hideroute: 'रूट छुपाएँ',
  quick: 'पास की जगहें', typeplace: 'गाँव / जगह का नाम लिखें', taponmap: 'नक्शे पर छुएँ', placename: 'जगह का नाम', chosen: 'चुनी हुई जगह', nonet: 'इंटरनेट नहीं है', verified: 'सत्यापित ✔', notver: 'सत्यापित नहीं',
  addemail: 'ईमेल जोड़ें', addphone: 'मोबाइल जोड़ें', contact: 'संपर्क जानकारी', theme: 'थीम', estkm: 'दूरी', esttime: 'समय', estearn: 'पूरे रास्ते की कमाई (प्रति सीट)', routeprev: 'रूट देखें', away: 'दूर', min: 'मिनट',
  nolive: 'राइडर की लोकेशन अभी नहीं आई', thanks: 'धन्यवाद!', myplaces: 'मेरी जगहें', del: 'हटाएँ', label: 'नाम', copied: 'लिंक कॉपी हुआ', sharetext: 'मेरी सवारी को लाइव देखें', swap: 'अदला-बदली',
  steps: ['अनुरोध', 'स्वीकृत', 'रास्ते में', 'पूरी'], kycwarn: 'ट्रिप बनाने के लिए पहचान (KYC) और वाहन का सत्यापन ज़रूरी है।', welcome: 'स्वागत है!', iamnew: 'पंजीकरण पूरा करें', saveit: 'सेव', dashboard: 'डैशबोर्ड',
  tripdone: 'ट्रिप पूरी हुई 🎉', booked: 'बुकिंग भेज दी गई 🎉', tapstar: 'रेटिंग दें', parcels: 'पार्सल', rides: 'सवारी', rcpt_to: 'को', paidvia: 'भुगतान', ratingq: 'आपका अनुभव कैसा रहा?', close: 'बंद करें', go: 'जाएँ',
});
Object.assign(L.en, {
  tagline: 'Village to town, together', email: 'Email', emailhelp: 'We will email you a 6-digit code (check your spam folder too).', phonehelp: 'We will send an OTP to your mobile.',
  nologin: 'Login is not enabled on this server yet. Please contact the admin.', resend: 'Resend code', resendin: 'Resend in {s}s', codesent: 'Code sent', change: 'Change', newhere: 'New here? Tell us your name and role',
  cont: 'Continue', home: 'Home', hello: 'Hello', done_: 'Trips done', km: 'km', spent: 'Spent', earned: 'Earned', last7: 'Last 7 days', activeb: 'Active bookings', saved: 'Saved places', addplace: 'Add place',
  homeL: 'Home', workL: 'Work', otherL: 'Other', promo: 'Promo code', apply: 'Apply', promoOk: 'Discount applied', receipt: 'Receipt', print: 'Print / PDF', navigate: 'Navigate in Google Maps', viewroute: 'View route', hideroute: 'Hide route',
  quick: 'Nearby places', typeplace: 'Type village / place name', taponmap: 'Tap on the map', placename: 'Place name', chosen: 'Selected place', nonet: 'No internet', verified: 'Verified ✔', notver: 'Not verified',
  addemail: 'Add email', addphone: 'Add mobile', contact: 'Contact details', theme: 'Theme', estkm: 'Distance', esttime: 'Time', estearn: 'Full-route earning (per seat)', routeprev: 'Route preview', away: 'away', min: 'min',
  nolive: 'Rider location not received yet', thanks: 'Thank you!', myplaces: 'My places', del: 'Delete', label: 'Label', copied: 'Link copied', sharetext: 'Follow my ride live', swap: 'Swap',
  steps: ['Requested', 'Accepted', 'On the way', 'Done'], kycwarn: 'Complete ID verification (KYC) and get a vehicle approved to post trips.', welcome: 'Welcome!', iamnew: 'Finish sign-up', saveit: 'Save', dashboard: 'Dashboard',
  tripdone: 'Trip completed 🎉', booked: 'Booking sent 🎉', tapstar: 'Rate', parcels: 'Parcels', rides: 'Rides', rcpt_to: 'to', paidvia: 'Payment', ratingq: 'How was your experience?', close: 'Close', go: 'Go',
});

// ---------- state & helpers ----------
const RR = window.RR;
const ALWAR = [27.5665, 76.61];
let lang = localStorage.lang || 'hi';
const t = (k, v) => { let s = L[lang][k] ?? L.en[k] ?? k; if (v) for (const [a, b] of Object.entries(v)) s = s.replace('{' + a + '}', b); return s; };
const st = (s) => L[lang].status[s] || s;
let S = { token: localStorage.token || null, user: null, cfg: null, pos: null, sse: null, watch: null, sharing: null, unread: 0, places: [], orders: {}, promo: null };
const P = {};
const loc = () => (lang === 'hi' ? 'hi-IN' : 'en-IN');
const fmtDT = (iso) => new Date(iso).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' });
const dstr = (iso) => new Date(iso).toLocaleDateString(loc(), { dateStyle: 'medium' });

function toast(m, ico) { const e = $('#toast'); e.textContent = (ico ? ico + ' ' : '') + m; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 3600); }
async function api(method, path, body) {
  try {
    const r = await fetch('/api' + path, { method, headers: { 'content-type': 'application/json', ...(S.token ? { authorization: 'Bearer ' + S.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { if (r.status === 401 && S.token && !path.startsWith('/auth/')) logout(true); throw new Error(d.error || 'Error'); }
    return d;
  } catch (e) { toast(e.message === 'Failed to fetch' ? t('nonet') : e.message, '⚠️'); throw e; }
}
const view = (html, nav) => { $('#app').innerHTML = html; window.scrollTo(0, 0); if (nav) setNav(nav); countUp(); };
const loading = () => view('<div class="skel"></div><div class="skel"></div><div class="skel"></div>');
const back = (fn = 'home') => `<button class="chip" onclick="${fn}()">${t('back')}</button>`;
const V = (id) => $('#' + id)?.value?.trim();
async function img(file, max = 800) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = bmp.width * k; c.height = bmp.height * k; c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.6);
}
const fileVal = async (id) => { const f = $('#' + id)?.files?.[0]; return f ? img(f) : undefined; };

function confetti(n = 110) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = $('#confetti'), x = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const cols = ['#10b981', '#06b6d4', '#6366f1', '#f59e0b', '#ec4899', '#f97316'];
  const ps = Array.from({ length: n }, () => ({ x: innerWidth / 2 + (Math.random() - 0.5) * 140, y: innerHeight * 0.62, vx: (Math.random() - 0.5) * 13, vy: -Math.random() * 15 - 5, s: Math.random() * 8 + 5, c: cols[(Math.random() * cols.length) | 0], r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4 }));
  let f = 0;
  (function tick() { x.clearRect(0, 0, c.width, c.height); for (const p of ps) { p.vy += 0.36; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6); x.restore(); } if (++f < 120) requestAnimationFrame(tick); else x.clearRect(0, 0, c.width, c.height); })();
}
function countUp() {
  document.querySelectorAll('[data-count]').forEach((el) => {
    const to = Number(el.dataset.count), pre = el.dataset.pre || '', suf = el.dataset.suf || '', dec = Number(el.dataset.dec || 0), t0 = performance.now();
    const step = (t1) => { const k = Math.min(1, (t1 - t0) / 700); el.textContent = pre + (to * (1 - (1 - k) ** 3)).toFixed(dec) + suf; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}
const chart = (days, money = true) => {
  const mx = Math.max(1, ...days.map((x) => x.v));
  return `<div class="chart">${days.map((x) => `<div class="col"><b>${x.v ? (money ? '₹' + Math.round(x.v / 100) : x.v) : ''}</b><div class="bar" style="height:${Math.max(3, (x.v / mx) * 68)}%"></div><span>${new Date(x.d + 'T12:00:00').toLocaleDateString(loc(), { weekday: 'short' })}</span></div>`).join('')}</div>`;
};

// ---------- theme / language / navigation ----------
function applyTheme() { const th = localStorage.theme; if (th) document.documentElement.dataset.theme = th; const dark = (th || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'; $('#th').textContent = dark ? '☀️' : '🌙'; }
function setTheme() { const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches); localStorage.theme = dark ? 'light' : 'dark'; applyTheme(); }
function setLang() { lang = lang === 'hi' ? 'en' : 'hi'; localStorage.lang = lang; document.documentElement.lang = lang; $('#lg').textContent = lang === 'hi' ? 'EN' : 'हिं'; if (S.user) { api('PUT', '/me', { lang }).catch(() => {}); renderNav(); home(); } else loginView(); }
const NAV = { passenger: [['home', '🏠', 'home'], ['orders', '🎫', 'mybook'], ['alerts', '🔔', 'alerts'], ['profile', '👤', 'profile']], rider: [['home', '🏠', 'home'], ['trips', '🗓', 'mytrips'], ['earn', '💰', 'earn'], ['profile', '👤', 'profile']] };
const GO = { home: () => home(), orders: () => ordersView(), alerts: () => alertsView(), profile: () => profileView(), trips: () => tripsView(), earn: () => earnView() };
const navTo = (id) => GO[id]();
function renderNav() {
  const n = $('#nav'); n.style.display = '';
  n.innerHTML = NAV[S.user.role].map(([id, ic, k]) => `<button data-n="${id}" onclick="navTo('${id}')"><i>${ic}</i>${t(k)}${id === 'alerts' && S.unread ? `<span class="badge">${S.unread}</span>` : ''}</button>`).join('');
}
function setNav(id) { document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.n === id)); }
function paintBadge() { const b = $('#nav [data-n=alerts]'); if (!b) return; b.querySelector('.badge')?.remove(); if (S.unread) b.insertAdjacentHTML('beforeend', `<span class="badge">${S.unread}</span>`); }
function logout(silent) {
  if (silent || confirm(t('logoutq'))) { stopShare(); S.sse?.close(); localStorage.removeItem('token'); S = { ...S, token: null, user: null, unread: 0 }; $('#sosb').style.display = 'none'; $('#nav').style.display = 'none'; loginView(); }
}

// ---------- location ----------
function needLocation() {
  return new Promise((res) => {
    const deny = () => { view(`<div class="card"><h2>📍</h2><p>${t('locneed')}</p><button class="btn" onclick="location.reload()">${t('allow')}</button></div>`); res(false); };
    if (!navigator.geolocation) return deny();
    navigator.geolocation.getCurrentPosition((p) => { S.pos = { lat: p.coords.latitude, lng: p.coords.longitude }; res(true); }, deny, { enableHighAccuracy: true, timeout: 15000 });
  });
}

// ---------- place picker (saved places, Google Places or free search, towns, GPS, tap on map) ----------
const PLACES = { 'Alwar / अलवर': [27.5665, 76.61], 'Tijara / तिजारा': [27.94, 76.86], 'Behror / बहरोड़': [27.888, 76.276], 'Rajgarh / राजगढ़': [27.24, 76.62], 'Ramgarh / रामगढ़': [27.25, 76.8], 'Bansur / बानसूर': [27.7, 76.29], 'Kishangarh Bas / किशनगढ़ बास': [27.81, 76.8], 'Thanagazi / थानागाजी': [27.39, 76.33] };
const placeIcon = (l) => (l === 'home' ? '🏠' : l === 'work' ? '💼' : '⭐');
function freeSearch(host, done) {
  host.innerHTML = `<div style="display:flex;gap:8px;align-items:center"><input id="qs" placeholder="${t('typeplace')}"><button class="btn sm" id="qb" style="margin:0">🔍</button></div><div id="qr"></div>`;
  const go = async () => {
    const q = host.querySelector('#qs').value.trim(); if (q.length < 3) return;
    const box = host.querySelector('#qr'); box.innerHTML = '<div class="skel" style="height:50px"></div>';
    try { const r = await RR.maps.searchPlaces(q); box.innerHTML = r.map((p, i) => `<button class="chip" data-r="${i}">📍 ${esc(p.name)}</button>`).join('') || `<p class="muted">${t('none')}</p>`; box.onclick = (e) => { const b = e.target.closest('[data-r]'); if (b) done(r[b.dataset.r]); }; } catch { box.innerHTML = ''; toast(t('nonet')); }
  };
  host.querySelector('#qb').onclick = go; host.querySelector('#qs').onkeydown = (e) => e.key === 'Enter' && go();
}
async function pickOnMap(m, label, done) {
  m.firstChild.innerHTML = `<h2>${esc(label)}</h2><div id="pm" class="map"></div><p class="muted">${t('taponmap')}</p><input id="pmn" placeholder="${t('placename')}"><button class="btn" id="pmok">${t('ok')}</button>`;
  const map = await RR.maps.create(m.querySelector('#pm'), { center: S.pos ? [S.pos.lat, S.pos.lng] : ALWAR, zoom: 12 }); let mk;
  map.onClick((la, ln) => { if (mk) mk.set(la, ln, false); else mk = map.marker({ lat: la, lng: ln, emoji: '📍', color: '#ef4444' }); });
  m.querySelector('#pmok').onclick = () => (mk ? done({ name: m.querySelector('#pmn').value.trim() || t('chosen'), lat: mk.pos[0], lng: mk.pos[1] }) : toast(t('taponmap')));
}
function placePicker(label, cb) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div><div class="row"><h2>${esc(label)}</h2><button class="chip" data-x>✕</button></div><div id="pcs"></div>
    ${S.places.length ? `<label>${t('saved')}</label><div>${S.places.map((p, i) => `<button class="chip" data-s="${i}">${placeIcon(p.label)} ${esc(p.name)}</button>`).join('')}</div>` : ''}
    <label>${t('quick')}</label><div>${Object.keys(PLACES).map((p) => `<button class="chip" data-p="${esc(p)}">${esc(p.split(' / ')[lang === 'hi' ? 1 : 0])}</button>`).join('')}</div>
    <button class="btn" data-loc>${t('myloc')}</button><button class="btn alt" data-map>${t('onmap')}</button></div>`;
  document.body.append(m);
  const done = (p) => { m.remove(); cb(p); };
  RR.maps.autocomplete(m.querySelector('#pcs'), done).then((ok) => { if (!ok && m.isConnected) freeSearch(m.querySelector('#pcs'), done); });
  m.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x !== undefined) return m.remove();
    if (b.dataset.s !== undefined) return done(S.places[b.dataset.s]);
    if (b.dataset.p) { const [la, ln] = PLACES[b.dataset.p]; return done({ name: b.dataset.p.split(' / ')[lang === 'hi' ? 1 : 0], lat: la, lng: ln }); }
    if (b.dataset.loc !== undefined) return S.pos ? done({ name: lang === 'hi' ? 'मेरी लोकेशन' : 'My location', ...S.pos }) : toast(t('locneed'));
    if (b.dataset.map !== undefined) pickOnMap(m, label, done);
  };
}
const placeBox = (id, label, val) => `<label>${label}</label><button class="btn alt" id="${id}" onclick="choose('${id}','${esc(label)}')">${val ? esc(val.name) : t('pick')}</button>`;
function choose(id, label) { placePicker(label, (p) => { P[id] = p; $('#' + id).textContent = p.name; if (P.onPick) P.onPick(id); }); }

// ---------- auth ----------
function brandHtml() { return `<div class="brand"><div class="logo">🏍</div><h1>${t('app')}</h1><div class="muted">${t('tagline')}</div></div>`; }
function loginView(step = 'start', ctx = {}) {
  $('#ttl span').textContent = t('app'); $('#nav').style.display = 'none'; $('#sosb').style.display = 'none';
  const cfg = S.cfg || {};
  if (step === 'start') {
    const tab = ctx.tab || (cfg.email_login ? 'email' : 'phone');
    const tabs = cfg.email_login && cfg.phone_login ? `<div class="tabs"><button class="${tab === 'email' ? 'on' : ''}" onclick="loginView('start',{tab:'email'})">✉️ ${t('email')}</button><button class="${tab === 'phone' ? 'on' : ''}" onclick="loginView('start',{tab:'phone'})">📱 ${t('phone')}</button></div>` : '';
    return view(`${brandHtml()}<div class="card">${tabs}${!cfg.email_login && !cfg.phone_login ? `<div class="note">${t('nologin')}</div>` : ''}
      ${tab === 'email' ? `<label>${t('email')}</label><input id="id" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com">` : `<label>${t('phone')}</label><input id="id" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel" placeholder="98XXXXXXXX">`}
      <button class="btn" onclick="sendCode('${tab}')">${t('getotp')} →</button><p class="muted">${tab === 'email' ? t('emailhelp') : t('phonehelp')}</p></div>`);
  }
  if (step === 'code') {
    const { tab, id, dev } = ctx;
    view(`${brandHtml()}<div class="card"><div class="row"><span>${t('codesent')}: <b>${esc(id)}</b></span><button class="chip" onclick="loginView('start',{tab:'${tab}'})">${t('change')}</button></div>
      <label>${t('otp')}</label><div class="otpbox" id="ob">${[0, 1, 2, 3, 4, 5].map((i) => `<input inputmode="numeric" maxlength="1" ${i === 0 ? 'autocomplete="one-time-code"' : ''} data-i="${i}">`).join('')}</div>
      ${dev ? `<div class="devhint" onclick="fillCode('${dev}')">🧪 DEV: ${dev} (${lang === 'hi' ? 'छूएँ' : 'tap'})</div>` : ''}
      <button class="btn" id="vb" onclick="verifyCode()">${t('verify')}</button>
      <div class="row"><span class="muted" id="rs"></span><span></span></div></div>`);
    S.login = { tab, id }; wireOtp(); resendTimer(tab, id);
    return;
  }
  if (step === 'role') { // brand-new user: name + role after the code was accepted
    view(`${brandHtml()}<div class="card"><h2>🎉 ${t('welcome')}</h2><p class="muted">${t('newhere')}</p><label>${t('name')}</label><input id="nm" autocomplete="name">
      <label>${t('iam')}</label><div class="grid"><button class="tile t1" id="r_p" onclick="pickRole('passenger')"><i>🧍</i>${t('passenger')}</button><button class="tile t2" id="r_r" onclick="pickRole('rider')"><i>🏍</i>${t('rider')}</button></div>
      <button class="btn" onclick="finishSignup()">${t('cont')} →</button></div>`);
  }
}
function wireOtp() {
  const boxes = [...document.querySelectorAll('#ob input')];
  boxes[0]?.focus();
  boxes.forEach((b, i) => {
    b.oninput = () => { b.value = b.value.replace(/\D/g, '').slice(-1); if (b.value && boxes[i + 1]) boxes[i + 1].focus(); if (boxes.every((x) => x.value)) verifyCode(); };
    b.onkeydown = (e) => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) boxes[i - 1].focus(); };
    b.onpaste = (e) => { const d = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6); if (d.length > 1) { e.preventDefault(); d.split('').forEach((c, j) => (boxes[j].value = c)); if (d.length === 6) verifyCode(); } };
  });
}
const codeVal = () => [...document.querySelectorAll('#ob input')].map((b) => b.value).join('');
function fillCode(c) { document.querySelectorAll('#ob input').forEach((b, i) => (b.value = c[i] || '')); verifyCode(); }
function resendTimer(tab, id) {
  let s = 30; const el = $('#rs'); clearInterval(S.rt);
  const tick = () => { if (!el?.isConnected) return clearInterval(S.rt); if (s > 0) el.textContent = t('resendin', { s }); else { el.innerHTML = `<button class="chip" onclick="sendCode('${tab}','${esc(id)}')">↻ ${t('resend')}</button>`; clearInterval(S.rt); } s--; };
  tick(); S.rt = setInterval(tick, 1000);
}
async function sendCode(tab, again) {
  const id = again || V('id'); if (!id) return toast(t(tab === 'email' ? 'email' : 'phone'), '⚠️');
  const d = await api('POST', tab === 'email' ? '/auth/email/otp' : '/auth/otp', tab === 'email' ? { email: id } : { phone: id });
  toast(t('codesent'), '✉️'); loginView('code', { tab, id, dev: d.dev_otp });
}
let role = null;
function pickRole(r) { role = r; $('#r_p').style.outline = r === 'passenger' ? '5px solid #fff' : ''; $('#r_r').style.outline = r === 'rider' ? '5px solid #fff' : ''; $('#r_p').style.transform = r === 'passenger' ? 'scale(1.05)' : ''; $('#r_r').style.transform = r === 'rider' ? 'scale(1.05)' : ''; }
async function authCall(extra) {
  const { tab, id } = S.login, key = tab === 'email' ? { email: id } : { phone: id };
  return api('POST', tab === 'email' ? '/auth/email/verify' : '/auth/verify', { ...key, ...extra });
}
async function verifyCode() {
  const code = codeVal(); if (code.length < 6) return;
  const vb = $('#vb'); if (vb) vb.disabled = true;
  try { const d = await authCall({ code, lang }); if (d.need_role) { S.login.ticket = d.ticket; return loginView('role'); } startSession(d); }
  catch { if (vb) vb.disabled = false; document.querySelectorAll('#ob input').forEach((b) => (b.value = '')); document.querySelector('#ob input')?.focus(); }
}
async function finishSignup() {
  if (!role) return toast(t('iam'), '⚠️'); if (!V('nm')) return toast(t('name'), '⚠️');
  try { startSession(await authCall({ ticket: S.login.ticket, role, name: V('nm'), lang })); } catch { /* toast shown */ }
}
function startSession(d) { S.token = d.token; localStorage.token = d.token; S.user = d.user; boot(); }

// ---------- boot ----------
async function boot() {
  if (!S.cfg) { try { S.cfg = await (await fetch('/api/config')).json(); } catch { S.cfg = {}; } RR.maps.init(S.cfg); }
  if (!S.token) return loginView();
  try { S.user = await api('GET', '/me'); } catch { return; }
  if (S.user.role === 'admin') { toast('Admin: open /admin', 'ℹ️'); return logout(true); }
  if (!(await needLocation())) return;
  lang = S.user.lang || lang; $('#lg').textContent = lang === 'hi' ? 'EN' : 'हिं'; document.documentElement.lang = lang;
  S.places = await api('GET', '/places').catch(() => []);
  S.unread = (await api('GET', '/notifications').catch(() => [])).filter((x) => !x.read).length;
  S.sse?.close(); S.sse = new EventSource('/api/stream?token=' + S.token);
  S.sse.addEventListener('notify', (e) => { const d = JSON.parse(e.data); toast(d.title + ' — ' + d.body, '🔔'); S.unread++; paintBadge(); if (navigator.vibrate) navigator.vibrate(150); if (S.onNotify) S.onNotify(d); });
  S.sse.addEventListener('loc', (e) => S.onLoc?.(JSON.parse(e.data)));
  $('#sosb').style.display = ''; renderNav(); home();
}

// ---------- home ----------
async function home() {
  S.onNotify = null; S.onLoc = null; const u = S.user, rider = u.role === 'rider';
  $('#ttl span').textContent = t('app'); loading(); setNav('home');
  const [s] = await Promise.all([api('GET', '/stats/me').catch(() => null)]);
  const days = s?.days || [], tot = s?.totals || { orders: 0, amount: 0, km: 0 };
  const hero = `<div class="card hero"><h2>${t('hello')}, ${esc((u.name || '').split(' ')[0] || t(u.role))} 👋</h2><div class="muted">${rider ? `${t('kyc')}: ${L[lang].kycs[u.kyc_status]}` : t('tagline')}${u.rating ? ` • ⭐ ${u.rating}` : ''}</div>
    <div class="stats"><div class="stat"><b data-count="${tot.orders}">0</b><span>${t('done_')}</span></div><div class="stat"><b data-count="${tot.km}" data-dec="1">0</b><span>${t('km')}</span></div><div class="stat"><b data-count="${Math.round(tot.amount / 100)}" data-pre="₹">₹0</b><span>${rider ? t('earned') : t('spent')}</span></div></div></div>`;
  const chartCard = days.some((d) => d.v) ? `<div class="card"><div class="row"><b>${t('last7')}</b><span class="muted">${rider ? t('earned') : t('spent')}</span></div>${chart(days)}</div>` : '';
  if (!rider) {
    return view(`${hero}${s?.active ? `<div class="card row" onclick="ordersView()" style="cursor:pointer"><span>🎫 ${t('activeb')}</span><span class="pill b">${s.active}</span></div>` : ''}
      <div class="grid"><button class="tile t1" onclick="searchView('ride')"><i>🏍</i>${t('findride')}</button><button class="tile t2" onclick="searchView('parcel')"><i>📦</i>${t('parcel')}</button>
      <button class="tile t3" onclick="ordersView()"><i>🎫</i>${t('mybook')}</button><button class="tile t4" onclick="profileView()"><i>⭐</i>${t('saved')}</button></div>${chartCard}`, 'home');
  }
  view(`${hero}${u.kyc_status !== 'verified' ? `<div class="card note">${t('kycwarn')}<button class="btn warm sm" onclick="profileView()">${t('kyc')} →</button></div>` : ''}
    ${s?.active ? `<div class="card row" onclick="tripsView()" style="cursor:pointer"><span>🗓 ${t('mytrips')}</span><span class="pill b">${s.active}</span></div>` : ''}
    <div class="grid"><button class="tile t1" onclick="newTripView()"><i>➕</i>${t('newtrip')}</button><button class="tile t5" onclick="tripsView()"><i>🗓</i>${t('mytrips')}</button>
    <button class="tile t2" onclick="vehiclesView()"><i>🏍</i>${t('vehicles')}</button><button class="tile t3" onclick="earnView()"><i>💰</i>${t('earn')}</button></div>${chartCard}`, 'home');
}

// ---------- passenger: search & book ----------
function searchView(kind) {
  P.from = S.pos ? { name: lang === 'hi' ? 'मेरी लोकेशन' : 'My location', ...S.pos } : null; P.to = null; P.onPick = null; S.promo = null; LAST = {};
  view(`${back()}<div class="card"><h2>${kind === 'ride' ? '🏍 ' + t('findride') : '📦 ' + t('parcel')}</h2>${placeBox('from', t('from'), P.from)}
    <div style="text-align:center"><button class="chip" onclick="swapPlaces()">⇅ ${t('swap')}</button></div>${placeBox('to', t('to'))}
    ${S.places.length ? `<div>${S.places.slice(0, 4).map((p, i) => `<button class="chip" onclick="quickTo(${i})">${placeIcon(p.label)} ${esc(p.name)}</button>`).join('')}</div>` : ''}
    ${kind === 'ride' ? `<label>${t('seats')}</label><select id="seats"><option>1</option><option>2</option></select>` : `<label>${t('weight')}</label><input id="wt" type="number" min="0.1" step="0.1" value="1"><label>${t('ptype')}</label><input id="pt"><label>${t('rname')}</label><input id="rn"><label>${t('rphone')}</label><input id="rp" type="tel" maxlength="10"><label>${t('notes')}</label><textarea id="pn" rows="2"></textarea><label>${t('photo')}</label><input id="pf" type="file" accept="image/*" capture="environment">`}
    <label>🎁 ${t('promo')}</label><div style="display:flex;gap:8px"><input id="promo" placeholder="WELCOME20" style="text-transform:uppercase"><button class="btn violet sm" style="margin:6px 0" onclick="applyPromo()">${t('apply')}</button></div><div id="promoMsg" class="muted"></div>
    <button class="btn" onclick="doSearch('${kind}')">🔍 ${t('search')}</button></div><div id="res"></div>`, 'home');
}
function swapPlaces() { [P.from, P.to] = [P.to, P.from]; $('#from').textContent = P.from ? P.from.name : t('pick'); $('#to').textContent = P.to ? P.to.name : t('pick'); }
function quickTo(i) { P.to = S.places[i]; $('#to').textContent = P.to.name; }
let LAST = {};
const disc = (total) => (S.promo ? Math.min(Math.floor((total * S.promo.pct) / 100), S.promo.max_off, total) : 0);
async function applyPromo() {
  const code = V('promo'); if (!code) return;
  try {
    const d = await api('POST', '/promos/validate', { code, total: LAST.r?.[0]?.quote.total || 10000 });
    S.promo = d; $('#promoMsg').innerHTML = `<span class="pill">🎉 ${t('promoOk')}: ${d.pct}% (max ${rs(d.max_off)})</span>`; confetti(50); if (LAST.r) renderResults();
  } catch { S.promo = null; $('#promoMsg').textContent = ''; }
}
async function doSearch(kind) {
  if (!P.from || !P.to) return toast(t('pick'), '⚠️');
  const seats = V('seats') || 1, w = V('wt') || 1; $('#res').innerHTML = '<div class="skel"></div><div class="skel"></div>';
  const q = new URLSearchParams({ kind, plat: P.from.lat, plng: P.from.lng, dlat: P.to.lat, dlng: P.to.lng, seats, weight: w });
  const r = await api('GET', '/trips/search?' + q);
  LAST = { kind, seats, w, r, photo: kind === 'parcel' ? await fileVal('pf') : undefined, pt: V('pt'), rn: V('rn'), rp: V('rp'), pn: V('pn'), from: P.from, to: P.to };
  renderResults();
}
function renderResults() {
  $('#res').innerHTML = LAST.r.length ? LAST.r.map((x, i) => { const d = disc(x.quote.total);
    return `<div class="card"><div class="row"><b>${esc(x.trip.rider.name)} ${x.trip.rider.rating ? '⭐' + x.trip.rider.rating : ''}</b><span class="price">${d ? `<span class="old">${rs(x.quote.total)}</span>` : ''}${rs(x.quote.total - d)}</span></div>
    <div class="muted">🏍 ${esc(x.trip.rider.reg_no)} • ${esc(x.trip.src.name)} → ${esc(x.trip.dst.name)}</div><div class="muted">🕒 ${fmtDT(x.trip.depart_at)} • ${x.quote.km} ${t('km')}</div>
    <div class="muted">${t('fare')} ${rs(x.quote.fare)} + ${t('fee')} ${rs(x.quote.pfee)}${d ? ` − 🎁 ${rs(d)}` : ''}</div>
    <div class="grid"><button class="btn sm" style="width:100%" onclick="book(${i},'cash')">${t('book')} • ${t('cash')}</button><button class="btn violet sm" style="width:100%" onclick="book(${i},'online')">${t('book')} • UPI</button></div>
    <button class="chip" onclick="routePreview(${i})">🗺 ${t('viewroute')}</button><div id="rm${i}"></div></div>`; }).join('') : `<div class="card">${t('none')}</div>`;
}
async function routePreview(i) {
  const host = $('#rm' + i); if (host.firstChild) { host.innerHTML = ''; return; }
  host.innerHTML = '<div class="map sm"></div>'; const x = LAST.r[i];
  const map = await RR.maps.create(host.firstChild, { center: [x.trip.src.lat, x.trip.src.lng], zoom: 10 });
  map.line(x.trip.route, '#6366f1'); map.marker({ lat: LAST.from.lat, lng: LAST.from.lng, emoji: '🟢', color: '#10b981' }); map.marker({ lat: LAST.to.lat, lng: LAST.to.lng, emoji: '🏁', color: '#ef4444' });
  map.fit([...x.trip.route, [LAST.from.lat, LAST.from.lng], [LAST.to.lat, LAST.to.lng]]);
}
async function book(i, pay_mode) {
  const x = LAST.r[i], b = { kind: LAST.kind, trip_id: x.trip.id, pickup: LAST.from, drop: LAST.to, pay_mode, promo: S.promo?.code };
  if (LAST.kind === 'ride') b.seats = Number(LAST.seats); else Object.assign(b, { weight_kg: Number(LAST.w), parcel_type: LAST.pt, receiver_name: LAST.rn, receiver_phone: LAST.rp, notes: LAST.pn, parcel_photo: LAST.photo });
  await api('POST', '/orders', b); confetti(); toast(t('booked')); setTimeout(ordersView, 700);
}

// ---------- passenger: orders ----------
async function ordersView() {
  S.onNotify = ordersView; loading(); const list = await api('GET', '/orders/mine'); S.orders = Object.fromEntries(list.map((o) => [o.id, o]));
  view(`<h2>🎫 ${t('mybook')}</h2>${list.map(orderCard).join('') || `<div class="card" style="text-align:center"><div style="font-size:54px">🛣️</div>${t('empty')}<button class="btn" onclick="searchView('ride')">${t('findride')}</button></div>`}`, 'orders');
}
const STEP_IDX = { requested: 0, accepted: 1, ongoing: 2, completed: 3 };
const timeline = (o) => (STEP_IDX[o.status] === undefined ? '' : `<div class="steps">${L[lang].steps.map((s, i) => `<div class="${i <= STEP_IDX[o.status] ? 'on' : ''} ${i === STEP_IDX[o.status] && o.status !== 'completed' ? 'now' : ''}">${s}</div>`).join('')}</div>`);
function orderCard(o) {
  const cls = ['cancelled', 'rejected'].includes(o.status) ? 'x' : o.status === 'completed' ? '' : 'w', act = ['accepted', 'ongoing'].includes(o.status);
  return `<div class="card"><div class="row"><b>${o.kind === 'ride' ? '🏍' : '📦'} #${o.id} ${esc(o.pickup.name)} → ${esc(o.drop.name)}</b><span class="pill ${cls}">${st(o.status)}</span></div>${timeline(o)}
  <div class="muted">👤 ${esc(o.rider.name)} ${o.rider.rating ? '⭐' + o.rider.rating : ''} • 🏍 ${esc(o.rider.reg_no)}</div>
  <div class="muted">🕒 ${fmtDT(o.depart_at)} • ${t('total')} <b>${rs(o.total)}</b> ${o.discount ? `(🎁 −${rs(o.discount)})` : ''} (${o.pay_mode === 'online' ? 'UPI: ' + o.pay_status : t('cash')})</div>
  ${o.pickup_otp ? `<div class="muted">${t('code')}</div><div class="otp">${o.pickup_otp}</div>` : ''}${o.delivery_otp ? `<div class="muted">${t('dcode')}</div><div class="otp">${o.delivery_otp}</div>` : ''}
  <div>${o.pay_mode === 'online' && o.pay_status === 'unpaid' && act ? `<button class="btn warm sm" onclick="payNow(${o.id})">💳 ${t('pay')}</button>` : ''}
  ${act ? `<button class="btn sm" onclick="trackView(${o.trip_id},${o.id})">📍 ${t('track')}</button><button class="btn alt sm" onclick="chatView(${o.id})">💬 ${t('chat')}</button><button class="btn alt sm" onclick="shareTrip(${o.id})">👪 ${t('share')}</button>` : ''}
  ${o.status === 'accepted' ? `<a class="btn violet sm" target="_blank" rel="noopener" href="${RR.maps.navUrl(S.pos, o.pickup)}">🧭 ${t('navigate')}</a>` : ''}
  ${['requested', 'accepted'].includes(o.status) ? `<button class="btn red sm" onclick="cancelOrder(${o.id})">${t('cancel')}</button>` : ''}
  ${o.status === 'completed' ? `<button class="btn alt sm" onclick="receiptView(${o.id})">🧾 ${t('receipt')}</button><button class="btn alt sm" onclick="dispute(${o.id})">⚠ ${t('dispute')}</button><div class="muted" style="margin-top:6px">${t('ratingq')}</div><span class="stars" id="st${o.id}">${[1, 2, 3, 4, 5].map((n) => `<button onclick="review(${o.id},${n})">★</button>`).join('')}</span>` : ''}</div></div>`;
}
async function cancelOrder(id) { if (!confirm(t('cancel') + '?')) return; const r = await api('POST', `/orders/${id}/cancel`); if (r.penalty) toast(rs(r.penalty) + ' ' + (lang === 'hi' ? 'देर से रद्द करने का शुल्क' : 'late-cancel charge'), '⚠️'); ordersView(); }
async function review(id, stars) { await api('POST', `/orders/${id}/review`, { stars }); document.querySelectorAll(`#st${id} button`).forEach((b, i) => b.classList.toggle('on', i < stars)); if (stars >= 4) confetti(70); toast(t('thanks'), '⭐'); }
async function dispute(id) { const note = prompt(t('reason')); if (note) { await api('POST', '/disputes', { order_id: id, note }); toast(t('sent'), '✔'); } }
async function shareTrip(id) {
  const { token } = await api('POST', `/orders/${id}/share`, {}), url = location.origin + '/?track=' + token;
  if (navigator.share) { try { await navigator.share({ title: t('app'), text: t('sharetext'), url }); } catch { /* cancelled */ } }
  else { try { await navigator.clipboard.writeText(url); toast(t('copied'), '📋'); } catch { prompt(t('share'), url); } }
}
async function payNow(id) {
  const p = await api('POST', `/orders/${id}/pay`);
  if (p.provider === 'razorpay') {
    if (!window.Razorpay) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = res; s.onerror = rej; document.head.append(s); });
    new window.Razorpay({ key: p.key_id, order_id: p.provider_order_id, amount: p.amount, currency: 'INR', name: 'RuralRide', handler: async (r) => { await api('POST', '/pay/confirm', { order_id: r.razorpay_order_id, payment_id: r.razorpay_payment_id, signature: r.razorpay_signature }); confetti(); ordersView(); } }).open();
  } else { await api('POST', '/pay/confirm', { order_id: p.provider_order_id, payment_id: 'mock_pay', signature: 'mock' }); toast('✔ (test mode)'); confetti(60); ordersView(); }
}
function receiptView(id) {
  const o = S.orders[id]; if (!o) return;
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div><div class="receipt"><h3>🏍 RuralRide — ${t('receipt')}</h3><div class="row"><span>#${o.id}</span><span>${dstr(o.depart_at)}</span></div>
    <div class="row"><span>${o.kind === 'ride' ? '🏍' : '📦'} ${esc(o.pickup.name)}</span><span>${t('rcpt_to')} ${esc(o.drop.name)}</span></div>
    <div class="row"><span>${esc(o.rider.name)}</span><span>${esc(o.rider.reg_no)}</span></div><div class="row"><span>${o.distance_km} ${t('km')}</span><span></span></div>
    <div class="row"><span>${t('fare')}</span><span>${rs(o.fare)}</span></div><div class="row"><span>${t('fee')}</span><span>${rs(o.pfee)}</span></div>
    ${o.discount ? `<div class="row"><span>🎁 ${esc(o.promo_code)}</span><span>−${rs(o.discount)}</span></div>` : ''}<div class="row"><b>${t('total')}</b><b>${rs(o.total)}</b></div>
    <div class="row"><span>${t('paidvia')}</span><span>${o.pay_mode === 'online' ? 'UPI (' + o.pay_status + ')' : t('cash')}</span></div></div>
    <button class="btn" onclick="window.print()">🖨 ${t('print')}</button><button class="btn alt" id="rx">${t('close')}</button></div>`;
  document.body.append(m); m.querySelector('#rx').onclick = () => m.remove();
}

// ---------- tracking & chat ----------
async function trackView(tripId, orderId) {
  const [live, trip, order] = await Promise.all([api('GET', `/trips/${tripId}/live`), api('GET', `/trips/${tripId}`), api('GET', `/orders/${orderId}`)]);
  view(`${back('ordersView')}<h2>📍 ${t('track')}</h2><div id="map" class="map"></div><div id="tinfo" class="card"></div><a class="btn violet" target="_blank" rel="noopener" href="${RR.maps.navUrl(null, order.status === 'ongoing' ? order.drop : order.pickup)}">🧭 ${t('navigate')}</a>`, 'orders');
  const map = await RR.maps.create($('#map'), { center: [trip.src.lat, trip.src.lng], zoom: 11 });
  map.line(trip.route, '#6366f1'); map.marker({ lat: order.pickup.lat, lng: order.pickup.lng, emoji: '🟢', color: '#10b981', title: order.pickup.name }); map.marker({ lat: order.drop.lat, lng: order.drop.lng, emoji: '🏁', color: '#ef4444', title: order.drop.name });
  map.fit([...trip.route, [order.pickup.lat, order.pickup.lng], [order.drop.lat, order.drop.lng]]);
  let mk = null;
  const target = order.status === 'ongoing' ? order.drop : order.pickup;
  const info = (d) => {
    if (d.lat == null) { $('#tinfo').innerHTML = `<span class="pill w">${st(d.status)}</span> <span class="muted">${t('nolive')}<span class="dots"></span></span>`; return; }
    const km = RR.maps.distanceKm([d.lat, d.lng], [target.lat, target.lng]), mins = Math.max(1, Math.round((km / 25) * 60));
    $('#tinfo').innerHTML = `<div class="row"><span class="pill b">${st(d.status)}</span><span class="price">~${mins} ${t('min')}</span></div><div class="muted">${km.toFixed(1)} ${t('km')} ${t('away')} • ${d.ts ? new Date(d.ts).toLocaleTimeString() : ''}</div>`;
  };
  const place = (d) => { if (d.lat == null) return; if (mk) mk.set(d.lat, d.lng); else { mk = map.marker({ lat: d.lat, lng: d.lng, emoji: '🏍', color: '#6366f1', pulse: true, title: 'Rider' }); } };
  place(live); info(live);
  S.onLoc = (d) => { if (d.trip_id !== tripId) return; place(d); info(d); };
}
async function chatView(orderId) {
  const m = document.createElement('div'); m.className = 'modal';
  const paint = async () => { const ms = await api('GET', `/orders/${orderId}/messages`); const c = m.querySelector('.chat'); c.innerHTML = ms.map((x) => `<div class="msg ${x.from_id === S.user.id ? 'me' : ''}">${esc(x.body)}</div>`).join('') || `<p class="muted">💬</p>`; c.scrollTop = c.scrollHeight; };
  m.innerHTML = `<div><h3>💬 ${t('chat')}</h3><div class="chat"></div><input id="cm" maxlength="300" placeholder="..."><button class="btn" id="cs">${t('save')}</button><button class="btn alt" id="cx">${t('back')}</button></div>`; document.body.append(m);
  const prev = S.onNotify; m.querySelector('#cx').onclick = () => { S.onNotify = prev; m.remove(); };
  m.querySelector('#cs').onclick = async () => { if (V('cm')) { await api('POST', `/orders/${orderId}/messages`, { body: V('cm') }); $('#cm').value = ''; paint(); } };
  S.onNotify = paint; paint();
}
async function sos() {
  if (!confirm(t('sosq'))) return;
  navigator.geolocation.getCurrentPosition(async (p) => { await api('POST', '/sos', { lat: p.coords.latitude, lng: p.coords.longitude }); toast('SOS ✔', '🚨'); }, async () => { await api('POST', '/sos', {}); toast('SOS ✔', '🚨'); });
}

// ---------- profile, contacts, saved places, KYC ----------
function contactRow(kind, val, ok) {
  const k = kind === 'email';
  return `<div class="card flat"><div class="row"><b>${k ? '✉️ ' + t('email') : '📱 ' + t('phone')}</b>${val ? `<span class="pill ${ok ? '' : 'w'}">${ok ? t('verified') : t('notver')}</span>` : ''}</div>
    ${val ? `<div>${esc(val)}</div>` : ''}${val && ok ? '' : `<input id="${k ? 'nem' : 'nph'}" ${k ? 'type="email"' : 'type="tel" maxlength="10"'} placeholder="${k ? 'name@example.com' : '98XXXXXXXX'}" value="${esc(val || '')}"><div id="cbox_${kind}"><button class="btn alt sm" onclick="addContact('${kind}')">${val ? t('getotp') : (k ? t('addemail') : t('addphone'))}</button></div>`}</div>`;
}
async function addContact(kind) {
  const v = V(kind === 'email' ? 'nem' : 'nph'); if (!v) return; S.pendingContact = v;
  const d = await api('POST', `/me/${kind}/otp`, kind === 'email' ? { email: v } : { phone: v });
  $('#cbox_' + kind).innerHTML = `<input id="ccode" inputmode="numeric" maxlength="6" placeholder="${t('otp')}">${d.dev_otp ? `<div class="devhint">🧪 DEV: ${d.dev_otp}</div>` : ''}<button class="btn sm" onclick="verifyContact('${kind}')">${t('verify')}</button>`;
}
async function verifyContact(kind) { S.user = await api('POST', `/me/${kind}/verify`, { [kind]: S.pendingContact, code: V('ccode') }); confetti(50); toast(t('verified'), '✔'); profileView(); }
async function addPlace() {
  placePicker(t('addplace'), async (p) => { const label = V('plbl') || 'other'; await api('POST', '/places', { ...p, label }); S.places = await api('GET', '/places'); profileView(); });
}
async function delPlace(id) { await api('DELETE', `/places/${id}`); S.places = await api('GET', '/places'); profileView(); }
function profileView() {
  const u = S.user;
  view(`<div class="card"><div class="avatar">${u.photo ? `<img src="${esc(u.photo)}" alt="">` : esc((u.name || '?')[0].toUpperCase())}</div><h2 style="text-align:center;margin:0">${esc(u.name || '')}</h2><div class="muted" style="text-align:center">${t(u.role)} ${u.rating ? '• ⭐ ' + u.rating : ''}</div></div>
  <div class="card"><h3>${t('contact')}</h3>${contactRow('email', u.email, u.email_verified)}${contactRow('phone', u.phone, u.phone_verified)}</div>
  <div class="card"><h3>${t('profile')}</h3><label>${t('name')}</label><input id="pn1" value="${esc(u.name)}"><label>${t('age')}</label><input id="pa" type="number" value="${esc(u.age)}"><label>${t('addr')}</label><input id="pd" value="${esc(u.address)}">
  <label>${t('emerg')}: ${t('ename')}</label><input id="en" value="${esc(u.emergency_name)}"><label>${t('ephone')}</label><input id="ep" type="tel" maxlength="10" value="${esc(u.emergency_phone)}"><label>${t('photo')}</label><input id="ppic" type="file" accept="image/*" capture="user">
  <button class="btn" onclick="saveProfile()">${t('save')}</button></div>
  <div class="card"><h3>⭐ ${t('myplaces')}</h3>${S.places.map((p) => `<div class="row" style="padding:6px 0"><span>${placeIcon(p.label)} ${esc(p.name)}</span><button class="chip" onclick="delPlace(${p.id})">🗑</button></div>`).join('') || `<p class="muted">${t('empty')}</p>`}
  <select id="plbl"><option value="home">🏠 ${t('homeL')}</option><option value="work">💼 ${t('workL')}</option><option value="other">⭐ ${t('otherL')}</option></select><button class="btn alt" onclick="addPlace()">＋ ${t('addplace')}</button></div>
  ${u.kyc_status === 'verified' ? '' : `<div class="card"><h3>🪪 ${t('kyc')}</h3><span class="pill w">${L[lang].kycs[u.kyc_status]}</span>${u.kyc_note ? `<p class="muted">${esc(u.kyc_note)}</p>` : ''}<label>${t('doc')}</label><select id="kt"><option value="aadhaar">Aadhaar</option><option value="licence">Driving licence</option><option value="voter">Voter ID</option></select><label>${t('last4')}</label><input id="k4" maxlength="4"><label>${t('photo')}</label><input id="kp" type="file" accept="image/*" capture="environment"><button class="btn" onclick="saveKyc()">${t('save')}</button></div>`}
  <div class="grid"><button class="btn alt" onclick="setTheme()">🌓 ${t('theme')}</button><button class="btn red" onclick="logout()">🚪 ${t('logout')}</button></div>`, 'profile');
}
async function saveProfile() { S.user = await api('PUT', '/me', { name: V('pn1'), age: V('pa') || undefined, address: V('pd'), emergency_name: V('en'), emergency_phone: V('ep') || undefined, photo: await fileVal('ppic'), lang }); toast('✔'); profileView(); }
async function saveKyc() { const photo = await fileVal('kp'); if (!photo) return toast(t('photo'), '⚠️'); await api('POST', '/kyc', { doc_type: V('kt'), doc_last4: V('k4'), photo }); S.user = await api('GET', '/me'); toast('✔'); home(); }
async function alertsView() {
  loading(); const n = await api('GET', '/notifications'); api('POST', '/notifications/read').catch(() => {}); S.unread = 0; paintBadge();
  view(`<h2>🔔 ${t('alerts')}</h2>${n.map((x) => `<div class="card"><div class="row"><b>${esc(x.title)}</b>${x.read ? '' : '<span class="pill b">new</span>'}</div><div class="muted">${esc(x.body)}</div><div class="muted">${new Date(x.ts + 'Z').toLocaleString(loc())}</div></div>`).join('') || `<div class="card" style="text-align:center"><div style="font-size:54px">🔕</div>${t('empty')}</div>`}`, 'alerts');
}

// ---------- rider ----------
async function vehiclesView() {
  const v = await api('GET', '/vehicles');
  view(`${back()}<h2>🏍 ${t('vehicles')}</h2>${v.map((x) => `<div class="card row"><b>🏍 ${esc(x.reg_no)} ${esc(x.model)}</b><span class="pill ${x.status === 'verified' ? '' : 'w'}">${esc(x.status)}</span></div>`).join('')}
  <div class="card"><h3>${t('addveh')}</h3><label>${t('regno')}</label><input id="vr"><label>${t('model')}</label><input id="vm"><label>Licence no.</label><input id="vl"><label>RC / ${t('doc')} ${t('photo')}</label><input id="vp" type="file" accept="image/*" capture="environment"><button class="btn" onclick="addVeh()">${t('save')}</button></div>`, 'home');
}
async function addVeh() { await api('POST', '/vehicles', { reg_no: V('vr'), model: V('vm'), licence_no: V('vl'), doc_photo: await fileVal('vp') }); toast('✔'); vehiclesView(); }
async function newTripView() {
  const v = (await api('GET', '/vehicles')).filter((x) => x.status === 'verified'); P.tf = P.tt = null; P.route = null;
  const d = new Date(Date.now() + 3600e3 - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
  view(`${back()}<div class="card"><h2>➕ ${t('newtrip')}</h2>${v.length ? '' : `<p class="note">${lang === 'hi' ? 'सत्यापित वाहन ज़रूरी' : 'A verified vehicle is required'}</p>`}
  <label>${t('vehicles')}</label><select id="tv">${v.map((x) => `<option value="${x.id}">${esc(x.reg_no)}</option>`).join('')}</select>${placeBox('tf', t('from'))}${placeBox('tt', t('to'))}
  <div id="prev"></div><label>${t('depart')}</label><input id="td" type="datetime-local" value="${d}"><label>${t('seats')}</label><select id="ts"><option>1</option><option>2</option><option>0</option></select>
  <label>${t('kg')}</label><input id="tk" type="number" value="10"><label>${t('price')}</label><input id="tp" type="number" step="0.5" value="2" oninput="updEarn()"><div id="earn" class="muted"></div><button class="btn" onclick="createTrip()">${t('save')}</button></div>`, 'home');
  P.onPick = (id) => { if (id === 'tf' || id === 'tt') previewRoute(); };
}
async function previewRoute() {
  if (!P.tf || !P.tt) return; const host = $('#prev'); host.innerHTML = '<div class="map sm"></div>';
  const r = await RR.maps.route(P.tf, P.tt); P.route = r;
  const map = await RR.maps.create(host.firstChild, { center: [P.tf.lat, P.tf.lng], zoom: 10 });
  map.line(r.path, '#6366f1'); map.marker({ lat: P.tf.lat, lng: P.tf.lng, emoji: '🟢', color: '#10b981' }); map.marker({ lat: P.tt.lat, lng: P.tt.lng, emoji: '🏁', color: '#ef4444' }); map.fit(r.path);
  host.insertAdjacentHTML('beforeend', `<div class="row"><span class="pill b">📏 ${r.km.toFixed(1)} ${t('km')}</span><span class="pill b">⏱ ${r.mins} ${t('min')}</span><span class="pill">${r.by === 'google' ? 'Google Maps' : 'OpenStreetMap'}</span></div>`); updEarn();
}
function updEarn() { const e = $('#earn'); if (e && P.route) e.textContent = `${t('estearn')}: ${rs(Math.round(P.route.km * Number(V('tp') || 0) * 100))}`; }
async function createTrip() {
  if (!P.tf || !P.tt) return toast(t('pick'), '⚠️'); toast('...');
  const route = P.route || (await RR.maps.route(P.tf, P.tt));
  await api('POST', '/trips', { vehicle_id: Number(V('tv')), src: P.tf, dst: P.tt, route: route.path, depart_at: new Date(V('td')).toISOString(), seats: Number(V('ts')), parcel_kg: Number(V('tk')), price_per_km: Number(V('tp')) });
  confetti(80); toast('✔'); tripsView();
}
async function tripsView() {
  S.onNotify = tripsView; loading(); const trips = await api('GET', '/trips/mine'), out = [];
  for (const tr of trips.slice(0, 12)) { const reqs = ['scheduled', 'started', 'ongoing'].includes(tr.status) ? await api('GET', `/trips/${tr.id}/requests`) : []; out.push(tripCard(tr, reqs)); }
  view(`<h2>🗓 ${t('mytrips')}</h2>${out.join('') || `<div class="card" style="text-align:center"><div style="font-size:54px">🛵</div>${t('empty')}<button class="btn" onclick="newTripView()">${t('newtrip')}</button></div>`}`, 'trips');
}
function tripCard(tr, reqs) {
  const live = ['scheduled', 'started', 'ongoing'].includes(tr.status);
  return `<div class="card"><div class="row"><b>${esc(tr.src.name)} → ${esc(tr.dst.name)}</b><span class="pill ${tr.status === 'completed' ? '' : 'w'}">${st(tr.status)}</span></div>
  <div class="muted">🕒 ${fmtDT(tr.depart_at)} • ${t('seats')} ${tr.seats_left}/${tr.seats} • 📦 ${tr.parcel_left}/${tr.parcel_kg} kg</div>
  ${live ? `<a class="chip" target="_blank" rel="noopener" href="${RR.maps.navUrl(null, tr.dst)}">🧭 ${t('navigate')}</a>` : ''}
  ${reqs.filter((o) => !['cancelled', 'rejected'].includes(o.status)).map((o) => `<div class="card flat"><div class="row"><b>${o.kind === 'ride' ? '🧍' : '📦'} ${esc(o.passenger.name)} ${o.passenger.rating ? '⭐' + o.passenger.rating : ''}</b><span class="pill b">${st(o.status)}</span></div>${timeline(o)}
    <div class="muted">${esc(o.pickup.name)} → ${esc(o.drop.name)} • ${o.distance_km} km • ${rs(o.fare - (o.rfee || 0))} ${o.kind === 'parcel' ? '• ' + esc(o.parcel_type) + ' ' + o.weight_kg + 'kg → ' + esc(o.receiver_name) : ''}</div>
    ${o.status === 'requested' ? `<button class="btn sm" onclick="respond(${o.id},true)">✔ ${t('accept')}</button><button class="btn red sm" onclick="respond(${o.id},false)">${t('reject')}</button>` : ''}
    ${['accepted', 'ongoing'].includes(o.status) ? `<a class="btn violet sm" target="_blank" rel="noopener" href="${RR.maps.navUrl(S.pos, o.status === 'ongoing' ? o.drop : o.pickup)}">🧭 ${o.status === 'ongoing' ? t('km') : t('go')}</a>` : ''}
    ${o.status === 'accepted' && ['started', 'ongoing'].includes(tr.status) ? `<button class="btn warm sm" onclick="pickup(${o.id})">🔑 ${t('pickup')}</button>` : ''}
    ${o.status === 'ongoing' ? `<button class="btn sm" onclick="deliver(${o.id},'${o.kind}')">✔ ${t('deliver')}</button>` : ''}
    ${['accepted', 'ongoing'].includes(o.status) ? `<button class="btn alt sm" onclick="chatView(${o.id})">💬</button>` : ''}</div>`).join('')}
  ${tr.status === 'scheduled' ? `<button class="btn sm" onclick="tripStatus(${tr.id},'started')">▶ ${t('start')}</button><button class="btn red sm" onclick="tripStatus(${tr.id},'cancelled')">${t('cancel')}</button>` : ''}
  ${['started', 'ongoing'].includes(tr.status) ? `<button class="btn alt sm" onclick="toggleShare(${tr.id})">${S.sharing === tr.id ? '⏹ ' + t('stopshare') : '📡 ' + t('shareloc')}</button><button class="btn sm" onclick="tripStatus(${tr.id},'completed')">🏁 ${t('done')}</button>` : ''}</div>`;
}
async function respond(id, accept) { await api('POST', `/orders/${id}/respond`, { accept }); if (accept) confetti(40); tripsView(); }
async function pickup(id) { const otp = prompt(t('pickup')); if (otp) { await api('POST', `/orders/${id}/pickup`, { otp }); tripsView(); } }
async function deliver(id, kind) { const otp = kind === 'parcel' ? prompt(t('dcode')) : undefined; if (kind === 'parcel' && !otp) return; await api('POST', `/orders/${id}/deliver`, { otp }); confetti(60); tripsView(); }
async function tripStatus(id, status) {
  if (status === 'cancelled' && !confirm(t('cancel') + '?')) return; await api('POST', `/trips/${id}/status`, { status });
  if (status === 'started') startShare(id); if (['completed', 'cancelled'].includes(status)) stopShare(); if (status === 'completed') { confetti(); toast(t('tripdone')); } tripsView();
}
function startShare(id) {
  stopShare(); S.sharing = id; let last = 0;
  S.watch = navigator.geolocation.watchPosition((p) => { if (Date.now() - last < 8000) return; last = Date.now(); S.pos = { lat: p.coords.latitude, lng: p.coords.longitude }; api('POST', `/trips/${id}/location`, { lat: p.coords.latitude, lng: p.coords.longitude }).catch(() => {}); }, () => toast(t('locneed')), { enableHighAccuracy: true, maximumAge: 5000 });
}
function stopShare() { if (S.watch != null) navigator.geolocation.clearWatch(S.watch); S.watch = null; S.sharing = null; }
function toggleShare(id) { S.sharing === id ? stopShare() : startShare(id); tripsView(); }
async function earnView() {
  loading(); const [e, s] = await Promise.all([api('GET', '/earnings'), api('GET', '/stats/me')]);
  view(`<h2>💰 ${t('earn')}</h2><div class="card hero"><div class="muted">${t('net')}</div><div style="font-size:38px;font-weight:900" data-count="${Math.round(e.net / 100)}" data-pre="₹">₹0</div>
    <div class="stats"><div class="stat"><b>${e.trips}</b><span>${t('trips')}</span></div><div class="stat"><b>${rs(e.gross)}</b><span>${t('gross')}</span></div><div class="stat"><b>−${rs(e.platform_fee)}</b><span>${t('fee')}</span></div></div></div>
    <div class="card"><div class="row"><b>${t('last7')}</b><span class="muted">${t('dues')}: ${rs(e.cash_dues)}</span></div>${chart(s.days)}</div>
    ${e.rows.map((r) => `<div class="card row"><span>${r.kind === 'ride' ? '🏍' : '📦'} ${esc(r.pickup_name)} → ${esc(r.drop_name)}</span><b>${rs(r.fare - r.rfee)}</b></div>`).join('')}`, 'earn');
}

// ---------- shared live-trip link (public, consent-based) ----------
async function trackShared(token) {
  try {
    S.cfg = S.cfg || (await (await fetch('/api/config')).json()); RR.maps.init(S.cfg);
    const d = await (await fetch('/api/share/' + encodeURIComponent(token))).json(); if (d.error) throw 0;
    view(`${brandHtml()}<div class="card"><h2>📍 ${esc(d.rider)} • ${esc(d.reg_no)}</h2><p>${esc(d.src)} → ${esc(d.dst)}</p><div id="map" class="map"></div><p class="muted">${esc(d.status)} ${d.ts ? new Date(d.ts).toLocaleTimeString() : ''}</p></div>`);
    if (d.lat != null) { const map = await RR.maps.create($('#map'), { center: [d.lat, d.lng], zoom: 14 }); map.marker({ lat: d.lat, lng: d.lng, emoji: '🏍', color: '#6366f1', pulse: true }); }
    setTimeout(() => trackShared(token), 15000);
  } catch { view(`<div class="card">Link expired.</div>`); }
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
RR.onMapsFailed = () => toast(lang === 'hi' ? 'Google Maps चालू नहीं हुआ — मुफ़्त नक्शा इस्तेमाल हो रहा है' : 'Google Maps could not start — using the free map instead', 'ℹ️');
const trk = new URLSearchParams(location.search).get('track');
document.documentElement.lang = lang; $('#lg').textContent = lang === 'hi' ? 'EN' : 'हिं'; applyTheme();
trk ? trackShared(trk) : boot();
