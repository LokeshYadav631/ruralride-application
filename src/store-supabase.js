import { HttpError } from './lib.js';
import { DEFAULT_SETTINGS } from './db.js';

const toE164 = (p) => {
  const digits = String(p || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return String(p).startsWith('+') ? String(p) : `+${digits}`;
};

const toLocal10 = (p) => (p ? String(p).replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '') : p);

function wrapErr(error, fallbackMsg = 'database error') {
  if (!error) return null;
  const msg = error.message || String(error);
  const cause = error.cause?.code || '';
  if (msg.includes('fetch failed') || cause === 'ENOTFOUND' || cause === 'ECONNREFUSED' || cause === 'ETIMEDOUT') {
    return new HttpError(503, `Supabase unreachable (${cause || msg}). Restore your Supabase project or check .env.`);
  }
  if (error.code === '23505') return new HttpError(409, 'already exists');
  return new HttpError(500, `${fallbackMsg}: ${msg}`);
}

function normUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    phone: toLocal10(row.phone),
    phone_e164: row.phone,
    name: row.name || '',
    role: row.role || 'passenger',
    lang: row.lang || 'hi',
    photo: row.photo_url || null,
    age: row.age ?? null,
    address: row.address ?? null,
    email: row.email ?? null,
    emergency_name: row.emergency_name ?? null,
    emergency_phone: toLocal10(row.emergency_phone) || null,
    kyc_status: row.kyc_status || 'none',
    kyc_doc_type: row.kyc_doc_type ?? null,
    kyc_doc_last4: row.kyc_doc_last4 ?? null,
    kyc_photo: row.kyc_photo_url ?? null,
    kyc_note: row.kyc_note ?? null,
    blocked: row.blocked ? 1 : 0,
    rating_sum: row.rating_sum || 0,
    rating_cnt: row.rating_cnt || 0,
    created_at: row.created_at,
  };
}

function normVehicle(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    type: row.type || 'bike',
    reg_no: row.reg_no,
    model: row.model || '',
    licence_no: row.licence_no ?? null,
    doc_photo: row.doc_photo_url ?? null,
    status: row.status || 'pending',
    note: row.note ?? null,
    created_at: row.created_at,
    owner: row.profiles?.name ?? row.owner ?? null,
    owner_phone: toLocal10(row.profiles?.phone ?? row.owner_phone) || null,
  };
}

function normTrip(row) {
  if (!row) return null;
  const route = Array.isArray(row.route_json)
    ? row.route_json
    : typeof row.route_json === 'string'
      ? JSON.parse(row.route_json)
      : [[row.src_lat, row.src_lng], [row.dst_lat, row.dst_lng]];
  return {
    id: row.id,
    rider_id: row.rider_id,
    vehicle_id: row.vehicle_id,
    src_name: row.src_name,
    src_lat: row.src_lat,
    src_lng: row.src_lng,
    dst_name: row.dst_name,
    dst_lat: row.dst_lat,
    dst_lng: row.dst_lng,
    route_json: JSON.stringify(route),
    route,
    depart_at: row.depart_at,
    seats: row.seats,
    seats_left: row.seats_left,
    parcel_kg: row.parcel_kg,
    parcel_left: row.parcel_left,
    ppk: row.ppk,
    status: row.status,
    last_lat: row.last_lat,
    last_lng: row.last_lng,
    last_ts: row.last_ts,
    arrived: row.arrived ? 1 : 0,
    created_at: row.created_at,
  };
}

function normOrder(row) {
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    trip_id: row.trip_id,
    user_id: row.user_id,
    pickup_name: row.pickup_name,
    pickup_lat: row.pickup_lat,
    pickup_lng: row.pickup_lng,
    drop_name: row.drop_name,
    drop_lat: row.drop_lat,
    drop_lng: row.drop_lng,
    distance_km: row.distance_km,
    seats: row.seats,
    weight_kg: row.weight_kg,
    parcel_type: row.parcel_type,
    notes: row.notes,
    parcel_photo: row.parcel_photo_url ?? null,
    receiver_name: row.receiver_name,
    receiver_phone: toLocal10(row.receiver_phone) || null,
    fare: row.fare,
    pfee: row.pfee,
    rfee: row.rfee,
    penalty: row.penalty || 0,
    pay_mode: row.pay_mode,
    pay_status: row.pay_status,
    status: row.status,
    pickup_otp: row.pickup_otp,
    delivery_otp: row.delivery_otp,
    arrived: row.arrived ? 1 : 0,
    settled: row.settled ? 1 : 0,
    created_at: row.created_at,
  };
}

