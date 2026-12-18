/**
 * Loopra Lyrics Service
 * Fetches verified synchronized (.lrc) or plain lyrics from LRCLIB open public catalogue.
 * Enforces title/artist/duration matching and supports LRC [offset:] & multi-timestamp lines.
 */

const LYRICS_CACHE = new Map();
const MAX_SYNC_DURATION_DIFF_SEC = 25;

export function parseTrackDurationSec(track) {
  if (!track) return 0;
  if (typeof track.durationSec === 'number' && Number.isFinite(track.durationSec) && track.durationSec > 0) {
    return Math.round(track.durationSec);
  }
  const raw = track.duration || track.seconds;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('PT')) {
      const h = parseInt((trimmed.match(/(\d+)H/) || [])[1] || '0', 10);
      const m = parseInt((trimmed.match(/(\d+)M/) || [])[1] || '0', 10);
      const s = parseInt((trimmed.match(/(\d+)S/) || [])[1] || '0', 10);
      return h * 3600 + m * 60 + s;
    }
    const parts = trimmed.split(':').map((p) => parseInt(p, 10));
    if (parts.length === 2 && parts.every((n) => !Number.isNaN(n))) {
      return parts[0] * 60 + parts[1];
    }
    if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
  }
  return 0;
}

/**
 * Parse LRC format string supporting:
 * - [mm:ss.xx], [m:ss.xxx], [mm:ss:xx]
 * - Multiple timestamps per line: [00:12.00][01:20.00]Chorus
 * - [offset:+/-ms] global LRC offset tag
 */
export function parseLrc(lrcText) {
  if (!lrcText || typeof lrcText !== 'string') return [];
  const lines = lrcText.split(/\r?\n/);
  let offsetSec = 0;

  for (const rawLine of lines) {
    const offsetMatch = rawLine.match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
    if (offsetMatch) {
      const ms = parseInt(offsetMatch[1], 10);
      if (Number.isFinite(ms)) {
        offsetSec = ms / 1000;
      }
    }
  }

  const result = [];
  const tagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const line of lines) {
    const matches = [...line.matchAll(tagRegex)];
    if (matches.length === 0) continue;

    const text = line.replace(tagRegex, '').trim();
    if (!text) continue;

    for (const match of matches) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const fracRaw = match[3] || '0';
      const frac = parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
      const rawTime = minutes * 60 + seconds + frac;
      // Positive LRC [offset:+500] shifts timestamps earlier (500ms sooner)
      const time = Math.max(0, Number((rawTime - offsetSec).toFixed(3)));
      result.push({ time, text });
    }
  }

  return result.sort((a, b) => a.time - b.time);
}

// Clean title of YouTube noise, feat tags, brackets, and common movie/single suffixes
export function cleanTitleForLyrics(rawTitle) {
  if (!rawTitle || typeof rawTitle !== 'string') return '';
  return rawTitle
    .replace(/\s*[\(\[\{][^\)\]\}]*(?:official|audio|video|lyric|lyrics|full song|hd|4k|8k|remix|lofi|slowed|reverb|teaser|trailer|visualizer|short|mashup|jukebox|uhd|music video|feat|ft\.)[^\)\]\}]*[\)\]\}]/gi, '')
    .replace(/\s+(?:feat\.?|ft\.?)\s+.*$/gi, '')
    .replace(/\|.*$/g, '')
    .replace(/-?\s*by\s+.*$/gi, '')
    .replace(/from\s+["'][^"']+["']/gi, '')
    .replace(/\s*-\s*(?:official|audio|video|lyrics?|full song).*$/gi, '')
    .replace(/[^\w\s\u0900-\u097F'-]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const normalizeTokenSet = (str = '') =>
  new Set(
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );

/**
 * Selects the best LRCLIB match using title similarity, artist match, and duration proximity.
 * Flags `syncMismatch` if duration differs by > 25s (or > 20%) so plain lyrics are shown instead of drifting sync.
 */
export function selectBestLyricsMatch(candidates = [], trackName = '', cleanArtist = '', trackDurationSec = 0) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;

  const targetTitleTokens = normalizeTokenSet(trackName);
  const targetArtistTokens = normalizeTokenSet(cleanArtist);

  let bestEntry = null;
  let bestScore = -Infinity;

  for (const item of candidates) {
    if (!item || (!item.syncedLyrics && !item.plainLyrics)) continue;

    let score = 0;
    const itemTitleTokens = normalizeTokenSet(item.trackName || item.name || '');
    const itemArtistTokens = normalizeTokenSet(item.artistName || '');

    let titleOverlap = 0;
    for (const tok of targetTitleTokens) {
      if (itemTitleTokens.has(tok)) titleOverlap++;
    }
    if (targetTitleTokens.size > 0) {
      score += (titleOverlap / targetTitleTokens.size) * 50;
    }

    let artistOverlap = 0;
    for (const tok of targetArtistTokens) {
      if (itemArtistTokens.has(tok)) artistOverlap++;
    }
    if (targetArtistTokens.size > 0) {
      score += (artistOverlap / targetArtistTokens.size) * 30;
    }

    if (item.syncedLyrics) score += 15;

    const itemDur = Number(item.duration || 0);
    if (trackDurationSec > 0 && itemDur > 0) {
      const diff = Math.abs(itemDur - trackDurationSec);
      if (diff <= 5) score += 25;
      else if (diff <= 12) score += 10;
      else if (diff <= MAX_SYNC_DURATION_DIFF_SEC) score -= 5;
      else score -= 40;
    }

    if (score > bestScore) {
      bestScore = score;
      bestEntry = item;
    }
  }

  if (!bestEntry) return null;

  const lrcDurationSec = Number(bestEntry.duration || 0);
  const durationDiffSec =
    trackDurationSec > 0 && lrcDurationSec > 0 ? Math.abs(lrcDurationSec - trackDurationSec) : 0;
  const maxAllowedDiff =
    trackDurationSec > 0 ? Math.max(MAX_SYNC_DURATION_DIFF_SEC, Math.round(trackDurationSec * 0.2)) : MAX_SYNC_DURATION_DIFF_SEC;
  const syncMismatch = Boolean(
    bestEntry.syncedLyrics &&
      trackDurationSec > 0 &&
      lrcDurationSec > 0 &&
      durationDiffSec > maxAllowedDiff
  );

  const parsedLines = bestEntry.syncedLyrics && !syncMismatch ? parseLrc(bestEntry.syncedLyrics) : [];
  const isSynced = parsedLines.length > 0 && !syncMismatch;
  const fallbackPlain =
    bestEntry.plainLyrics ||
    (bestEntry.syncedLyrics ? bestEntry.syncedLyrics.replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, '').trim() : null);

  return {
    isSynced,
    syncMismatch,
    durationDiffSec,
    lrcDurationSec,
    plainLyrics: fallbackPlain || null,
    syncedLines: parsedLines,
    trackName: bestEntry.trackName || trackName,
    artistName: bestEntry.artistName || cleanArtist,
  };
}

