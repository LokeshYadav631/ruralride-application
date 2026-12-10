// Demo data for the Alwar pilot: verified riders + trips so passengers can search immediately.
// Coordinates are approximate town centres - verify/adjust before real use.
import fs from 'node:fs';
import { openDb } from './db.js';

fs.mkdirSync('./data', { recursive: true });
const db = openDb(process.env.DB_PATH || './data/ruralride.db');
const P = { Alwar: [27.5665, 76.61], Tijara: [27.94, 76.86], Behror: [27.888, 76.276], Rajgarh: [27.24, 76.62], Ramgarh: [27.25, 76.8], Bansur: [27.7, 76.29], 'Kishangarh Bas': [27.81, 76.8], Thanagazi: [27.39, 76.33] };
const riders = [['9000000001', 'Ramesh Yadav', 'RJ02AB1234', 'Alwar', 'Behror'], ['9000000002', 'Sunil Meena', 'RJ02CD5678', 'Alwar', 'Tijara'], ['9000000003', 'Mahesh Gurjar', 'RJ02EF9012', 'Rajgarh', 'Alwar']];
for (const [phone, name, reg, a, b] of riders) {
  db.prepare("INSERT OR IGNORE INTO users(phone,name,role,kyc_status) VALUES(?,?,'rider','verified')").run(phone, name);
  const u = db.prepare('SELECT id FROM users WHERE phone=?').get(phone);
  db.prepare("INSERT OR IGNORE INTO vehicles(user_id,reg_no,model,status) VALUES(?,?,?, 'verified')").run(u.id, reg, 'Hero Splendor');
  const v = db.prepare('SELECT id FROM vehicles WHERE reg_no=?').get(reg);
  const when = new Date(Date.now() + 3 * 3600e3).toISOString();
  db.prepare('INSERT INTO trips(rider_id,vehicle_id,src_name,src_lat,src_lng,dst_name,dst_lat,dst_lng,route_json,depart_at,seats,seats_left,parcel_kg,parcel_left,ppk) VALUES(?,?,?,?,?,?,?,?,?,?,1,1,10,10,200)')
    .run(u.id, v.id, a, ...P[a], b, ...P[b], JSON.stringify([P[a], P[b]]), when);
}
console.log('Seeded demo riders 9000000001-3 with trips.');