const PAY_KIND_TO_SB = { charge: 'booking', due: 'fee', penalty: 'fee', refund: 'refund', payout: 'payout', booking: 'booking', fee: 'fee' };
const PAY_KIND_FROM_SB = { booking: 'charge', fee: 'due', refund: 'refund', payout: 'payout' };
const PAY_STATUS_TO_SB = { created: 'created', paid: 'captured', done: 'captured', captured: 'captured', due: 'authorized', pending: 'authorized', authorized: 'authorized', failed: 'failed', refunded: 'refunded' };
const PAY_STATUS_FROM_SB = { created: 'created', captured: 'paid', authorized: 'due', failed: 'failed', refunded: 'refunded' };

function normPayment(row) {
  if (!row) return null;
  return {
    ...row,
    kind: row.provider_ref === 'penalty' ? 'penalty' : (PAY_KIND_FROM_SB[row.kind] || row.kind),
    status: PAY_STATUS_FROM_SB[row.status] || row.status,
  };
}

export function createSupabaseStore(sb) {
  const { admin, uploadImage } = sb;
  const memNotifs = new Map();
  let hasNotifTable = true;
  const memOtps = new Map();

  async function must(promise, msg) {
    let res;
    try {
      res = await promise;
    } catch (e) {
      throw wrapErr(e, msg);
    }
    if (res.error) throw wrapErr(res.error, msg);
    return res.data;
  }

  return {
    backend: 'supabase',
    parseUserId: (id) => String(id || ''),
    close: async () => {},

    // ---------- Settings ----------
    async getSetting(key) {
      const rows = await must(admin.from('settings').select('value').eq('key', key).limit(1), 'settings');
      if (rows?.[0]) return Number(rows[0].value);
      return DEFAULT_SETTINGS[key];
    },
    async getAllSettings() {
      const rows = await must(admin.from('settings').select('key,value'), 'settings');
      const out = { ...DEFAULT_SETTINGS };
      for (const r of rows || []) out[r.key] = Number(r.value);
      return out;
    },
    async updateSettings(obj) {
      const entries = Object.entries(obj).map(([key, value]) => ({ key, value: String(value) }));
      if (entries.length) await must(admin.from('settings').upsert(entries, { onConflict: 'key' }), 'settings update');
    },

    // ---------- Users / Profiles ----------
    async getUserById(id) {
      if (!id) return null;
      const rows = await must(admin.from('profiles').select('*').eq('id', String(id)).limit(1), 'getUserById');
      return normUser(rows?.[0]);
    },
    async getUserByPhone(phone) {
      const p10 = toLocal10(phone);
      const pe164 = toE164(phone);
      const rows = await must(
        admin.from('profiles').select('*').or(`phone.eq.${pe164},phone.eq.${p10}`).limit(1),
        'getUserByPhone',
      );
      return normUser(rows?.[0]);
    },
    async getUserByEmail(email) {
      if (!email) return null;
      const rows = await must(admin.from('profiles').select('*').ilike('email', email.trim()).limit(1), 'getUserByEmail');
      return normUser(rows?.[0]);
    },
    async createUser({ id, phone, email, name, role = 'passenger', lang = 'hi' }) {
      const e164 = phone ? toE164(phone) : null;
      let userId = id;
      if (!userId) {
        const payload = {
          ...(e164 ? { phone: e164, phone_confirm: true } : {}),
          ...(email ? { email, email_confirm: true } : {}),
          user_metadata: { name: name || '', role },
        };
        const { data, error } = await admin.auth.admin.createUser(payload);
        if (error) {
          // If auth user already exists, look up in auth or profiles
          const existing = e164 ? await this.getUserByPhone(e164) : await this.getUserByEmail(email);
          if (existing) return existing;
          const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
          const match = list?.users?.find((u) => (e164 && u.phone === e164) || (email && u.email?.toLowerCase() === email.toLowerCase()));
          if (!match) throw wrapErr(error, 'createUser');
          userId = match.id;
        } else {
          userId = data.user.id;
        }
      }
      const row = {
        id: userId,
        phone: e164 || `email_${userId.slice(0, 8)}`,
        name: name || '',
        role,
        lang: lang === 'en' ? 'en' : 'hi',
        ...(email ? { email } : {}),
      };
      const saved = await must(admin.from('profiles').upsert(row, { onConflict: 'id' }).select('*').single(), 'upsert profile');
      return normUser(saved);
    },
    async updateUser(id, patch) {
      const dbPatch = { updated_at: new Date().toISOString() };
      if (patch.name !== undefined) dbPatch.name = patch.name;
      if (patch.lang !== undefined) dbPatch.lang = patch.lang;
      if (patch.age !== undefined) dbPatch.age = patch.age;
      if (patch.address !== undefined) dbPatch.address = patch.address;
      if (patch.email !== undefined) dbPatch.email = patch.email;
      if (patch.emergency_name !== undefined) dbPatch.emergency_name = patch.emergency_name;
      if (patch.emergency_phone !== undefined) dbPatch.emergency_phone = patch.emergency_phone ? toE164(patch.emergency_phone) : null;
      if (patch.photo !== undefined) dbPatch.photo_url = patch.photo ? await uploadImage(patch.photo, { bucket: 'public-media', folder: `avatars/${id}`, isPublic: true }) : null;
      if (patch.role !== undefined) dbPatch.role = patch.role;
      if (patch.kyc_status !== undefined) dbPatch.kyc_status = patch.kyc_status;
      if (patch.kyc_doc_type !== undefined) dbPatch.kyc_doc_type = patch.kyc_doc_type;
      if (patch.kyc_doc_last4 !== undefined) dbPatch.kyc_doc_last4 = patch.kyc_doc_last4;
      if (patch.kyc_photo !== undefined) dbPatch.kyc_photo_url = patch.kyc_photo ? await uploadImage(patch.kyc_photo, { bucket: 'documents', folder: `${id}/kyc`, isPublic: false }) : null;
      if (patch.kyc_note !== undefined) dbPatch.kyc_note = patch.kyc_note;
      if (patch.blocked !== undefined) dbPatch.blocked = Boolean(patch.blocked);
      const saved = await must(admin.from('profiles').update(dbPatch).eq('id', String(id)).select('*').single(), 'updateUser');
      return normUser(saved);
    },
    async incrementUserRating(userId, stars) {
      const u = await this.getUserById(userId);
      if (!u) return;
      await must(admin.from('profiles').update({ rating_sum: u.rating_sum + stars, rating_cnt: u.rating_cnt + 1 }).eq('id', String(userId)), 'incrementUserRating');
    },
    async listUsers({ role, kyc_status } = {}) {
      let q = admin.from('profiles').select('id,phone,name,role,kyc_status,blocked,rating_sum,rating_cnt,created_at').order('created_at', { ascending: false }).limit(200);
      if (role) q = q.eq('role', role);
      if (kyc_status) q = q.eq('kyc_status', kyc_status);
      const rows = await must(q, 'listUsers');
      return (rows || []).map(normUser);
    },
    async listAdminIds() {
      const rows = await must(admin.from('profiles').select('id').eq('role', 'admin'), 'listAdminIds');
      return (rows || []).map((r) => r.id);
    },
    async listBroadcastUserIds(role) {
      let q = admin.from('profiles').select('id').neq('role', 'admin');
      if (role) q = q.eq('role', role);
      const rows = await must(q, 'listBroadcastUserIds');
      return (rows || []).map((r) => r.id);
    },

    // ---------- Dev OTP fallback store ----------
    async upsertOtp(phone, codeHash, expires) {
      memOtps.set(phone, { phone, code_hash: codeHash, expires, attempts: 0 });
    },
    async getOtp(phone) {
      return memOtps.get(phone) || null;
    },
    async incrementOtpAttempts(phone) {
      const rec = memOtps.get(phone);
      if (rec) rec.attempts += 1;
    },
    async deleteOtp(phone) {
      memOtps.delete(phone);
    },

    // ---------- Vehicles ----------
    async getVehicleById(id) {
      const rows = await must(admin.from('vehicles').select('*').eq('id', Number(id)).limit(1), 'getVehicleById');
      return normVehicle(rows?.[0]);
    },
    async getVehicleByRegNo(regNo) {
      const rows = await must(admin.from('vehicles').select('*').eq('reg_no', regNo).limit(1), 'getVehicleByRegNo');
      return normVehicle(rows?.[0]);
    },
    async createVehicle({ user_id, type, reg_no, model, licence_no, doc_photo }) {
      const docUrl = doc_photo ? await uploadImage(doc_photo, { bucket: 'documents', folder: `${user_id}/vehicles`, isPublic: false }) : null;
      const saved = await must(
        admin.from('vehicles').insert({
          user_id: String(user_id),
          type: type || 'bike',
          reg_no,
          model: model || 'Bike',
          licence_no: licence_no || null,
          doc_photo_url: docUrl,
        }).select('*').single(),
        'createVehicle',
      );
      return normVehicle(saved);
    },
    async listVehiclesByUser(userId) {
      const rows = await must(admin.from('vehicles').select('*').eq('user_id', String(userId)).order('id', { ascending: false }), 'listVehiclesByUser');
      return (rows || []).map(normVehicle);
    },
    async listAllVehicles({ status } = {}) {
      let q = admin.from('vehicles').select('*, profiles(name, phone)').order('id', { ascending: false }).limit(200);
      if (status) q = q.eq('status', status);
      const rows = await must(q, 'listAllVehicles');
      return (rows || []).map(normVehicle);
    },
    async updateVehicleStatus(id, { status, note }) {
      const safeStatus = status === 'blocked' ? 'rejected' : status;
      await must(admin.from('vehicles').update({ status: safeStatus, note: note ?? null }).eq('id', Number(id)), 'updateVehicleStatus');
    },

    // ---------- Trips ----------
    async getTripById(id) {
      const rows = await must(admin.from('trips').select('*').eq('id', Number(id)).limit(1), 'getTripById');
      return normTrip(rows?.[0]);
    },
    async createTrip({ rider_id, vehicle_id, src, dst, route, depart_at, seats, parcel_kg, ppk }) {
      const saved = await must(
        admin.from('trips').insert({
          rider_id: String(rider_id),
          vehicle_id: Number(vehicle_id),
          src_name: src.name,
          src_lat: src.lat,
          src_lng: src.lng,
          dst_name: dst.name,
          dst_lat: dst.lat,
          dst_lng: dst.lng,
          route_json: route,
          depart_at,
          seats,
          seats_left: seats,
          parcel_kg,
          parcel_left: parcel_kg,
          ppk,
        }).select('*').single(),
        'createTrip',
      );
      return normTrip(saved);
    },
    async listTripsByRider(riderId) {
      const rows = await must(admin.from('trips').select('*').eq('rider_id', String(riderId)).order('depart_at', { ascending: false }).limit(50), 'listTripsByRider');
      return (rows || []).map(normTrip);
    },
    async searchTrips({ kind, excludeRiderId, fromIso, toIso, minCapacity }) {
      let q = admin
        .from('trips')
        .select('*, profiles!trips_rider_id_fkey(blocked)')
        .in('status', ['scheduled', 'started'])
        .neq('rider_id', String(excludeRiderId))
        .gte('depart_at', fromIso)
        .lte('depart_at', toIso)
        .order('depart_at', { ascending: true })
        .limit(300);
      if (kind === 'ride') q = q.gte('seats_left', minCapacity);
      else q = q.gte('parcel_left', minCapacity);
      const rows = await must(q, 'searchTrips');
      return (rows || []).filter((r) => !r.profiles?.blocked).map(normTrip);
    },
    async updateTrip(id, patch) {
      const dbPatch = {};
      for (const k of ['status', 'last_lat', 'last_lng', 'last_ts', 'seats_left', 'parcel_left']) {
        if (patch[k] !== undefined) dbPatch[k] = patch[k];
      }
      if (patch.arrived !== undefined) dbPatch.arrived = Boolean(patch.arrived);
      await must(admin.from('trips').update(dbPatch).eq('id', Number(id)), 'updateTrip');
    },
    async adjustTripCapacity(id, { seatsDelta = 0, parcelDelta = 0 }) {
      const t = await this.getTripById(id);
      if (!t) return;
      const dbPatch = {};
      if (seatsDelta) dbPatch.seats_left = Math.max(0, t.seats_left + seatsDelta);
      if (parcelDelta) dbPatch.parcel_left = Math.max(0, Number((t.parcel_left + parcelDelta).toFixed(2)));
      if (Object.keys(dbPatch).length) await must(admin.from('trips').update(dbPatch).eq('id', Number(id)), 'adjustTripCapacity');
    },
    async listAllTrips() {
      const rows = await must(admin.from('trips').select('id,status,src_name,dst_name,depart_at,seats,seats_left,profiles!trips_rider_id_fkey(name)').order('id', { ascending: false }).limit(200), 'listAllTrips');
      return (rows || []).map((r) => ({ ...r, rider: r.profiles?.name || '' }));
    },
    async listLiveTrips() {
      const rows = await must(admin.from('trips').select('id,src_name,dst_name,status,last_lat,last_lng,last_ts,profiles!trips_rider_id_fkey(name)').in('status', ['started', 'ongoing']), 'listLiveTrips');
      return (rows || []).map((r) => ({ id: r.id, src_name: r.src_name, dst_name: r.dst_name, status: r.status, lat: r.last_lat, lng: r.last_lng, last_ts: r.last_ts, rider: r.profiles?.name || '' }));
    },

    // ---------- Orders ----------
    async getOrderById(id) {
      const rows = await must(admin.from('orders').select('*').eq('id', Number(id)).limit(1), 'getOrderById');
      return normOrder(rows?.[0]);
    },
    async createOrder(o) {
      const photoUrl = o.parcel_photo ? await uploadImage(o.parcel_photo, { bucket: 'public-media', folder: `parcels/${o.user_id}`, isPublic: true }) : null;
      const saved = await must(
        admin.from('orders').insert({
          kind: o.kind,
          trip_id: Number(o.trip_id),
          user_id: String(o.user_id),
          pickup_name: o.pickup_name,
          pickup_lat: o.pickup_lat,
          pickup_lng: o.pickup_lng,
          drop_name: o.drop_name,
          drop_lat: o.drop_lat,
          drop_lng: o.drop_lng,
          distance_km: o.distance_km,
          seats: o.seats ?? 1,
          weight_kg: o.weight_kg ?? 0,
          parcel_type: o.parcel_type ?? null,
          notes: o.notes ?? null,
          parcel_photo_url: photoUrl,
          receiver_name: o.receiver_name ?? null,
          receiver_phone: o.receiver_phone ? toE164(o.receiver_phone) : null,
          fare: o.fare,
          pfee: o.pfee,
          rfee: o.rfee,
          pay_mode: o.pay_mode || 'cash',
        }).select('*').single(),
        'createOrder',
      );
      return normOrder(saved);
    },
    async listOrdersByUser(userId) {
      const rows = await must(admin.from('orders').select('*').eq('user_id', String(userId)).order('id', { ascending: false }).limit(100), 'listOrdersByUser');
      return (rows || []).map(normOrder);
    },
    async listOrdersByTrip(tripId) {
      const rows = await must(admin.from('orders').select('*').eq('trip_id', Number(tripId)).order('id', { ascending: false }), 'listOrdersByTrip');
      return (rows || []).map(normOrder);
    },
    async listAcceptedOrOngoingOrdersByTrip(tripId) {
      const rows = await must(admin.from('orders').select('*').eq('trip_id', Number(tripId)).in('status', ['accepted', 'ongoing']), 'listAcceptedOrOngoingOrdersByTrip');
      return (rows || []).map(normOrder);
    },
    async hasActiveOrderOnTrip(tripId, userId, kind) {
      const rows = await must(
        admin.from('orders').select('id').eq('trip_id', Number(tripId)).eq('user_id', String(userId)).eq('kind', kind).in('status', ['requested', 'accepted', 'ongoing']).limit(1),
        'hasActiveOrderOnTrip',
      );
      return Boolean(rows?.length);
    },
    async hasUserAccessToTrip(tripId, userId) {
      const rows = await must(
        admin.from('orders').select('id').eq('trip_id', Number(tripId)).eq('user_id', String(userId)).in('status', ['accepted', 'ongoing']).limit(1),
        'hasUserAccessToTrip',
      );
      return Boolean(rows?.length);
    },
    async updateOrder(id, patch) {
      const dbPatch = {};
      for (const k of ['status', 'pickup_otp', 'delivery_otp', 'penalty']) {
        if (patch[k] !== undefined) dbPatch[k] = patch[k];
      }
      if (patch.pay_status !== undefined) dbPatch.pay_status = patch.pay_status === 'partial_refund' ? 'refunded' : patch.pay_status;
      if (patch.arrived !== undefined) dbPatch.arrived = Boolean(patch.arrived);
      if (patch.settled !== undefined) dbPatch.settled = Boolean(patch.settled);
      await must(admin.from('orders').update(dbPatch).eq('id', Number(id)), 'updateOrder');
    },
    async acceptOrderTx(order, tripId, pickupOtp, deliveryOtp) {
      const cur = await this.getTripById(tripId);
      if (!cur) throw new HttpError(404, 'trip not found');
      if (order.kind === 'ride') {
        if (cur.seats_left < order.seats) throw new HttpError(409, 'not enough capacity left');
        await this.updateTrip(tripId, { seats_left: cur.seats_left - order.seats });
      } else {
        if (cur.parcel_left < order.weight_kg) throw new HttpError(409, 'not enough capacity left');
        await this.updateTrip(tripId, { parcel_left: Number((cur.parcel_left - order.weight_kg).toFixed(2)) });
      }
      try {
        await this.updateOrder(order.id, { status: 'accepted', pickup_otp: pickupOtp, delivery_otp: deliveryOtp });
      } catch (e) {
        // rollback capacity
        if (order.kind === 'ride') await this.adjustTripCapacity(tripId, { seatsDelta: order.seats });
        else await this.adjustTripCapacity(tripId, { parcelDelta: order.weight_kg });
        throw e;
      }
    },
    async cancelOrderTx(order) {
      await this.updateOrder(order.id, { status: 'cancelled' });
      if (order.status === 'accepted') {
        if (order.kind === 'ride') await this.adjustTripCapacity(order.trip_id, { seatsDelta: order.seats });
        else await this.adjustTripCapacity(order.trip_id, { parcelDelta: order.weight_kg });
      }
    },
    async listRiderCompletedOrders(riderId) {
      const rows = await must(
        admin.from('orders').select('id,kind,fare,rfee,pay_mode,pay_status,pickup_name,drop_name,created_at,trips!inner(rider_id)').eq('trips.rider_id', String(riderId)).eq('status', 'completed').order('id', { ascending: false }).limit(100),
        'listRiderCompletedOrders',
      );
      return (rows || []).map(normOrder);
    },
    async listAllOrders() {
      const rows = await must(
        admin.from('orders').select('id,kind,status,pay_mode,pay_status,fare,pfee,rfee,pickup_name,drop_name,created_at,profiles!orders_user_id_fkey(name)').order('id', { ascending: false }).limit(200),
        'listAllOrders',
      );
      return (rows || []).map((r) => ({ ...r, customer: r.profiles?.name || '' }));
    },

    // ---------- Payments ----------
    async createPayment({ order_id, user_id, kind, amount, status, provider, provider_ref, provider_pay }) {
      const sbKind = PAY_KIND_TO_SB[kind] || 'booking';
      const sbStatus = PAY_STATUS_TO_SB[status] || 'created';
      const ref = kind === 'penalty' && !provider_ref ? 'penalty' : (provider_ref ?? null);
      const saved = await must(
        admin.from('payments').insert({
          order_id: order_id ? Number(order_id) : null,
          user_id: user_id ? String(user_id) : null,
          kind: sbKind,
          amount,
          status: sbStatus,
          provider: provider || 'mock',
          provider_ref: ref,
          provider_pay: provider_pay ?? null,
        }).select('*').single(),
        'createPayment',
      );
      return normPayment(saved);
    },
    async getLatestPaidCharge(orderId) {
      const rows = await must(
        admin.from('payments').select('*').eq('order_id', Number(orderId)).eq('kind', 'booking').eq('status', 'captured').order('id', { ascending: false }).limit(1),
        'getLatestPaidCharge',
      );
      return normPayment(rows?.[0]);
    },
    async getPaymentByProviderRef(providerRef, kind) {
      const sbKind = PAY_KIND_TO_SB[kind] || kind;
      const rows = await must(
        admin.from('payments').select('*').eq('provider_ref', String(providerRef)).eq('kind', sbKind).limit(1),
        'getPaymentByProviderRef',
      );
      return normPayment(rows?.[0]);
    },
    async updatePayment(id, patch) {
      const dbPatch = {};
      if (patch.status !== undefined) dbPatch.status = PAY_STATUS_TO_SB[patch.status] || patch.status;
      if (patch.provider_pay !== undefined) dbPatch.provider_pay = patch.provider_pay;
      await must(admin.from('payments').update(dbPatch).eq('id', Number(id)), 'updatePayment');
    },
    async listAllPayments() {
      const rows = await must(admin.from('payments').select('*').order('id', { ascending: false }).limit(200), 'listAllPayments');
      return (rows || []).map(normPayment);
    },

    // ---------- Messages ----------
    async listMessages(orderId) {
      return must(admin.from('messages').select('id,from_id,body,ts').eq('order_id', Number(orderId)).order('id', { ascending: true }), 'listMessages');
    },
    async createMessage({ order_id, from_id, body }) {
      await must(admin.from('messages').insert({ order_id: Number(order_id), from_id: String(from_id), body }), 'createMessage');
    },

    // ---------- Reviews ----------
    async hasReview(orderId, fromId) {
      const rows = await must(admin.from('reviews').select('id').eq('order_id', Number(orderId)).eq('from_id', String(fromId)).limit(1), 'hasReview');
      return Boolean(rows?.length);
    },
    async createReview({ order_id, from_id, to_id, stars, comment }) {
      await must(admin.from('reviews').insert({ order_id: Number(order_id), from_id: String(from_id), to_id: String(to_id), stars, comment: comment ?? null }), 'createReview');
    },

    // ---------- Notifications ----------
    async createNotification({ user_id, title, body }) {
      const uid = String(user_id);
      if (hasNotifTable) {
        const { error } = await admin.from('notifications').insert({ user_id: uid, title, body });
        if (!error) return;
        if (error.code === '42P01' || error.code === 'PGRST205' || String(error.message).includes('notifications')) {
          hasNotifTable = false;
        } else {
          throw wrapErr(error, 'createNotification');
        }
      }
      const list = memNotifs.get(uid) || [];
      list.unshift({ id: Date.now() + Math.random(), user_id: uid, title, body, read: 0, ts: new Date().toISOString() });
      if (list.length > 50) list.length = 50;
      memNotifs.set(uid, list);
    },
    async listNotifications(userId) {
      const uid = String(userId);
      if (hasNotifTable) {
        const { data, error } = await admin.from('notifications').select('id,title,body,read,ts').eq('user_id', uid).order('id', { ascending: false }).limit(50);
        if (!error) return (data || []).map((r) => ({ ...r, read: r.read ? 1 : 0 }));
        if (error.code === '42P01' || error.code === 'PGRST205' || String(error.message).includes('notifications')) {
          hasNotifTable = false;
        } else {
          throw wrapErr(error, 'listNotifications');
        }
      }
      return memNotifs.get(uid) || [];
    },
    async markNotificationsRead(userId) {
      const uid = String(userId);
      if (hasNotifTable) {
        const { error } = await admin.from('notifications').update({ read: true }).eq('user_id', uid);
        if (!error) return;
        if (error.code === '42P01' || error.code === 'PGRST205' || String(error.message).includes('notifications')) {
          hasNotifTable = false;
        } else {
          throw wrapErr(error, 'markNotificationsRead');
        }
      }
      for (const n of memNotifs.get(uid) || []) n.read = 1;
    },

    // ---------- Incidents (SOS) ----------
    async createIncident({ user_id, trip_id, note, lat, lng }) {
      const saved = await must(
        admin.from('incidents').insert({ user_id: String(user_id), trip_id: trip_id ? Number(trip_id) : null, note: note ?? null, lat: lat ?? null, lng: lng ?? null }).select('id').single(),
        'createIncident',
      );
      return saved.id;
    },
    async listIncidents() {
      const rows = await must(admin.from('incidents').select('*, profiles(name,phone)').order('id', { ascending: false }).limit(100), 'listIncidents');
      return (rows || []).map((r) => ({ ...r, name: r.profiles?.name || '', phone: toLocal10(r.profiles?.phone) || '' }));
    },
    async resolveIncident(id) {
      await must(admin.from('incidents').update({ status: 'resolved' }).eq('id', Number(id)), 'resolveIncident');
    },

    // ---------- Disputes ----------
    async createDispute({ user_id, order_id, note }) {
      const saved = await must(admin.from('disputes').insert({ user_id: String(user_id), order_id: Number(order_id), note }).select('id').single(), 'createDispute');
      return saved.id;
    },
    async getDisputeById(id) {
      const rows = await must(admin.from('disputes').select('*').eq('id', Number(id)).limit(1), 'getDisputeById');
      return rows?.[0] || null;
    },
    async listDisputes() {
      const rows = await must(admin.from('disputes').select('*, profiles(name)').order('id', { ascending: false }).limit(100), 'listDisputes');
      return (rows || []).map((r) => ({ ...r, name: r.profiles?.name || '' }));
    },
    async resolveDispute(id, resolution) {
      await must(admin.from('disputes').update({ status: 'resolved', resolution }).eq('id', Number(id)), 'resolveDispute');
    },

    // ---------- Audit ----------
    async createAudit({ actor_id, action, entity, entity_id, detail }) {
      await must(
        admin.from('audit_log').insert({
          actor_id: actor_id ? String(actor_id) : null,
          action,
          entity,
          entity_id: entity_id != null ? String(entity_id) : null,
          detail: detail ?? null,
        }),
        'createAudit',
      );
    },
    async listAudit() {
      return must(admin.from('audit_log').select('*').order('id', { ascending: false }).limit(200), 'listAudit');
    },

    // ---------- Admin Stats ----------
    async getAdminStats() {
      const [profiles, vehicles, trips, orders, incidents, disputes, live] = await Promise.all([
        must(admin.from('profiles').select('role,kyc_status'), 'stats profiles'),
        must(admin.from('vehicles').select('status'), 'stats vehicles'),
        must(admin.from('trips').select('status'), 'stats trips'),
        must(admin.from('orders').select('kind,status,fare,pfee,rfee'), 'stats orders'),
        must(admin.from('incidents').select('status').eq('status', 'open'), 'stats incidents'),
        must(admin.from('disputes').select('status').eq('status', 'open'), 'stats disputes'),
        this.listLiveTrips(),
      ]);
      const nonAdmin = (profiles || []).filter((p) => p.role !== 'admin');
      const completed = (orders || []).filter((o) => o.status === 'completed');
      return {
        users: nonAdmin.length,
        riders: nonAdmin.filter((p) => p.role === 'rider').length,
        passengers: nonAdmin.filter((p) => p.role === 'passenger').length,
        pending_kyc: (profiles || []).filter((p) => p.kyc_status === 'pending').length,
        pending_vehicles: (vehicles || []).filter((v) => v.status === 'pending').length,
        trips: (trips || []).length,
        active_trips: (trips || []).filter((t) => ['started', 'ongoing'].includes(t.status)).length,
        rides: (orders || []).filter((o) => o.kind === 'ride').length,
        parcels: (orders || []).filter((o) => o.kind === 'parcel').length,
        completed_orders: completed.length,
        gmv: completed.reduce((s, o) => s + (o.fare || 0), 0),
        revenue: completed.reduce((s, o) => s + (o.pfee || 0) + (o.rfee || 0), 0),
        open_incidents: (incidents || []).length,
        open_disputes: (disputes || []).length,
        live,
      };
    },
  };
}
