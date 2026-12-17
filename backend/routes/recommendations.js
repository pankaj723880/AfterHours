import express from 'express';
import jwt from 'jsonwebtoken';
import { authenticateToken, optionalAuth } from '../middleware/auth.js';
import { recommendationEngine } from '../services/recommendationEngine.js';
import { listeningEventService } from '../services/listeningEventService.js';
import { personalizedFeedService } from '../services/personalizedFeedService.js';
import { homeFeedService } from '../services/homeFeedService.js';
import UserMusicPreference from '../models/UserMusicPreference.js';
import { catalogService } from '../services/catalogService.js';
import { TrackDeduplicator, getCanonicalSongKey, cleanSongTitle } from '../services/recommendationHistoryService.js';
import { getCleanTrackThumbnail, isValidThumbnailUrlFormat, filterTracksWithValidThumbnailsSync } from '../services/thumbnailValidationService.js';
import { isSingleSong, verifySingleSong, isValidMusicTrack, classifySongType } from '../services/songFilter.js';

const router = express.Router();

// Helper rate limiter for recommendation refresh
const refreshCooldowns = new Map();

// Helper to parse exclusion parameters from request
function parseExclusions(req) {
  const rawIds = req.query.excludeIds || req.query.exclude || '';
  const rawKeys = req.query.excludeKeys || '';

  const excludedIds = new Set(
    rawIds ? String(rawIds).split(',').map(s => s.trim()).filter(Boolean) : []
  );
  const excludedKeys = new Set(
    rawKeys ? String(rawKeys).split(',').map(s => s.trim()).filter(Boolean) : []
  );

  return { excludedIds, excludedKeys };
}

/**
 * 0. GET /api/recommendations/home-feed
 * Serves a personalized home feed tailored to the user/guest while minimizing YouTube quota.
 */
router.get('/home-feed', optionalAuth, async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.userId || req.user?.id || null;
    const guestId = (req.query.guestId || req.headers['x-guest-id'] || '').toString().trim() || null;
    const limit = Math.max(4, Math.min(30, parseInt(req.query.limit, 10) || 12));
    const forceRefresh = req.query.refresh === 'true';

    const feed = await personalizedFeedService.getPersonalizedHomeFeed({
      userId,
      guestId,
      limit,
      forceRefresh
    });

    res.json(feed);
  } catch (err) {
    console.error('[Recommendations Home-Feed Error]:', err.message);
    res.status(500).json({ error: 'Failed to generate personalized home feed' });
  }
});

/**
 * 1. GET /api/recommendations/personalized
 * Retrieves full personalized recommendations (Made For You, Daily Mix, Discover, etc.)
 */
router.get('/personalized', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const forceRefresh = req.query.refresh === 'true';

    const result = await recommendationEngine.getPersonalizedRecommendations(userId, { forceRefresh });
    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    console.error('[Recommendations Personalized Error]:', err.message);
    res.status(500).json({ error: 'Failed to generate recommendations: ' + err.message });
  }
});

/**
 * 2. GET /api/recommendations/daily-mix
 * Retrieves user's Daily Mix tracks
 */
router.get('/daily-mix', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const limit = Math.max(1, Math.min(50, parseInt(req.query.limit, 10) || 10));
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const { excludedIds, excludedKeys } = parseExclusions(req);

    const result = await recommendationEngine.getPersonalizedRecommendations(userId);
    let allItems = result.dailyMix || [];

    if (excludedIds.size > 0 || excludedKeys.size > 0) {
      allItems = allItems.filter(t => {
        const id = t.id || t.videoId;
        const key = getCanonicalSongKey(t);
        return (!id || !excludedIds.has(id)) && (!key || !excludedKeys.has(key));
      });
    }

    const items = allItems.slice(offset, offset + limit);

    res.json({
      success: true,
      items,
      total: allItems.length,
      offset,
      limit
    });
  } catch (err) {
    console.error('[Recommendations Daily Mix Error]:', err.message);
    res.status(500).json({ error: 'Failed to load Daily Mix' });
  }
});

/**
 * 3. GET /api/recommendations/discover
 * Retrieves fresh discovery recommendations.
 * If authenticated, returns user's distinct personalized discovery tracks (zero overlap with Daily Mix).
 * Supports pagination (limit & offset) and explicit exclusion parameters.
 */
router.get('/discover', async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(50, parseInt(req.query.limit, 10) || 12));
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const { excludedIds, excludedKeys } = parseExclusions(req);

    // Optional user token check
    let userId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'loopra-super-secret-jwt-key');
        userId = decoded.userId || decoded.id || decoded._id;
      } catch (e) {}
    }

    if (userId) {
      const result = await recommendationEngine.getPersonalizedRecommendations(userId);
      let allItems = result.discover || [];

      if (excludedIds.size > 0 || excludedKeys.size > 0) {
        allItems = allItems.filter(t => {
          const id = t.id || t.videoId;
          const key = getCanonicalSongKey(t);
          return (!id || !excludedIds.has(id)) && (!key || !excludedKeys.has(key));
        });
      }

      const items = allItems.slice(offset, offset + limit);
      return res.json({
        success: true,
        items,
        total: allItems.length,
        offset,
        limit
      });
    }

    // Unauthenticated / Guest: Return curated tracks with distinct discovery mood (indie, acoustic, sufi)
    const candidates = await catalogService.getCuratedTracks();
    const discoveryTracks = candidates.filter(t => {
      const g = (t.genre || '').toLowerCase();
      const m = (t.mood || '').toLowerCase();
      return m.includes('underrated') || g.includes('indie') || g.includes('acoustic') || g.includes('sufi');
    });
    const fallbackTracks = candidates.filter(t => !discoveryTracks.some(d => (d.id || d.videoId) === (t.id || t.videoId)));
    let merged = [...discoveryTracks, ...fallbackTracks];

    if (excludedIds.size > 0 || excludedKeys.size > 0) {
      merged = merged.filter(t => {
        const id = t.id || t.videoId;
        const key = getCanonicalSongKey(t);
        return (!id || !excludedIds.has(id)) && (!key || !excludedKeys.has(key));
      });
    }

    const items = merged.slice(offset, offset + limit).map(t => ({ ...t, reason: 'Curated Discovery' }));

    res.json({
      success: true,
      items,
      total: merged.length,
      offset,
      limit
    });
  } catch (err) {
    console.error('[Recommendations Discover Error]:', err.message);
    res.status(500).json({ error: 'Failed to load discovery recommendations' });
  }
});

