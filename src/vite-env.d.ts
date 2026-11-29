/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_USE_MOCK?: string;
  readonly VITE_FIREBASE_CONFIG?: string;
  readonly VITE_RECAPTCHA_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
