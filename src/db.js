import { createRequire } from 'node:module';

const SCHEMA = `
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, phone TEXT UNIQUE NOT NULL, name TEXT, role TEXT NOT NULL,
  lang TEXT DEFAULT 'hi', photo TEXT, age INTEGER, address TEXT, email TEXT,
  emergency_name TEXT, emergency_phone TEXT,
  kyc_status TEXT DEFAULT 'none', kyc_doc_type TEXT, kyc_doc_last4 TEXT, kyc_photo TEXT, kyc_note TEXT,
  blocked INTEGER DEFAULT 0, rating_sum INTEGER DEFAULT 0, rating_cnt INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS otps(phone TEXT PRIMARY KEY, code_hash TEXT, expires INTEGER, attempts INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS vehicles(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), type TEXT DEFAULT 'bike',
  reg_no TEXT NOT NULL, model TEXT, licence_no TEXT, doc_photo TEXT, status TEXT DEFAULT 'pending', note TEXT,
  created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS trips(
  id INTEGER PRIMARY KEY, rider_id INTEGER NOT NULL REFERENCES users(id), vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
  src_name TEXT, src_lat REAL, src_lng REAL, dst_name TEXT, dst_lat REAL, dst_lng REAL, route_json TEXT,
  depart_at TEXT NOT NULL, seats INTEGER, seats_left INTEGER, parcel_kg REAL, parcel_left REAL,
  ppk INTEGER NOT NULL, status TEXT DEFAULT 'scheduled', last_lat REAL, last_lng REAL, last_ts TEXT, arrived INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_trips_status ON trips(status, depart_at);
CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, trip_id INTEGER NOT NULL REFERENCES trips(id), user_id INTEGER NOT NULL REFERENCES users(id),
  pickup_name TEXT, pickup_lat REAL, pickup_lng REAL, drop_name TEXT, drop_lat REAL, drop_lng REAL,
  distance_km REAL, seats INTEGER DEFAULT 1, weight_kg REAL, parcel_type TEXT, notes TEXT, parcel_photo TEXT,
  receiver_name TEXT, receiver_phone TEXT,
  fare INTEGER, pfee INTEGER, rfee INTEGER, penalty INTEGER DEFAULT 0,
  pay_mode TEXT DEFAULT 'cash', pay_status TEXT DEFAULT 'unpaid', status TEXT DEFAULT 'requested',
  pickup_otp TEXT, delivery_otp TEXT, arrived INTEGER DEFAULT 0, settled INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_orders_trip ON orders(trip_id); CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE TABLE IF NOT EXISTS payments(
  id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders(id), user_id INTEGER, kind TEXT, amount INTEGER,
  status TEXT, provider TEXT, provider_ref TEXT, provider_pay TEXT, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, order_id INTEGER, from_id INTEGER, body TEXT, ts TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY, order_id INTEGER, from_id INTEGER, to_id INTEGER, stars INTEGER, comment TEXT,
  ts TEXT DEFAULT (datetime('now')), UNIQUE(order_id, from_id));
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY, user_id INTEGER, title TEXT, body TEXT, read INTEGER DEFAULT 0, ts TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS incidents(id INTEGER PRIMARY KEY, user_id INTEGER, trip_id INTEGER, note TEXT, lat REAL, lng REAL,
  status TEXT DEFAULT 'open', ts TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS disputes(id INTEGER PRIMARY KEY, user_id INTEGER, order_id INTEGER, note TEXT, status TEXT DEFAULT 'open',
  resolution TEXT, ts TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, actor_id INTEGER, action TEXT, entity TEXT, entity_id INTEGER, detail TEXT, ts TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
`;

export const DEFAULT_SETTINGS = {
  rider_fee_pct: 1.5,          // 1-2% charged to rider
  passenger_fee_pct: 1.5,      // 1-2% charged to passenger
  max_ppk_rupees: 6,           // cap on rider contribution per km per seat (keeps it cost-sharing, not taxi)
  parcel_rate_rupees_km: 1.5,  // parcel rate per km (scaled by weight)
  min_fare_rupees: 10,
  match_radius_km: 2,          // max distance from route for pickup/drop
  cancel_window_min: 60,       // late-cancel window before departure
  cancel_penalty_pct: 20,      // penalty on fare for late cancel
};

export function openDb(path = ':memory:') {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  const ins = db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, String(v));
  return db;
}