export async function fetchLyrics(track, customQuery = null, forceRefresh = false) {
  if (!track || (!track.title && !customQuery)) return null;

  const trackName = customQuery ? customQuery.trim() : cleanTitleForLyrics(track.title);
  const artistName = String(track.artist || track.channel || '');
  const cleanArtist = artistName.replace(/vevo|official|channel|topic|records/gi, '').trim();
  const trackDurationSec = parseTrackDurationSec(track);
  const cacheKey = `${trackName}_${cleanArtist}_${trackDurationSec}`.toLowerCase();

  if (!forceRefresh && LYRICS_CACHE.has(cacheKey)) {
    return LYRICS_CACHE.get(cacheKey);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6500);

    // 1. Direct get attempt with track_name, artist_name, and optional duration
    if (!customQuery && cleanArtist.length > 2 && !cleanArtist.toLowerCase().includes('unknown')) {
      try {
        const params = new URLSearchParams({
          track_name: trackName,
          artist_name: cleanArtist,
        });
        if (trackDurationSec > 0) {
          params.set('duration', String(trackDurationSec));
        }
        const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          clearTimeout(timeout);
          const data = await res.json();
          const matched = selectBestLyricsMatch([data], trackName, cleanArtist, trackDurationSec);
          if (matched) {
            const payload = { ...matched, source: 'LRCLIB Verified' };
            LYRICS_CACHE.set(cacheKey, payload);
            return payload;
          }
        }
      } catch (_) {
        // Fall through to search query
      }
    }

    // 2. Search query fallback with metadata + duration scoring
    const searchQuery = customQuery || `${trackName} ${cleanArtist}`.trim();
    const searchRes = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(searchQuery)}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (searchRes.ok) {
      const searchData = await searchRes.json();
      const matched = selectBestLyricsMatch(searchData, trackName, cleanArtist, trackDurationSec);
      if (matched) {
        const payload = { ...matched, source: 'LRCLIB Public Catalogue' };
        LYRICS_CACHE.set(cacheKey, payload);
        return payload;
      }
    }

    // 3. Fallback search with trackName alone if artist was combined
    if (trackName.length > 2 && !customQuery) {
      const singleSearch = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(trackName)}`);
      if (singleSearch.ok) {
        const singleData = await singleSearch.json();
        const matched = selectBestLyricsMatch(singleData, trackName, cleanArtist, trackDurationSec);
        if (matched) {
          const payload = { ...matched, source: 'LRCLIB Public Catalogue' };
          LYRICS_CACHE.set(cacheKey, payload);
          return payload;
        }
      }
    }
  } catch (err) {
    console.warn('[Lyrics Service] Fetch notice:', err.message);
  }

  return null;
}
