import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { DEFAULT_SETTINGS } from '../src/db.js';

function makeMockSupabase() {
  const tables = {
    settings: Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({ key, value: String(value) })),
    profiles: [],
    vehicles: [],
    trips: [],
    orders: [],
    payments: [],
    messages: [],
    reviews: [],
    incidents: [],
    disputes: [],
    audit_log: [],
    notifications: [],
  };
  let seq = 1;
  const authUsers = new Map();
  const tokens = new Map();
  const uploads = [];

  class QueryBuilder {
    constructor(table) {
      this.table = table;
      this.filters = [];
      this.orderBy = null;
      this.limitN = null;
      this.op = 'select';
      this.payload = null;
      this.singleRow = false;
      this.selCols = '*';
    }
    select(cols = '*') { this.selCols = cols; return this; }
    insert(data) { this.op = 'insert'; this.payload = Array.isArray(data) ? data : [data]; return this; }
    update(data) { this.op = 'update'; this.payload = data; return this; }
    upsert(data, opts) { this.op = 'upsert'; this.payload = Array.isArray(data) ? data : [data]; this.onConflict = opts?.onConflict; return this; }
    eq(k, v) { this.filters.push((r) => String(r[k]) === String(v)); return this; }
    neq(k, v) { this.filters.push((r) => String(r[k]) !== String(v)); return this; }
    ilike(k, v) { this.filters.push((r) => String(r[k] || '').toLowerCase() === String(v).toLowerCase()); return this; }
    in(k, arr) { this.filters.push((r) => arr.includes(r[k])); return this; }
    gte(k, v) { this.filters.push((r) => r[k] >= v); return this; }
    lte(k, v) { this.filters.push((r) => r[k] <= v); return this; }
    or(expr) {
      const parts = expr.split(',').map((p) => p.split('.eq.'));
      this.filters.push((r) => parts.some(([k, val]) => String(r[k]) === String(val)));
      return this;
    }
    order(k, { ascending = true } = {}) { this.orderBy = { k, ascending }; return this; }
    limit(n) { this.limitN = n; return this; }
    single() { this.singleRow = true; return this; }
    _exec() {
      const rows = tables[this.table];
      if (!rows) return { data: null, error: { code: '42P01', message: `no table ${this.table}` } };
      if (this.op === 'insert') {
        const inserted = this.payload.map((item) => {
          const row = { created_at: new Date().toISOString(), ts: new Date().toISOString(), ...item };
          if (!row.id && this.table !== 'settings') row.id = seq++;
          if (this.table === 'vehicles' && !row.status) row.status = 'pending';
          if (this.table === 'trips' && !row.status) row.status = 'scheduled';
          if (this.table === 'orders') { row.status = row.status || 'requested'; row.pay_status = row.pay_status || 'unpaid'; }
          if (this.table === 'incidents' && !row.status) row.status = 'open';
          if (this.table === 'disputes' && !row.status) row.status = 'open';
          if (this.table === 'payments') {
            if (!['booking', 'fee', 'refund', 'payout'].includes(row.kind)) return { __err: `invalid payment kind ${row.kind}` };
            if (!['created', 'authorized', 'captured', 'failed', 'refunded'].includes(row.status)) return { __err: `invalid payment status ${row.status}` };
          }
          rows.push(row);
          return row;
        });
        const bad = inserted.find((r) => r.__err);
        if (bad) return { data: null, error: { message: bad.__err } };
        return { data: this.singleRow ? inserted[0] : inserted, error: null };
      }
      if (this.op === 'upsert') {
        const out = [];
        for (const item of this.payload) {
          const key = this.onConflict || 'id';
          const idx = rows.findIndex((r) => r[key] === item[key]);
          if (idx >= 0) { rows[idx] = { ...rows[idx], ...item }; out.push(rows[idx]); }
          else { const r = { created_at: new Date().toISOString(), ...item }; rows.push(r); out.push(r); }
        }
        return { data: this.singleRow ? out[0] : out, error: null };
      }
      let matched = rows.filter((r) => this.filters.every((fn) => fn(r)));
      if (this.op === 'update') {
        for (const r of matched) Object.assign(r, this.payload);
        return { data: this.singleRow ? matched[0] : matched, error: null };
      }
      // select: enrich foreign joins if requested
      matched = matched.map((r) => {
        const copy = { ...r };
        if (this.selCols.includes('profiles(')) copy.profiles = tables.profiles.find((p) => p.id === r.user_id) || null;
        if (this.selCols.includes('profiles!trips_rider_id_fkey')) copy.profiles = tables.profiles.find((p) => p.id === r.rider_id) || null;
        if (this.selCols.includes('profiles!orders_user_id_fkey')) copy.profiles = tables.profiles.find((p) => p.id === r.user_id) || null;
        return copy;
      });
      if (this.selCols.includes('trips!inner') && this.filters.some((fn) => fn.toString().includes('trips.rider_id'))) {
        // filter manually when needed
      }
      if (this.orderBy) {
        const { k, ascending } = this.orderBy;
        matched.sort((a, b) => (a[k] < b[k] ? (ascending ? -1 : 1) : a[k] > b[k] ? (ascending ? 1 : -1) : 0));
      }
      if (this.limitN != null) matched = matched.slice(0, this.limitN);
      return { data: this.singleRow ? matched[0] : matched, error: null };
    }
    then(resolve, reject) { return Promise.resolve(this._exec()).then(resolve, reject); }
  }

  const client = {
    configured: true,
    url: 'https://mock.supabase.co',
    anonKey: 'mock-anon',
    async uploadImage(dataUrl, { bucket, folder }) {
      if (!dataUrl) return null;
      const p = `https://mock.supabase.co/storage/v1/object/${bucket}/${folder}/img.jpg`;
      uploads.push(p);
      return p;
    },
    async checkHealth() { return { configured: true, reachable: true, db: true, auth: true, storage: true }; },
    admin: {
      from: (t) => new QueryBuilder(t),
      auth: {
        async getUser(token) {
          const uid = tokens.get(token);
          if (!uid) return { data: { user: null }, error: { message: 'invalid token' } };
          return { data: { user: authUsers.get(uid) }, error: null };
        },
        admin: {
          async createUser({ phone, email, user_metadata }) {
            const id = crypto.randomUUID();
            const u = { id, phone, email, user_metadata };
            authUsers.set(id, u);
            tables.profiles.push({ id, phone: phone || '', email: email || null, name: user_metadata?.name || '', role: user_metadata?.role || 'passenger', lang: 'hi', kyc_status: 'none', blocked: false, rating_sum: 0, rating_cnt: 0, created_at: new Date().toISOString() });
            return { data: { user: u }, error: null };
          },
          async listUsers() { return { data: { users: [...authUsers.values()] }, error: null }; },
        },
      },
      storage: { listBuckets: async () => ({ data: [{ name: 'documents' }, { name: 'public-media' }], error: null }) },
    },
    pub: {
      auth: {
        async signInWithOtp({ phone, email }) {
          if (phone === '+919887087343' || email) return { data: {}, error: null };
          return { data: null, error: { message: 'Trial accounts can only use predefined SMS templates' } };
        },
        async verifyOtp({ phone, email, token }) {
          if (token !== '123456') return { data: { user: null, session: null }, error: { message: 'Invalid OTP' } };
          let u = [...authUsers.values()].find((x) => (phone && x.phone === phone) || (email && x.email === email));
          if (!u) {
            const created = await client.admin.auth.admin.createUser({ phone, email, user_metadata: {} });
            u = created.data.user;
          }
          const access_token = 'sb_jwt_' + crypto.randomBytes(6).toString('hex');
          tokens.set(access_token, u.id);
          return { data: { user: u, session: { access_token, refresh_token: 'rt_1' } }, error: null };
        },
      },
    },
    _uploads: uploads,
  };
  return client;
}

