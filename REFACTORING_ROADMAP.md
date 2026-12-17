# Loopra (AfterHours) — Incremental Refactoring & ESLint Roadmap

This roadmap breaks down the large monolithic files (`backend/server.js` ~3,500 lines and `frontend/src/App.jsx` ~14,023 lines) into safe, incremental extractions without breaking existing API contracts or UI behavior.

---

## 1. Backend Modularization (`backend/server.js`)

| Step | Target Block in `server.js` | Extract To | Risk |
| :--- | :--- | :--- | :--- |
| 1.1 | CORS allowlist + preflight guard | `backend/middleware/corsGuard.js` | Low |
| 1.2 | Auth routes (`/api/auth/register`, `/login`, `/me`, `/google`) & `seedDefaultAdmin` | `backend/routes/auth.js` | Medium (re-test JWT & OAuth) |
| 1.3 | User sync routes (`GET /api/user/:id`, `POST /api/user/:id/sync`) | `backend/routes/userSync.js` | Low |
| 1.4 | YouTube search, shuffle-pool, captions & fallback catalog | `backend/routes/youtube.js` + `backend/services/youtubeSearchService.js` | Medium (keep `/api/youtube/search`, `/api/search`, `/search` aliases) |
| 1.5 | Socket.IO connection & listening room handlers | `backend/sockets/listeningRooms.js` | Medium |

**Rule:** Keep all existing route aliases mounted in `server.js` during extraction so frontend/Android clients experience zero downtime.

---

## 2. Frontend Modularization (`frontend/src/App.jsx`)

| Step | Target Block in `App.jsx` | Extract To | Risk |
| :--- | :--- | :--- | :--- |
| 2.1 | Inline SVG `<Icon />` map | `frontend/src/components/Common/Icon.jsx` | Low |
| 2.2 | `fetchBackend` / `safeParseJsonResponse` API helpers | `frontend/src/utils/apiClient.js` | Low |
| 2.3 | YouTube IFrame & HTML5 audio playback state/effects | `frontend/src/hooks/useAudioPlayer.js` | Medium |
| 2.4 | Socket.IO presence, room sync & live metrics listeners | `frontend/src/hooks/useSocketConnection.js` | Medium |
| 2.5 | Liked Songs, History & Queue views | `frontend/src/components/Library/` | Low |

---

## 3. ESLint Cleanup Strategy (Zero-Regression)
1. **Tier 1 (Runtime Bugs — Fix Immediately):** `no-undef` errors (e.g. `storage.js` `payload` already fixed; next fix `api/chat.js` `process` env globals and `vite.config.js` `import.meta.dirname`).
2. **Tier 2 (Dead Code):** Remove unused imports (`no-unused-vars`) file-by-file during each extraction step above.
3. **Tier 3 (Noise):** Configure `caughtErrorsIgnorePattern: '^_'` in `eslint.config.js` for intentional `catch (_) {}` blocks instead of rewriting hundreds of try/catch blocks manually.

---

## 4. Test Separation (`backend/package.json`)
* `npm --prefix backend test` / `test:unit` — Runs offline unit, security, CORS, SEO, and document title tests (no DB or live server required).
* `npm --prefix backend run test:security` — Runs `security_tdd_audit.test.js`.
* `npm --prefix backend run test:integration` — Runs live-server integration tests (requires MongoDB + backend running on port 5000).
