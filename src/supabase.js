import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';

/**
 * Create Supabase admin (service_role) and public (anon) clients from env.
 * Returns configured=false if URL or keys are missing.
 */
export function createSupabaseClients(env = process.env) {
  const url = (env.SUPABASE_URL || '').replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  const anonKey = env.SUPABASE_ANON_KEY || '';
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || '';
  const configured = Boolean(url && serviceKey);

  if (!configured) {
    return {
      configured: false,
      url,
      anonKey,
      admin: null,
      pub: null,
      async uploadImage() { return null; },
      async checkHealth() { return { configured: false, reachable: false, error: 'SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set' }; },
    };
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const pub = anonKey
    ? createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } })
    : admin;

  /**
   * Upload a base64 data URL image to Supabase Storage.
   * Falls back to returning the original data URL if the bucket does not exist or upload fails.
   */
  async function uploadImage(dataUrl, { bucket = 'public-media', folder = 'uploads', isPublic = true } = {}) {
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return dataUrl || null;
    try {
      const m = /^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/.exec(dataUrl);
      if (!m) return dataUrl;
      const ext = m[1] === 'jpeg' ? 'jpg' : m[1].replace(/[^a-z0-9]/gi, '') || 'jpg';
      const buf = Buffer.from(m[2], 'base64');
      const filePath = `${folder}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const { error } = await admin.storage.from(bucket).upload(filePath, buf, {
        contentType: `image/${m[1]}`,
        upsert: true,
      });
      if (error) return dataUrl;
      if (isPublic) {
        const { data } = admin.storage.from(bucket).getPublicUrl(filePath);
        return data?.publicUrl || dataUrl;
      }
      const { data: signed } = await admin.storage.from(bucket).createSignedUrl(filePath, 60 * 60 * 24 * 30);
      return signed?.signedUrl || `${bucket}/${filePath}`;
    } catch {
      return dataUrl;
    }
  }

  /**
   * Check live connectivity to Supabase DB, Auth, and Storage.
   */
  async function checkHealth() {
    const out = { configured: true, url, reachable: false, db: false, auth: false, storage: false, error: null };
    try {
      const { error: dbErr } = await admin.from('settings').select('key').limit(1);
      if (dbErr) {
        out.error = dbErr.message || String(dbErr);
        return out;
      }
      out.reachable = true;
      out.db = true;
      const { error: authErr } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
      out.auth = !authErr;
      const { data: buckets, error: stErr } = await admin.storage.listBuckets();
      out.storage = !stErr;
      if (buckets) out.buckets = buckets.map((b) => b.name);
      return out;
    } catch (e) {
      out.error = e?.cause?.code ? `${e.cause.code}: ${e.cause.message || e.message}` : (e.message || String(e));
      return out;
    }
  }

  return { configured, url, anonKey, admin, pub, uploadImage, checkHealth };
}

const defaultClients = createSupabaseClients(process.env);
export const supabaseAdmin = defaultClients.admin;
export const supabasePublic = defaultClients.pub;
