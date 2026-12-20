import { json } from '../../../lib/http.js';
import { vapidKeys } from '../../../lib/alarm-store.js';
import { fail } from './index.js';

// GET /api/alarm/key → öffentlicher VAPID-Schlüssel für pushManager.subscribe()
export async function onRequestGet({ env }) {
  try {
    const { publicKey } = await vapidKeys(env);
    return json({ publicKey });
  } catch (err) {
    return fail(err);
  }
}
