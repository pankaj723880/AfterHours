import express from 'express';
import { optionalAuth } from '../middleware/auth.js';
import { homeFeedService } from '../services/homeFeedService.js';
import { sendSafeError } from '../utils/errorResponder.js';

const router = express.Router();

/**
 * GET /api/home-feed
 * Unified Home Page feed endpoint (auth-aware, supports guests & cold start).
 */
router.get('/', optionalAuth, async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.userId || req.user?.id || null;
    const guestId = (req.query.guestId || req.headers['x-guest-id'] || '').toString().trim() || null;
    const limit = Math.max(4, Math.min(24, parseInt(req.query.limit, 10) || 12));
    const forceRefresh = req.query.refresh === 'true';
    const mood = (req.query.mood || '').toString().trim();
    const languages = (req.query.languages || '').toString().trim();

    const feed = await homeFeedService.getUnifiedHomeFeed({
      userId,
      guestId,
      limit,
      forceRefresh,
      mood,
      languages,
    });

    return res.json(feed);
  } catch (err) {
    return sendSafeError(res, 500, 'Failed to load home feed', err, 'HomeFeedRoute');
  }
});

export default router;
