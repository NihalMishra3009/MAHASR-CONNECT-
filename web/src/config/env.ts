export const ENV = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '',
  wsUrl: (import.meta.env.VITE_WS_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:4000',
};
