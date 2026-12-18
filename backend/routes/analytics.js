import express from 'express';
import mongoose from 'mongoose';
import { authenticateToken, verifyToken } from '../middleware/auth.js';
import { analyticsService } from '../services/analyticsService.js';
import { sendSafeError } from '../utils/errorResponder.js';
import UserLocation from '../models/UserLocation.js';

const router = express.Router();

/**
 * 1. GET /api/analytics/overview
 * Centralized unified single source of truth for both weekly recap & all-time stats.
 */
router.get('/overview', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const timezone = req.query.timezone || 'UTC';
    const forceRefresh = req.query.forceRefresh === 'true';
    const month = req.query.month;
    const year = req.query.year;

    const result = await analyticsService.getUnifiedOverview(userId, { timezone, forceRefresh, month, year });
    res.json(result);
  } catch (err) {
    console.error('[Analytics Overview Error]:', err.message);
    res.status(500).json({ error: 'Failed to retrieve analytics overview: ' + err.message });
  }
});

/**
 * 1b. GET /api/analytics/daily
 * Dedicated Daily Recap statistics and hourly breakdown.
 */
router.get('/daily', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const timezone = req.query.timezone || 'UTC';
    const forceRefresh = req.query.forceRefresh === 'true';
    const date = req.query.date;

    const recap = await analyticsService.getDailyRecap(userId, { timezone, forceRefresh, date });
    res.json({ success: true, userId, dailyRecap: recap, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('[Analytics Daily Error]:', err.message);
    res.status(500).json({ error: 'Failed to retrieve daily recap: ' + err.message });
  }
});

/**
 * 2. GET /api/analytics/weekly
 * Dedicated Weekly Recap statistics and daily breakdown.
 */
router.get('/weekly', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const timezone = req.query.timezone || 'UTC';
    const forceRefresh = req.query.forceRefresh === 'true';

    const recap = await analyticsService.getWeeklyRecap(userId, { timezone, forceRefresh });
    res.json({ success: true, userId, weeklyRecap: recap, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('[Analytics Weekly Error]:', err.message);
    res.status(500).json({ error: 'Failed to retrieve weekly recap: ' + err.message });
  }
});

/**
 * 2b. GET /api/analytics/monthly
 * Dedicated Monthly Recap statistics and daily activity.
 */
router.get('/monthly', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const timezone = req.query.timezone || 'UTC';
    const forceRefresh = req.query.forceRefresh === 'true';
    const month = req.query.month;
    const year = req.query.year;

    const recap = await analyticsService.getMonthlyRecap(userId, { timezone, forceRefresh, month, year });
    res.json({ success: true, userId, monthlyRecap: recap, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('[Analytics Monthly Error]:', err.message);
    res.status(500).json({ error: 'Failed to retrieve monthly recap: ' + err.message });
  }
});

/**
 * 3. GET /api/analytics/all-time
 * Dedicated All-Time statistics.
 */
router.get('/all-time', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const timezone = req.query.timezone || 'UTC';
    const forceRefresh = req.query.forceRefresh === 'true';

    const allTime = await analyticsService.getAllTimeStats(userId, { timezone, forceRefresh });
    res.json({ success: true, userId, allTimeStats: allTime, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('[Analytics All-Time Error]:', err.message);
    res.status(500).json({ error: 'Failed to retrieve all-time stats: ' + err.message });
  }
});

/**
 * 4. GET /api/analytics/top-songs
 * Authenticated user's genuine most-played songs.
 */
router.get('/top-songs', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const timezone = req.query.timezone || 'UTC';
    const range = req.query.range || 'weekly'; // 'daily' | 'weekly' | 'monthly' | 'all-time'
    const month = req.query.month;
    const year = req.query.year;
    const date = req.query.date;

    const data = range === 'daily'
      ? await analyticsService.getDailyRecap(userId, { timezone, date })
      : range === 'all-time'
        ? await analyticsService.getAllTimeStats(userId, { timezone })
        : range === 'monthly'
          ? await analyticsService.getMonthlyRecap(userId, { timezone, month, year })
          : await analyticsService.getWeeklyRecap(userId, { timezone });

    res.json({ success: true, range, topSongs: data.topTracks || [] });
  } catch (err) {
    console.error('[Analytics Top Songs Error]:', err.message);
    res.status(500).json({ error: 'Failed to retrieve top songs: ' + err.message });
  }
});

/**
 * 5. GET /api/analytics/top-artists
 * Authenticated user's genuine most-played artists.
 */
