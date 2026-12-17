const PROD_RENDER_BACKEND = 'https://afterhours-zvic.onrender.com';

const isLocalhost = typeof window !== 'undefined' && Boolean(
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1' ||
  window.location.hostname.endsWith('.local')
);

// Access only explicit safe public keys (never reference `import.meta.env` as a whole object,
// which causes Vite to inline every VITE_* variable into the client bundle).
const localBackendOverride =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_LOCAL_BACKEND_URL) ||
  (typeof process !== 'undefined' && process.env?.VITE_LOCAL_BACKEND_URL) ||
  '';

const prodBackendOverride =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BACKEND_URL) ||
  (typeof process !== 'undefined' && process.env?.VITE_BACKEND_URL) ||
  '';

let candidateBackend = '';
if (isLocalhost) {
  candidateBackend = localBackendOverride || 'http://localhost:5000';
} else {
  const envVal = String(prodBackendOverride || '').trim();
  if (envVal && envVal.startsWith('http')) {
    candidateBackend = envVal;
  } else if (typeof window !== 'undefined' && window.location.origin && !window.location.origin.includes('localhost')) {
    // Relative origin fallback through Vercel rewrites (/socket.io and /api) to prevent CORS or dormant endpoint locks
    candidateBackend = window.location.origin;
  } else {
    candidateBackend = PROD_RENDER_BACKEND;
  }
}

export const BACKEND_URL = candidateBackend.replace(/\/+$/, '');

export const getApiUrl = (endpoint = '') => {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${BACKEND_URL}${cleanEndpoint}`;
};
