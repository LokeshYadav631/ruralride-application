import fs from 'node:fs';
import { createSupabaseClients } from './supabase.js';
import { DEFAULT_SETTINGS } from './db.js';

if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') {
  try { process.loadEnvFile('.env'); } catch {}
}

const sb = createSupabaseClients(process.env);
if (!sb.configured) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const { admin } = sb;

async function ensureUser({ phone, name, role, kyc_status, rating_sum = 0, rating_cnt = 0 }) {
  const { data: existingProfile } = await admin.from('profiles').select('*').eq('phone', phone).limit(1);
  let uid = existingProfile?.[0]?.id;
  if (!uid) {
    const { data, error } = await admin.auth.admin.createUser({
      phone,
      phone_confirm: true,
      user_metadata: { name, role },
    });
    if (error) {
      const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      uid = list?.users?.find((u) => u.phone === phone)?.id;
      if (!uid) throw error;
    } else {
      uid = data.user.id;
    }
  }
  await admin.from('profiles').upsert({ id: uid, phone, name, role, kyc_status, rating_sum, rating_cnt }, { onConflict: 'id' });
  return uid;
}

async function main() {
  // 1. Settings
  await admin.from('settings').upsert(
    Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({ key, value: String(value) })),
    { onConflict: 'key' },
  );

  // 2. Demo users
  const r1 = await ensureUser({ phone: '+919000000001', name: 'Ramesh Yadav', role: 'rider', kyc_status: 'verified', rating_sum: 25, rating_cnt: 5 });
  const r2 = await ensureUser({ phone: '+919000000002', name: 'Sunil Meena', role: 'rider', kyc_status: 'verified', rating_sum: 19, rating_cnt: 4 });
  const r3 = await ensureUser({ phone: '+919000000003', name: 'Mahesh Gurjar', role: 'rider', kyc_status: 'verified', rating_sum: 30, rating_cnt: 6 });
  await ensureUser({ phone: '+919000000099', name: 'Amit Kumar', role: 'passenger', kyc_status: 'none' });
  await ensureUser({ phone: '+919887087343', name: 'Lokesh Admin', role: 'admin', kyc_status: 'verified' });

  // 3. Vehicles
  const vehicles = [
    { user_id: r1, type: 'bike', reg_no: 'RJ02AB1234', model: 'Hero Splendor Plus', licence_no: 'RJ0220200001234', status: 'verified' },
    { user_id: r2, type: 'bike', reg_no: 'RJ02CD5678', model: 'Honda Shine 125', licence_no: 'RJ0220210005678', status: 'verified' },
    { user_id: r3, type: 'bike', reg_no: 'RJ02EF9012', model: 'Bajaj Pulsar 150', licence_no: 'RJ0220190009012', status: 'verified' },
  ];
  for (const v of vehicles) {
    await admin.from('vehicles').upsert(v, { onConflict: 'reg_no' });
  }
  const { data: vRows } = await admin.from('vehicles').select('id,reg_no');
  const vMap = Object.fromEntries((vRows || []).map((v) => [v.reg_no, v.id]));

  // 4. Trips (only insert if trips table is empty)
  const { count } = await admin.from('trips').select('*', { count: 'exact', head: true });
  if (!count) {
    await admin.from('trips').insert([
      {
        rider_id: r1, vehicle_id: vMap.RJ02AB1234,
        src_name: 'Alwar', src_lat: 27.5665, src_lng: 76.61,
        dst_name: 'Behror', dst_lat: 27.888, dst_lng: 76.276,
        route_json: [[27.5665, 76.61], [27.7, 76.45], [27.888, 76.276]],
        depart_at: new Date(Date.now() + 2 * 3600e3).toISOString(),
        seats: 1, seats_left: 1, parcel_kg: 10, parcel_left: 10, ppk: 200, status: 'scheduled',
      },
      {
        rider_id: r2, vehicle_id: vMap.RJ02CD5678,
        src_name: 'Alwar', src_lat: 27.5665, src_lng: 76.61,
        dst_name: 'Tijara', dst_lat: 27.94, dst_lng: 76.86,
        route_json: [[27.5665, 76.61], [27.75, 76.73], [27.94, 76.86]],
        depart_at: new Date(Date.now() + 3 * 3600e3).toISOString(),
        seats: 1, seats_left: 1, parcel_kg: 10, parcel_left: 10, ppk: 200, status: 'scheduled',
      },
      {
        rider_id: r3, vehicle_id: vMap.RJ02EF9012,
        src_name: 'Rajgarh', src_lat: 27.24, src_lng: 76.62,
        dst_name: 'Alwar', dst_lat: 27.5665, dst_lng: 76.61,
        route_json: [[27.24, 76.62], [27.4, 76.615], [27.5665, 76.61]],
        depart_at: new Date(Date.now() + 24 * 3600e3).toISOString(),
        seats: 2, seats_left: 2, parcel_kg: 15, parcel_left: 15, ppk: 200, status: 'scheduled',
      },
    ]);
  }
  console.log('Supabase seed complete.');
}

main().catch((e) => { console.error(e); process.exit(1); });
