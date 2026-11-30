import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getRemoteConfig, fetchAndActivate } from 'firebase/remote-config';
import { getAI, GoogleAIBackend } from 'firebase/ai';

export const app = initializeApp(JSON.parse(import.meta.env.VITE_FIREBASE_CONFIG || '{}'));

// App Check uses debug tokens (allowed by the hackathon rules). It is opt-in: while the app is NOT registered
// in App Check, the token exchange returns 403 and AI Logic then rejects the request with
// "401 App Check token is invalid" even with enforcement off. So only initialize it when
// VITE_APPCHECK=true (app registered + debug token added) or a reCAPTCHA key exists.
if (import.meta.env.VITE_APPCHECK === 'true' || import.meta.env.VITE_RECAPTCHA_KEY) {
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(import.meta.env.VITE_RECAPTCHA_KEY || 'placeholder-site-key'),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (e) {
    if (import.meta.env.DEV) console.warn('[artha] App Check init failed; continuing without it', e);
  }
}

export const auth = getAuth(app);
export const db = getFirestore(app);
export const rc = getRemoteConfig(app);
rc.defaultConfig = {
  cloud_model: 'gemini-3.5-flash-lite', // SDK's default hybrid cloud model; override in Remote Config
  batch_size: 20,
  merchant_rules: '{"swiggy":"dining_delivery","zomato":"dining_delivery","uber eats":"dining_delivery","doordash":"dining_delivery","deliveroo":"dining_delivery","netflix":"subscriptions","spotify":"subscriptions","uber":"transport","lyft":"transport","tfl":"transport","amazon prime":"subscriptions","prime video":"subscriptions","amazon":"shopping","tesco":"groceries","walmart":"groceries","bigbasket":"groceries","blinkit":"groceries"}',
};
export const ai = getAI(app, { backend: new GoogleAIBackend() });

let booting: Promise<void> | null = null;
/** Anonymous sign-in + Remote Config fetch. Idempotent; never rejects. */
export function boot(): Promise<void> {
  booting ??= Promise.all([
    signInAnonymously(auth).catch((e) => { if (import.meta.env.DEV) console.warn('[artha] anonymous sign-in failed', e); }),
    fetchAndActivate(rc).catch(() => {}),
  ]).then(() => {});
  return booting;
}
