import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { project } from '../src/lib.js';

const env = { NODE_ENV: 'test', JWT_SECRET: 'test-secret', ADMIN_PHONES: '9999999999', ADMIN_PASSWORD: 'adm!n-pass', PAYMENT_PROVIDER: 'mock', OTP_IP_LIMIT: '1000' };
let app, base;
before(async () => { app = createApp({ env }); await new Promise((r) => app.server.listen(0, r)); base = `http://127.0.0.1:${app.server.address().port}`; });
after(() => app.close());

async function call(method, path, token, body) {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json() };
}
async function login(phone, extra = {}) {
  const o = await call('POST', '/api/auth/otp', null, { phone });
  const v = await call('POST', '/api/auth/verify', null, { phone, code: o.data.dev_otp, ...extra });
  assert.equal(v.status, 200, JSON.stringify(v.data));
  return v.data.token;
}
const ALWAR = { name: 'Alwar', lat: 27.5665, lng: 76.61 }, BEHROR = { name: 'Behror', lat: 27.888, lng: 76.276 }, MID = { name: 'Village on route', lat: 27.7272, lng: 76.443 };

test('route projection is direction-aware', () => {
  const route = [[27.5665, 76.61], [27.888, 76.276]];
  const a = project(route, [27.5665, 76.61]), b = project(route, [27.888, 76.276]);
  assert.ok(a.along < 0.01 && b.along > 40 && b.along < 60);
});

test('OTP auth: wrong code rejected, admin needs password', async () => {
  await call('POST', '/api/auth/otp', null, { phone: '9111111111' });
  assert.equal((await call('POST', '/api/auth/verify', null, { phone: '9111111111', code: '000000', role: 'passenger' })).status, 401);
  const o = await call('POST', '/api/auth/otp', null, { phone: '9999999999' });
  assert.equal((await call('POST', '/api/auth/verify', null, { phone: '9999999999', code: o.data.dev_otp })).status, 401);
});

