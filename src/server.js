import fs from 'node:fs';
import path from 'node:path';
import { createApp } from './app.js';
import { createSupabaseClients } from './supabase.js';

// Load .env automatically when started via `node src/server.js` or `npm start`
if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') {
  try { process.loadEnvFile('.env'); } catch { /* ignore if already loaded */ }
}

fs.mkdirSync(path.dirname(process.env.DB_PATH || './data/ruralride.db'), { recursive: true });

const port = Number(process.env.PORT || 3000);
const sb = createSupabaseClients(process.env);
const { server, store, close } = createApp({ dbPath: process.env.DB_PATH || './data/ruralride.db', supabase: sb });

server.listen(port, async () => {
  console.log(`RuralRide running on http://localhost:${port}  (app: /  admin: /admin  backend: ${store.backend})`);
  if (sb.configured) {
    const h = await sb.checkHealth();
    if (h.reachable) {
      console.log(`Supabase connected: ${h.url} (DB: ${h.db}, Auth: ${h.auth}, Storage: ${h.storage})`);
    } else {
      console.warn(`Supabase unreachable (${h.url}): ${h.error}`);
      console.warn('Hint: Restore your project in Supabase Dashboard or update SUPABASE_URL in .env.');
    }
  }
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => close().then(() => process.exit(0)));
