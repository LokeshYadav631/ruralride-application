import crypto from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const b64 = (v) => Buffer.from(v).toString('base64url');
export const hmac = (data, secret) => crypto.createHmac('sha256', secret).update(data).digest('base64url');

export function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function signJwt(payload, secret, ttlSec = 30 * 86400) {
  const h = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const p = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  return `${h}.${p}.${hmac(`${h}.${p}`, secret)}`;
}

export function verifyJwt(token, secret) {
  try {
    const [h, p, s] = String(token).split('.');
    if (!h || !p || !s || !safeEq(s, hmac(`${h}.${p}`, secret))) return null;
    const data = JSON.parse(Buffer.from(p, 'base64url').toString());
    return data.exp > Date.now() / 1000 ? data : null;
  } catch { return null; }
}

export const randomOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
export const randomPin = () => String(crypto.randomInt(1000, 10000));

export function haversine([la1, ln1], [la2, ln2]) {
  const R = 6371, r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(la2 - la1) / 2) ** 2 + Math.cos(r(la1)) * Math.cos(r(la2)) * Math.sin(r(ln2 - ln1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function routeLength(route) {
  let d = 0;
  for (let i = 0; i < route.length - 1; i++) d += haversine(route[i], route[i + 1]);
  return d;
}

/** Project a point onto a polyline: distance from route (km) and distance along route (km). */
export function project(route, [lat, lng]) {
  const ky = 110.57, kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  let best = { dist: Infinity, along: 0 }, cum = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const ax = route[i][1] * kx, ay = route[i][0] * ky, bx = route[i + 1][1] * kx, by = route[i + 1][0] * ky;
    const px = lng * kx, py = lat * ky, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy)), seg = Math.sqrt(l2);
    if (d < best.dist) best = { dist: d, along: cum + t * seg };
    cum += seg;
  }
  return best;
}

export const paise = (rupees) => Math.round(Number(rupees) * 100);
export const pct = (amount, p) => Math.round((amount * p) / 100);