test('full ride + parcel lifecycle with fees, OTPs, privacy, refunds', async () => {
  const admin = await login('9999999999', { admin_password: 'adm!n-pass' });
  const rider = await login('9222222222', { role: 'rider', name: 'Ramesh' });
  const pax = await login('9333333333', { role: 'passenger', name: 'Sita' });
  const pax2 = await login('9444444444', { role: 'passenger', name: 'Geeta' });
  const stranger = await login('9445555555', { role: 'passenger', name: 'Stranger' });

  // rider cannot post trip before verification
  const veh = (await call('POST', '/api/vehicles', rider, { reg_no: 'RJ 02 AB 1234', model: 'Splendor' })).data;
  const tripBody = { vehicle_id: veh.id, src: ALWAR, dst: BEHROR, depart_at: new Date(Date.now() + 3600e3).toISOString(), seats: 1, parcel_kg: 10, price_per_km: 3 };
  assert.equal((await call('POST', '/api/trips', rider, tripBody)).status, 403);
  await call('POST', '/api/kyc', rider, { doc_type: 'aadhaar', doc_last4: '1234', photo: 'data:image/jpeg;base64,AAAA' });
  const rid = (await call('GET', '/api/me', rider)).data.id;
  assert.equal((await call('POST', `/api/admin/users/${rid}/kyc`, admin, { approve: true })).status, 200);
  assert.equal((await call('POST', `/api/admin/vehicles/${veh.id}/verify`, admin, { approve: true })).status, 200);
  assert.equal((await call('POST', '/api/trips', pax, tripBody)).status, 403); // passenger cannot post trips
  const trip = (await call('POST', '/api/trips', rider, { ...tripBody, price_per_km: 50 })).status;
  assert.equal(trip, 400); // above admin cap
  const t = (await call('POST', '/api/trips', rider, tripBody)).data;

  // matching
  const s = await call('GET', `/api/trips/search?plat=${MID.lat}&plng=${MID.lng}&dlat=${BEHROR.lat}&dlng=${BEHROR.lng}`, pax);
  assert.equal(s.data.length, 1);
  const q = s.data[0].quote; assert.ok(q.km > 20 && q.fare > 0 && q.pfee === Math.round(q.fare * 0.015));
  const rev = await call('GET', `/api/trips/search?plat=${BEHROR.lat}&plng=${BEHROR.lng}&dlat=${MID.lat}&dlng=${MID.lng}`, pax);
  assert.equal(rev.data.length, 0, 'opposite direction must not match');

  // booking + privacy
  const b = (await call('POST', '/api/orders', pax, { kind: 'ride', trip_id: t.id, pickup: MID, drop: BEHROR, pay_mode: 'online' })).data;
  assert.equal(b.status, 'requested'); assert.equal(b.fare, q.fare); assert.equal(b.rider.phone, undefined); assert.equal(b.rider.reg_no, 'RJ02AB1234');
  const reqs = (await call('GET', `/api/trips/${t.id}/requests`, rider)).data;
  assert.equal(reqs[0].passenger.name, 'Sita'); assert.equal(reqs[0].passenger.phone, undefined); assert.equal(reqs[0].pickup_otp, undefined);
  // seat is single: second passenger blocked from full-trip? still capacity 1 -> ok until accepted
  assert.equal((await call('POST', `/api/orders/${b.id}/pay`, pax)).status, 409); // not accepted yet
  assert.equal((await call('POST', `/api/orders/${b.id}/respond`, pax, { accept: true })).status, 403);
  await call('POST', `/api/orders/${b.id}/respond`, rider, { accept: true });
  const acc = (await call('GET', `/api/orders/${b.id}`, pax)).data;
  assert.equal(acc.status, 'accepted'); assert.match(acc.pickup_otp, /^\d{4}$/);
  assert.equal((await call('POST', '/api/orders', pax2, { kind: 'ride', trip_id: t.id, pickup: MID, drop: BEHROR })).status, 409); // no seats left

  // parcel on the same trip (booked before departure)
  const p = (await call('POST', '/api/orders', pax2, { kind: 'parcel', trip_id: t.id, pickup: MID, drop: BEHROR, weight_kg: 4, parcel_type: 'Medicines', receiver_name: 'Mohan', receiver_phone: '9555555555' })).data;
  assert.equal(p.status, 'requested');
  await call('POST', `/api/orders/${p.id}/respond`, rider, { accept: true });
  const pa = (await call('GET', `/api/orders/${p.id}`, pax2)).data;
  assert.match(pa.delivery_otp, /^\d{4}$/);
  // payment (mock)
  const pr = (await call('POST', `/api/orders/${b.id}/pay`, pax)).data;
  assert.equal(pr.amount, q.total);
  await call('POST', '/api/pay/confirm', pax, { order_id: pr.provider_order_id, payment_id: 'pay_x', signature: 'x' });
  assert.equal((await call('GET', `/api/orders/${b.id}`, pax)).data.pay_status, 'paid');

  // location sharing is consent-based
  assert.equal((await call('GET', `/api/trips/${t.id}/live`, stranger)).status, 403);
  assert.equal((await call('GET', `/api/trips/${t.id}/live`, pax)).status, 200);
  // wrong OTP / trip must be started
  assert.equal((await call('POST', `/api/orders/${b.id}/pickup`, rider, { otp: acc.pickup_otp })).status, 409);
  await call('POST', `/api/trips/${t.id}/status`, rider, { status: 'started' });
  assert.equal((await call('POST', `/api/orders/${b.id}/pickup`, rider, { otp: '0000' === acc.pickup_otp ? '1111' : '0000' })).status, 401);
  assert.equal((await call('POST', `/api/orders/${b.id}/pickup`, rider, { otp: acc.pickup_otp })).status, 200);
  const loc = await call('POST', `/api/trips/${t.id}/location`, rider, { lat: MID.lat, lng: MID.lng });
  assert.equal(loc.data.status, 'ongoing'); // geofence: left the source area

  await call('POST', `/api/orders/${p.id}/pickup`, rider, { otp: pa.pickup_otp });
  assert.ok(app.sms.outbox.some((m) => m.phone === '9555555555' && m.text.includes(pa.delivery_otp)), 'receiver gets delivery OTP by SMS');
  assert.equal((await call('POST', `/api/trips/${t.id}/status`, rider, { status: 'completed' })).status, 409); // parcel undelivered
  assert.equal((await call('POST', `/api/orders/${p.id}/deliver`, rider, { otp: '0000' === pa.delivery_otp ? '1111' : '0000' })).status, 401);
  assert.equal((await call('POST', `/api/orders/${p.id}/deliver`, rider, { otp: pa.delivery_otp })).status, 200);
  assert.equal((await call('POST', `/api/trips/${t.id}/status`, rider, { status: 'completed' })).status, 200);

  // reviews + earnings + admin stats
  assert.equal((await call('POST', `/api/orders/${b.id}/review`, pax, { stars: 5 })).status, 200);
  assert.equal((await call('POST', `/api/orders/${b.id}/review`, pax, { stars: 5 })).status, 409);
  const e = (await call('GET', '/api/earnings', rider)).data;
  assert.equal(e.trips, 2); assert.equal(e.gross, b.fare + p.fare); const rf = (x) => Math.round(x * 0.015); // fee hidden from customer view, recomputed
  assert.equal(e.platform_fee, rf(b.fare) + rf(p.fare));
  const st = (await call('GET', '/api/admin/stats', admin)).data;
  assert.equal(st.completed_orders, 2); assert.equal(st.revenue, b.pfee + p.pfee + rf(b.fare) + rf(p.fare));
  assert.equal((await call('GET', '/api/admin/stats', pax)).status, 403);
  assert.ok((await call('GET', '/api/admin/audit', admin)).data.length > 3);
});

