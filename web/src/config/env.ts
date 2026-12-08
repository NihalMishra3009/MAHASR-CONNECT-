const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as { env?: Record<string, string | undefined> }).env : undefined;

export const ENV = {
  apiBaseUrl: metaEnv?.VITE_API_BASE_URL?.replace(/\/+$/, '') || '',
  wsUrl: metaEnv?.VITE_WS_URL?.replace(/\/+$/, '') || 'http://localhost:4000',
};
