/// <reference types="vite-plugin-pwa/client" />

declare module 'html2pdf.js';

interface ImportMetaEnv {
  readonly MODE: string;
  readonly DEV: boolean;
  readonly PROD: boolean;
  readonly VITE_API_URL: string;
  readonly VITE_API_KEY: string;
  /** @deprecated — از VITE_API_URL استفاده کنید */
  readonly VITE_SUPABASE_URL: string;
  /** @deprecated — از VITE_API_KEY استفاده کنید */
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_GEMINI_API_KEY: string;
  readonly VITE_INTERNAL_NETWORK: string;
  readonly VITE_BASE_URL: string;
  readonly BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
