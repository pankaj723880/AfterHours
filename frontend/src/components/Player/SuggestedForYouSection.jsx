import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Play, Plus, Check, RefreshCw, AlertCircle } from 'lucide-react';
import { getCleanThumbnail, isThumbnailUrlFormatValid, isVideoIdRestricted } from '../../utils/thumbnailValidator';
import { sanitizeTrackMetadata } from '../../utils/mediaSessionManager';
import { CURATED_STATION_TRACKS } from '../../constants/curatedPlaylists';
import { getApiUrl } from '../../utils/apiUrl';
import { getCachedApi, setCachedApi } from '../../utils/apiCache';
import DownloadTrackButton from '../Offline/DownloadTrackButton';

// Client-side in-memory cache keyed by track ID to avoid duplicate network fetches
const suggestionsCache = new Map();
// Global in-flight promises to prevent simultaneous identical fetches
const inFlightRequests = new Map();
// Global 429 rate-limit cooldown timestamp (ms)
let global429CooldownUntil = 0;

/**
 * Generate a resilient offline/catalog fallback list of 10 relevant tracks
 * from CURATED_STATION_TRACKS when network or API rate limits (HTTP 429) hit.
 */
const generateCatalogFallback = (currentSong, extraPool = []) => {
  if (!currentSong) return [];

  const rawCurId = typeof currentSong?.id === 'object' ? currentSong?.id?.videoId : currentSong?.id;
  const curId = String(rawCurId || currentSong?.videoId || currentSong?.youtubeId || '').trim().toLowerCase();
  const curTitle = String(currentSong?.title || '').trim().toLowerCase();
  const cleanCurTitle = curTitle.replace(/[^a-z0-9]/g, '');
  const curArtist = String(currentSong?.artist || currentSong?.channel || '').trim().toLowerCase();
  const curGenre = String(currentSong?.genre || currentSong?.category || currentSong?.mood || '').trim().toLowerCase();

  const allCandidates = [];
  const seenIds = new Set();
  if (curId) seenIds.add(curId);

  try {
    const stationLists = [
      ...(Array.isArray(extraPool) && extraPool.length > 0 ? [['context_pool', extraPool]] : []),
      ...Object.keys(CURATED_STATION_TRACKS || {}).map((k) => [k, CURATED_STATION_TRACKS[k]]),
    ];

    for (const [stationKey, list] of stationLists) {
      if (!Array.isArray(list)) continue;

      for (const item of list) {
        if (!item) continue;
        const itemObjId = typeof item.id === 'object' ? item.id?.videoId : item.id;
        const rawId = String(itemObjId || item.youtubeId || item.videoId || '').trim();
        if (!rawId || seenIds.has(rawId.toLowerCase()) || isVideoIdRestricted(rawId)) continue;

        const rawTitle = String(item.title || '').trim().toLowerCase();
        const cleanTitle = rawTitle.replace(/[^a-z0-9]/g, '');

        // Exclude identical or duplicate title of current playing song
        if (rawTitle === curTitle) continue;
        if (cleanCurTitle.length >= 4 && cleanTitle === cleanCurTitle) continue;

        const rawArtist = String(item.artist || item.channel || '').trim().toLowerCase();

        let score = 0;
        if (curArtist && rawArtist && (rawArtist.includes(curArtist) || curArtist.includes(rawArtist))) {
          score += 20;
        }
        if (curGenre && (stationKey.toLowerCase().includes(curGenre) || curGenre.includes(stationKey.toLowerCase()))) {
          score += 10;
        }

        // Check common words in title
        if (curTitle.length > 3) {
          const words = curTitle.split(/\s+/).filter(w => w.length > 3);
          for (const w of words) {
            if (rawTitle.includes(w)) {
              score += 5;
            }
          }
        }

        // Varied score distribution
        const charSum = rawId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
        score += (charSum % 7);

        allCandidates.push({
          rawItem: item,
          rawId,
          score
        });
        seenIds.add(rawId.toLowerCase());
      }
    }
  } catch (err) {
    console.warn('[SuggestedForYou] Failed to collect catalog tracks for fallback:', err);
  }

  allCandidates.sort((a, b) => b.score - a.score);

  const fallbackTracks = [];
  for (const entry of allCandidates) {
    if (fallbackTracks.length >= 10) break;
    const item = entry.rawItem;
    const songId = entry.rawId;

    const sanitizedMeta = sanitizeTrackMetadata(item.title, item.artist || item.channel);
    const thumb = getCleanThumbnail(item, songId);
    if (!isThumbnailUrlFormatValid(thumb)) continue;

    fallbackTracks.push({
      ...item,
      id: songId,
      videoId: songId,
      title: sanitizedMeta.title,
      artist: sanitizedMeta.artist,
      channel: sanitizedMeta.artist,
      thumbnail: thumb,
      coverArt: thumb,
      duration: item.duration || '3:30',
      url: item.url || `https://www.youtube.com/watch?v=${songId}`
    });
  }

  return fallbackTracks;
};

