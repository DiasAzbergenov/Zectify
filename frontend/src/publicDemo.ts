/// <reference types="vite/client" />

export const publicDemo = import.meta.env.VITE_PUBLIC_DEMO === '1' ||
  (import.meta.env.PROD && import.meta.env.VITE_PUBLIC_DEMO !== '0')
export const publicModeNotice = 'DeepSeek is unavailable in the public demo. This audit runs offline.'
