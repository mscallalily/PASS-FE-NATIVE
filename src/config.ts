export function normalizeApiUrl(value?: string): string {
  return (value?.trim() || 'http://10.0.2.2:8000').replace(/\/+$/, '').replace(/\/api$/i, '');
}
export const API_URL = normalizeApiUrl(process.env.EXPO_PUBLIC_API_URL);

// Same brand constants as frontend/src/config/branding.ts
const REMOTE = 'https://dyci.edu.ph';
export const BRAND = {
  institution: "Dr. Yanga's Colleges, Inc.",
  institutionShort: 'DYCI',
  logoWhite: [`${REMOTE}/assets/logo/dyci-logo-with-text-white.webp`],
  logoColor: [`${REMOTE}/dyci-logo.png`],
};