router.get('/top-artists', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const timezone = req.query.timezone || 'UTC';
    const range = req.query.range || 'weekly'; // 'daily' | 'weekly' | 'monthly' | 'all-time'
    const month = req.query.month;
    const year = req.query.year;
    const date = req.query.date;

    const data = range === 'daily'
      ? await analyticsService.getDailyRecap(userId, { timezone, date })
      : range === 'all-time'
        ? await analyticsService.getAllTimeStats(userId, { timezone })
        : range === 'monthly'
          ? await analyticsService.getMonthlyRecap(userId, { timezone, month, year })
          : await analyticsService.getWeeklyRecap(userId, { timezone });

    res.json({ success: true, range, topArtists: data.topArtists || [] });
  } catch (err) {
    console.error('[Analytics Top Artists Error]:', err.message);
    res.status(500).json({ error: 'Failed to retrieve top artists: ' + err.message });
  }
});

/**
 * 6. GET /api/analytics/listening-activity
 * 7-Day daily listening activity bars matching weekly recap totals.
 */
router.get('/listening-activity', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const timezone = req.query.timezone || 'UTC';

    const recap = await analyticsService.getWeeklyRecap(userId, { timezone });
    res.json({
      success: true,
      dailyActivity: recap.dailyActivity,
      totalHours: recap.totalHours,
      totalPlays: recap.totalPlays,
      peakDay: recap.peakDay
    });
  } catch (err) {
    console.error('[Analytics Activity Error]:', err.message);
    res.status(500).json({ error: 'Failed to retrieve listening activity: ' + err.message });
  }
});

/**
 * 7. GET /api/analytics/usage
 * Website active usage duration and session count.
 */
router.get('/usage', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const forceRefresh = req.query.forceRefresh === 'true';
    const stats = await analyticsService.getAllTimeStats(userId, { forceRefresh });
    res.json({
      success: true,
      totalActiveWebsiteSeconds: stats.totalActiveWebsiteSeconds,
      activeDurationSeconds: stats.totalActiveWebsiteSeconds,
      totalActiveWebsiteHours: stats.totalActiveWebsiteHours,
      activeHours: parseFloat(stats.totalActiveWebsiteHours) || 0.0,
      totalSessions: stats.totalSessions,
      sessionCount: stats.totalSessions
    });
  } catch (err) {
    console.error('[Analytics Usage Error]:', err.message);
    res.status(500).json({ error: 'Failed to retrieve usage stats: ' + err.message });
  }
});

/**
 * 8. POST /api/analytics/playback-event
 * Ingests genuine playback telemetry with server-validated timestamps.
 */
router.post('/playback-event', authenticateToken, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(202).json({ success: true, recorded: false, skipped: 'db_unavailable' });
    }
    const userId = req.user._id || req.user.userId || req.user.id;
    const result = await analyticsService.recordPlaybackEvent(userId, req.body);
    const io = req.app?.get('io');
    if (io && result.recorded) {
      try {
        io.to(`user_${userId.toString()}`).emit('listening_stats_updated', {
          userId: userId.toString(),
          trackId: req.body?.trackId,
          eventType: req.body?.eventType,
          isValidPlay: Boolean(result.isValidPlay)
        });
      } catch (e) {}
    }
    res.json(result);
  } catch (err) {
    return sendSafeError(res, 400, 'Invalid playback event payload', err, 'AnalyticsPlaybackEvent');
  }
});

/**
 * 9. POST /api/analytics/website-heartbeat
 * Records active web presence with idle detection.
 */
router.post('/website-heartbeat', authenticateToken, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(202).json({ success: true, skipped: 'db_unavailable' });
    }
    const userId = req.user._id || req.user.userId || req.user.id;
    const userAgent = req.headers['user-agent'] || '';
    const result = await analyticsService.recordWebsiteHeartbeat(userId, {
      ...req.body,
      userAgent
    });
    res.json(result);
  } catch (err) {
    return sendSafeError(res, 400, 'Invalid heartbeat payload', err, 'AnalyticsHeartbeat');
  }
});

/**
 * 10. POST /api/analytics/website-session-end
 * Concludes a website session.
 */
router.post('/website-session-end', authenticateToken, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(202).json({ success: true, skipped: 'db_unavailable' });
    }
    const userId = req.user._id || req.user.userId || req.user.id;
    const { sessionId } = req.body || {};
    await analyticsService.closeWebsiteSession(userId, sessionId);
    res.json({ success: true });
  } catch (err) {
    return sendSafeError(res, 400, 'Invalid session end payload', err, 'AnalyticsSessionEnd');
  }
});

function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * 11. POST /api/analytics/location
 * Stores user-consented geolocation + reverse-geocoded regional metadata.
 * Deduplicates nearby reads (<= 300m within 15 mins) and caps stored entries at 20 per user.
 */
