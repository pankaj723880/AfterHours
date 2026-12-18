import { BACKEND_URL, getApiUrl } from './apiUrl.js';

const FAST_BACKOFF_DELAYS = [800, 1500]; // 800ms, 1.5s responsive retries
const COLD_START_STATUS_CODES = new Set([502, 503, 504]);

let isWakingUp = false;
let activeRetriesCount = 0;
let healthCheckPromise = null;

function updateWakeUpState(waking) {
  isWakingUp = Boolean(waking);
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('loopra:server-wake-status', {
        detail: { isWakingUp }
      }));
    } catch (_) {}
  }
}

export async function pingServerHealth() {
  if (healthCheckPromise) return healthCheckPromise;
  
  healthCheckPromise = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(getApiUrl('/api/health'), {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal
      });
      clearTimeout(timer);
      if (res.ok) {
        updateWakeUpState(false);
        return true;
      }
    } catch (_) {}
    return false;
  })().finally(() => {
    healthCheckPromise = null;
  });

  return healthCheckPromise;
}

/**
 * Executes a fetch request with automatic retries and fast per-attempt timeout.
 *
 * @param {string|Request} input - URL or Request object
 * @param {RequestInit} [init] - Fetch options
 * @param {object} [options] - Retry & timeout options
 * @returns {Promise<Response>}
 */
export async function fetchWithRetry(input, init = {}, options = {}) {
  const maxRetries = options.maxRetries ?? 2;
  const delays = options.delays || FAST_BACKOFF_DELAYS;
  const timeoutMs = options.timeoutMs ?? 8000; // 8 second timeout per attempt

  let lastError = null;
  let lastResponse = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    const onCallerAbort = () => {
      try {
        controller.abort(init.signal?.reason);
      } catch (_) {}
    };
    if (init.signal) {
      if (init.signal.aborted) {
        clearTimeout(timeoutId);
        throw new DOMException('Aborted', 'AbortError');
      }
      init.signal.addEventListener('abort', onCallerAbort, { once: true });
    }

    try {
      const res = await fetch(input, {
        ...init,
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (init.signal) init.signal.removeEventListener('abort', onCallerAbort);

      if (COLD_START_STATUS_CODES.has(res.status)) {
        lastResponse = res;
        if (attempt < maxRetries) {
          activeRetriesCount++;
          updateWakeUpState(true);
          const delay = delays[attempt] || delays[delays.length - 1];
          await new Promise(resolve => setTimeout(resolve, delay));
          activeRetriesCount = Math.max(0, activeRetriesCount - 1);
          pingServerHealth();
          continue;
        }
      }

      if (res.ok || (res.status !== 0 && !COLD_START_STATUS_CODES.has(res.status))) {
        if (activeRetriesCount === 0) {
          updateWakeUpState(false);
        }
      }

      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      if (init.signal) init.signal.removeEventListener('abort', onCallerAbort);
      lastError = timedOut ? new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`) : err;

      if (attempt < maxRetries && init.signal?.aborted !== true) {
        activeRetriesCount++;
        updateWakeUpState(true);
        const delay = delays[attempt] || delays[delays.length - 1];
        await new Promise(resolve => setTimeout(resolve, delay));
        activeRetriesCount = Math.max(0, activeRetriesCount - 1);
        pingServerHealth();
        continue;
      }
      throw lastError;
    }
  }

  if (activeRetriesCount === 0) {
    updateWakeUpState(false);
  }

  if (lastResponse) {
    return lastResponse;
  }
  throw lastError || new Error('Request timed out or failed after cold-start retries');
}

export function subscribeToWakeStatus(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = (e) => {
    callback(Boolean(e.detail?.isWakingUp));
  };
  window.addEventListener('loopra:server-wake-status', handler);
  callback(isWakingUp);
  return () => window.removeEventListener('loopra:server-wake-status', handler);
}
