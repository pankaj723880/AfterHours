import mongoose from 'mongoose';
import User from '../models/User.js';
import UserMusicPreference from '../models/UserMusicPreference.js';
import { recommendationEngine, getTimeOfDayContext } from './recommendationEngine.js';
import { personalizedFeedService, detectTrackLanguage } from './personalizedFeedService.js';
import { getCanonicalSongKey } from './recommendationHistoryService.js';
import { CORE_CATALOG_TRACKS } from './catalogService.js';

const HOME_FEED_TTL_MS = 20 * 60 * 1000; // 20 minutes
const HOME_FEED_MAX_CACHE = 500;
const AI_ENGINE_TIMEOUT_MS = 3500;
const ANTI_REPEAT_HOURS = 3;

const unifiedHomeCache = new Map();

/**
 * Builds a compact taste summary instead of passing raw full history arrays to AI/rankers.
 */
export function buildCompactUserTaste(userDoc = null, prefDoc = null) {
  const rawHistory = Array.isArray(userDoc?.history) ? userDoc.history : [];
  const rawLikes = Array.isArray(userDoc?.likedSongs) ? userDoc.likedSongs : [];
  const prefRecent = Array.isArray(prefDoc?.recentTracks) ? prefDoc.recentTracks : [];

  const recentTracks = (rawHistory.length > 0 ? rawHistory : prefRecent)
    .slice(0, 15)
    .map((t) => ({
      id: t?.id || t?.videoId || t?.trackId || '',
      title: t?.title || '',
      artist: t?.artist || t?.channel || '',
    }))
    .filter((t) => t.id || t.title);

  const artistCounts = new Map();
  for (const a of (prefDoc?.topArtists || [])) {
    if (a?.name) artistCounts.set(a.name, (artistCounts.get(a.name) || 0) + (a.score || 10));
  }
  for (const t of [...rawHistory.slice(0, 20), ...rawLikes.slice(0, 20)]) {
    const artist = (t?.artist || t?.channel || '').trim();
    if (artist) artistCounts.set(artist, (artistCounts.get(artist) || 0) + 1);
  }
  const topArtists = Array.from(artistCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name]) => name);

  const langCounts = new Map();
  for (const l of (prefDoc?.preferredLanguages || [])) {
    if (l?.name) langCounts.set(l.name, (langCounts.get(l.name) || 0) + (l.score || 5));
  }
  for (const t of recentTracks) {
    const lang = detectTrackLanguage(t.title, t.artist);
    langCounts.set(lang, (langCounts.get(lang) || 0) + 1);
  }
  const topLanguages = Array.from(langCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);

  return {
    recentTracks,
    topArtists,
    topLanguages: topLanguages.length > 0 ? topLanguages : ['hindi', 'english'],
    likesCount: rawLikes.length,
    recentLikes: rawLikes.slice(0, 5).map((t) => ({
      id: t?.id || t?.videoId || '',
      title: t?.title || '',
      artist: t?.artist || t?.channel || '',
    })),
  };
}

/**
 * Prevents one artist from dominating a shelf and removes duplicate tracks.
 */
export function applyArtistDiversity(tracks = [], maxPerArtist = 2, limit = 12) {
  const result = [];
  const seenKeys = new Set();
  const artistCounts = new Map();

  for (const track of tracks) {
    if (!track) continue;
    const id = track.id || track.videoId;
    if (!id) continue;
    const key = getCanonicalSongKey(track) || id;
    if (seenKeys.has(key)) continue;

    const artist = (track.artist || track.channel || 'unknown').toLowerCase().trim();
    const count = artistCounts.get(artist) || 0;
    if (count >= maxPerArtist) continue;

    seenKeys.add(key);
    artistCounts.set(artist, count + 1);
    result.push({ ...track, id, videoId: track.videoId || id });
    if (result.length >= limit) break;
  }
  return result;
}

/**
 * Excludes tracks played within the last `ANTI_REPEAT_HOURS` hours unless pool would become empty.
 */
export function filterRecentlyPlayed(tracks = [], recentIdsSet = new Set()) {
  if (!recentIdsSet || recentIdsSet.size === 0) return tracks;
  const filtered = tracks.filter((t) => {
    const id = t?.id || t?.videoId;
    return id && !recentIdsSet.has(id);
  });
  return filtered.length >= 4 ? filtered : tracks;
}

const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('AI engine timeout')), ms)),
  ]);