router.post('/location', async (req, res) => {
  try {
    const {
      latitude,
      longitude,
      accuracyMeters = null,
      city = '',
      district = '',
      state = '',
      country = '',
      subregion = '',
      formattedAddress = '',
      consentGiven = false,
      sessionId = null
    } = req.body || {};

    if (consentGiven !== true) {
      return res.status(400).json({ success: false, error: 'Explicit location consent is required' });
    }

    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ success: false, error: 'Valid latitude and longitude are required' });
    }

    let userId = null;
    let userDoc = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = verifyToken(authHeader.slice(7));
        userId = decoded?.userId || decoded?._id || decoded?.id || null;
        if (userId) {
          const { default: User } = await import('../models/User.js');
          userDoc = await User.findById(userId).select('username displayName email').lean();
        }
      } catch (_) {}
    }

    const ownerQuery = userId
      ? { userId }
      : (sessionId ? { sessionId: String(sessionId).slice(0, 128) } : null);

    // 1. Deduplication: Check if user's latest location is within <= 300m and recorded within <= 15 minutes
    if (ownerQuery) {
      const recentEntry = await UserLocation.findOne(ownerQuery).sort({ createdAt: -1 });
      if (recentEntry) {
        const lastTimestamp = new Date(recentEntry.lastSeenAt || recentEntry.updatedAt || recentEntry.createdAt).getTime();
        const elapsedMs = Date.now() - lastTimestamp;
        const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

        if (elapsedMs <= FIFTEEN_MINUTES_MS) {
          const distMeters = calculateDistanceMeters(recentEntry.latitude, recentEntry.longitude, lat, lng);
          if (distMeters <= 300) {
            // Nearby and within 15-minute window: update timestamp/lastSeenAt and accuracy instead of creating duplicate
            recentEntry.lastSeenAt = new Date();
            recentEntry.seenCount = (recentEntry.seenCount || 1) + 1;
            if (Number.isFinite(Number(accuracyMeters))) {
              if (recentEntry.accuracyMeters == null || Number(accuracyMeters) < recentEntry.accuracyMeters) {
                recentEntry.accuracyMeters = Number(accuracyMeters);
              }
            }
            if (!recentEntry.city && city) recentEntry.city = String(city).trim().slice(0, 120);
            if (!recentEntry.district && district) recentEntry.district = String(district).trim().slice(0, 120);
            if (!recentEntry.state && state) recentEntry.state = String(state).trim().slice(0, 120);

            await recentEntry.save();

            // Broadcast real-time update to Admin Dashboard via Socket.io
            try {
              const io = req.app.get('io');
              if (io) {
                const populatedLoc = {
                  ...recentEntry.toObject(),
                  userId: userDoc || null
                };
                io.to('admin_room').emit('location:recorded', { location: populatedLoc, deduplicated: true });
                io.emit('location:recorded', { location: populatedLoc, deduplicated: true });
              }
            } catch (_) {}

            return res.json({ success: true, location: recentEntry, deduplicated: true });
          }
        }
      }
    }

    // 2. Insert fresh entry when location changed (> 300m), past window (> 15m), or first read
    const doc = await UserLocation.create({
      userId,
      sessionId: sessionId ? String(sessionId).slice(0, 128) : null,
      latitude: lat,
      longitude: lng,
      accuracyMeters: Number.isFinite(Number(accuracyMeters)) ? Number(accuracyMeters) : null,
      city: String(city || '').trim().slice(0, 120),
      district: String(district || '').trim().slice(0, 120),
      state: String(state || '').trim().slice(0, 120),
      country: String(country || '').trim().slice(0, 120),
      subregion: String(subregion || '').trim().slice(0, 120),
      formattedAddress: String(formattedAddress || '').trim().slice(0, 300),
      consentGiven: true,
      source: 'browser_geolocation',
      lastSeenAt: new Date(),
      seenCount: 1
    });

    // 3. Enforce 20-entry cap per user/session: auto-drop oldest entries beyond 20
    if (ownerQuery) {
      const MAX_ENTRIES_PER_USER = 20;
      const userEntries = await UserLocation.find(ownerQuery)
        .select('_id')
        .sort({ createdAt: -1 })
        .lean();

      if (userEntries.length > MAX_ENTRIES_PER_USER) {
        const excessIds = userEntries.slice(MAX_ENTRIES_PER_USER).map(e => e._id);
        await UserLocation.deleteMany({ _id: { $in: excessIds } });
      }
    }

    // Broadcast in real-time to Admin Dashboard via Socket.io
    try {
      const io = req.app.get('io');
      if (io) {
        const populatedLoc = {
          ...doc.toObject(),
          userId: userDoc || null
        };
        io.to('admin_room').emit('location:recorded', { location: populatedLoc, deduplicated: false });
        io.emit('location:recorded', { location: populatedLoc, deduplicated: false });
      }
    } catch (_) {}

    return res.json({ success: true, location: doc, deduplicated: false });
  } catch (err) {
    console.error('[Analytics Location Error]:', err.message);
    return res.status(500).json({ success: false, error: 'Failed to save location' });
  }
});

export default router;