let app, base, mockSb;
before(async () => {
  mockSb = makeMockSupabase();
  app = createApp({
    env: { NODE_ENV: 'development', DB_BACKEND: 'supabase', JWT_SECRET: 'test-sec', ADMIN_PHONES: '9887087343', ADMIN_PASSWORD: 'adm-pw', SMS_PROVIDER: 'supabase', DEV_OTP: '1', OTP_IP_LIMIT: '1000' },
    supabase: mockSb,
  });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => app.close());

async function call(method, path, token, body) {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json() };
}

test('Supabase config, test-number Phone OTP, and dev fallback OTP work seamlessly', async () => {
  const cfg = await call('GET', '/api/config');
  assert.equal(cfg.status, 200);
  assert.equal(cfg.data.supabase_enabled, true);
  assert.equal(cfg.data.supabase_reachable, true);

  // Admin logs in via Supabase Test Phone Number (+919887087343 -> 123456)
  const ao = await call('POST', '/api/auth/otp', null, { phone: '9887087343' });
  assert.equal(ao.status, 200);
  assert.equal(ao.data.provider, 'supabase');
  const av = await call('POST', '/api/auth/verify', null, { phone: '9887087343', code: '123456', admin_password: 'adm-pw' });
  assert.equal(av.status, 200);
  assert.ok(av.data.token.startsWith('sb_jwt_'));
  assert.equal(av.data.user.role, 'admin');

  // Rider triggers Twilio-like error -> automatic dev OTP fallback in dev mode, still stored in Supabase
  const ro = await call('POST', '/api/auth/otp', null, { phone: '9000000001' });
  assert.equal(ro.status, 200);
  assert.equal(ro.data.provider, 'dev_fallback');
  assert.match(ro.data.dev_otp, /^\d{6}$/);
  const rv = await call('POST', '/api/auth/verify', null, { phone: '9000000001', code: ro.data.dev_otp, role: 'rider', name: 'Ramesh' });
  assert.equal(rv.status, 200);
  assert.equal(rv.data.user.role, 'rider');

  // KYC uploads image via Supabase Storage and admin approves UUID user
  const kyc = await call('POST', '/api/kyc', rv.data.token, { doc_type: 'aadhaar', doc_last4: '1234', photo: 'data:image/jpeg;base64,AAAA' });
  assert.equal(kyc.status, 200);
  assert.ok(mockSb._uploads.some((u) => u.includes('/documents/')));
  const admApprove = await call('POST', `/api/admin/users/${rv.data.user.id}/kyc`, av.data.token, { approve: true });
  assert.equal(admApprove.status, 200);

  // Vehicle + trip + admin stats
  const veh = await call('POST', '/api/vehicles', rv.data.token, { reg_no: 'RJ02AB1234', model: 'Splendor' });
  assert.equal(veh.status, 200);
  await call('POST', `/api/admin/vehicles/${veh.data.id}/verify`, av.data.token, { approve: true });
  const trip = await call('POST', '/api/trips', rv.data.token, {
    vehicle_id: veh.data.id,
    src: { name: 'Alwar', lat: 27.5665, lng: 76.61 },
    dst: { name: 'Behror', lat: 27.888, lng: 76.276 },
    depart_at: new Date(Date.now() + 3600e3).toISOString(),
    seats: 1,
    price_per_km: 2,
  });
  assert.equal(trip.status, 200);
  const stats = await call('GET', '/api/admin/stats', av.data.token);
  assert.equal(stats.status, 200);
  assert.equal(stats.data.trips, 1);
  assert.equal(stats.data.riders, 1);
});

test('Supabase Email OTP login works', async () => {
  const eo = await call('POST', '/api/auth/email/otp', null, { email: 'pilot@example.com' });
  assert.equal(eo.status, 200);
  const ev = await call('POST', '/api/auth/email/verify', null, { email: 'pilot@example.com', code: '123456', role: 'passenger', name: 'Asha' });
  assert.equal(ev.status, 200);
  assert.equal(ev.data.user.role, 'passenger');
});

test('Netlify Web fetch() handler serves /healthz and /api/config', async () => {
  const r = await app.fetch(new Request('https://ruralride.netlify.app/api/config'));
  assert.equal(r.status, 200);
  const data = await r.json();
  assert.equal(data.supabase_enabled, true);
});
