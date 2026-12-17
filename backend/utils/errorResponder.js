import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const errorLogPath = path.join(__dirname, '..', 'server_error.log');

/**
 * Logs full error details internally and sends a sanitized, user-safe JSON error response.
 * Prevents leaking internal stack traces, database errors, or filesystem paths to clients.
 */
export const sendSafeError = (res, statusCode = 500, publicMessage = 'Internal server error', err = null, context = 'Server', extraFields = null) => {
  if (err) {
    const detail = err?.stack || err?.message || String(err);
    console.error(`[${context} Error]:`, err?.message || detail);
    if (statusCode >= 500) {
      try {
        fs.appendFileSync(errorLogPath, `[${new Date().toISOString()}] [${context}] ${detail}\n`);
      } catch (_) {}
    }
  }
  return res.status(statusCode).json(extraFields ? { ...extraFields, error: publicMessage } : { error: publicMessage });
};
