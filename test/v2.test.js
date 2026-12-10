import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';

// ---- a tiny fake of Supabase Auth: /auth/v1/otp and /auth/v1/verify ----
const sent = new Map(); // email -> code
let supaHits = 0, rateLimitNext = false;
const fakeSupabase = http.createServer((req, res) => {
  let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
    supaHits++;
    const b = JSON.parse(raw || '{}'), out = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.headers.apikey !== 'anon-key') return out(401, { msg: 'Invalid API key' });
    if (req.url === '/auth/v1/otp') {
      if (rateLimitNext) { rateLimitNext = false; return out(429, { error_code: 'over_email_send_rate_limit', msg: 'rate limit' }); }
      sent.set(b.email, '123456'); return out(200, {});
    }
    if (req.url === '/auth/v1/verify') {
      if (b.type === 'email' && sent.get(b.email) === b.token) return out(200, { access_token: 'x', user: { email: b.email, email_confirmed_at: 'now' } });
      return out(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
    }
    out(404, {});
  });
});

let app, base, supaUrl;
const env = (extra = {}) => ({ NODE_ENV: 'test', JWT_SECRET: 's', OTP_IP_LIMIT: '1000', ADMIN_EMAILS: 'boss@example.com', ADMIN_PASSWORD: 'pw!', GOOGLE_MAPS_API_KEY: 'gkey', ...extra });
before(async () => {
  await new Promise((r) => fakeSupabase.listen(0, r));
  supaUrl = `http://127.0.0.1:${fakeSupabase.address().port}`;
  app = createApp({ env: env({ SUPABASE_URL: supaUrl, SUPABASE_ANON_KEY: 'anon-key', DEV_OTP: '0' }) });
  await new Promise((r) => app.server.listen(0, r)); base = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => { await app.close(); fakeSupabase.close(); });

async function call(method, p, token, body, b = base) {
  const r = await fetch(b + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const type = r.headers.get('content-type') || '';
  return { status: r.status, data: type.includes('json') ? await r.json() : await r.text(), headers: r.headers };
}
async function emailLogin(email, extra = {}) {
  const o = await call('POST', '/api/auth/email/otp', null, { email });
  assert.equal(o.status, 200, JSON.stringify(o.data));
  const v = await call('POST', '/api/auth/email/verify', null, { email, code: '123456', ...extra });
  assert.equal(v.status, 200, JSON.stringify(v.data));
  return v.data;
}

test('public config exposes maps key and login methods without secrets', async () => {
  const c = (await call('GET', '/api/config')).data;
  assert.equal(c.google_maps_key, 'gkey'); assert.equal(c.supabase, true); assert.equal(c.email_login, true); assert.equal(c.dev, false);
  assert.ok(!JSON.stringify(c).includes('anon-key') && !JSON.stringify(c).includes('pw!'));
});

test('Supabase email OTP: send, wrong code, verify, register, no dev code leaked', async () => {
  const o = await call('POST', '/api/auth/email/otp', null, { email: 'Sita@Example.com ' });
  assert.equal(o.status, 200); assert.equal(o.data.dev_otp, undefined);
  assert.equal(sent.get('sita@example.com'), '123456'); // email was normalised
  const bad = await call('POST', '/api/auth/email/verify', null, { email: 'sita@example.com', code: '000000', role: 'passenger' });
  assert.equal(bad.status, 401);
  const need = await call('POST', '/api/auth/email/verify', null, { email: 'sita@example.com', code: '123456' });
  assert.equal(need.status, 200); assert.equal(need.data.need_role, true); assert.ok(need.data.ticket && !need.data.token); // new user: code proven, now choose a role
  const sneaky = await call('POST', '/api/auth/email/verify', null, { email: 'sita@example.com', ticket: need.data.ticket, role: 'admin', name: 'Sita' });
  assert.ok(sneaky.data.need_role && !sneaky.data.token); // cannot self-register as admin
  assert.equal((await call('POST', '/api/auth/email/verify', null, { email: 'other@example.com', ticket: need.data.ticket, role: 'passenger' })).status, 401); // ticket is bound to the email
  const ok = await call('POST', '/api/auth/email/verify', null, { email: 'sita@example.com', ticket: need.data.ticket, role: 'passenger', name: 'Sita' });
  assert.equal(ok.status, 200); assert.equal(ok.data.user.email, 'sita@example.com'); assert.equal(ok.data.user.email_verified, true); assert.equal(ok.data.user.phone, null);
  // second login finds the same account
  const again = await emailLogin('sita@example.com');
  assert.equal(again.user.id, ok.data.user.id); assert.equal(again.is_new, false);
  assert.equal((await call('POST', '/api/auth/email/otp', null, { email: 'not-an-email' })).status, 400);
});

test('Supabase rate-limit and outage are reported clearly', async () => {
  rateLimitNext = true;
  const r = await call('POST', '/api/auth/email/otp', null, { email: 'rl@example.com' });
  assert.equal(r.status, 429); assert.match(r.data.error, /wait/i);
  const dead = createApp({ env: env({ SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_ANON_KEY: 'anon-key' }) });
  await new Promise((res) => dead.server.listen(0, res));
  const x = await call('POST', '/api/auth/email/otp', null, { email: 'a@example.com' }, `http://127.0.0.1:${dead.server.address().port}`);
  assert.equal(x.status, 502); await dead.close();
});

test('admin must pass email OTP and the admin password', async () => {
  await call('POST', '/api/auth/email/otp', null, { email: 'boss@example.com' });
  assert.equal((await call('POST', '/api/auth/email/verify', null, { email: 'boss@example.com', code: '123456' })).status, 401);
  assert.equal((await call('POST', '/api/auth/email/verify', null, { email: 'boss@example.com', code: '123456', admin_password: 'nope' })).status, 401);
  const a = await emailLogin('boss@example.com', { admin_password: 'pw!' });
  assert.equal(a.user.role, 'admin');
});

test('add and verify email / phone on an existing account; duplicates refused', async () => {
  const rider = await emailLogin('rider1@example.com', { role: 'rider', name: 'Ramesh' });
  const t = rider.token;
  // add phone (dev SMS provider prints code; DEV_OTP off here so use outbox)
  const o = await call('POST', '/api/me/phone/otp', t, { phone: '9876543210' });
  assert.equal(o.status, 200);
  const code = app.sms.outbox.at(-1).text.match(/OTP: (\d{6})/)[1];
  assert.equal((await call('POST', '/api/me/phone/verify', t, { phone: '9876543210', code: '111111' })).status, 401);
  const v = await call('POST', '/api/me/phone/verify', t, { phone: '9876543210', code });
  assert.equal(v.status, 200); assert.equal(v.data.phone, '9876543210'); assert.equal(v.data.phone_verified, true);
  // another account cannot claim the same phone or email
  const other = await emailLogin('other@example.com', { role: 'passenger', name: 'Other' });
  assert.equal((await call('POST', '/api/me/phone/otp', other.token, { phone: '9876543210' })).status, 409);
  assert.equal((await call('POST', '/api/me/email/otp', other.token, { email: 'rider1@example.com' })).status, 409);
  // profile update cannot change email without verification
  await call('PUT', '/api/me', other.token, { email: 'hacker@example.com', name: 'Other' });
  assert.equal((await call('GET', '/api/me', other.token)).data.email, 'other@example.com');
  // phone login still works for the same account
  const pl = await call('POST', '/api/auth/otp', null, { phone: '9876543210' });
  assert.equal(pl.status, 200);
  const pcode = app.sms.outbox.at(-1).text.match(/OTP: (\d{6})/)[1];
  const pv = await call('POST', '/api/auth/verify', null, { phone: '9876543210', code: pcode });
  assert.equal(pv.data.user.id, rider.user.id);
});

test('saved places: add, list, limit, delete only own', async () => {
  const a = (await emailLogin('p1@example.com', { role: 'passenger', name: 'P1' })).token, b = (await emailLogin('p2@example.com', { role: 'passenger', name: 'P2' })).token;
  const home = await call('POST', '/api/places', a, { label: 'home', name: 'My house', lat: 27.5, lng: 76.6 });
  assert.equal(home.status, 200);
  assert.equal((await call('POST', '/api/places', a, { label: 'x', name: 'bad', lat: 999, lng: 76 })).status, 400);
  assert.equal((await call('GET', '/api/places', a)).data.length, 1);
  await call('DELETE', `/api/places/${home.data.id}`, b); // someone else's delete is a no-op
  assert.equal((await call('GET', '/api/places', a)).data.length, 1);
  await call('DELETE', `/api/places/${home.data.id}`, a);
  assert.equal((await call('GET', '/api/places', a)).data.length, 0);
});

const ALWAR = { name: 'Alwar', lat: 27.5665, lng: 76.61 }, BEHROR = { name: 'Behror', lat: 27.888, lng: 76.276 };
async function setupTrip(adminToken) {
  const rider = await emailLogin(`ride${Math.random().toString(36).slice(2, 7)}@example.com`, { role: 'rider', name: 'Rider' });
  const veh = (await call('POST', '/api/vehicles', rider.token, { reg_no: 'RJ14AB' + String(1000 + Math.floor(Math.random() * 8999)), model: 'Splendor' })).data;
  await call('POST', '/api/kyc', rider.token, { doc_type: 'aadhaar', doc_last4: '1234', photo: 'data:image/jpeg;base64,AAAA' });
  await call('POST', `/api/admin/users/${rider.user.id}/kyc`, adminToken, { approve: true });
  await call('POST', `/api/admin/vehicles/${veh.id}/verify`, adminToken, { approve: true });
  const trip = (await call('POST', '/api/trips', rider.token, { vehicle_id: veh.id, src: ALWAR, dst: BEHROR, depart_at: new Date(Date.now() + 3600e3).toISOString(), seats: 2, parcel_kg: 5, price_per_km: 3 })).data;
  return { rider, trip };
}

test('promo codes: admin creates, passenger previews, discount flows into total, refund and dues', async () => {
  const admin = (await emailLogin('boss@example.com', { admin_password: 'pw!' })).token;
  assert.equal((await call('POST', '/api/admin/promos', admin, { code: 'bad code', pct: 10, max_off: 20 })).status, 400);
  assert.equal((await call('POST', '/api/admin/promos', admin, { code: 'WELCOME20', pct: 20, max_off: 15, max_uses: 2 })).status, 200);
  assert.equal((await call('POST', '/api/admin/promos', admin, { code: 'WELCOME20', pct: 20, max_off: 15 })).status, 409);
  const { rider, trip } = await setupTrip(admin);
  const pax = (await emailLogin(`pax${Math.random().toString(36).slice(2, 7)}@example.com`, { role: 'passenger', name: 'Pax' })).token;
  const s = (await call('GET', `/api/trips/search?plat=${ALWAR.lat}&plng=${ALWAR.lng}&dlat=${BEHROR.lat}&dlng=${BEHROR.lng}`, pax)).data.find((x) => x.trip.id === trip.id);
  const total = s.quote.total;
  assert.equal((await call('POST', '/api/promos/validate', pax, { code: 'nope', total })).status, 400);
  const pv = (await call('POST', '/api/promos/validate', pax, { code: 'welcome20', total })).data;
  assert.equal(pv.discount, Math.min(Math.floor(total * 0.2), 1500));
  const book = { kind: 'ride', trip_id: trip.id, pickup: ALWAR, drop: BEHROR, pay_mode: 'online', promo: 'WELCOME20' };
  const o = (await call('POST', '/api/orders', pax, book)).data;
  assert.equal(o.discount, pv.discount); assert.equal(o.total, total - pv.discount); assert.equal(o.promo_code, 'WELCOME20');
  // one use per user
  const reuse = await call('POST', '/api/promos/validate', pax, { code: 'WELCOME20', total });
  assert.equal(reuse.status, 400); assert.match(reuse.data.error, /already used/);
  // used counter, and it is released when the rider declines
  assert.equal((await call('GET', '/api/admin/promos', admin)).data.find((p) => p.code === 'WELCOME20').used, 1);
  await call('POST', `/api/orders/${o.id}/respond`, rider.token, { accept: false });
  assert.equal((await call('GET', '/api/admin/promos', admin)).data.find((p) => p.code === 'WELCOME20').used, 0);
  // book again (code usable again), accept, pay online: charge equals discounted total; rider cancel refunds exactly that
  const o2 = (await call('POST', '/api/orders', pax, book)).data;
  await call('POST', `/api/orders/${o2.id}/respond`, rider.token, { accept: true });
  const pay = (await call('POST', `/api/orders/${o2.id}/pay`, pax)).data;
  assert.equal(pay.amount, total - pv.discount);
  await call('POST', '/api/pay/confirm', pax, { order_id: pay.provider_order_id, payment_id: 'p', signature: 's' });
  await call('POST', `/api/trips/${trip.id}/status`, rider.token, { status: 'cancelled' });
  const refund = (await call('GET', '/api/admin/payments', admin)).data.find((p) => p.order_id === o2.id && p.kind === 'refund');
  assert.equal(refund.amount, total - pv.discount);
  // toggle off
  assert.equal((await call('POST', '/api/admin/promos/WELCOME20/toggle', admin)).data.active, false);
  assert.equal((await call('POST', '/api/promos/validate', pax, { code: 'WELCOME20', total })).status, 400);
});

test('personal stats and admin analytics / CSV export', async () => {
  const admin = (await emailLogin('boss@example.com', { admin_password: 'pw!' })).token;
  const { rider, trip } = await setupTrip(admin);
  const pax = await emailLogin(`st${Math.random().toString(36).slice(2, 7)}@example.com`, { role: 'passenger', name: 'Stats Pax' });
  const o = (await call('POST', '/api/orders', pax.token, { kind: 'ride', trip_id: trip.id, pickup: ALWAR, drop: BEHROR, pay_mode: 'cash' })).data;
  await call('POST', `/api/orders/${o.id}/respond`, rider.token, { accept: true });
  await call('POST', `/api/trips/${trip.id}/status`, rider.token, { status: 'started' });
  const full = (await call('GET', `/api/orders/${o.id}`, pax.token)).data;
  await call('POST', `/api/orders/${o.id}/pickup`, rider.token, { otp: full.pickup_otp });
  await call('POST', `/api/orders/${o.id}/deliver`, rider.token, {});
  const me = (await call('GET', '/api/stats/me', rider.token)).data;
  assert.equal(me.days.length, 7); assert.equal(me.totals.orders, 1); assert.ok(me.totals.amount > 0 && me.totals.km > 20);
  assert.equal(me.days.at(-1).n, 1);
  const px = (await call('GET', '/api/stats/me', pax.token)).data;
  assert.equal(px.totals.orders, 1); assert.equal(px.totals.amount, full.total);

  const an = (await call('GET', '/api/admin/analytics?days=14', admin)).data;
  assert.equal(an.days.length, 14); assert.ok(an.days.some((d) => d.rides >= 1 && d.revenue > 0));
  assert.ok(an.top_routes.length >= 1 && an.status.length >= 1);
  assert.equal((await call('GET', '/api/admin/analytics', pax.token)).status, 403);

  const users = await call('GET', '/api/admin/export/users', admin);
  assert.equal(users.status, 200); assert.match(users.headers.get('content-type'), /text\/csv/); assert.match(users.headers.get('content-disposition'), /attachment/);
  assert.match(users.data.split('\n')[0], /^id,name,role,email/);
  assert.equal((await call('GET', '/api/admin/export/secrets', admin)).status, 404);
  assert.equal((await call('GET', '/api/admin/export/users', pax.token)).status, 403);
  // spreadsheet formula injection is neutralised
  const evil = (await emailLogin(`ev${Math.random().toString(36).slice(2, 7)}@example.com`, { role: 'passenger', name: '=HYPERLINK("http://x")' })).user;
  const csv = (await call('GET', '/api/admin/export/users', admin)).data;
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"")"`), evil.name + ' not escaped');
  // user search
  const found = (await call('GET', '/api/admin/users?q=stats%20pax', admin)).data;
  assert.ok(found.length === 1 && found[0].email.startsWith('st'));
});

test('static assets are served safely', async () => {
  assert.equal((await call('GET', '/js/..%2f..%2fpackage.json')).status, 404);
  assert.equal((await call('GET', '/js/nothing.js')).status, 404);
  assert.equal((await call('GET', '/healthz')).status, 200);
  const r = await fetch(base + '/'); const csp = r.headers.get('content-security-policy');
  assert.ok(csp.includes('maps.googleapis.com') && csp.includes("frame-ancestors") === false);
});

test('old (v1) database is upgraded in place without losing data', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rr-')), 'old.db');
  const old = new DatabaseSync(f);
  old.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, phone TEXT UNIQUE NOT NULL, name TEXT, role TEXT NOT NULL, lang TEXT DEFAULT 'hi', photo TEXT, age INTEGER, address TEXT, email TEXT,
    emergency_name TEXT, emergency_phone TEXT, kyc_status TEXT DEFAULT 'none', kyc_doc_type TEXT, kyc_doc_last4 TEXT, kyc_photo TEXT, kyc_note TEXT,
    blocked INTEGER DEFAULT 0, rating_sum INTEGER DEFAULT 0, rating_cnt INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
    CREATE TABLE vehicles(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), type TEXT DEFAULT 'bike', reg_no TEXT NOT NULL, model TEXT, licence_no TEXT, doc_photo TEXT, status TEXT DEFAULT 'pending', note TEXT, created_at TEXT DEFAULT (datetime('now')));
    CREATE TABLE orders(id INTEGER PRIMARY KEY, kind TEXT, trip_id INTEGER, user_id INTEGER, fare INTEGER, pfee INTEGER, rfee INTEGER);
    INSERT INTO users(phone,name,role,email) VALUES('9000000001','A','rider','Mixed@Case.com'),('9000000002','B','passenger','mixed@case.com'),('9000000003','C','passenger','');
    INSERT INTO vehicles(user_id,reg_no) VALUES(1,'RJ02AB1234');`);
  old.close();
  const db = openDb(f);
  const u = db.prepare('SELECT id,phone,email,phone_verified,email_verified FROM users ORDER BY id').all();
  assert.equal(u.length, 3); assert.ok(u.every((x) => x.phone_verified === 1 && x.email_verified === 0));
  assert.equal(u[0].email, 'mixed@case.com'); assert.equal(u[1].email, null); assert.equal(u[2].email, null); // duplicate/blank emails cleaned
  assert.equal(db.prepare('SELECT COUNT(*) n FROM vehicles').get().n, 1);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  db.prepare('INSERT INTO users(email,name,role,email_verified) VALUES(?,?,?,1)').run('new@x.com', 'N', 'passenger'); // phone is optional now
  assert.ok(db.prepare("PRAGMA table_info(orders)").all().some((c) => c.name === 'discount'));
  db.close();
});

test('dev mode (no Supabase): email code is returned for local testing only', async () => {
  const dev = createApp({ env: env({ DEV_OTP: '1' }) });
  await new Promise((r) => dev.server.listen(0, r)); const b = `http://127.0.0.1:${dev.server.address().port}`;
  const o = await call('POST', '/api/auth/email/otp', null, { email: 'dev@example.com' }, b);
  assert.match(o.data.dev_otp, /^\d{6}$/);
  const v = await call('POST', '/api/auth/email/verify', null, { email: 'dev@example.com', code: o.data.dev_otp, role: 'rider', name: 'Dev' }, b);
  assert.equal(v.status, 200);
  const prod = createApp({ env: env({ NODE_ENV: 'production', DEV_OTP: '0' }) }); // production without Supabase must not pretend to send mail
  await new Promise((r) => prod.server.listen(0, r));
  const p = await call('POST', '/api/auth/email/otp', null, { email: 'x@example.com' }, `http://127.0.0.1:${prod.server.address().port}`);
  assert.equal(p.status, 503);
  await dev.close(); await prod.close();
});