/**
 * 4. POST /api/recommendations/listening-events (and POST /api/listening-events)
 * Logs playback events (play_start, progress, completed, skip, like, dislike, repeat)
 */
const handleListeningEvent = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.userId || req.user?.id || null;
    const guestId = (req.body?.guestId || req.query?.guestId || req.headers['x-guest-id'] || '').toString().trim() || null;

    if (!userId && !guestId) {
      return res.status(400).json({ error: 'User ID or Guest ID is required' });
    }

    const { trackId, title, artist, channel, thumbnail, eventType, duration, listenedDuration, completionPercent, source, playSessionId, language } = req.body || {};

    if (!trackId || !title) {
      return res.status(400).json({ error: 'trackId and title are required' });
    }

    const result = await listeningEventService.recordEvent({ userId, guestId }, {
      trackId,
      title,
      artist,
      channel,
      thumbnail,
      eventType,
      duration,
      listenedDuration,
      completionPercent,
      source,
      playSessionId,
      guestId,
      language
    });

    // Invalidate per-user home feed cache when a new play/like/skip event is recorded
    if (result?.recorded) {
      personalizedFeedService.invalidateHomeFeedCache(userId, guestId);
      homeFeedService.invalidateHomeFeed(userId, guestId);
    }

    const io = req.app_io || req.app?.get('io');
    if (io && result.recorded && userId) {
      try {
        io.to(`user_${userId.toString()}`).emit('listening_stats_updated', {
          userId: userId.toString(),
          trackId,
          eventType,
          isValidPlay: Boolean(result.isValidPlay)
        });
      } catch (e) {}
    }

    res.json({
      success: true,
      ...result
    });
  } catch (err) {
    console.error('[Listening Event Log Error]:', err.message);
    res.status(500).json({ error: 'Failed to record listening event' });
  }
};

router.post('/listening-events', optionalAuth, handleListeningEvent);

/**
 * 5. POST /api/recommendations/refresh
 * Manually requests a fresh recommendation calculation (rate-limited)
 */
router.post('/refresh', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const now = Date.now();
    const lastRefresh = refreshCooldowns.get(userId.toString());

    if (lastRefresh && (now - lastRefresh) < 60 * 1000) {
      // 1 minute user cooldown
      return res.status(429).json({
        error: 'Please wait at least 1 minute before refreshing recommendations again.',
        cooldownRemainingSeconds: Math.ceil((60 * 1000 - (now - lastRefresh)) / 1000)
      });
    }

    refreshCooldowns.set(userId.toString(), now);

    const result = await recommendationEngine.getPersonalizedRecommendations(userId, { forceRefresh: true });
    res.json({
      success: true,
      refreshed: true,
      data: result
    });
  } catch (err) {
    console.error('[Recommendations Refresh Error]:', err.message);
    res.status(500).json({ error: 'Failed to refresh recommendations' });
  }
});

/**
 * 6. PATCH /api/recommendations/preferences
 * Allows users to toggle personalized recommendations on or off
 */
router.patch('/preferences', authenticateToken, async (req, res) => {
  try {
    const userId = req.user._id || req.user.userId || req.user.id;
    const { recommendationsEnabled } = req.body;

    if (typeof recommendationsEnabled !== 'boolean') {
      return res.status(400).json({ error: 'recommendationsEnabled must be a boolean' });
    }

    const pref = await UserMusicPreference.findOneAndUpdate(
      { userId },
      { $set: { recommendationsEnabled } },
      { upsert: true, returnDocument: 'after' }
    );

    res.json({
      success: true,
      recommendationsEnabled: pref.recommendationsEnabled
    });
  } catch (err) {
    console.error('[Recommendations Preferences Error]:', err.message);
    res.status(500).json({ error: 'Failed to update preferences' });
  }
});

/**
 * 7. GET /api/recommendations/diagnostics
 * Returns recommendation system diagnostics (API latency, cache status, Gemini availability)
 */
