import crypto from 'node:crypto';
import { HttpError, hmac, safeEq } from './lib.js';

/** Server-Sent Events hub: one low-data push stream per logged-in user. */
export function makeHub() {
  const clients = new Map();
  const timer = setInterval(() => { for (const set of clients.values()) for (const r of set) r.write(': ping\n\n'); }, 25000);
  timer.unref();
  return {
    add(userId, res) {
      if (!clients.has(userId)) clients.set(userId, new Set());
      clients.get(userId).add(res);
      res.on('close', () => clients.get(userId)?.delete(res));
    },
    send(userId, event, data) {
      for (const r of clients.get(userId) || []) r.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    closeAll() { clearInterval(timer); for (const s of clients.values()) for (const r of s) r.end(); clients.clear(); },
  };
}

/** SMS provider: 'console' (dev) or 'msg91' (OTP/transactional templates; verify with your DLT-approved templates). */
export function makeSms(env) {
  const provider = env.SMS_PROVIDER || 'console';
  return {
    provider,
    outbox: [],
    async send(phone, text) {
      this.outbox.push({ phone, text });
      if (this.outbox.length > 50) this.outbox.shift();
      if (provider === 'msg91') {
        const r = await fetch(`https://control.msg91.com/api/v5/flow/`, {
          method: 'POST',
          headers: { authkey: env.MSG91_AUTH_KEY, 'content-type': 'application/json' },
          body: JSON.stringify({ template_id: env.MSG91_TEMPLATE_ID, recipients: [{ mobiles: `91${phone}`, message: text }] }),
        });
        if (!r.ok) console.error('SMS failed', r.status);
      } else if (env.NODE_ENV !== 'test') console.log(`[SMS -> ${phone}] ${text}`);
    },
  };
}

/** Payment provider: 'mock' (dev/pilot dry-run) or 'razorpay' (UPI/cards/netbanking). */
export function makePayments(env) {
  const provider = env.PAYMENT_PROVIDER || 'mock';
  const keyId = env.RAZORPAY_KEY_ID, secret = env.RAZORPAY_KEY_SECRET;
  const auth = () => 'Basic ' + Buffer.from(`${keyId}:${secret}`).toString('base64');
  return {
    provider, keyId,
    async createOrder(amount, receipt) {
      if (provider !== 'razorpay') return { id: 'mock_' + crypto.randomBytes(6).toString('hex') };
      const r = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST', headers: { Authorization: auth(), 'content-type': 'application/json' },
        body: JSON.stringify({ amount, currency: 'INR', receipt: String(receipt) }),
      });
      if (!r.ok) throw new HttpError(502, 'payment gateway error');
      return r.json();
    },
    verifyCheckout(orderId, paymentId, signature) {
      if (provider !== 'razorpay') return true;
      return safeEq(crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex'), signature || '');
    },
    verifyWebhook(raw, sig) {
      if (provider !== 'razorpay') return false;
      return safeEq(crypto.createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET || '').update(raw).digest('hex'), sig || '');
    },
    async refund(paymentId, amount) {
      if (provider !== 'razorpay') return true;
      const r = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refund`, {
        method: 'POST', headers: { Authorization: auth(), 'content-type': 'application/json' }, body: JSON.stringify({ amount }),
      });
      return r.ok;
    },
  };
}

export { hmac };