const getCachedSuggestions = (trackKey) => {
  if (!trackKey) return null;
  if (suggestionsCache.has(trackKey)) {
    return suggestionsCache.get(trackKey);
  }
  const lsCached = getCachedApi(`similar:${trackKey}`, 30 * 60 * 1000);
  if (lsCached?.data && Array.isArray(lsCached.data) && lsCached.data.length > 0 && !lsCached.isStale) {
    suggestionsCache.set(trackKey, lsCached.data);
    return lsCached.data;
  }
  try {
    const raw = sessionStorage.getItem(`loopra_similar_${trackKey}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        suggestionsCache.set(trackKey, parsed);
        return parsed;
      }
    }
  } catch (_) {}
  return null;
};

const setCachedSuggestions = (trackKey, items) => {
  if (!trackKey || !Array.isArray(items)) return;
  suggestionsCache.set(trackKey, items);
  setCachedApi(`similar:${trackKey}`, items);
  try {
    sessionStorage.setItem(`loopra_similar_${trackKey}`, JSON.stringify(items));
  } catch (_) {}
};

export default function SuggestedForYouSection({
  currentSong,
  onPlaySong,
  onAddToQueue,
  queue = [],
  fallbackPool = [],
  isContinuousListening = true,
  onToggleContinuousListening = null,
  onOpenQueue = null,
  onSuggestionsLoaded
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const abortControllerRef = useRef(null);
  const lastFetchedKeyRef = useRef('');

  const onSuggestionsLoadedRef = useRef(onSuggestionsLoaded);
  const currentSongRef = useRef(currentSong);
  const fallbackPoolRef = useRef(fallbackPool);
  useEffect(() => {
    onSuggestionsLoadedRef.current = onSuggestionsLoaded;
    currentSongRef.current = currentSong;
    fallbackPoolRef.current = fallbackPool;
  });

  // Extract clean primitive identifiers to avoid object reference churning
  const rawTrackId = typeof currentSong?.id === 'object' ? currentSong?.id?.videoId : currentSong?.id;
  const trackId = String(rawTrackId || currentSong?.videoId || currentSong?.youtubeId || '').trim();
  const trackTitle = String(currentSong?.title || currentSong?.snippet?.title || '');
  const trackArtist = String(currentSong?.artist || currentSong?.channel || currentSong?.snippet?.channelTitle || '');
  const trackGenre = String(currentSong?.genre || '');
  const trackMood = String(currentSong?.mood || '');
  const trackCategory = String(currentSong?.category || '');
  const trackType = String(currentSong?.songType || currentSong?.type || '');
  const trackMovie = String(currentSong?.movie || currentSong?.album || '');

  const primaryKey = String(trackId || trackTitle || '').trim().toLowerCase();

  // Cooldown countdown timer when rate-limited
  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const timer = setInterval(() => {
      const now = Date.now();
      if (now >= global429CooldownUntil) {
        setCooldownRemaining(0);
        setError(null);
      } else {
        setCooldownRemaining(Math.ceil((global429CooldownUntil - now) / 1000));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownRemaining]);

  const fetchSuggestions = useCallback((forceRefresh = false) => {
    if (!primaryKey) {
      setSuggestions([]);
      setLoading(false);
      setError(null);
      return;
    }

    // 1. Check in-memory / session cache unless forced
    if (!forceRefresh) {
      const cachedList = getCachedSuggestions(primaryKey);
      if (cachedList && cachedList.length > 0) {
        setSuggestions(cachedList);
        setLoading(false);
        setError(null);
        if (typeof onSuggestionsLoadedRef.current === 'function') {
          onSuggestionsLoadedRef.current(cachedList);
        }
        return;
      }
    }

    // 2. HTTP 429 Cooldown / Backoff Guard: Stop hammering endpoint when rate-limited
    const now = Date.now();
    if (now < global429CooldownUntil) {
      const remainingSec = Math.max(1, Math.ceil((global429CooldownUntil - now) / 1000));
      setCooldownRemaining(remainingSec);
      setLoading(false);
      // Smoothly fall back to context/curated catalog so suggestions is never stuck empty
      const catalogFallback = generateCatalogFallback(currentSongRef.current, fallbackPoolRef.current);
      if (catalogFallback.length > 0) {
        setSuggestions(catalogFallback);
        setError(null);
        if (typeof onSuggestionsLoadedRef.current === 'function') {
          onSuggestionsLoadedRef.current(catalogFallback);
        }
        return;
      }
      setError(`Rate limit reached. Please wait ${remainingSec}s before retrying.`);
      return;
    }

    // 3. In-flight guard: If an identical request for this primaryKey is already running, await it
    if (inFlightRequests.has(primaryKey)) {
      setLoading(true);
      inFlightRequests.get(primaryKey)
        .then((items) => {
          if (items && Array.isArray(items)) {
            setSuggestions(items);
            setError(null);
            if (typeof onSuggestionsLoadedRef.current === 'function') {
              onSuggestionsLoadedRef.current(items);
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          setLoading(false);
        });
      return;
    }

    // Cancel any previous in-flight request when track changes or retries
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    const timeoutId = setTimeout(() => abortController.abort(), 7000);

    // Zero perceived lag: immediately populate from context/curated fallback while live API resolves
    if (!forceRefresh) {
      const instantFallback = generateCatalogFallback(currentSongRef.current, fallbackPoolRef.current);
      if (instantFallback.length > 0) {
        setSuggestions((prev) => (prev.length > 0 ? prev : instantFallback));
      }
    }

    setLoading(true);
    setError(null);

    const params = new URLSearchParams({
      trackId,
      title: trackTitle,
      artist: trackArtist,
      genre: trackGenre
    });
    if (trackMood) params.set('mood', trackMood);
    if (trackCategory) params.set('category', trackCategory);
    if (trackType) params.set('songType', trackType);
    if (trackMovie) params.set('movie', trackMovie);
    if (forceRefresh) {
      params.set('refresh', 'true');
    }

    const endpointUrl = getApiUrl(`/api/recommendations/similar?${params.toString()}`);

    const fetchPromise = fetch(endpointUrl, { signal: abortController.signal })
      .then(async (res) => {
        if (res.status === 429) {
          const retryHeader = res.headers.get('Retry-After');
          const retrySec = retryHeader ? parseInt(retryHeader, 10) : 60;
          const cooldownMs = (isNaN(retrySec) || retrySec <= 0 ? 60 : Math.min(retrySec, 120)) * 1000;
          global429CooldownUntil = Date.now() + cooldownMs;
          setCooldownRemaining(Math.ceil(cooldownMs / 1000));

          // Return fallback immediately to avoid throwing error and leaving UI blank
          const catalogFallback = generateCatalogFallback(currentSongRef.current, fallbackPoolRef.current);
          if (catalogFallback.length > 0) {
            return { items: catalogFallback, _isFallback: true };
          }
          throw new Error(`RATE_LIMIT_${Math.ceil(cooldownMs / 1000)}`);
        }
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json();
      })
      .then((data) => {
        if (data && (Array.isArray(data.related) || Array.isArray(data.items))) {
          // If already fallback
          if (data._isFallback && Array.isArray(data.items)) {
            setSuggestions(data.items);
            setError(null);
            if (typeof onSuggestionsLoadedRef.current === 'function') {
              onSuggestionsLoadedRef.current(data.items);
            }
            return data.items;
          }

          // Normalize current playing track properties for strict exclusion
          const currentId = String(trackId).toLowerCase().trim();
          const currentTitleLower = String(trackTitle).toLowerCase().trim();
          const cleanCurTitle = currentTitleLower.replace(/[^a-z0-9]/g, '');

          const seenIds = new Set();
          if (currentId) seenIds.add(currentId);
          const baseTitleVariantCounts = new Map();

          const sanitizeGroup = (rawList) => {
            const cleaned = [];
            for (const item of (rawList || [])) {
              const rawItemId = typeof item?.id === 'object' ? item?.id?.videoId : item?.id;
              const id = String(rawItemId || item?.videoId || item?.youtubeId || '').trim();
              if (!id || seenIds.has(id.toLowerCase()) || isVideoIdRestricted(id)) continue;

              const itemTitleLower = String(item.title || '').toLowerCase().trim();
              const cleanItemTitle = itemTitleLower.replace(/[^a-z0-9]/g, '');

              // Exclude identical titles or duplicate uploads of the current song
              if (itemTitleLower === currentTitleLower) continue;
              if (cleanCurTitle.length >= 4 && cleanItemTitle === cleanCurTitle) continue;
              if (cleanCurTitle.length >= 4 && itemTitleLower.includes(currentTitleLower)) continue;

              // Deduplication & variant capping: Avoid flooding multiple versions/remixes of the same song
              const rootTitle = cleanItemTitle.slice(0, 15);
              if (rootTitle.length >= 4) {
                const count = baseTitleVariantCounts.get(rootTitle) || 0;
                if (count >= 1) continue;
              }

              const thumb = getCleanThumbnail(item, id);
              if (!isThumbnailUrlFormatValid(thumb)) continue;

              const meta = sanitizeTrackMetadata(item.title, item.artist || item.channel);

              seenIds.add(id.toLowerCase());
              if (rootTitle.length >= 4) {
                baseTitleVariantCounts.set(rootTitle, (baseTitleVariantCounts.get(rootTitle) || 0) + 1);
              }
              cleaned.push({
                ...item,
                id,
                videoId: id,
                title: meta.title,
                artist: meta.artist,
                channel: meta.artist,
                thumbnail: thumb,
                coverArt: thumb,
                duration: item.duration || '3:30',
                url: item.url || `https://www.youtube.com/watch?v=${id}`
              });
            }
            return cleaned;
          };

          // Group 1: Exactly 5 songs related to currently playing song
          const rawRelated = data.related || (data.items || []).slice(0, 5);
          let validRelated = sanitizeGroup(rawRelated).slice(0, 5);

          // Group 2: Exactly 5 diverse Discover Mix songs (deduplicated against Group 1 and current track)
          const rawDiscover = data.discover || (data.items || []).slice(5);
          let validDiscover = sanitizeGroup(rawDiscover).slice(0, 5);

          // Backfill if needed
          if (validRelated.length + validDiscover.length < 10 && Array.isArray(data.items)) {
            const extraCandidates = sanitizeGroup(data.items);
            for (const candidate of extraCandidates) {
              if (validRelated.length < 5) {
                validRelated.push(candidate);
              } else if (validDiscover.length < 5) {
                validDiscover.push(candidate);
              }
              if (validRelated.length + validDiscover.length >= 10) break;
            }
          }

          // Progressive rendering: immediately publish validated suggestions
          let combined = [...validRelated, ...validDiscover];

          // If still less than 10, fill from context/curated catalog fallback
          if (combined.length < 10) {
            const fallbackList = generateCatalogFallback(currentSongRef.current, fallbackPoolRef.current);
            for (const fb of fallbackList) {
              const fbId = String(fb.id || fb.videoId || '').toLowerCase().trim();
              if (fbId && !seenIds.has(fbId)) {
                seenIds.add(fbId);
                combined.push(fb);
              }
              if (combined.length >= 10) break;
            }
          }

          setCachedSuggestions(primaryKey, combined);
          setSuggestions(combined);
          setError(null);

          if (typeof onSuggestionsLoadedRef.current === 'function') {
            onSuggestionsLoadedRef.current(combined);
          }
          return combined;
        } else {
          const catalogFallback = generateCatalogFallback(currentSongRef.current, fallbackPoolRef.current);
          if (catalogFallback.length > 0) {
            setSuggestions(catalogFallback);
            setError(null);
            if (typeof onSuggestionsLoadedRef.current === 'function') {
              onSuggestionsLoadedRef.current(catalogFallback);
            }
            return catalogFallback;
          }
          setSuggestions([]);
          return [];
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        const catalogFallback = generateCatalogFallback(currentSongRef.current, fallbackPoolRef.current);
        if (catalogFallback.length > 0) {
          setSuggestions(catalogFallback);
          setError(null);
          if (typeof onSuggestionsLoadedRef.current === 'function') {
            try {
              Promise.resolve(onSuggestionsLoadedRef.current(catalogFallback)).catch(() => {});
            } catch (_) {}
          }
        } else if (typeof err?.message === 'string' && err.message.startsWith('RATE_LIMIT_')) {
          const sec = err.message.replace('RATE_LIMIT_', '');
          setError(`Rate limit reached. Please wait ${sec}s before retrying.`);
        } else {
          console.warn('[SuggestedForYou] Failed to fetch suggestions:', err?.message || 'Unknown error');
          setError('Failed to load suggestions');
        }
      })
      .finally(() => {
        clearTimeout(timeoutId);
        inFlightRequests.delete(primaryKey);
        setLoading(false);
      });

    inFlightRequests.set(primaryKey, fetchPromise);
  }, [primaryKey, trackId, trackTitle, trackArtist, trackGenre, trackMood, trackCategory, trackType, trackMovie]);

  // Clean effect driven strictly by primary primitive key changes
  useEffect(() => {
    if (!primaryKey) {
      setSuggestions([]);
      setLoading(false);
      setError(null);
      return;
    }

    if (lastFetchedKeyRef.current === primaryKey && suggestions.length > 0) {
      return;
    }
    lastFetchedKeyRef.current = primaryKey;

    fetchSuggestions(false);

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [primaryKey, fetchSuggestions]);

  if (!currentSong) {
    return null;
  }

  return (
    <section
      aria-label="Suggested Songs"
      className="w-full mt-6 pt-5 border-t border-white/10 shrink-0 select-none pb-12 sm:pb-8"
    >
      <div className="flex items-center justify-between px-1 mb-3">
        <div className="flex items-center gap-2">
          <h3 className="text-xs sm:text-sm font-bold text-white tracking-wide">
            Suggested Songs
          </h3>
          {loading && (
            <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-ping" />
          )}
        </div>
        <div className="flex items-center gap-2">
          {typeof onToggleContinuousListening === 'function' && (
            <button
              type="button"
              onClick={onToggleContinuousListening}
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition cursor-pointer ${
                isContinuousListening
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                  : 'bg-neutral-800 border-neutral-700 text-neutral-400 hover:text-white'
              }`}
              title="Toggle Continuous Autoplay"
            >
              {isContinuousListening ? 'Autoplay ON' : 'Autoplay OFF'}
            </button>
          )}
          {typeof onOpenQueue === 'function' && (
            <button
              type="button"
              onClick={onOpenQueue}
              className="md:hidden px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/5 hover:bg-white/10 text-neutral-300 border border-white/10 transition cursor-pointer"
              title="View Up Next Queue"
            >
              Up Next ({queue.length})
            </button>
          )}
          {suggestions.length > 0 && !loading && (
            <span className="text-[10px] text-neutral-400 font-medium">
              {suggestions.length} tracks
            </span>
          )}
          <button
            type="button"
            onClick={() => fetchSuggestions(true)}
            disabled={loading || cooldownRemaining > 0}
            className="p-1 rounded-md text-neutral-400 hover:text-white hover:bg-white/5 transition disabled:opacity-50"
            title={cooldownRemaining > 0 ? `Rate limit cooldown active (${cooldownRemaining}s)` : "Refresh suggestions"}
            aria-label="Refresh suggestions"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Single vertical list - suggestions, one below another */}
      <div className="flex flex-col gap-2 w-full">
        {loading && suggestions.length === 0 ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="w-full p-2 rounded-xl bg-neutral-900/60 border border-white/5 animate-pulse flex items-center gap-3"
            >
              <div className="w-11 h-11 rounded-lg bg-neutral-800 shrink-0" />
              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="w-3/4 h-3 bg-neutral-800 rounded" />
                <div className="w-1/2 h-2.5 bg-neutral-800/60 rounded" />
              </div>
              <div className="w-8 h-8 rounded-lg bg-neutral-800 shrink-0" />
            </div>
          ))
        ) : !loading && suggestions.length === 0 ? (
          <div className="w-full p-4 rounded-xl bg-neutral-900/40 border border-white/5 flex flex-col items-center justify-center text-center gap-2 my-1">
            <AlertCircle className="w-5 h-5 text-neutral-500" />
            <p className="text-xs text-neutral-400">
              {error ? error : 'No relevant suggestions available'}
            </p>
            <button
              type="button"
              onClick={() => fetchSuggestions(true)}
              disabled={cooldownRemaining > 0}
              className="mt-1 px-3 py-1 text-[11px] font-medium text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-lg transition disabled:opacity-50"
            >
              {cooldownRemaining > 0 ? `Wait ${cooldownRemaining}s` : 'Try Again'}
            </button>
          </div>
        ) : (
          suggestions.map((song) => {
            const songId = song.id || song.videoId;
            const inQueue = queue.some((s) => (s.id || s.videoId) === songId);

            return (
              <div
                key={songId}
                onClick={() => {
                  if (typeof onPlaySong === 'function') {
                    try {
                      Promise.resolve(onPlaySong(song)).catch(() => {});
                    } catch (_) {}
                  }
                }}
                className="group relative w-full p-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800/90 border border-white/5 hover:border-amber-500/40 transition-all duration-150 cursor-pointer shadow-sm hover:shadow-md flex items-center gap-3 active:scale-[0.99]"
                title={`Play "${song.title}"`}
              >
                {/* Small square song artwork with overlay play button */}
                <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-lg overflow-hidden bg-neutral-800 shrink-0 border border-white/5 shadow-inner">
                  <img
                    src={song.thumbnail}
                    alt={song.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Play className="w-4 h-4 text-amber-400 fill-current" />
                  </div>
                </div>

                {/* Song Title & Artist Name */}
                <div className="min-w-0 flex-1 pr-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h4 className="text-xs sm:text-sm font-semibold text-white truncate group-hover:text-amber-400 transition">
                      {song.title}
                    </h4>
                    <div onClick={(e) => e.stopPropagation()}>
                      <DownloadTrackButton track={song} variant="badge" />
                    </div>
                  </div>
                  <p className="text-[11px] sm:text-xs text-neutral-400 truncate mt-0.5">
                    {song.artist || song.channel || 'Artist'}
                  </p>
                </div>

                {/* Action button: Add to Queue */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (typeof onAddToQueue === 'function') {
                      try {
                        Promise.resolve(onAddToQueue(song, e)).catch(() => {});
                      } catch (_) {}
                    }
                  }}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition cursor-pointer shrink-0 border ${
                    inQueue
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-white/5 hover:bg-white/15 text-neutral-300 hover:text-white border-white/5 hover:border-white/10'
                  }`}
                  title={inQueue ? 'In Queue' : 'Add to Queue'}
                  aria-label={inQueue ? 'In Queue' : 'Add to Queue'}
                >
                  {inQueue ? (
                    <Check className="w-4 h-4 text-amber-400 stroke-[2.5]" />
                  ) : (
                    <Plus className="w-4 h-4 text-neutral-300 group-hover:text-amber-400" />
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