router.get('/diagnostics', async (req, res) => {
  try {
    const diagnostics = recommendationEngine.getDiagnostics();
    res.json({
      success: true,
      diagnostics
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get diagnostics' });
  }
});

/**
 * Related Artists Map for high-affinity cross-recommendations
 */
const RELATED_ARTISTS_MAP = {
  'arijit singh': ['Pritam', 'Atif Aslam', 'Mohit Chauhan', 'Jubin Nautiyal', 'Vishal Mishra', 'Shreya Ghoshal'],
  'pritam': ['Arijit Singh', 'KK', 'Mohit Chauhan', 'Shaan', 'Atif Aslam'],
  'atif aslam': ['Arijit Singh', 'Mustafa Zahid', 'Ali Zafar', 'Rahat Fateh Ali Khan', 'Mohit Chauhan'],
  'kk': ['Shaan', 'Pritam', 'Lucky Ali', 'Mohit Chauhan', 'Sonu Nigam'],
  'sonu nigam': ['Shaan', 'Udit Narayan', 'Kumar Sanu', 'Alka Yagnik'],
  'diljit dosanjh': ['Karan Aujla', 'AP Dhillon', 'Shubh', 'Ammy Virk', 'Sidhu Moose Wala', 'Gurdas Maan'],
  'karan aujla': ['Diljit Dosanjh', 'AP Dhillon', 'Shubh', 'Sidhu Moose Wala', 'Amrit Maan'],
  'sidhu moose wala': ['Karan Aujla', 'Amrit Maan', 'Diljit Dosanjh', 'Shubh'],
  'ap dhillon': ['Gurinder Gill', 'Shubh', 'Diljit Dosanjh', 'Karan Aujla'],
  'shubh': ['AP Dhillon', 'Karan Aujla', 'Diljit Dosanjh'],
  'pawan singh': ['Khesari Lal Yadav', 'Silpi Raj', 'Ritesh Pandey', 'Manoj Tiwari', 'Neelkamal Singh', 'Arvind Akela Kallu', 'Pramod Premi Yadav', 'Akshara Singh'],
  'khesari lal yadav': ['Pawan Singh', 'Silpi Raj', 'Ritesh Pandey', 'Arvind Akela Kallu', 'Neelkamal Singh', 'Pramod Premi Yadav', 'Dinesh Lal Yadav Nirahua'],
  'silpi raj': ['Pawan Singh', 'Khesari Lal Yadav', 'Ritesh Pandey', 'Neelkamal Singh', 'Arvind Akela Kallu', 'Ankush Raja'],
  'ritesh pandey': ['Pawan Singh', 'Khesari Lal Yadav', 'Silpi Raj', 'Arvind Akela Kallu', 'Neelkamal Singh'],
  'manoj tiwari': ['Pawan Singh', 'Khesari Lal Yadav', 'Kalpana Patowary', 'Sharda Sinha'],
  'neelkamal singh': ['Pawan Singh', 'Khesari Lal Yadav', 'Silpi Raj', 'Arvind Akela Kallu'],
  'arvind akela kallu': ['Pawan Singh', 'Khesari Lal Yadav', 'Silpi Raj', 'Ritesh Pandey'],
  'pramod premi yadav': ['Khesari Lal Yadav', 'Pawan Singh', 'Silpi Raj', 'Ritesh Pandey'],
  'dinesh lal yadav': ['Pawan Singh', 'Khesari Lal Yadav', 'Kalpana Patowary', 'Amrapali Dubey'],
  'nirahua': ['Pawan Singh', 'Khesari Lal Yadav', 'Dinesh Lal Yadav', 'Silpi Raj'],
  'kalpana patowary': ['Manoj Tiwari', 'Pawan Singh', 'Sharda Sinha', 'Khesari Lal Yadav'],
  'sharda sinha': ['Kalpana Patowary', 'Manoj Tiwari', 'Pawan Singh', 'Anuradha Paudwal'],
  'anirudh': ['Sid Sriram', 'A.R. Rahman', 'Yuvan Shankar Raja', 'Harris Jayaraj', 'Santhosh Narayanan'],
  'sid sriram': ['Anirudh', 'A.R. Rahman', 'Pradeep Kumar', 'Chinmayi'],
  'ar rahman': ['Harris Jayaraj', 'Yuvan Shankar Raja', 'Anirudh', 'Shreya Ghoshal'],
  'thaman s': ['Devi Sri Prasad', 'Anirudh', 'Sid Sriram', 'Armaan Malik'],
  'devi sri prasad': ['Thaman S', 'Anirudh', 'Sid Sriram', 'M. M. Keeravani'],
  'taylor swift': ['Ed Sheeran', 'Olivia Rodrigo', 'Sabrina Carpenter', 'Billie Eilish', 'Dua Lipa'],
  'ed sheeran': ['Taylor Swift', 'Shawn Mendes', 'Charlie Puth', 'James Arthur'],
  'ariana grande': ['Dua Lipa', 'Selena Gomez', 'Camila Cabello', 'Billie Eilish'],
  'the weeknd': ['Post Malone', 'Bruno Mars', 'Drake', 'Dua Lipa'],
  'gulshan kumar': ['Anuradha Paudwal', 'Hariharan', 'Lakhbir Singh Lakkha', 'Suresh Wadkar', 'Anup Jalota'],
  'anuradha paudwal': ['Hariharan', 'Suresh Wadkar', 'Gulshan Kumar', 'Lata Mangeshkar'],
  'hariharan': ['Anuradha Paudwal', 'Suresh Wadkar', 'Shankar Mahadevan', 'Anup Jalota'],
  'anup jalota': ['Hariharan', 'Anuradha Paudwal', 'Gulshan Kumar', 'Ravindra Jain']
};

// In-memory cache for /similar requests to avoid redundant YouTube searches and ensure sub-second response times
const similarSongsCache = new Map();
const SIMILAR_CACHE_TTL = 10 * 60 * 1000; // 10 minutes

/**
 * 8. GET /api/recommendations/similar
 * Returns genuine, verified playable tracks similar to a given song
 * Uses multi-signal context: artist, title, genre, language, era, and mood
 * Guarantees a minimum of 5-15 diverse, relevant, non-duplicate recommendations
 */
router.get('/similar', async (req, res) => {
  try {
    const trackId = (req.query.trackId || req.query.id || '').trim();
    const title = (req.query.title || '').trim();
    const artist = (req.query.artist || '').trim();
    const genre = (req.query.genre || '').trim();
    const mood = (req.query.mood || '').trim();
    const category = (req.query.category || '').trim();
    const songType = (req.query.songType || req.query.type || '').trim();
    const movie = (req.query.movie || req.query.album || '').trim();
    const language = (req.query.language || '').trim();
    const forceRefresh = req.query.refresh === 'true';

    if (!title && !artist && !trackId) {
      // Graceful fallback when called on fresh launch before metadata is populated
      const curated = await catalogService.getCuratedTracks().catch(() => []);
      const starterDedup = new TrackDeduplicator();
      const cleanCurated = starterDedup.filterUnique(curated.filter(t => isSingleSong(t)));
      const related = cleanCurated.slice(0, 5).map(t => ({
        ...t,
        reason: 'Curated popular starter track'
      }));
      const discover = cleanCurated.slice(5, 10).map(t => ({
        ...t,
        reason: 'Discover fresh music'
      }));
      return res.json({
        success: true,
        originalTrack: { id: '', title: '', artist: '', detectedLanguage: 'hindi' },
        related,
        discover,
        items: [...related, ...discover]
      });
    }

    const cleanTitle = title.replace(/\(.*?\)|\[.*?\]/g, '').trim();
    const cleanArtist = artist.replace(/vevo|official|channel|topic|records/gi, '').trim();

    // Check in-memory cache unless client explicitly requests forceRefresh
    const cacheKey = `${trackId.toLowerCase()}_${cleanTitle.toLowerCase()}_${cleanArtist.toLowerCase()}_${genre.toLowerCase()}_${mood.toLowerCase()}_${movie.toLowerCase()}`;
    if (!forceRefresh && similarSongsCache.has(cacheKey)) {
      const cached = similarSongsCache.get(cacheKey);
      if (Date.now() - cached.timestamp < SIMILAR_CACHE_TTL && Array.isArray(cached.data?.items) && cached.data.items.length > 0) {
        return res.json(cached.data);
      }
    }

    // 1. Language, Context & Movie Detection from signals
    const combinedText = `${cleanTitle} ${cleanArtist} ${genre} ${mood} ${category} ${movie} ${language}`.toLowerCase();
    
    // Extract movie from title if not explicitly provided
    let detectedMovie = movie ? movie.trim() : '';
    if (!detectedMovie) {
      if (/(?:from|film|movie)\s*[:\-]\s*["']?([^"'|•\(\)\[\]]+)["']?/i.test(title)) {
        const match = title.match(/(?:from|film|movie)\s*[:\-]\s*["']?([^"'|•\(\)\[\]]+)["']?/i);
        if (match && match[1]) detectedMovie = match[1].trim();
      } else if (title.includes(' - ') && !title.toLowerCase().includes('official') && !title.toLowerCase().includes('lyric')) {
        const parts = title.split(' - ');
        if (parts.length >= 2 && parts[1].trim().length >= 3 && !/video|song|audio|feat|ft\./i.test(parts[1])) {
          detectedMovie = parts[1].replace(/\(.*?\)|\[.*?\]/g, '').trim();
        }
      }
    }

    let detectedLang = language.toLowerCase();
    if (!detectedLang) {
      if (/bhojpuri|pawan singh|khesari|silpi raj|ritesh pandey|manoj tiwari|nirahua|neelkamal|arvind akela|kallu|pramod premi|sharda sinha|chaita|purvi/i.test(combinedText)) {
        detectedLang = 'bhojpuri';
      } else if (/punjabi|sidhu|diljit|ap dhillon|karan aujla|shubh|amrit|bhangra|dhol|jatt/i.test(combinedText)) {
        detectedLang = 'punjabi';
      } else if (/haryanvi|sapna choudhary|renuka panwar|gulzaar|masoom sharma|diler|sumit goswami/i.test(combinedText)) {
        detectedLang = 'haryanvi';
      } else if (/bengali|bangla|rabindra|arijit bengali|shreya bengali|anupam roy|somlata/i.test(combinedText)) {
        detectedLang = 'bengali';
      } else if (/marathi|lavani|ajay atul|swapnil|avdhoot|shreya marathi/i.test(combinedText)) {
        detectedLang = 'marathi';
      } else if (/bhajan|aarti|chalisa|krishna|shiva|ram|hanuman|devotional|mantra/i.test(combinedText)) {
        detectedLang = 'devotional';
      } else if (/tamil|anirudh|ar rahman tamil|kollywood|sid sriram|yuvan/i.test(combinedText)) {
        detectedLang = 'tamil';
      } else if (/telugu|dsp|thaman|tollywood|sid sriram telugu/i.test(combinedText)) {
        detectedLang = 'telugu';
      } else if (/malayalam|mollywood|sushin shyam|shaan rahman/i.test(combinedText)) {
        detectedLang = 'malayalam';
      } else if (/kannada|sandalwood|vijay prakash|sanjith hegde/i.test(combinedText)) {
        detectedLang = 'kannada';
      } else if (/gujarati|garba|kinjal dave|geeta rabari|kirtidan/i.test(combinedText)) {
        detectedLang = 'gujarati';
      } else if (/english|pop|taylor|ed sheeran|billie|dualipa|weekend|drake|coldplay|rock|latin|hip hop|rap|r&b|jazz|electronic|dance|reggaeton|queen|astley|bruno mars/i.test(combinedText)) {
        detectedLang = 'english';
      } else {
        detectedLang = 'hindi';
      }
    }

    // Check if the current song is in a non-Hindi regional/specific language
    const isRegionalLanguage = ['bhojpuri', 'punjabi', 'haryanvi', 'bengali', 'marathi', 'tamil', 'telugu', 'malayalam', 'kannada', 'gujarati', 'devotional'].includes(detectedLang);

    // 2. Identify related artists for rich, varied suggestions
    const artistKey = cleanArtist.toLowerCase();
    const relatedArtists = RELATED_ARTISTS_MAP[artistKey] || [];

    // 3. Build diverse query pools: Queries that intentionally DO NOT include the current track title
    // to discover DIFFERENT songs by the same artist and related artists
    const primaryQueries = [];
    const secondaryQueries = [];

    if (detectedLang === 'bhojpuri') {
      if (cleanArtist && cleanArtist.toLowerCase() !== 'unknown') {
        primaryQueries.push(`${cleanArtist} hit bhojpuri video songs official`);
        primaryQueries.push(`${cleanArtist} latest bhojpuri songs`);
      }
      relatedArtists.slice(0, 3).forEach(rel => primaryQueries.push(`${rel} hit bhojpuri songs official`));
      primaryQueries.push(`latest bhojpuri hit video songs official`);
      secondaryQueries.push(`superhit bhojpuri lokgeet gaana official`);
      secondaryQueries.push(`top bhojpuri romantic songs official`);
    } else if (detectedLang === 'devotional') {
      if (cleanArtist) primaryQueries.push(`${cleanArtist} popular bhajan devotional songs`);
      relatedArtists.slice(0, 2).forEach(rel => primaryQueries.push(`${rel} hit bhajan aarti songs`));
      primaryQueries.push(`peaceful devotional krishna ram hanuman bhajan`);
      secondaryQueries.push(`morning devotional aarti bhajan audio`);
      secondaryQueries.push(`best hindu spiritual devotional songs`);
    } else if (detectedLang === 'punjabi') {
      if (cleanArtist && cleanArtist.toLowerCase() !== 'unknown') {
        primaryQueries.push(`${cleanArtist} top punjabi hit songs`);
      }
      relatedArtists.slice(0, 2).forEach(rel => primaryQueries.push(`${rel} punjabi hit songs`));
      primaryQueries.push(`latest punjabi hit songs official`);
      secondaryQueries.push(`top punjabi pop songs`);
      secondaryQueries.push(`punjabi romantic hits official`);
    } else if (detectedLang === 'haryanvi') {
      if (cleanArtist && cleanArtist.toLowerCase() !== 'unknown') {
        primaryQueries.push(`${cleanArtist} top haryanvi hit songs`);
      }
      relatedArtists.slice(0, 2).forEach(rel => primaryQueries.push(`${rel} haryanvi hit songs`));
      primaryQueries.push(`latest haryanvi hit songs official`);
      secondaryQueries.push(`superhit haryanvi gaana official`);
    } else if (detectedLang === 'bengali') {
      if (cleanArtist && cleanArtist.toLowerCase() !== 'unknown') {
        primaryQueries.push(`${cleanArtist} top bengali hit songs`);
      }
      relatedArtists.slice(0, 2).forEach(rel => primaryQueries.push(`${rel} bengali hit songs`));
      primaryQueries.push(`latest bengali hit songs official`);
      secondaryQueries.push(`popular bangla gaan official`);
    } else if (detectedLang === 'tamil') {
      if (cleanArtist && cleanArtist.toLowerCase() !== 'unknown') {
        primaryQueries.push(`${cleanArtist} top tamil hit songs`);
      }
      relatedArtists.slice(0, 2).forEach(rel => primaryQueries.push(`${rel} tamil hit songs`));
      primaryQueries.push(`latest tamil hit video songs official`);
      secondaryQueries.push(`superhit kollywood songs official`);
    } else if (detectedLang === 'telugu') {
      if (cleanArtist && cleanArtist.toLowerCase() !== 'unknown') {
        primaryQueries.push(`${cleanArtist} top telugu hit songs`);
      }
      relatedArtists.slice(0, 2).forEach(rel => primaryQueries.push(`${rel} telugu hit songs`));
      primaryQueries.push(`latest telugu hit video songs official`);
      secondaryQueries.push(`superhit tollywood songs official`);
    } else if (detectedLang === 'english') {
      if (cleanArtist && cleanArtist.toLowerCase() !== 'unknown') {
        primaryQueries.push(`${cleanArtist} greatest hit songs`);
      }
      relatedArtists.slice(0, 2).forEach(rel => primaryQueries.push(`${rel} top pop songs`));
      primaryQueries.push(`english pop billboard hit songs`);
      secondaryQueries.push(`trending acoustic pop songs`);
      secondaryQueries.push(`best international pop songs`);
    } else {
      // Hindi / Bollywood Romantic / Melodic / Specific Mood & Movie
      if (detectedMovie) {
        primaryQueries.push(`${detectedMovie} movie hit songs official`);
      }
      if (cleanArtist && cleanArtist.toLowerCase() !== 'unknown') {
        if (mood) {
          primaryQueries.push(`${cleanArtist} ${mood} hit songs`);
        } else if (/romantic|love|ishq|dil|sanam/i.test(combinedText)) {
          primaryQueries.push(`${cleanArtist} romantic hit songs`);
        } else {
          primaryQueries.push(`${cleanArtist} top hindi songs`);
        }
      }
      relatedArtists.slice(0, 2).forEach(rel => {
        if (/romantic|love|ishq|dil|sanam/i.test(combinedText)) {
          primaryQueries.push(`${rel} hindi romantic hit songs`);
        } else {
          primaryQueries.push(`${rel} top hindi songs`);
        }
      });
      if (detectedMovie) {
        secondaryQueries.push(`${detectedMovie} original soundtrack songs`);
      }
      if (/romantic|love|ishq|dil|sanam/i.test(combinedText)) {
        primaryQueries.push(`bollywood romantic love hit songs`);
      } else {
        primaryQueries.push(`superhit bollywood songs official`);
      }
      secondaryQueries.push(`hindi soulful romantic songs official`);
      secondaryQueries.push(`top bollywood acoustic songs`);
    }

    if (genre) {
      primaryQueries.push(`${genre} hit music`);
    }
    if (mood && !primaryQueries.some(q => q.includes(mood))) {
      primaryQueries.push(`${mood} hit songs`);
    }

    // 4. Candidate collection and multi-tier fetching ensuring >= 5 unique valid suggestions
    const seenIds = new Set();
    const seenKeys = new Set();
    const canonicalCurrentKey = getCanonicalSongKey({ title: cleanTitle || title, artist: cleanArtist || artist });
    const canonicalCurrentTitle = cleanSongTitle(cleanTitle || title);

    if (trackId) seenIds.add(trackId);
    if (canonicalCurrentKey) seenKeys.add(canonicalCurrentKey);

    // Track filtering function: strictly rejects currently playing track & duplicates
    const isValidAndDistinct = (track) => {
      const id = track.id || track.videoId;
      if (!id || seenIds.has(id)) return false;

      const trackKey = getCanonicalSongKey(track);
      if (trackKey && seenKeys.has(trackKey)) return false;

      const candidateTitle = (track.title || '').toLowerCase();
      const currentTitleLower = (cleanTitle || title).toLowerCase();

      // Ensure track passes single song and clean music verification (rejects shorts < 75s, compilations, mashups, jukeboxes, full albums)
      if (!isValidMusicTrack(track)) return false;

      // Title exact or normalized match
      if (candidateTitle === currentTitleLower) return false;

      const candidateCleanTitle = cleanSongTitle(track.title);
      if (canonicalCurrentTitle && candidateCleanTitle && candidateCleanTitle === canonicalCurrentTitle) {
        return false;
      }

      // If current song title is a distinctive word/phrase (>= 4 chars), reject videos whose title prominently features it
      if (currentTitleLower.length >= 4 && candidateTitle.includes(currentTitleLower)) {
        return false;
      }

      const cleanThumb = getCleanTrackThumbnail(track.thumbnail, id);
      if (!isValidThumbnailUrlFormat(cleanThumb)) return false;

      return true;
    };

    const results = [];
    const baseTitleCounts = new Map();

    const addTrack = (track, reasonText) => {
      if (!isValidAndDistinct(track)) return false;
      const id = track.id || track.videoId;
      const key = getCanonicalSongKey(track);

      // Deduplication / Variant capping: Prevent multiple versions/remixes of the same base title from flooding the suggestions (max 1 variant per song)
      const baseTitle = cleanSongTitle(track.title);
      if (baseTitle && baseTitle.length >= 3) {
        const currentCount = baseTitleCounts.get(baseTitle) || 0;
        if (currentCount >= 1) {
          return false; // Already have a version of this song in the recommendation list
        }
      }

      seenIds.add(id);
      if (key) seenKeys.add(key);
      if (baseTitle && baseTitle.length >= 3) {
        baseTitleCounts.set(baseTitle, (baseTitleCounts.get(baseTitle) || 0) + 1);
      }

      const cleanThumb = getCleanTrackThumbnail(track.thumbnail, id);
      results.push({
        ...track,
        id,
        videoId: id,
        thumbnail: cleanThumb,
        reason: reasonText || (cleanArtist ? `Similar acoustic vibe to ${cleanArtist}` : `Recommended for your ${detectedLang} mix`)
      });
      return true;
    };

    // Discovery query buckets spanning multiple genres and cultures
    const DISCOVERY_QUERY_POOLS = [
      ['global pop billboard hits official music video', 'trending indie pop acoustic songs'],
      ['latest punjabi banger hits official music video', 'latin pop reggaeton hits official'],
      ['popular bollywood acoustic melodious songs', 'top lo-fi chill hop study beats'],
      ['soothing sufiyana qawwali coke studio official', 'classic 90s rock ballads official music video']
    ];

    // Pick 2 random buckets to query for fresh variety on every request/refresh
    const shuffledPoolIndices = [0, 1, 2, 3].sort(() => 0.5 - Math.random());
    const selectedDiscoveryQueries = [
      ...DISCOVERY_QUERY_POOLS[shuffledPoolIndices[0]],
      ...DISCOVERY_QUERY_POOLS[shuffledPoolIndices[1]]
    ];

    // Fetch primary queries and discovery queries in parallel for ultra-fast response
    // Fetch 15 primary and 12 discovery candidates to ensure ample headroom after strict single-song filtering
    const [primaryCandidates, dynamicDiscovery, curated] = await Promise.all([
      catalogService.fetchDynamicCandidates(primaryQueries, 15).catch(() => []),
      catalogService.fetchDynamicCandidates(selectedDiscoveryQueries, 12).catch(() => []),
      catalogService.getCuratedTracks().catch(() => [])
    ]);

    // Function to calculate relevance score for ranking recommendations
    // Prioritizes matching current track's genre, category/mood, type, same movie and artist
    const scoreCandidateRelevance = (candidate) => {
      let score = 0;
      const cTitle = (candidate.title || '').toLowerCase();
      const cArtist = (candidate.artist || candidate.channel || '').toLowerCase();
      const cGenre = (candidate.genre || '').toLowerCase();
      const cMood = (candidate.mood || '').toLowerCase();
      const cType = (candidate.songType || classifySongType(candidate.title, candidate.channel)).toLowerCase();

      // 1. Same Movie / Soundtrack affinity (+60 pts)
      if (detectedMovie) {
        const cleanMovie = detectedMovie.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanCTitle = cTitle.replace(/[^a-z0-9]/g, '');
        if (cleanMovie.length >= 3 && cleanCTitle.includes(cleanMovie)) {
          score += 60;
        }
      }

      // 2. Same primary artist or related artist (+40 / +25 pts)
      if (cleanArtist && cleanArtist.toLowerCase() !== 'unknown') {
        const normArtist = cleanArtist.toLowerCase();
        if (cArtist.includes(normArtist) || normArtist.includes(cArtist)) {
          score += 40;
        } else if (relatedArtists.some(rel => cArtist.includes(rel.toLowerCase()) || cTitle.includes(rel.toLowerCase()))) {
          score += 25;
        }
      }

      // 3. Genre matching (+30 pts)
      if (genre) {
        const normGenre = genre.toLowerCase();
        if (cGenre.includes(normGenre) || normGenre.includes(cGenre) || cTitle.includes(normGenre)) {
          score += 30;
        }
      }

      // 4. Mood & Category matching (+20 pts)
      if (mood) {
        const normMood = mood.toLowerCase();
        if (cMood.includes(normMood) || normMood.includes(cMood) || cTitle.includes(normMood)) {
          score += 20;
        }
      }
      if (category) {
        const normCat = category.toLowerCase();
        if (cTitle.includes(normCat) || cGenre.includes(normCat) || cMood.includes(normCat)) {
          score += 15;
        }
      }

      // 5. Track type matching (+15 pts) (e.g. acoustic to acoustic, remix to remix)
      if (songType) {
        const normType = songType.toLowerCase();
        if (cType === normType) {
          score += 15;
        }
      }

      // 6. Language matching penalty: if current is Hindi/Regional, severely down-rank completely discordant languages
      if (detectedLang === 'hindi' || isRegionalLanguage) {
        // If candidate is obviously unrelated English classic rock or pop while listening to Hindi/Bhojpuri/Punjabi
        if (/\b(queen|bohemian rhapsody|rick astley|never gonna give you up|metallica|ac\/dc|beatles)\b/i.test(cTitle + ' ' + cArtist)) {
          score -= 100;
        }
      }

      return score;
    };

    // Tier A: Rank and add primary candidates with variant capping
    const rankedPrimaryCandidates = [...primaryCandidates].sort((a, b) => {
      return scoreCandidateRelevance(b) - scoreCandidateRelevance(a);
    });

    for (const track of rankedPrimaryCandidates) {
      addTrack(track);
      if (results.length >= 15) break;
    }

    // Tier B: Curated catalog fallback (ONLY if not a regional/specific language or if curated track explicitly matches)
    if (results.length < 5) {
      const matchingCurated = curated.filter(t => {
        const matchArtist = cleanArtist && (t.artist || '').toLowerCase().includes(cleanArtist.toLowerCase());
        const matchGenre = genre && (t.genre || '').toLowerCase().includes(genre.toLowerCase());
        const matchLang = detectedLang && (t.language || '').toLowerCase().includes(detectedLang);
        // If regional language (e.g. bhojpuri), ONLY accept if artist or language strictly matches
        if (isRegionalLanguage) {
          return matchLang || (cleanArtist && matchArtist);
        }
        return matchArtist || matchGenre || matchLang;
      });
      for (const track of matchingCurated) {
        addTrack(track, 'Curated acoustic match');
        if (results.length >= 15) break;
      }
    }

    // Tier C: Secondary queries if still under 5 valid suggestions
    if (results.length < 5 && secondaryQueries.length > 0) {
      const secondaryCandidates = await catalogService.fetchDynamicCandidates(secondaryQueries, 12);
      for (const track of secondaryCandidates) {
        addTrack(track);
        if (results.length >= 15) break;
      }
    }

    // Tier D: Regional / Genre safety net - query YouTube dynamically with fallback queries until we have at least 5 matching songs
    if (results.length < 5) {
      const fallbackQueries = isRegionalLanguage
        ? [
            `${detectedLang} superhit songs official video`,
            `top ${detectedLang} hit gaana`,
            `popular ${detectedLang} music hits`
          ]
        : [
            `${cleanArtist || detectedLang} official songs`,
            `${genre || 'music'} hit songs official`,
            `popular songs ${detectedLang}`
          ];
      const fallbackCandidates = await catalogService.fetchDynamicCandidates(fallbackQueries, 15);
      for (const track of fallbackCandidates) {
        addTrack(track, `Top ${detectedLang} selection`);
        if (results.length >= 5) break;
      }
    }

    // Guarantee related results has at least 5 items before proceeding
    if (results.length < 5) {
      for (const track of curated) {
        addTrack(track, 'Curated match');
        if (results.length >= 5) break;
      }
    }
    const relatedResults = results.slice(0, 5);

    // 5. Generate Discover Mix: Exactly 5 diverse songs from ANY genre/language/artist,
    // strictly deduplicated against the current track and the related group.
    const discoverResults = [];
    const discoverCandidatePool = [];

    for (const t of dynamicDiscovery) {
      discoverCandidatePool.push(t);
    }

    // Also pull from curated catalog to guarantee varied genres and languages
    // If current song is Hindi/regional, filter out jarring/discordant tracks (e.g. Queen Bohemian Rhapsody) from discovery pool
    const filteredCurated = (detectedLang === 'hindi' || isRegionalLanguage)
      ? curated.filter(t => !/\b(queen|bohemian rhapsody|rick astley|never gonna give you up|metallica|ac\/dc|beatles)\b/i.test((t.title || '') + ' ' + (t.artist || '')))
      : curated;
    const shuffledCurated = [...filteredCurated].sort(() => 0.5 - Math.random());
    for (const t of shuffledCurated) {
      discoverCandidatePool.push(t);
    }

    // Filter and add exactly 5 discover songs ensuring diversity (max 2 per genre/artist if possible)
    const discoverSeenGenres = new Map();
    for (const track of discoverCandidatePool) {
      if (discoverResults.length >= 5) break;
      if (!isValidAndDistinct(track)) continue;

      // Deduplication / Variant capping in discover pool
      const baseTitle = cleanSongTitle(track.title);
      if (baseTitle && baseTitle.length >= 3) {
        const currentCount = baseTitleCounts.get(baseTitle) || 0;
        if (currentCount >= 1) continue;
      }

      const trackGenre = (track.genre || 'Various').toLowerCase();
      const currentGenreCount = discoverSeenGenres.get(trackGenre) || 0;
      // Avoid clustering more than 2 tracks of the exact same genre in Discover Mix
      if (currentGenreCount >= 2 && discoverCandidatePool.length > 10) {
        continue;
      }

      const id = track.id || track.videoId;
      const key = getCanonicalSongKey(track);
      seenIds.add(id);
      if (key) seenKeys.add(key);
      if (baseTitle && baseTitle.length >= 3) {
        baseTitleCounts.set(baseTitle, (baseTitleCounts.get(baseTitle) || 0) + 1);
      }
      discoverSeenGenres.set(trackGenre, currentGenreCount + 1);

      const cleanThumb = getCleanTrackThumbnail(track.thumbnail, id);
      discoverResults.push({
        ...track,
        id,
        videoId: id,
        thumbnail: cleanThumb,
        reason: track.genre ? `Discover: ${track.genre}` : 'Discover fresh music'
      });
    }

    // If still under 5, fill any remaining slots from valid candidates without the genre restriction
    if (discoverResults.length < 5) {
      for (const track of discoverCandidatePool) {
        if (discoverResults.length >= 5) break;
        if (!isValidAndDistinct(track)) continue;

        const baseTitle = cleanSongTitle(track.title);
        if (baseTitle && baseTitle.length >= 3) {
          const currentCount = baseTitleCounts.get(baseTitle) || 0;
          if (currentCount >= 1) continue;
        }

        const id = track.id || track.videoId;
        const key = getCanonicalSongKey(track);
        seenIds.add(id);
        if (key) seenKeys.add(key);
        if (baseTitle && baseTitle.length >= 3) {
          baseTitleCounts.set(baseTitle, (baseTitleCounts.get(baseTitle) || 0) + 1);
        }

        const cleanThumb = getCleanTrackThumbnail(track.thumbnail, id);
        discoverResults.push({
          ...track,
          id,
          videoId: id,
          thumbnail: cleanThumb,
          reason: track.genre ? `Discover: ${track.genre}` : 'Discover fresh music'
        });
      }
    }

    // Dynamic Discovery Replenishment: If discoverResults still has fewer than 5 items, fetch additional candidate pools
    if (discoverResults.length < 5) {
      const remainingPools = shuffledPoolIndices.slice(2);
      const extraDiscoveryQueries = [];
      for (const poolIdx of remainingPools) {
        extraDiscoveryQueries.push(...DISCOVERY_QUERY_POOLS[poolIdx]);
      }
      extraDiscoveryQueries.push('greatest songs official music video', 'popular acoustic studio session songs');

      const extraDiscoveryCandidates = await catalogService.fetchDynamicCandidates(extraDiscoveryQueries, 15);
      for (const track of extraDiscoveryCandidates) {
        if (discoverResults.length >= 5) break;
        if (!isValidAndDistinct(track)) continue;

        const baseTitle = cleanSongTitle(track.title);
        if (baseTitle && baseTitle.length >= 3) {
          const currentCount = baseTitleCounts.get(baseTitle) || 0;
          if (currentCount >= 1) continue;
        }

        const id = track.id || track.videoId;
        const key = getCanonicalSongKey(track);
        seenIds.add(id);
        if (key) seenKeys.add(key);
        if (baseTitle && baseTitle.length >= 3) {
          baseTitleCounts.set(baseTitle, (baseTitleCounts.get(baseTitle) || 0) + 1);
        }

        const cleanThumb = getCleanTrackThumbnail(track.thumbnail, id);
        discoverResults.push({
          ...track,
          id,
          videoId: id,
          thumbnail: cleanThumb,
          reason: track.genre ? `Discover: ${track.genre}` : 'Discover fresh music'
        });
      }
    }

    const responsePayload = {
      success: true,
      originalTrack: { id: trackId, title: cleanTitle || title, artist: cleanArtist || artist, detectedLanguage: detectedLang },
      related: relatedResults,
      discover: discoverResults,
      items: [...relatedResults, ...discoverResults]
    };

    similarSongsCache.set(cacheKey, {
      data: responsePayload,
      timestamp: Date.now()
    });

    res.json(responsePayload);
  } catch (err) {
    console.error('[Recommendations Similar Error]:', err.message);
    res.status(500).json({ error: 'Failed to find similar songs: ' + err.message });
  }
});

export default router;
export { handleListeningEvent };

