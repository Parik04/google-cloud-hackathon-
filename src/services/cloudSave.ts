// Saves the approved plan for the anonymous user: users/{uid}/plans/{autoId}.
// Stores ONLY the CloudPayload (rounded aggregates + goal) and the plan — never transactions or merchants.
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, boot, db } from './firebase';
import type { CloudPayload, Plan } from '../types';

export async function savePlan(payload: CloudPayload, plan: Plan): Promise<void> {
  try {
    await boot();
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Not signed in (anonymous auth failed).');
    // JSON round-trip drops undefined fields, which Firestore rejects.
    const clean = <T>(x: T): T => JSON.parse(JSON.stringify(x));
    await addDoc(collection(db, 'users', uid, 'plans'), {
      payload: clean(payload),
      plan: clean(plan),
      createdAt: serverTimestamp(),
    });
  } catch (e) {
    if (import.meta.env.DEV) console.warn('[artha] savePlan failed', e);
    throw e; // the UI shows an error with a retry button
  }
}