test('cancellation refunds and penalty; blocked users lose access', async () => {
  const admin = await login('9999999999', { admin_password: 'adm!n-pass' });
  const rider = await login('9666666666', { role: 'rider', name: 'Mahesh' });
  const pax = await login('9777777777', { role: 'passenger', name: 'Asha' });
  const veh = (await call('POST', '/api/vehicles', rider, { reg_no: 'RJ02CD5678' })).data;
  const rid = (await call('GET', '/api/me', rider)).data.id;
  await call('POST', `/api/admin/users/${rid}/kyc`, admin, { approve: true });
  await call('POST', `/api/admin/vehicles/${veh.id}/verify`, admin, { approve: true });
  const t = (await call('POST', '/api/trips', rider, { vehicle_id: veh.id, src: ALWAR, dst: BEHROR, depart_at: new Date(Date.now() + 1800e3).toISOString(), seats: 2, price_per_km: 2 })).data;
  const b = (await call('POST', '/api/orders', pax, { kind: 'ride', trip_id: t.id, pickup: ALWAR, drop: BEHROR, pay_mode: 'online' })).data;
  await call('POST', `/api/orders/${b.id}/respond`, rider, { accept: true });
  const pr = (await call('POST', `/api/orders/${b.id}/pay`, pax)).data;
  await call('POST', '/api/pay/confirm', pax, { order_id: pr.provider_order_id, payment_id: 'p', signature: 's' });
  const c = (await call('POST', `/api/orders/${b.id}/cancel`, pax)).data;
  assert.equal(c.status, 'cancelled'); assert.equal(c.penalty, Math.round(b.fare * 0.2)); // late cancel (<60 min)
  const pays = (await call('GET', '/api/admin/payments', admin)).data.filter((x) => x.order_id === b.id && x.kind === 'refund');
  assert.equal(pays[0].amount, b.fare + b.pfee - c.penalty);
  assert.equal((await call('GET', `/api/trips/${t.id}`, pax)).data.seats_left, 2); // seat released
  const paxId = (await call('GET', '/api/me', pax)).data.id;
  await call('POST', `/api/admin/users/${paxId}/block`, admin, { blocked: true });
  assert.equal((await call('GET', '/api/me', pax)).status, 403);
});

test('SOS notifies admin and emergency contact; validation guards', async () => {
  const pax = await login('9888888888', { role: 'passenger', name: 'Kavita' });
  await call('PUT', '/api/me', pax, { emergency_name: 'Husband', emergency_phone: '9123456780' });
  assert.equal((await call('POST', '/api/sos', pax, { lat: 27.5, lng: 76.6, note: 'help' })).status, 200);
  assert.ok(app.sms.outbox.some((m) => m.phone === '9123456780' && m.text.includes('EMERGENCY')));
  assert.equal((await call('POST', '/api/auth/otp', null, { phone: '12345' })).status, 400);
  assert.equal((await call('GET', '/api/me')).status, 401);
});
