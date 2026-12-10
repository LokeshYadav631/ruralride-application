import { createApp } from '../../src/app.js';

let appInstance;

function getApp() {
  if (!appInstance) {
    const env = { ...process.env };
    if (typeof Netlify !== 'undefined' && Netlify.env?.toObject) {
      Object.assign(env, Netlify.env.toObject());
    }
    if (!env.DB_BACKEND) env.DB_BACKEND = 'supabase';
    appInstance = createApp({ env });
  }
  return appInstance;
}

export default async (req) => getApp().fetch(req);

export const config = {
  path: ['/api/*', '/healthz'],
};
