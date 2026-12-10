import { openDb } from './db.js';
import { HttpError } from './lib.js';

export function createSqliteStore(dbPath = ':memory:') {
  const db = openDb(dbPath);
  const q1 = (s, ...a) => db.prepare(s).get(...a);
  const qa = (s, ...a) => db.prepare(s).all(...a);
  const run = (s, ...a) => db.prepare(s).run(...a);
  const tx = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };

  return {
    backend: 'sqlite',
    db,
    parseUserId: (id) => Number(id),
    close: async () => { db.close(); },

    // ---------- Settings ----------
    async getSetting(key) { return Number(q1('SELECT value FROM settings WHERE key=?', key)?.value); },
    async getAllSettings() { return Object.fromEntries(qa('SELECT key,value FROM settings').map((r) => [r.key, Number(r.value)])); },
    async updateSettings(obj) {
      for (const [k, v] of Object.entries(obj)) run('UPDATE settings SET value=? WHERE key=?', String(v), k);
    },

    // ---------- Users ----------
    async getUserById(id) { return q1('SELECT * FROM users WHERE id=?', Number(id)) || null; },
    async getUserByPhone(phone) { return q1('SELECT * FROM users WHERE phone=?', phone) || null; },
    async getUserByEmail(email) { return q1('SELECT * FROM users WHERE LOWER(email)=LOWER(?)', email) || null; },
    async createUser({ phone, email, name, role = 'passenger', lang = 'hi' }) {
      const r = run('INSERT INTO users(phone,email,name,role,lang) VALUES(?,?,?,?,?)', phone || `em_${Date.now()}`, email ?? null, name ?? null, role, lang === 'en' ? 'en' : 'hi');
      return this.getUserById(r.lastInsertRowid);
    },
    async updateUser(id, patch) {
      const u = await this.getUserById(id);
      if (!u) return null;
      const fields = ['name', 'lang', 'age', 'address', 'email', 'emergency_name', 'emergency_phone', 'photo', 'role', 'kyc_status', 'kyc_doc_type', 'kyc_doc_last4', 'kyc_photo', 'kyc_note', 'blocked'];
      const sets = [];
      const vals = [];
      for (const f of fields) {
        if (patch[f] !== undefined) { sets.push(`${f}=?`); vals.push(patch[f]); }
      }
      if (sets.length) run(`UPDATE users SET ${sets.join(',')} WHERE id=?`, ...vals, Number(id));
      return this.getUserById(id);
    },
    async incrementUserRating(userId, stars) {
      run('UPDATE users SET rating_sum=rating_sum+?, rating_cnt=rating_cnt+1 WHERE id=?', stars, Number(userId));
    },
    async listUsers({ role, kyc_status } = {}) {
      return qa('SELECT id,phone,name,role,kyc_status,blocked,rating_sum,rating_cnt,created_at FROM users WHERE (?1 IS NULL OR role=?1) AND (?2 IS NULL OR kyc_status=?2) ORDER BY id DESC LIMIT 200', role || null, kyc_status || null);
    },
    async listAdminIds() { return qa("SELECT id FROM users WHERE role='admin'").map((r) => r.id); },
    async listBroadcastUserIds(role) { return qa("SELECT id FROM users WHERE role!='admin' AND (?1 IS NULL OR role=?1)", role || null).map((r) => r.id); },

    // ---------- OTPs ----------
    async upsertOtp(phone, codeHash, expires) {
      run('INSERT INTO otps(phone,code_hash,expires,attempts) VALUES(?,?,?,0) ON CONFLICT(phone) DO UPDATE SET code_hash=?,expires=?,attempts=0', phone, codeHash, expires, codeHash, expires);
    },
    async getOtp(phone) { return q1('SELECT * FROM otps WHERE phone=?', phone) || null; },
    async incrementOtpAttempts(phone) { run('UPDATE otps SET attempts=attempts+1 WHERE phone=?', phone); },
    async deleteOtp(phone) { run('DELETE FROM otps WHERE phone=?', phone); },

    // ---------- Vehicles ----------
    async getVehicleById(id) { return q1('SELECT * FROM vehicles WHERE id=?', Number(id)) || null; },
    async getVehicleByRegNo(regNo) { return q1('SELECT * FROM vehicles WHERE reg_no=?', regNo) || null; },
    async createVehicle({ user_id, type, reg_no, model, licence_no, doc_photo }) {
      const r = run('INSERT INTO vehicles(user_id,type,reg_no,model,licence_no,doc_photo) VALUES(?,?,?,?,?,?)', Number(user_id), type || 'bike', reg_no, model ?? null, licence_no ?? null, doc_photo ?? null);
      return q1('SELECT id,type,reg_no,model,status FROM vehicles WHERE id=?', r.lastInsertRowid);
    },
    async listVehiclesByUser(userId) { return qa('SELECT id,type,reg_no,model,status,note FROM vehicles WHERE user_id=?', Number(userId)); },
    async listAllVehicles({ status } = {}) {
      return qa('SELECT v.*, u.name owner, u.phone owner_phone FROM vehicles v JOIN users u ON u.id=v.user_id WHERE (?1 IS NULL OR v.status=?1) ORDER BY v.id DESC LIMIT 200', status || null);
    },
    async updateVehicleStatus(id, { status, note }) {
      run('UPDATE vehicles SET status=?, note=? WHERE id=?', status, note ?? null, Number(id));
    },

    // ---------- Trips ----------
    async getTripById(id) {
      const t = q1('SELECT * FROM trips WHERE id=?', Number(id));
      return t ? { ...t, route: JSON.parse(t.route_json) } : null;
    },
    async createTrip({ rider_id, vehicle_id, src, dst, route, depart_at, seats, parcel_kg, ppk }) {
      const r = run(
        'INSERT INTO trips(rider_id,vehicle_id,src_name,src_lat,src_lng,dst_name,dst_lat,dst_lng,route_json,depart_at,seats,seats_left,parcel_kg,parcel_left,ppk) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        Number(rider_id), Number(vehicle_id), src.name, src.lat, src.lng, dst.name, dst.lat, dst.lng, JSON.stringify(route), depart_at, seats, seats, parcel_kg, parcel_kg, ppk,
      );
      return this.getTripById(r.lastInsertRowid);
    },
    async listTripsByRider(riderId) {
      return qa('SELECT * FROM trips WHERE rider_id=? ORDER BY depart_at DESC LIMIT 50', Number(riderId)).map((t) => ({ ...t, route: JSON.parse(t.route_json) }));
    },
    async searchTrips({ kind, excludeRiderId, fromIso, toIso, minCapacity }) {
      const rows = qa(
        `SELECT t.* FROM trips t JOIN users u ON u.id=t.rider_id WHERE t.status IN ('scheduled','started') AND u.blocked=0 AND t.rider_id!=? AND t.depart_at BETWEEN ? AND ? AND ${kind === 'ride' ? 't.seats_left>=?' : 't.parcel_left>=?'} ORDER BY t.depart_at LIMIT 300`,
        Number(excludeRiderId), fromIso, toIso, minCapacity,
      );
      return rows.map((t) => ({ ...t, route: JSON.parse(t.route_json) }));
    },
    async updateTrip(id, patch) {
      const sets = [];
      const vals = [];
      for (const k of ['status', 'last_lat', 'last_lng', 'last_ts', 'arrived', 'seats_left', 'parcel_left']) {
        if (patch[k] !== undefined) { sets.push(`${k}=?`); vals.push(patch[k]); }
      }
      if (sets.length) run(`UPDATE trips SET ${sets.join(',')} WHERE id=?`, ...vals, Number(id));
    },
    async adjustTripCapacity(id, { seatsDelta = 0, parcelDelta = 0 }) {
      if (seatsDelta) run('UPDATE trips SET seats_left=seats_left+? WHERE id=?', seatsDelta, Number(id));
      if (parcelDelta) run('UPDATE trips SET parcel_left=parcel_left+? WHERE id=?', parcelDelta, Number(id));
    },
    async listAllTrips() {
      return qa('SELECT t.id,t.status,t.src_name,t.dst_name,t.depart_at,t.seats,t.seats_left,u.name rider FROM trips t JOIN users u ON u.id=t.rider_id ORDER BY t.id DESC LIMIT 200');
    },
    async listLiveTrips() {
      return qa("SELECT t.id,t.src_name,t.dst_name,t.status,t.last_lat lat,t.last_lng lng,t.last_ts,u.name rider FROM trips t JOIN users u ON u.id=t.rider_id WHERE t.status IN ('started','ongoing')");
    },

    // ---------- Orders ----------
    async getOrderById(id) { return q1('SELECT * FROM orders WHERE id=?', Number(id)) || null; },
    async createOrder(o) {
      const r = run(
        `INSERT INTO orders(kind,trip_id,user_id,pickup_name,pickup_lat,pickup_lng,drop_name,drop_lat,drop_lng,distance_km,seats,weight_kg,parcel_type,notes,parcel_photo,receiver_name,receiver_phone,fare,pfee,rfee,pay_mode)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        o.kind, Number(o.trip_id), Number(o.user_id), o.pickup_name, o.pickup_lat, o.pickup_lng, o.drop_name, o.drop_lat, o.drop_lng, o.distance_km,
        o.seats, o.weight_kg, o.parcel_type, o.notes, o.parcel_photo, o.receiver_name, o.receiver_phone, o.fare, o.pfee, o.rfee, o.pay_mode,
      );
      return this.getOrderById(r.lastInsertRowid);
    },
    async listOrdersByUser(userId) { return qa('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC LIMIT 100', Number(userId)); },
    async listOrdersByTrip(tripId) { return qa('SELECT * FROM orders WHERE trip_id=? ORDER BY id DESC', Number(tripId)); },
    async listAcceptedOrOngoingOrdersByTrip(tripId) { return qa("SELECT * FROM orders WHERE trip_id=? AND status IN ('accepted','ongoing')", Number(tripId)); },
    async hasActiveOrderOnTrip(tripId, userId, kind) {
      return Boolean(q1("SELECT 1 FROM orders WHERE trip_id=? AND user_id=? AND kind=? AND status IN ('requested','accepted','ongoing')", Number(tripId), Number(userId), kind));
    },
    async hasUserAccessToTrip(tripId, userId) {
      return Boolean(q1("SELECT 1 FROM orders WHERE trip_id=? AND user_id=? AND status IN ('accepted','ongoing')", Number(tripId), Number(userId)));
    },
    async updateOrder(id, patch) {
      const sets = [];
      const vals = [];
      for (const k of ['status', 'pickup_otp', 'delivery_otp', 'arrived', 'settled', 'pay_status', 'penalty']) {
        if (patch[k] !== undefined) { sets.push(`${k}=?`); vals.push(patch[k]); }
      }
      if (sets.length) run(`UPDATE orders SET ${sets.join(',')} WHERE id=?`, ...vals, Number(id));
    },
    async acceptOrderTx(order, tripId, pickupOtp, deliveryOtp) {
      tx(() => {
        const cur = q1('SELECT * FROM trips WHERE id=?', Number(tripId));
        if (order.kind === 'ride') {
          if (cur.seats_left < order.seats) throw new HttpError(409, 'not enough capacity left');
          run('UPDATE trips SET seats_left=seats_left-? WHERE id=?', order.seats, Number(tripId));
        } else {
          if (cur.parcel_left < order.weight_kg) throw new HttpError(409, 'not enough capacity left');
          run('UPDATE trips SET parcel_left=parcel_left-? WHERE id=?', order.weight_kg, Number(tripId));
        }
        run("UPDATE orders SET status='accepted', pickup_otp=?, delivery_otp=? WHERE id=?", pickupOtp, deliveryOtp, order.id);
      });
    },
    async cancelOrderTx(order) {
      tx(() => {
        run("UPDATE orders SET status='cancelled' WHERE id=?", order.id);
        if (order.status === 'accepted') {
          if (order.kind === 'ride') run('UPDATE trips SET seats_left=seats_left+? WHERE id=?', order.seats, order.trip_id);
          else run('UPDATE trips SET parcel_left=parcel_left+? WHERE id=?', order.weight_kg, order.trip_id);
        }
      });
    },
    async listRiderCompletedOrders(riderId) {
      return qa("SELECT o.id,o.kind,o.fare,o.rfee,o.pay_mode,o.pay_status,o.pickup_name,o.drop_name,o.created_at FROM orders o JOIN trips t ON t.id=o.trip_id WHERE t.rider_id=? AND o.status='completed' ORDER BY o.id DESC LIMIT 100", Number(riderId));
    },
    async listAllOrders() {
      return qa('SELECT o.id,o.kind,o.status,o.pay_mode,o.pay_status,o.fare,o.pfee,o.rfee,o.pickup_name,o.drop_name,o.created_at,u.name customer FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC LIMIT 200');
    },

    // ---------- Payments ----------
    async createPayment({ order_id, user_id, kind, amount, status, provider, provider_ref, provider_pay }) {
      const r = run(
        'INSERT INTO payments(order_id,user_id,kind,amount,status,provider,provider_ref,provider_pay) VALUES(?,?,?,?,?,?,?,?)',
        order_id ?? null, user_id ?? null, kind, amount, status, provider, provider_ref ?? null, provider_pay ?? null,
      );
      return q1('SELECT * FROM payments WHERE id=?', r.lastInsertRowid);
    },
    async getLatestPaidCharge(orderId) {
      return q1("SELECT * FROM payments WHERE order_id=? AND kind='charge' AND status='paid' ORDER BY id DESC", Number(orderId)) || null;
    },
    async getPaymentByProviderRef(providerRef, kind) {
      return q1('SELECT * FROM payments WHERE provider_ref=? AND kind=?', String(providerRef), kind) || null;
    },
    async updatePayment(id, patch) {
      const sets = [];
      const vals = [];
      for (const k of ['status', 'provider_pay']) {
        if (patch[k] !== undefined) { sets.push(`${k}=?`); vals.push(patch[k]); }
      }
      if (sets.length) run(`UPDATE payments SET ${sets.join(',')} WHERE id=?`, ...vals, Number(id));
    },
    async listAllPayments() { return qa('SELECT * FROM payments ORDER BY id DESC LIMIT 200'); },

    // ---------- Messages ----------
    async listMessages(orderId) { return qa('SELECT id,from_id,body,ts FROM messages WHERE order_id=? ORDER BY id', Number(orderId)); },
    async createMessage({ order_id, from_id, body }) { run('INSERT INTO messages(order_id,from_id,body) VALUES(?,?,?)', Number(order_id), Number(from_id), body); },

    // ---------- Reviews ----------
    async hasReview(orderId, fromId) { return Boolean(q1('SELECT 1 FROM reviews WHERE order_id=? AND from_id=?', Number(orderId), Number(fromId))); },
    async createReview({ order_id, from_id, to_id, stars, comment }) {
      run('INSERT INTO reviews(order_id,from_id,to_id,stars,comment) VALUES(?,?,?,?,?)', Number(order_id), Number(from_id), Number(to_id), stars, comment ?? null);
    },

    // ---------- Notifications ----------
    async createNotification({ user_id, title, body }) { run('INSERT INTO notifications(user_id,title,body) VALUES(?,?,?)', Number(user_id), title, body); },
    async listNotifications(userId) { return qa('SELECT id,title,body,read,ts FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50', Number(userId)); },
    async markNotificationsRead(userId) { run('UPDATE notifications SET read=1 WHERE user_id=?', Number(userId)); },

    // ---------- Incidents ----------
    async createIncident({ user_id, trip_id, note, lat, lng }) {
      const r = run('INSERT INTO incidents(user_id,trip_id,note,lat,lng) VALUES(?,?,?,?,?)', Number(user_id), trip_id ?? null, note ?? null, lat ?? null, lng ?? null);
      return r.lastInsertRowid;
    },
    async listIncidents() { return qa('SELECT i.*, u.name, u.phone FROM incidents i JOIN users u ON u.id=i.user_id ORDER BY i.id DESC LIMIT 100'); },
    async resolveIncident(id) { run("UPDATE incidents SET status='resolved' WHERE id=?", Number(id)); },

    // ---------- Disputes ----------
    async createDispute({ user_id, order_id, note }) {
      const r = run('INSERT INTO disputes(user_id,order_id,note) VALUES(?,?,?)', Number(user_id), Number(order_id), note);
      return r.lastInsertRowid;
    },
    async getDisputeById(id) { return q1('SELECT * FROM disputes WHERE id=?', Number(id)) || null; },
    async listDisputes() { return qa('SELECT d.*, u.name FROM disputes d JOIN users u ON u.id=d.user_id ORDER BY d.id DESC LIMIT 100'); },
    async resolveDispute(id, resolution) { run("UPDATE disputes SET status='resolved', resolution=? WHERE id=?", resolution, Number(id)); },

    // ---------- Audit ----------
    async createAudit({ actor_id, action, entity, entity_id, detail }) {
      run('INSERT INTO audit(actor_id,action,entity,entity_id,detail) VALUES(?,?,?,?,?)', actor_id ?? null, action, entity, entity_id ?? null, detail ? JSON.stringify(detail) : null);
    },
    async listAudit() { return qa('SELECT * FROM audit ORDER BY id DESC LIMIT 200'); },

    // ---------- Admin Stats ----------
    async getAdminStats() {
      const c = (s) => q1(s).n;
      const rev = q1("SELECT COALESCE(SUM(pfee+rfee),0) n FROM orders WHERE status='completed'").n;
      return {
        users: c("SELECT COUNT(*) n FROM users WHERE role!='admin'"),
        riders: c("SELECT COUNT(*) n FROM users WHERE role='rider'"),
        passengers: c("SELECT COUNT(*) n FROM users WHERE role='passenger'"),
        pending_kyc: c("SELECT COUNT(*) n FROM users WHERE kyc_status='pending'"),
        pending_vehicles: c("SELECT COUNT(*) n FROM vehicles WHERE status='pending'"),
        trips: c('SELECT COUNT(*) n FROM trips'),
        active_trips: c("SELECT COUNT(*) n FROM trips WHERE status IN ('started','ongoing')"),
        rides: c("SELECT COUNT(*) n FROM orders WHERE kind='ride'"),
        parcels: c("SELECT COUNT(*) n FROM orders WHERE kind='parcel'"),
        completed_orders: c("SELECT COUNT(*) n FROM orders WHERE status='completed'"),
        gmv: q1("SELECT COALESCE(SUM(fare),0) n FROM orders WHERE status='completed'").n,
        revenue: rev,
        open_incidents: c("SELECT COUNT(*) n FROM incidents WHERE status='open'"),
        open_disputes: c("SELECT COUNT(*) n FROM disputes WHERE status='open'"),
        live: await this.listLiveTrips(),
      };
    },
  };
}