export const homeFeedService = {
  _cache: unifiedHomeCache,

  invalidateHomeFeed(userId = null, guestId = null) {
    const uid = userId ? String(userId) : null;
    const gid = guestId ? String(guestId) : null;
    if (!uid && !gid) return 0;
    let removed = 0;
    for (const key of unifiedHomeCache.keys()) {
      if ((uid && key.startsWith(`u:${uid}:`)) || (gid && key.startsWith(`g:${gid}:`))) {
        unifiedHomeCache.delete(key);
        removed++;
      }
    }
    return removed;
  },

  async getUnifiedHomeFeed({ userId = null, guestId = null, limit = 12, forceRefresh = false, mood = '', languages = '', _aiEngineOverride = null } = {}) {
    const timeCtx = getTimeOfDayContext();
    const principalKey = userId ? `u:${String(userId)}` : (guestId ? `g:${String(guestId)}` : 'anon');
    const filterKey = `${String(mood || '').toLowerCase()}:${String(languages || '').toLowerCase()}`;
    const cacheKey = `${principalKey}:${timeCtx.period}:${limit}:${filterKey}`;

    if (!forceRefresh) {
      const cached = unifiedHomeCache.get(cacheKey);
      if (cached && Date.now() - cached.cachedAt < HOME_FEED_TTL_MS) {
        return { ...cached.payload, cached: true };
      }
    }

    // 1. Load compact user profile & preferences (lean + projected)
    let userDoc = null;
    let prefDoc = null;
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      try {
        if (userId && mongoose.Types.ObjectId.isValid(String(userId))) {
          userDoc = await User.findById(userId)
            .select('history likedSongs preferredTheme')
            .lean()
            .maxTimeMS(2500);
        }
        const prefQuery = userId ? { userId } : (guestId ? { guestId } : null);
        if (prefQuery) {
          prefDoc = await UserMusicPreference.findOne(prefQuery).lean().maxTimeMS(2500);
        }
      } catch (_) {}
    }

    const taste = buildCompactUserTaste(userDoc, prefDoc);

    // 2. Jump Back In (Last 6 played tracks — instant load, zero AI call)
    const jumpBackIn = applyArtistDiversity(taste.recentTracks.slice(0, 6), 2, 6);
    const isColdStart = jumpBackIn.length === 0 && taste.likesCount === 0;
    const selectedLangs = String(languages || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const selectedMood = String(mood || '').trim().toLowerCase();

    // Anti-repeat set (tracks played in last few hours)
    const cutoff = Date.now() - ANTI_REPEAT_HOURS * 3600 * 1000;
    const recentPlayIds = new Set(jumpBackIn.map((t) => t.id));
    for (const rt of (prefDoc?.recentTracks || [])) {
      if (rt?.trackId && (!rt.playedAt || new Date(rt.playedAt).getTime() >= cutoff)) {
        recentPlayIds.add(rt.trackId);
      }
    }

    // 3. Base catalog & trending/regional pool (zero YouTube quota)
    const baseFeed = await personalizedFeedService.getPersonalizedHomeFeed({
      userId,
      guestId,
      limit: Math.max(limit, 12),
      forceRefresh,
    });

    const baseCandidates = [
      ...(baseFeed?.trendingSongs || []),
      ...(baseFeed?.popularAlbums || []),
      ...(baseFeed?.popularRadio || []),
      ...CORE_CATALOG_TRACKS.map((t) => ({ ...t, videoId: t.id })),
    ];

    // 4. Single AI Engine call (with strict timeout & rule-based fallback)
    let aiRecs = null;
    let aiFallbackUsed = false;
    const aiEngine = _aiEngineOverride || recommendationEngine;

    if (!isColdStart && userId && aiEngine?.getPersonalizedRecommendations) {
      try {
        aiRecs = await withTimeout(
          aiEngine.getPersonalizedRecommendations(userId, { forceRefresh }),
          AI_ENGINE_TIMEOUT_MS
        );
      } catch (_) {
        aiFallbackUsed = true;
      }
    } else if (!isColdStart) {
      aiFallbackUsed = true;
    }

    // 5. Assemble Time & Mood Mix (respects optional cold-start mood/language chips)
    const activeLangs = selectedLangs.length > 0 ? selectedLangs : taste.topLanguages;
    const moodKeywords = new Set([
      ...timeCtx.preferredMoods,
      ...timeCtx.preferredGenres,
      ...(selectedMood ? [selectedMood] : []),
    ]);
    const timeScored = [...baseCandidates].sort((a, b) => {
      const aText = `${a.title || ''} ${a.genre || ''} ${a.mood || ''}`.toLowerCase();
      const bText = `${b.title || ''} ${b.genre || ''} ${b.mood || ''}`.toLowerCase();
      const aLang = detectTrackLanguage(a.title, a.artist);
      const bLang = detectTrackLanguage(b.title, b.artist);
      const aScore = (activeLangs.includes(aLang) ? 2 : 0) + ([...moodKeywords].some((k) => aText.includes(k)) ? 2 : 0);
      const bScore = (activeLangs.includes(bLang) ? 2 : 0) + ([...moodKeywords].some((k) => bText.includes(k)) ? 2 : 0);
      return bScore - aScore;
    });
    const timeMoodItems = applyArtistDiversity(filterRecentlyPlayed(timeScored, recentPlayIds), 2, limit);

    // 6. Because You Listened To [Last Song / Top Artist]
    const seedTrack = taste.recentTracks[0] || taste.recentLikes[0] || null;
    const seedArtist = seedTrack?.artist || taste.topArtists[0] || null;
    let becauseItems = [];
    if (!isColdStart) {
      const aiBecause = aiRecs?.becauseYouListenedTo?.recommendations || aiRecs?.moreLikeRecent || [];
      if (aiBecause.length > 0) {
        becauseItems = applyArtistDiversity(filterRecentlyPlayed(aiBecause, recentPlayIds), 2, limit);
      } else if (seedArtist) {
        const artistLower = seedArtist.toLowerCase();
        const related = baseCandidates.filter((t) => {
          const text = `${t.artist || ''} ${t.title || ''}`.toLowerCase();
          return text.includes(artistLower) || taste.topLanguages.includes(detectTrackLanguage(t.title, t.artist));
        });
        becauseItems = applyArtistDiversity(filterRecentlyPlayed(related, recentPlayIds), 2, limit);
      }
    }

    // 7. Made For You (2-3 curated mixes)
    const heavyRotation = applyArtistDiversity(
      aiRecs?.madeForYou?.length ? aiRecs.madeForYou : baseCandidates,
      2,
      limit
    );
    const freshPicks = applyArtistDiversity(
      filterRecentlyPlayed(aiRecs?.discover?.length ? aiRecs.discover : (baseFeed?.popularRadio || baseCandidates), recentPlayIds),
      2,
      limit
    );
    const dailyMix = applyArtistDiversity(
      filterRecentlyPlayed(aiRecs?.dailyMix?.length ? aiRecs.dailyMix : timeScored, recentPlayIds),
      2,
      limit
    );

    const madeForYou = [
      { id: 'mix_heavy_rotation', title: 'Heavy Rotation', subtitle: 'Your most played & loved vibes', items: heavyRotation },
      { id: `mix_${timeCtx.period}`, title: timeCtx.label, subtitle: timeCtx.subtitle, items: dailyMix },
      { id: 'mix_fresh_picks', title: 'Fresh Picks', subtitle: 'New discoveries tailored to your taste', items: freshPicks },
    ];

    // 8. Trending & Regional
    const trendingItems = applyArtistDiversity(baseFeed?.trendingSongs || baseCandidates, 2, limit);
    const regionalLanguages = ['Hindi', 'English', 'Punjabi', 'Bhojpuri', 'Lo-fi'];
    const byLanguage = {};
    for (const langLabel of regionalLanguages) {
      const key = langLabel.toLowerCase().replace('-', '');
      const langMatches = baseCandidates.filter((t) => {
        const detected = detectTrackLanguage(t.title, t.artist);
        if (key === 'lofi') return /lo-fi|lofi|chill|slowed/i.test(`${t.title || ''} ${t.mood || ''}`);
        return detected === key;
      });
      byLanguage[langLabel] = applyArtistDiversity(langMatches.length > 0 ? langMatches : trendingItems, 2, 8);
    }

    const coldStartChips = {
      languages: regionalLanguages,
      moods: ['Chill', 'Romantic', 'Acoustic', 'Party', 'Workout', 'Devotional'],
    };

    const visibleSections = {
      jumpBackIn: !isColdStart && jumpBackIn.length > 0,
      becauseYouListened: !isColdStart && becauseItems.length > 0,
      timeMoodMix: true,
      madeForYou: !isColdStart,
      trendingRegional: true,
      coldStartChips: isColdStart,
    };

    const payload = {
      success: true,
      cached: false,
      isColdStart,
      aiFallbackUsed,
      visibleSections,
      coldStartChips,
      compactTaste: taste,
      sections: {
        jumpBackIn: visibleSections.jumpBackIn ? jumpBackIn : [],
        timeMoodMix: {
          period: timeCtx.period,
          label: timeCtx.label,
          subtitle: timeCtx.subtitle,
          items: timeMoodItems,
        },
        becauseYouListened: visibleSections.becauseYouListened
          ? {
              seedTitle: seedTrack?.title || null,
              seedArtist,
              items: becauseItems,
            }
          : null,
        madeForYou: visibleSections.madeForYou ? madeForYou : [],
        trendingRegional: {
          languages: regionalLanguages,
          items: trendingItems,
          byLanguage,
        },
      },
    };

    if (unifiedHomeCache.size >= HOME_FEED_MAX_CACHE) {
      const oldestKey = unifiedHomeCache.keys().next().value;
      if (oldestKey) unifiedHomeCache.delete(oldestKey);
    }
    unifiedHomeCache.set(cacheKey, { cachedAt: Date.now(), payload });

    return payload;
  },
};
