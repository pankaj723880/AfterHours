# Loopra Keep-Alive & Cold-Start Prevention Guide

## Why Firestore Cannot Keep Render Awake
Firestore is a serverless NoSQL database — it does not send outbound HTTP requests to your Render web service. Client-side `useServerKeepAlive` also only runs while a user has the browser tab open. On Render's free tier, the Node.js instance spins down after ~15 minutes of zero incoming HTTP traffic, causing a 35–60s cold start on the next search.

---

## Recommended External Uptime Ping (Free Tier Friendly)
Configure an external monitor (e.g., **UptimeRobot** or **cron-job.org**) in addition to `.github/workflows/keep-alive.yml` (which GitHub Actions may delay under heavy load):

- **URL:** `https://afterhours-zvic.onrender.com/api/health/live`
- **Method:** `GET`
- **Interval:** Every `10` minutes (or `5` minutes)
- **Timeout:** `30` seconds
- **Expected Status:** `200 OK`

> `/api/health/live` is lightweight (does not hit YouTube Data API or heavy DB aggregations), so it consumes negligible Render bandwidth while keeping the instance warm.
