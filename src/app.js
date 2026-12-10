import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError, signJwt, verifyJwt, hmac, safeEq, randomOtp, randomPin, project, haversine, paise, pct } from './lib.js';
import { makeHub, makeSms, makePayments } from './services.js';
import { createSupabaseClients } from './supabase.js';
import { createSqliteStore } from './store-sqlite.js';
import { createSupabaseStore } from './store-supabase.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const STATIC = {
  '/': ['app.html', 'text/html; charset=utf-8'],
  '/driver': ['app.html', 'text/html; charset=utf-8'],
  '/passenger': ['app.html', 'text/html; charset=utf-8'],
  '/admin': ['admin.html', 'text/html; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/sw.js': ['sw.js', 'text/javascript'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
};

export function createApp({ dbPath = ':memory:', env = process.env, supabase } = {}) {
  const prod = env.NODE_ENV === 'production';
  const SECRET = env.JWT_SECRET || (prod ? null : 'dev-secret-change-me');
  if (!SECRET) throw new Error('JWT_SECRET must be set in production');
  const OTP_SECRET = env.OTP_SECRET || SECRET;
  const devOtp = env.DEV_OTP ? env.DEV_OTP === '1' : !prod;
  const adminPhones = (env.ADMIN_PHONES || '').split(',').map((s) => s.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').trim()).filter(Boolean);
  const adminEmails = (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const BASE = env.BASE_URL || 'http://localhost:3000';
  const hub = makeHub(), sms = makeSms(env), pay = makePayments(env);

  const sb = supabase || createSupabaseClients(env);
  const useSupabase = env.DB_BACKEND === 'supabase'
    ? true
    : env.DB_BACKEND === 'sqlite'
      ? false
      : (sb.configured && env.NODE_ENV !== 'test');

  if (useSupabase && !sb.configured) {
    throw new Error('DB_BACKEND=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  }

  const store = useSupabase ? createSupabaseStore(sb) : createSqliteStore(dbPath);
  const db = store.db || null;

  // Short-lived cache for Supabase Auth JWT lookups
  const tokenCache = new Map();
  async function resolveAuthUser(token) {
    if (!token) return null;
    const local = verifyJwt(token, SECRET);
    if (local?.uid != null) return store.getUserById(local.uid);
    if (!sb.configured) return null;
    const cached = tokenCache.get(token);
    if (cached && cached.exp > Date.now()) return store.getUserById(cached.uid);
    try {
      const { data, error } = await sb.admin.auth.getUser(token);
      if (error || !data?.user) return null;
      tokenCache.set(token, { uid: data.user.id, exp: Date.now() + 30000 });
      if (tokenCache.size > 500) {
        const nowTs = Date.now();
        for (const [k, v] of tokenCache) if (v.exp <= nowTs) tokenCache.delete(k);
      }
      return store.getUserById(data.user.id);
    } catch {
      return null;
    }
  }

  // ---------- helpers ----------
  const S = (k) => store.getSetting(k);
  const need = (c, m, s = 400) => { if (!c) throw new HttpError(s, m); };
  const str = (v, max = 200, req = false) => {
    if (v == null || v === '') { need(!req, 'missing field'); return null; }
    need(typeof v === 'string' && v.length <= max, 'invalid text'); return v.trim();
  };
  const num = (v, min, max, name) => { const n = Number(v); need(v !== '' && v != null && Number.isFinite(n) && n >= min && n <= max, `invalid ${name}`); return n; };
  const pt = (p, name) => ({ name: str(p?.name, 80, true), lat: num(p?.lat, -90, 90, name), lng: num(p?.lng, -180, 180, name) });
  const img = (v) => { if (v == null || v === '') return null; need(typeof v === 'string' && v.startsWith('data:image/') && v.length < 900000, 'invalid image'); return v; };
  const phoneOf = (v) => { const p = String(v || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''); need(/^[6-9]\d{9}$/.test(p), 'invalid mobile number'); return p; };
  const emailOf = (v) => { const e = String(v || '').trim().toLowerCase(); need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 120, 'invalid email'); return e; };
  const audit = (actor, action, entity, id, detail) => store.createAudit({ actor_id: actor ?? null, action, entity, entity_id: id ?? null, detail });
  const now = () => new Date().toISOString();

  async function notify(userId, title, body, extra = {}) {
    await store.createNotification({ user_id: userId, title, body });
    hub.send(userId, 'notify', { title, body, ...extra });
  }
  const rating = (u) => (u?.rating_cnt ? +(u.rating_sum / u.rating_cnt).toFixed(1) : null);
  const pubUser = (u) => (u ? { id: u.id, name: u.name, rating: rating(u), rating_count: u.rating_cnt } : { id: null, name: 'User', rating: null, rating_count: 0 });

  const meView = (u) => ({
    id: u.id, phone: u.phone, name: u.name, role: u.role, lang: u.lang, age: u.age, address: u.address, email: u.email, photo: u.photo,
    emergency_name: u.emergency_name, emergency_phone: u.emergency_phone, kyc_status: u.kyc_status, kyc_note: u.kyc_note, rating: rating(u),
  });

  async function tripView(t, withRoute = true) {
    const [r, v] = await Promise.all([store.getUserById(t.rider_id), store.getVehicleById(t.vehicle_id)]);
    return {
      id: t.id, status: t.status, depart_at: t.depart_at, seats: t.seats, seats_left: t.seats_left, parcel_kg: t.parcel_kg, parcel_left: t.parcel_left,
      ppk: t.ppk, src: { name: t.src_name, lat: t.src_lat, lng: t.src_lng }, dst: { name: t.dst_name, lat: t.dst_lat, lng: t.dst_lng },
      route: withRoute ? (t.route || JSON.parse(t.route_json)) : undefined,
      rider: { ...pubUser(r), reg_no: v?.reg_no || '', model: v?.model || '', type: v?.type || 'bike' },
    };
  }

  async function orderView(o, viewer) {
    const t = await store.getTripById(o.trip_id);
    const isOwner = viewer.id === o.user_id, isAdmin = viewer.role === 'admin';
    const [rider, v, cust] = await Promise.all([store.getUserById(t.rider_id), store.getVehicleById(t.vehicle_id), store.getUserById(o.user_id)]);
    return {
      id: o.id, kind: o.kind, trip_id: o.trip_id, status: o.status, pay_mode: o.pay_mode, pay_status: o.pay_status, seats: o.seats,
      weight_kg: o.weight_kg, parcel_type: o.parcel_type, notes: o.notes, parcel_photo: isOwner || isAdmin ? o.parcel_photo : undefined,
      receiver_name: o.receiver_name, receiver_phone: isOwner || isAdmin ? o.receiver_phone : undefined,
      pickup: { name: o.pickup_name, lat: o.pickup_lat, lng: o.pickup_lng }, drop: { name: o.drop_name, lat: o.drop_lat, lng: o.drop_lng },
      distance_km: o.distance_km, fare: o.fare, pfee: o.pfee, rfee: isOwner ? undefined : o.rfee, total: o.fare + o.pfee, penalty: o.penalty,
      depart_at: t.depart_at, trip_status: t.status, src_name: t.src_name, dst_name: t.dst_name, created_at: o.created_at,
      // privacy: parties only see name (+ rating) and vehicle number of each other
      rider: { ...pubUser(rider), reg_no: v?.reg_no || '', model: v?.model || '' },
      passenger: pubUser(cust),
      pickup_otp: (isOwner || isAdmin) && o.status === 'accepted' ? o.pickup_otp : undefined,
      delivery_otp: (isOwner || isAdmin) && o.kind === 'parcel' && ['accepted', 'ongoing'].includes(o.status) ? o.delivery_otp : undefined,
    };
  }

  async function quote(t, kind, pickup, drop, { seats = 1, weight = 0 } = {}) {
    const route = t.route || JSON.parse(t.route_json);
    const [radius, parcelRate, minFare, pFeePct, rFeePct] = await Promise.all([
      S('match_radius_km'), S('parcel_rate_rupees_km'), S('min_fare_rupees'), S('passenger_fee_pct'), S('rider_fee_pct'),
    ]);
    const a = project(route, [pickup.lat, pickup.lng]), b = project(route, [drop.lat, drop.lng]);
    if (a.dist > radius || b.dist > radius || b.along - a.along < 0.3) return null; // direction-aware overlap
    const km = +(b.along - a.along).toFixed(2);
    let fare = kind === 'ride' ? Math.round(km * t.ppk * seats) : Math.round(km * paise(parcelRate) * (1 + weight / 10));
    fare = Math.max(fare, paise(minFare));
    const pfee = pct(fare, pFeePct), rfee = pct(fare, rFeePct);
    return { km, fare, pfee, rfee, total: fare + pfee, pickup_offset_km: +a.dist.toFixed(2), drop_offset_km: +b.dist.toFixed(2) };
  }

  const getTrip = async (id) => (await store.getTripById(id)) || (() => { throw new HttpError(404, 'trip not found'); })();
  const getOrder = async (id) => (await store.getOrderById(id)) || (() => { throw new HttpError(404, 'order not found'); })();
  const ownTrip = async (id, u) => { const t = await getTrip(id); need(t.rider_id === u.id, 'not your trip', 403); return t; };

  // ---------- money ----------
  async function refund(o, amount, reason) {
    if (amount <= 0) return;
    const charge = await store.getLatestPaidCharge(o.id);
    let ok = true;
    try { ok = await pay.refund(charge?.provider_pay, amount); } catch { ok = false; }
    await store.createPayment({ order_id: o.id, user_id: o.user_id, kind: 'refund', amount, status: ok ? 'done' : 'pending', provider: pay.provider, provider_ref: reason });
    await store.updateOrder(o.id, { pay_status: amount >= o.fare + o.pfee ? 'refunded' : 'partial_refund' });
  }
  async function settle(o) {
    const cur = await getOrder(o.id);
    if (cur.settled) return;
    const t = await getTrip(cur.trip_id);
    if (cur.pay_status === 'paid') {
      await store.createPayment({ order_id: cur.id, user_id: t.rider_id, kind: 'payout', amount: cur.fare - cur.rfee, status: 'due', provider: pay.provider });
    } else {
      await store.createPayment({ order_id: cur.id, user_id: t.rider_id, kind: 'due', amount: cur.pfee + cur.rfee, status: 'due', provider: 'cash' });
    }
    await store.updateOrder(cur.id, { settled: 1 });
  }
  async function releaseCapacity(o) {
    if (o.kind === 'ride') await store.adjustTripCapacity(o.trip_id, { seatsDelta: o.seats });
    else await store.adjustTripCapacity(o.trip_id, { parcelDelta: o.weight_kg });
  }

  // ---------- routing ----------
  const routes = [];
  const add = (method, p, opts, fn) => routes.push({ method, re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), opts, fn });
  const AUTH = { auth: true }, PUB = { auth: false };
  const ROLE = (...roles) => ({ auth: true, roles });

  // --- public runtime config + supabase health ---
  add('GET', '/api/config', PUB, async () => {
    const sbHealth = sb.configured ? await sb.checkHealth() : { configured: false, reachable: false };
    return {
      backend: store.backend,
      supabase_enabled: Boolean(sb.configured && store.backend === 'supabase'),
      supabase_reachable: sbHealth.reachable,
      supabase_error: sbHealth.error || null,
      supabase_url: sb.configured ? sb.url : null,
      supabase_anon_key: sb.configured ? sb.anonKey : null,
      phone_login: true,
      email_login: Boolean(sb.configured),
      payment_provider: pay.provider,
    };
  });

  // --- auth (Phone OTP via Supabase Auth or SMS/Dev fallback) ---
  const otpHits = new Map();
  add('POST', '/api/auth/otp', PUB, async ({ body }) => {
    const phone = phoneOf(body.phone);
    const hits = (otpHits.get(phone) || []).filter((t) => t > Date.now() - 3600e3);
    need(hits.length < 5, 'too many OTP requests, try later', 429);
    otpHits.set(phone, [...hits, Date.now()]);

    if (sb.configured && (env.SMS_PROVIDER === 'supabase' || useSupabase)) {
      let sbErr = null;
      try {
        const { error } = await sb.pub.auth.signInWithOtp({ phone: `+91${phone}` });
        if (!error) {
          await store.deleteOtp(phone);
          return { ok: true, provider: 'supabase' };
        }
        sbErr = error.message || 'Supabase SMS failed';
      } catch (e) {
        sbErr = e.message || 'Supabase unreachable';
      }
      if (!devOtp) throw new HttpError(400, sbErr);
      const code = randomOtp();
      await store.upsertOtp(phone, hmac(phone + code, OTP_SECRET), Date.now() + 5 * 60e3);
      if (env.NODE_ENV !== 'test') console.log(`[DEV OTP -> +91${phone}] ${code} (Supabase SMS fallback: ${sbErr})`);
      return { ok: true, dev_otp: code, provider: 'dev_fallback', warning: sbErr };
    }

    const code = randomOtp();
    await store.upsertOtp(phone, hmac(phone + code, OTP_SECRET), Date.now() + 5 * 60e3);
    await sms.send(phone, `RuralRide OTP: ${code}. Valid 5 minutes. Do not share.`);
    return { ok: true, ...(devOtp ? { dev_otp: code } : {}) };
  });

  add('POST', '/api/auth/verify', PUB, async ({ body }) => {
    const phone = phoneOf(body.phone), code = str(body.code, 6, true);
    const isAdmin = adminPhones.includes(phone);
    const rec = await store.getOtp(phone);

    let sbAuthResult = null;
    if (rec) {
      need(rec.expires > Date.now(), 'OTP expired, request a new one', 401);
      need(rec.attempts < 5, 'too many wrong attempts', 429);
      if (!safeEq(rec.code_hash, hmac(phone + code, OTP_SECRET))) {
        await store.incrementOtpAttempts(phone);
        throw new HttpError(401, 'wrong OTP');
      }
    } else if (sb.configured && (env.SMS_PROVIDER === 'supabase' || useSupabase)) {
      let res;
      try {
        res = await sb.pub.auth.verifyOtp({ phone: `+91${phone}`, token: code, type: 'sms' });
      } catch (e) {
        throw new HttpError(503, `Supabase Auth unreachable: ${e.message}`);
      }
      if (res.error || !res.data?.user) throw new HttpError(401, res.error?.message || 'wrong or expired OTP');
      sbAuthResult = res.data;
    } else {
      throw new HttpError(401, 'OTP expired, request a new one');
    }

    if (isAdmin) need(env.ADMIN_PASSWORD && safeEq(body.admin_password || '', env.ADMIN_PASSWORD), 'admin password required', 401);

    let u = sbAuthResult?.user?.id
      ? ((await store.getUserById(sbAuthResult.user.id)) || (await store.getUserByPhone(phone)))
      : (await store.getUserByPhone(phone));

    if (!u) {
      const role = isAdmin ? 'admin' : body.role;
      need(['passenger', 'rider', 'admin'].includes(role), 'choose role: passenger or rider');
      u = await store.createUser({
        id: sbAuthResult?.user?.id,
        phone,
        name: str(body.name, 60),
        role,
        lang: body.lang === 'en' ? 'en' : 'hi',
      });
      await audit(u.id, 'register', 'user', u.id, { role });
    } else {
      const patch = {};
      if (isAdmin && u.role !== 'admin') patch.role = 'admin';
      if (!u.name && body.name) patch.name = str(body.name, 60);
      if (!u.name && !isAdmin && ['passenger', 'rider'].includes(body.role) && u.role !== body.role) patch.role = body.role;
      if (Object.keys(patch).length) u = await store.updateUser(u.id, patch);
    }

    need(!u.blocked, 'account blocked, contact support', 403);
    await store.deleteOtp(phone);
    const token = sbAuthResult?.session?.access_token || signJwt({ uid: u.id }, SECRET);
    return {
      token,
      ...(sbAuthResult?.session ? { supabase_session: sbAuthResult.session } : {}),
      user: meView(u),
      is_new: !u.name,
    };
  });

  // --- auth (Email OTP via Supabase Auth) ---
  add('POST', '/api/auth/email/otp', PUB, async ({ body }) => {
    const email = emailOf(body.email);
    const hits = (otpHits.get(email) || []).filter((t) => t > Date.now() - 3600e3);
    need(hits.length < 5, 'too many OTP requests, try later', 429);
    otpHits.set(email, [...hits, Date.now()]);

    if (sb.configured) {
      let sbErr = null;
      try {
        const { error } = await sb.pub.auth.signInWithOtp({ email });
        if (!error) {
          await store.deleteOtp(email);
          return { ok: true, provider: 'supabase' };
        }
        sbErr = error.message || 'Supabase email OTP failed';
      } catch (e) {
        sbErr = e.message || 'Supabase unreachable';
      }
      if (!devOtp) throw new HttpError(400, sbErr);
      const code = randomOtp();
      await store.upsertOtp(email, hmac(email + code, OTP_SECRET), Date.now() + 5 * 60e3);
      if (env.NODE_ENV !== 'test') console.log(`[DEV EMAIL OTP -> ${email}] ${code} (${sbErr})`);
      return { ok: true, dev_otp: code, provider: 'dev_fallback', warning: sbErr };
    }
    need(devOtp, 'email login not configured', 501);
    const code = randomOtp();
    await store.upsertOtp(email, hmac(email + code, OTP_SECRET), Date.now() + 5 * 60e3);
    return { ok: true, dev_otp: code };
  });

  add('POST', '/api/auth/email/verify', PUB, async ({ body }) => {
    const email = emailOf(body.email), code = str(body.code, 6, true);
    const isAdmin = adminEmails.includes(email);
    const rec = await store.getOtp(email);
    let sbAuthResult = null;
    if (rec) {
      need(rec.expires > Date.now(), 'OTP expired, request a new one', 401);
      need(rec.attempts < 5, 'too many wrong attempts', 429);
      if (!safeEq(rec.code_hash, hmac(email + code, OTP_SECRET))) {
        await store.incrementOtpAttempts(email);
        throw new HttpError(401, 'wrong OTP');
      }
    } else if (sb.configured) {
      const res = await sb.pub.auth.verifyOtp({ email, token: code, type: 'email' });
      if (res.error || !res.data?.user) throw new HttpError(401, res.error?.message || 'wrong or expired OTP');
      sbAuthResult = res.data;
    } else {
      throw new HttpError(401, 'OTP expired, request a new one');
    }

    if (isAdmin) need(env.ADMIN_PASSWORD && safeEq(body.admin_password || '', env.ADMIN_PASSWORD), 'admin password required', 401);
    let u = sbAuthResult?.user?.id
      ? ((await store.getUserById(sbAuthResult.user.id)) || (await store.getUserByEmail(email)))
      : (await store.getUserByEmail(email));
    if (!u) {
      const role = isAdmin ? 'admin' : body.role;
      need(['passenger', 'rider', 'admin'].includes(role), 'choose role: passenger or rider');
      u = await store.createUser({ id: sbAuthResult?.user?.id, email, name: str(body.name, 60), role, lang: body.lang === 'en' ? 'en' : 'hi' });
      await audit(u.id, 'register', 'user', u.id, { role, via: 'email' });
    } else if (isAdmin && u.role !== 'admin') {
      u = await store.updateUser(u.id, { role: 'admin' });
    }
    need(!u.blocked, 'account blocked, contact support', 403);
    await store.deleteOtp(email);
    return {
      token: sbAuthResult?.session?.access_token || signJwt({ uid: u.id }, SECRET),
      ...(sbAuthResult?.session ? { supabase_session: sbAuthResult.session } : {}),
      user: meView(u),
      is_new: !u.name,
    };
  });

  add('GET', '/api/me', AUTH, ({ user }) => meView(user));
  add('PUT', '/api/me', AUTH, async ({ user, body }) => {
    const patch = {
      lang: body.lang === 'en' ? 'en' : body.lang === 'hi' ? 'hi' : user.lang,
    };
    if (body.name !== undefined) patch.name = str(body.name, 60);
    if (body.age) patch.age = num(body.age, 10, 100, 'age');
    if (body.address !== undefined) patch.address = str(body.address, 200);
    if (body.email !== undefined) patch.email = str(body.email, 100);
    if (body.emergency_name !== undefined) patch.emergency_name = str(body.emergency_name, 60);
    if (body.emergency_phone) patch.emergency_phone = phoneOf(body.emergency_phone);
    if (body.photo !== undefined) patch.photo = img(body.photo);
    return meView(await store.updateUser(user.id, patch));
  });
  add('POST', '/api/kyc', AUTH, async ({ user, body }) => {
    need(['aadhaar', 'licence', 'voter'].includes(body.doc_type), 'invalid document type');
    need(/^[A-Za-z0-9]{4}$/.test(body.doc_last4 || ''), 'enter last 4 characters of the document number');
    need(user.kyc_status !== 'verified', 'already verified');
    await store.updateUser(user.id, {
      kyc_status: 'pending',
      kyc_doc_type: body.doc_type,
      kyc_doc_last4: body.doc_last4,
      kyc_photo: img(body.photo),
      kyc_note: null,
    });
    await audit(user.id, 'kyc_submit', 'user', user.id);
    return { kyc_status: 'pending' };
  });

  // --- vehicles ---
  add('POST', '/api/vehicles', ROLE('rider'), async ({ user, body }) => {
    const reg = String(body.reg_no || '').toUpperCase().replace(/[\s-]/g, '');
    need(/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(reg), 'invalid registration number (e.g. RJ02AB1234)');
    need(!(await store.getVehicleByRegNo(reg)), 'vehicle already registered', 409);
    return store.createVehicle({
      user_id: user.id,
      type: ['bike', 'scooter', 'car', 'auto'].includes(body.type) ? body.type : 'bike',
      reg_no: reg,
      model: str(body.model, 60),
      licence_no: str(body.licence_no, 30),
      doc_photo: img(body.doc_photo),
    });
  });
  add('GET', '/api/vehicles', ROLE('rider'), ({ user }) => store.listVehiclesByUser(user.id));

  // --- trips ---
  add('POST', '/api/trips', ROLE('rider'), async ({ user, body }) => {
    need(user.kyc_status === 'verified', 'complete KYC verification first', 403);
    const v = await store.getVehicleById(Number(body.vehicle_id));
    need(v && v.user_id === user.id && v.status === 'verified', 'vehicle not verified yet', 403);
    const src = pt(body.src, 'source'), dst = pt(body.dst, 'destination');
    const when = new Date(body.depart_at);
    need(!isNaN(when) && when.getTime() > Date.now() - 5 * 60e3 && when.getTime() < Date.now() + 30 * 86400e3, 'invalid departure time');
    let route = [[src.lat, src.lng], [dst.lat, dst.lng]];
    if (Array.isArray(body.route) && body.route.length >= 2) {
      need(body.route.length <= 1500, 'route too long');
      route = body.route.map((p) => [num(p[0], -90, 90, 'route'), num(p[1], -180, 180, 'route')]);
    }
    const seats = num(body.seats ?? 1, 0, 6, 'seats'), kg = num(body.parcel_kg ?? 0, 0, 100, 'parcel capacity');
    need(seats + kg > 0, 'offer seats or parcel capacity');
    const maxPpk = await S('max_ppk_rupees');
    const ppk = paise(num(body.price_per_km ?? 2, 0.5, 100, 'price per km'));
    need(ppk <= paise(maxPpk), `contribution cannot exceed Rs ${maxPpk}/km`);
    const created = await store.createTrip({ rider_id: user.id, vehicle_id: v.id, src, dst, route, depart_at: when.toISOString(), seats, parcel_kg: kg, ppk });
    return tripView(created);
  });
  add('GET', '/api/trips/mine', ROLE('rider'), async ({ user }) => {
    const trips = await store.listTripsByRider(user.id);
    return Promise.all(trips.map((t) => tripView(t, false)));
  });

  add('GET', '/api/trips/search', AUTH, async ({ user, query }) => {
    const kind = query.kind === 'parcel' ? 'parcel' : 'ride';
    const pickup = { lat: num(query.plat, -90, 90, 'pickup'), lng: num(query.plng, -180, 180, 'pickup') };
    const drop = { lat: num(query.dlat, -90, 90, 'drop'), lng: num(query.dlng, -180, 180, 'drop') };
    const from = query.from ? new Date(query.from) : new Date(Date.now() - 30 * 60e3), to = query.to ? new Date(query.to) : new Date(Date.now() + 7 * 86400e3);
    const weight = kind === 'parcel' ? num(query.weight ?? 1, 0.1, 100, 'weight') : 0, seats = kind === 'ride' ? num(query.seats ?? 1, 1, 6, 'seats') : 1;
    const rows = await store.searchTrips({ kind, excludeRiderId: user.id, fromIso: from.toISOString(), toIso: to.toISOString(), minCapacity: kind === 'ride' ? seats : weight });
    const mapped = await Promise.all(rows.map(async (t) => ({ trip: await tripView(t), quote: await quote(t, kind, pickup, drop, { seats, weight }) })));
    return mapped.filter((x) => x.quote).sort((a, b) => a.quote.pickup_offset_km - b.quote.pickup_offset_km || a.trip.depart_at.localeCompare(b.trip.depart_at));
  });

  add('GET', '/api/trips/:id', AUTH, async ({ params }) => tripView(await getTrip(params.id)));

  add('GET', '/api/trips/:id/requests', ROLE('rider'), async ({ user, params }) => {
    await ownTrip(params.id, user);
    const orders = await store.listOrdersByTrip(params.id);
    return Promise.all(orders.map((o) => orderView(o, user)));
  });

  const FLOW = { scheduled: ['started', 'cancelled'], started: ['ongoing', 'cancelled'], ongoing: ['completed'] };
  add('POST', '/api/trips/:id/status', ROLE('rider'), async ({ user, params, body }) => {
    const t = await ownTrip(params.id, user), next = body.status;
    need((FLOW[t.status] || []).includes(next), `cannot change from ${t.status} to ${next}`, 409);
    const orders = await store.listOrdersByTrip(t.id);
    if (next === 'completed') need(!orders.some((o) => o.kind === 'parcel' && o.status === 'ongoing'), 'deliver all parcels before completing', 409);

    await store.updateTrip(t.id, { status: next });
    if (next === 'cancelled' || next === 'completed') {
      for (const o of orders) {
        if (o.status === 'requested') await store.updateOrder(o.id, { status: 'rejected' });
        else if (o.status === 'accepted') await store.updateOrder(o.id, { status: 'cancelled' });
        else if (o.status === 'ongoing' && next === 'completed') await store.updateOrder(o.id, { status: 'completed' });
      }
    }

    for (const o of orders) {
      const cur = await getOrder(o.id);
      if (next === 'completed' && cur.status === 'completed' && !o.settled) {
        await settle(cur);
        await notify(o.user_id, 'Trip completed', 'Please rate your rider.', { order_id: o.id });
      } else if (cur.status === 'cancelled' && o.status === 'accepted') {
        if (cur.pay_status === 'paid') await refund(cur, cur.fare + cur.pfee, 'rider_cancelled');
        await notify(o.user_id, 'Trip cancelled', 'The rider cancelled or did not complete this trip. Paid amount is refunded.', { order_id: o.id });
      } else if (cur.status === 'rejected') {
        await notify(o.user_id, 'Request closed', 'The trip ended before your request was accepted.', { order_id: o.id });
      } else if (['started', 'ongoing'].includes(next) && cur.status === 'accepted') {
        await notify(o.user_id, next === 'started' ? 'Rider is starting' : 'Trip is on the way', 'Track the rider live.', { trip_id: t.id });
      }
    }
    await audit(user.id, 'trip_' + next, 'trip', t.id);
    return tripView(await getTrip(t.id), false);
  });

  // live location + geofencing
  add('POST', '/api/trips/:id/location', ROLE('rider'), async ({ user, params, body }) => {
    const t = await ownTrip(params.id, user), lat = num(body.lat, -90, 90, 'lat'), lng = num(body.lng, -180, 180, 'lng');
    need(['scheduled', 'started', 'ongoing'].includes(t.status), 'trip not active', 409);
    let status = t.status;
    const dSrc = haversine([lat, lng], [t.src_lat, t.src_lng]), dDst = haversine([lat, lng], [t.dst_lat, t.dst_lng]);
    if (status === 'scheduled' && dSrc < 0.3 && Date.parse(t.depart_at) - Date.now() < 60 * 60e3) status = 'started'; // geofence auto-start
    if (status === 'started' && dSrc > 0.3) status = 'ongoing';
    const ts = now();
    await store.updateTrip(t.id, { last_lat: lat, last_lng: lng, last_ts: ts, status });
    if (dDst < 0.3 && status === 'ongoing' && !t.arrived) {
      await store.updateTrip(t.id, { arrived: 1 });
      await notify(user.id, 'Destination reached', 'Mark the trip as completed.', { trip_id: t.id });
    }
    for (const o of await store.listAcceptedOrOngoingOrdersByTrip(t.id)) {
      hub.send(o.user_id, 'loc', { trip_id: t.id, lat, lng, ts, status });
      if (o.status === 'accepted' && !o.arrived && haversine([lat, lng], [o.pickup_lat, o.pickup_lng]) < 0.3) {
        await store.updateOrder(o.id, { arrived: 1 });
        await notify(o.user_id, 'Rider has arrived', 'Your rider is near the pickup point.', { order_id: o.id });
      }
    }
    return { ok: true, status };
  });
  const canSee = async (u, t) => u.role === 'admin' || t.rider_id === u.id || (await store.hasUserAccessToTrip(t.id, u.id));
  add('GET', '/api/trips/:id/live', AUTH, async ({ user, params }) => {
    const t = await getTrip(params.id); need(await canSee(user, t), 'no access', 403); // location shared only with accepted passengers (consent-based)
    return { status: t.status, lat: t.last_lat, lng: t.last_lng, ts: t.last_ts, src: { lat: t.src_lat, lng: t.src_lng }, dst: { lat: t.dst_lat, lng: t.dst_lng } };
  });

  // --- orders (rides + parcels) ---
  add('POST', '/api/orders', ROLE('passenger'), async ({ user, body }) => {
    const kind = body.kind === 'parcel' ? 'parcel' : 'ride', t = await getTrip(body.trip_id);
    need(['scheduled', 'started'].includes(t.status), 'trip is not open for booking', 409);
    const rider = await store.getUserById(t.rider_id);
    need(!rider?.blocked, 'rider unavailable', 409);
    const pickup = pt(body.pickup, 'pickup'), drop = pt(body.drop, 'drop');
    const seats = kind === 'ride' ? num(body.seats ?? 1, 1, 6, 'seats') : 1, weight = kind === 'parcel' ? num(body.weight_kg, 0.1, 100, 'weight') : null;
    need(kind === 'ride' ? t.seats_left >= seats : t.parcel_left >= weight, 'not enough capacity', 409);
    need(kind === 'parcel' || !(await store.hasActiveOrderOnTrip(t.id, user.id, kind)), 'you already have a request on this trip', 409);
    const qt = await quote(t, kind, pickup, drop, { seats, weight: weight || 0 });
    need(qt, 'this trip does not pass through your pickup and drop in the right direction');
    if (kind === 'parcel') { str(body.receiver_name, 60, true); phoneOf(body.receiver_phone); str(body.parcel_type, 40, true); }
    const created = await store.createOrder({
      kind, trip_id: t.id, user_id: user.id,
      pickup_name: pickup.name, pickup_lat: pickup.lat, pickup_lng: pickup.lng,
      drop_name: drop.name, drop_lat: drop.lat, drop_lng: drop.lng,
      distance_km: qt.km, seats, weight_kg: weight, parcel_type: str(body.parcel_type, 40), notes: str(body.notes, 300),
      parcel_photo: img(body.parcel_photo), receiver_name: str(body.receiver_name, 60),
      receiver_phone: body.receiver_phone ? phoneOf(body.receiver_phone) : null,
      fare: qt.fare, pfee: qt.pfee, rfee: qt.rfee, pay_mode: body.pay_mode === 'online' ? 'online' : 'cash',
    });
    await notify(t.rider_id, kind === 'ride' ? 'New ride request' : 'New parcel request', `${pickup.name} → ${drop.name}`, { trip_id: t.id });
    return orderView(created, user);
  });
  add('GET', '/api/orders/mine', AUTH, async ({ user }) => {
    const orders = await store.listOrdersByUser(user.id);
    return Promise.all(orders.map((o) => orderView(o, user)));
  });
  add('GET', '/api/orders/:id', AUTH, async ({ user, params }) => {
    const o = await getOrder(params.id), t = await getTrip(o.trip_id);
    need(o.user_id === user.id || t.rider_id === user.id || user.role === 'admin', 'no access', 403);
    return orderView(o, user);
  });

  add('POST', '/api/orders/:id/respond', ROLE('rider'), async ({ user, params, body }) => {
    const o = await getOrder(params.id), t = await ownTrip(o.trip_id, user);
    need(o.status === 'requested', 'already answered', 409);
    if (!body.accept) {
      await store.updateOrder(o.id, { status: 'rejected' });
      await notify(o.user_id, 'Request declined', 'The rider could not take your request. Try another trip.', { order_id: o.id });
      return orderView(await getOrder(o.id), user);
    }
    await store.acceptOrderTx(o, t.id, randomPin(), o.kind === 'parcel' ? randomPin() : null);
    await notify(o.user_id, 'Request accepted', o.pay_mode === 'online' ? 'Please complete payment to confirm.' : 'Your booking is confirmed. Pay cash to the rider.', { order_id: o.id });
    return orderView(await getOrder(o.id), user);
  });

  add('POST', '/api/orders/:id/pickup', ROLE('rider'), async ({ user, params, body }) => {
    const o = await getOrder(params.id), t = await ownTrip(o.trip_id, user);
    need(o.status === 'accepted', 'order not ready for pickup', 409); need(['started', 'ongoing'].includes(t.status), 'start the trip first', 409);
    need(safeEq(String(body.otp || ''), o.pickup_otp), 'wrong pickup code', 401);
    await store.updateOrder(o.id, { status: 'ongoing' });
    if (o.kind === 'parcel' && o.receiver_phone) await sms.send(o.receiver_phone, `RuralRide: a parcel is on its way to you. Delivery code: ${o.delivery_otp}. Share it only when you receive the parcel.`);
    await notify(o.user_id, o.kind === 'ride' ? 'Ride started' : 'Parcel picked up', 'Track live in the app.', { order_id: o.id });
    return orderView(await getOrder(o.id), user);
  });
  add('POST', '/api/orders/:id/deliver', ROLE('rider'), async ({ user, params, body }) => {
    const o = await getOrder(params.id); await ownTrip(o.trip_id, user);
    need(o.status === 'ongoing', 'order not in progress', 409);
    if (o.kind === 'parcel') need(safeEq(String(body.otp || ''), o.delivery_otp), 'wrong delivery code', 401);
    await store.updateOrder(o.id, { status: 'completed' });
    await settle(o);
    await notify(o.user_id, o.kind === 'ride' ? 'Ride completed' : 'Parcel delivered', 'Please rate your experience.', { order_id: o.id });
    return orderView(await getOrder(o.id), user);
  });

  add('POST', '/api/orders/:id/cancel', ROLE('passenger'), async ({ user, params }) => {
    const o = await getOrder(params.id); need(o.user_id === user.id, 'not your order', 403);
    need(['requested', 'accepted'].includes(o.status), 'cannot cancel now', 409);
    const t = await getTrip(o.trip_id);
    await store.cancelOrderTx(o);
    let penalty = 0;
    if (o.pay_status === 'paid') {
      const [cancelWin, cancelPen] = await Promise.all([S('cancel_window_min'), S('cancel_penalty_pct')]);
      const late = o.status === 'accepted' && Date.parse(t.depart_at) - Date.now() < cancelWin * 60e3;
      penalty = late ? pct(o.fare, cancelPen) : 0;
      if (penalty) {
        await store.updateOrder(o.id, { penalty });
        await store.createPayment({ order_id: o.id, user_id: t.rider_id, kind: 'penalty', amount: penalty, status: 'due', provider: pay.provider });
      }
      await refund(o, o.fare + o.pfee - penalty, 'passenger_cancelled');
    }
    if (o.status === 'accepted') await notify(t.rider_id, 'Booking cancelled', `${o.pickup_name} → ${o.drop_name} was cancelled by the passenger.`, { trip_id: t.id });
    return { ...(await orderView(await getOrder(o.id), user)), penalty };
  });

  // --- payments ---
  add('POST', '/api/orders/:id/pay', ROLE('passenger'), async ({ user, params }) => {
    const o = await getOrder(params.id); need(o.user_id === user.id, 'not your order', 403);
    need(o.pay_mode === 'online' && o.pay_status === 'unpaid' && ['accepted', 'ongoing'].includes(o.status), 'payment not possible now', 409);
    const total = o.fare + o.pfee, po = await pay.createOrder(total, o.id);
    const p = await store.createPayment({ order_id: o.id, user_id: user.id, kind: 'charge', amount: total, status: 'created', provider: pay.provider, provider_ref: po.id });
    return { payment_id: p.id, provider: pay.provider, provider_order_id: po.id, amount: total, key_id: pay.keyId };
  });
  const markPaid = async (p, providerPay) => {
    if (p.status === 'paid') return;
    await store.updatePayment(p.id, { status: 'paid', provider_pay: providerPay ?? null });
    await store.updateOrder(p.order_id, { pay_status: 'paid' });
    const o = await getOrder(p.order_id), t = await getTrip(o.trip_id);
    await notify(t.rider_id, 'Payment received', `Booking #${o.id} is paid online.`, { order_id: o.id });
  };
  add('POST', '/api/pay/confirm', AUTH, async ({ user, body }) => {
    const p = await store.getPaymentByProviderRef(String(body.order_id || ''), 'charge');
    need(p && p.user_id === user.id, 'payment not found', 404);
    need(pay.verifyCheckout(p.provider_ref, body.payment_id, body.signature), 'payment verification failed', 400);
    await markPaid(p, body.payment_id);
    return { ok: true };
  });
  add('POST', '/api/webhooks/razorpay', { auth: false, raw: true }, async ({ raw, req }) => {
    need(pay.verifyWebhook(raw, req.headers['x-razorpay-signature']), 'bad signature', 400);
    const ev = JSON.parse(raw), e = ev?.payload?.payment?.entity;
    if (ev.event === 'payment.captured' && e) {
      const p = await store.getPaymentByProviderRef(e.order_id, 'charge');
      if (p) await markPaid(p, e.id);
    }
    return { ok: true };
  });

  // --- chat (masked contact), reviews, sharing, safety ---
  const party = async (o, u) => { const t = await getTrip(o.trip_id); need(o.user_id === u.id || t.rider_id === u.id, 'no access', 403); return { t, other: o.user_id === u.id ? t.rider_id : o.user_id }; };
  add('GET', '/api/orders/:id/messages', AUTH, async ({ user, params }) => { const o = await getOrder(params.id); await party(o, user); return store.listMessages(o.id); });
  add('POST', '/api/orders/:id/messages', AUTH, async ({ user, params, body }) => {
    const o = await getOrder(params.id), { other } = await party(o, user);
    need(['accepted', 'ongoing'].includes(o.status), 'chat opens after the request is accepted', 409);
    await store.createMessage({ order_id: o.id, from_id: user.id, body: str(body.body, 300, true) });
    await notify(other, `Message from ${user.name || 'user'}`, body.body.slice(0, 80), { order_id: o.id });
    return { ok: true };
  });
  add('POST', '/api/orders/:id/review', AUTH, async ({ user, params, body }) => {
    const o = await getOrder(params.id), { other } = await party(o, user); need(o.status === 'completed', 'review after completion', 409);
    const stars = num(body.stars, 1, 5, 'stars');
    need(!(await store.hasReview(o.id, user.id)), 'already reviewed', 409);
    await store.createReview({ order_id: o.id, from_id: user.id, to_id: other, stars, comment: str(body.comment, 300) });
    await store.incrementUserRating(other, stars);
    return { ok: true };
  });
  add('POST', '/api/orders/:id/share', AUTH, async ({ user, params, body }) => {
    const o = await getOrder(params.id), { t } = await party(o, user); need(['accepted', 'ongoing'].includes(o.status), 'nothing to share yet', 409);
    const phone = phoneOf(body.phone), token = signJwt({ share: t.id }, SECRET, 12 * 3600);
    await sms.send(phone, `${user.name || 'A RuralRide user'} shared a live trip with you: ${BASE}/?track=${token}`);
    return { ok: true };
  });
  add('GET', '/api/share/:token', PUB, async ({ params }) => {
    const d = verifyJwt(params.token, SECRET); need(d?.share, 'link expired', 410);
    const t = await getTrip(d.share);
    const [r, v] = await Promise.all([store.getUserById(t.rider_id), store.getVehicleById(t.vehicle_id)]);
    return { rider: r?.name || '', reg_no: v?.reg_no || '', status: t.status, lat: t.last_lat, lng: t.last_lng, ts: t.last_ts, src: t.src_name, dst: t.dst_name };
  });
  add('POST', '/api/sos', AUTH, async ({ user, body }) => {
    const lat = body.lat != null ? num(body.lat, -90, 90, 'lat') : null, lng = body.lng != null ? num(body.lng, -180, 180, 'lng') : null;
    const incId = await store.createIncident({ user_id: user.id, trip_id: body.trip_id ? Number(body.trip_id) : null, note: str(body.note, 300), lat, lng });
    for (const aid of await store.listAdminIds()) await notify(aid, 'SOS ALERT', `${user.name || user.phone} needs help`, { incident: incId });
    if (user.emergency_phone) await sms.send(user.emergency_phone, `EMERGENCY: ${user.name || 'Your contact'} pressed SOS on RuralRide.${lat != null ? ` Location: https://maps.google.com/?q=${lat},${lng}` : ''}`);
    return { ok: true, incident_id: incId };
  });
  add('POST', '/api/disputes', AUTH, async ({ user, body }) => {
    const o = await getOrder(body.order_id); await party(o, user);
    const id = await store.createDispute({ user_id: user.id, order_id: o.id, note: str(body.note, 500, true) });
    return { id };
  });
  add('GET', '/api/notifications', AUTH, ({ user }) => store.listNotifications(user.id));
  add('POST', '/api/notifications/read', AUTH, async ({ user }) => { await store.markNotificationsRead(user.id); return { ok: true }; });
  add('GET', '/api/earnings', ROLE('rider'), async ({ user }) => {
    const rows = await store.listRiderCompletedOrders(user.id);
    const pFeePct = await S('passenger_fee_pct');
    const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
    return {
      trips: rows.length, gross: sum((r) => r.fare), platform_fee: sum((r) => r.rfee), net: sum((r) => r.fare - r.rfee),
      online: sum((r) => (r.pay_status === 'paid' ? r.fare - r.rfee : 0)),
      cash_dues: sum((r) => (r.pay_status === 'paid' ? 0 : r.rfee + Math.round((r.fare * pFeePct) / 100))),
      rows,
    };
  });

  // --- realtime stream (token in query since EventSource cannot set headers) ---
  add('GET', '/api/stream', { auth: false, stream: true }, async ({ res, query }) => {
    const u = await resolveAuthUser(query.token);
    need(u && !u.blocked, 'unauthorized', 401);
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.write('retry: 5000\n\n');
    hub.add(u.id, res);
  });

  // --- admin ---
  const ADM = ROLE('admin');
  add('GET', '/api/admin/stats', ADM, () => store.getAdminStats());
  add('GET', '/api/admin/users', ADM, ({ query }) => store.listUsers({ role: query.role || null, kyc_status: query.kyc || null }));
  add('GET', '/api/admin/users/:id', ADM, async ({ params }) => {
    const u = await store.getUserById(store.parseUserId(params.id)); need(u, 'not found', 404);
    return { ...u, vehicles: await store.listVehiclesByUser(u.id) };
  });
  add('POST', '/api/admin/users/:id/kyc', ADM, async ({ user, params, body }) => {
    const u = await store.getUserById(store.parseUserId(params.id)); need(u, 'not found', 404);
    await store.updateUser(u.id, { kyc_status: body.approve ? 'verified' : 'rejected', kyc_note: str(body.note, 200) });
    await audit(user.id, body.approve ? 'kyc_approve' : 'kyc_reject', 'user', u.id, { note: body.note });
    await notify(u.id, body.approve ? 'KYC approved' : 'KYC rejected', body.approve ? 'You are verified.' : (body.note || 'Please resubmit your documents.'));
    return { ok: true };
  });
  add('POST', '/api/admin/users/:id/block', ADM, async ({ user, params, body }) => {
    const u = await store.getUserById(store.parseUserId(params.id)); need(u && u.role !== 'admin', 'cannot block', 400);
    await store.updateUser(u.id, { blocked: body.blocked ? 1 : 0 });
    await audit(user.id, body.blocked ? 'block' : 'unblock', 'user', u.id, { reason: body.reason });
    return { ok: true };
  });
  add('GET', '/api/admin/vehicles', ADM, ({ query }) => store.listAllVehicles({ status: query.status || null }));
  add('POST', '/api/admin/vehicles/:id/verify', ADM, async ({ user, params, body }) => {
    const v = await store.getVehicleById(Number(params.id)); need(v, 'not found', 404);
    await store.updateVehicleStatus(v.id, { status: body.approve ? 'verified' : body.block ? 'blocked' : 'rejected', note: str(body.note, 200) });
    await audit(user.id, 'vehicle_' + (body.approve ? 'approve' : 'reject'), 'vehicle', v.id);
    await notify(v.user_id, body.approve ? 'Vehicle approved' : 'Vehicle rejected', v.reg_no);
    return { ok: true };
  });
  add('GET', '/api/admin/trips', ADM, () => store.listAllTrips());
  add('GET', '/api/admin/orders', ADM, () => store.listAllOrders());
  add('GET', '/api/admin/payments', ADM, () => store.listAllPayments());
  add('GET', '/api/admin/settings', ADM, () => store.getAllSettings());
  add('PUT', '/api/admin/settings', ADM, async ({ user, body }) => {
    const ranges = { rider_fee_pct: [0, 2], passenger_fee_pct: [0, 2], max_ppk_rupees: [0.5, 50], parcel_rate_rupees_km: [0.5, 50], min_fare_rupees: [0, 200], match_radius_km: [0.2, 10], cancel_window_min: [0, 1440], cancel_penalty_pct: [0, 100] };
    for (const [k, v] of Object.entries(body)) { need(ranges[k], `unknown setting ${k}`); num(v, ranges[k][0], ranges[k][1], k); }
    await store.updateSettings(body);
    await audit(user.id, 'settings', 'settings', null, body);
    return { ok: true };
  });
  add('GET', '/api/admin/incidents', ADM, () => store.listIncidents());
  add('POST', '/api/admin/incidents/:id/resolve', ADM, async ({ user, params }) => {
    await store.resolveIncident(Number(params.id));
    await audit(user.id, 'incident_resolve', 'incident', Number(params.id));
    return { ok: true };
  });
  add('GET', '/api/admin/disputes', ADM, () => store.listDisputes());
  add('POST', '/api/admin/disputes/:id/resolve', ADM, async ({ user, params, body }) => {
    const d = await store.getDisputeById(Number(params.id)); need(d && d.status === 'open', 'not open', 409);
    const o = await getOrder(d.order_id);
    if (body.refund_amount) { need(o.pay_status === 'paid', 'order was not paid online', 409); await refund(o, Math.min(paise(num(body.refund_amount, 0, 100000, 'amount')), o.fare + o.pfee), 'dispute'); }
    await store.resolveDispute(d.id, str(body.resolution, 300, true));
    await audit(user.id, 'dispute_resolve', 'dispute', d.id, body);
    await notify(d.user_id, 'Dispute resolved', body.resolution);
    return { ok: true };
  });
  add('GET', '/api/admin/audit', ADM, () => store.listAudit());
  add('POST', '/api/admin/broadcast', ADM, async ({ user, body }) => {
    const ids = await store.listBroadcastUserIds(body.role || null);
    const title = str(body.title, 80, true), msg = str(body.body, 300, true);
    for (const uid of ids) await notify(uid, title, msg);
    await audit(user.id, 'broadcast', 'users', null, { n: ids.length });
    return { sent: ids.length };
  });

  // ---------- server & web-fetch handler ----------
  const limits = new Map();
  const limited = (ip, max) => { const e = limits.get(ip); const t = Date.now(); if (!e || e.reset < t) { limits.set(ip, { n: 1, reset: t + 60e3 }); return false; } return ++e.n > max; };
  const sweep = setInterval(() => { for (const [k, v] of limits) if (v.reset < Date.now()) limits.delete(k); }, 60e3); sweep.unref();

  const secHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://checkout.razorpay.com; style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; img-src 'self' data: https://*.tile.openstreetmap.org https://cdnjs.cloudflare.com https://*.supabase.co; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://router.project-osrm.org https://nominatim.openstreetmap.org https://api.razorpay.com; frame-src https://api.razorpay.com https://checkout.razorpay.com",
    ...(env.CORS_ORIGIN ? {
      'Access-Control-Allow-Origin': env.CORS_ORIGIN,
      'Access-Control-Allow-Headers': 'authorization,content-type',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
    } : {}),
  };

  async function dispatchApi({ method, url, headers, readRawBody, ip, res }) {
    if (method === 'GET' && url.pathname === '/healthz') {
      const sbStatus = sb.configured ? await sb.checkHealth() : { configured: false };
      return { status: 200, body: { ok: true, backend: store.backend, time: now(), supabase: sbStatus } };
    }
    if (!url.pathname.startsWith('/api/')) return { status: 404, body: { error: 'not found' } };
    if (url.pathname.startsWith('/api/auth/') && url.pathname.endsWith('/otp') ? limited(ip + ':otp', Number(env.OTP_IP_LIMIT || 10)) : limited(ip, 600)) {
      throw new HttpError(429, 'too many requests');
    }
    const r = routes.find((x) => x.method === method && x.re.test(url.pathname));
    if (!r) throw new HttpError(404, 'not found');
    let user = null;
    if (r.opts.auth) {
      const token = (headers.authorization || '').replace(/^Bearer /, '');
      user = await resolveAuthUser(token);
      need(user, 'please login', 401); need(!user.blocked, 'account blocked', 403);
      if (r.opts.roles) need(r.opts.roles.includes(user.role), 'not allowed for your role', 403);
    }
    const raw = ['POST', 'PUT'].includes(method) ? await readRawBody() : '';
    let body = {};
    if (raw && !r.opts.raw) { try { body = JSON.parse(raw); } catch { throw new HttpError(400, 'invalid JSON'); } }
    const params = r.re.exec(url.pathname).groups || {}, query = Object.fromEntries(url.searchParams);
    if (r.opts.stream && !res) {
      return { status: 200, stream: true };
    }
    const out = await r.fn({ req: { headers }, res, user, body, raw, params, query });
    return r.opts.stream ? null : { status: 200, body: out ?? { ok: true } };
  }

  /** Web-standard Request -> Response handler for serverless environments (e.g. Netlify Functions). */
  async function fetchHandler(request) {
    const url = new URL(request.url);
    if (env.CORS_ORIGIN && request.method === 'OPTIONS') return new Response(null, { status: 204, headers: secHeaders });
    try {
      const headers = Object.fromEntries(request.headers.entries());
      const ip = headers['x-nf-client-connection-ip'] || headers['x-forwarded-for']?.split(',')[0].trim() || 'serverless';
      const result = await dispatchApi({
        method: request.method,
        url,
        headers,
        ip,
        readRawBody: async () => {
          const text = await request.text();
          if (Buffer.byteLength(text, 'utf8') > 1.5e6) throw new HttpError(413, 'payload too large');
          return text;
        },
      });
      if (result?.stream) {
        return new Response('retry: 15000\n: serverless-sse-idle\n\n', {
          status: 200,
          headers: { ...secHeaders, 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
        });
      }
      return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: { ...secHeaders, 'content-type': 'application/json' },
      });
    } catch (e) {
      if (e instanceof HttpError) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: e.status,
          headers: { ...secHeaders, 'content-type': 'application/json' },
        });
      }
      console.error(e);
      return new Response(JSON.stringify({ error: 'server error' }), {
        status: 500,
        headers: { ...secHeaders, 'content-type': 'application/json' },
      });
    }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), send = (code, obj, headers = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(obj)); };
    for (const [k, v] of Object.entries(secHeaders)) res.setHeader(k, v);
    if (env.CORS_ORIGIN && req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    try {
      if (req.method === 'GET' && url.pathname !== '/healthz' && !url.pathname.startsWith('/api/')) {
        const staticTarget = STATIC[url.pathname];
        if (staticTarget) {
          const [f, type] = staticTarget;
          const file = path.join(PUBLIC, f);
          if (!fs.existsSync(file)) return send(404, { error: 'not found' });
          res.writeHead(200, { 'content-type': type, 'cache-control': f === 'sw.js' ? 'no-cache' : 'public, max-age=300' });
          return res.end(fs.readFileSync(file));
        }
        const rel = path.normalize(url.pathname).replace(/^(\.\.[\/\\])+/, '').replace(/^[\\\/]+/, '');
        const fpath = path.join(PUBLIC, rel);
        if (fpath.startsWith(PUBLIC) && fs.existsSync(fpath) && fs.statSync(fpath).isFile()) {
          const ext = path.extname(fpath).toLowerCase();
          const types = {
            '.html': 'text/html; charset=utf-8',
            '.css': 'text/css; charset=utf-8',
            '.js': 'text/javascript; charset=utf-8',
            '.json': 'application/json',
            '.svg': 'image/svg+xml',
            '.webmanifest': 'application/manifest+json',
          };
          res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream', 'cache-control': 'public, max-age=300' });
          return res.end(fs.readFileSync(fpath));
        }
      }
      const ip = (env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress;
      const result = await dispatchApi({
        method: req.method,
        url,
        headers: req.headers,
        ip,
        res,
        readRawBody: async () => {
          let size = 0; const parts = [];
          for await (const chunk of req) { size += chunk.length; if (size > 1.5e6) throw new HttpError(413, 'payload too large'); parts.push(chunk); }
          return Buffer.concat(parts).toString('utf8');
        },
      });
      if (result) send(result.status, result.body);
    } catch (e) {
      if (e instanceof HttpError) return res.headersSent ? res.end() : send(e.status, { error: e.message });
      console.error(e); if (!res.headersSent) send(500, { error: 'server error' });
    }
  });
  const close = () => new Promise((resolve) => { hub.closeAll(); clearInterval(sweep); server.close(async () => { await store.close(); resolve(); }); server.closeAllConnections?.(); });
  return { server, fetch: fetchHandler, db, store, close, sms, hub };
}
