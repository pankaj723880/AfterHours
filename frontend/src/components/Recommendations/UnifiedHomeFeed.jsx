import { useState, useEffect, useCallback } from 'react';
import { Play, Pause, Sparkles, Clock, Radio, ListPlus, RefreshCw } from 'lucide-react';
import { getApiUrl } from '../../utils/apiUrl';
import { getCachedApi, setCachedApi } from '../../utils/apiCache';

const HOME_FEED_CLIENT_TTL_MS = 15 * 60 * 1000; // 15 minutes
let homeFeed404CooldownUntil = 0;

const getGuestId = () => {
  try {
    let gid = localStorage.getItem('loopra_guest_id');
    if (!gid) {
      gid = `guest_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('loopra_guest_id', gid);
    }
    return gid;
  } catch {
    return 'guest_default';
  }
};

function TrackCard({ track, shelfItems, currentSongId, isPlaying, onPlayTrack, onAddToQueue }) {
  const id = track?.id || track?.videoId;
  const active = Boolean(currentSongId && id === currentSongId);
  const thumb = track?.thumbnail || track?.image || (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '/loopra-logo.png');

  return (
    <div
      onClick={() => onPlayTrack?.(track, shelfItems)}
      className="group shrink-0 w-36 sm:w-44 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] hover:border-amber-500/30 p-2.5 transition-all cursor-pointer select-none"
    >
      <div className="relative aspect-square rounded-xl overflow-hidden bg-neutral-900 mb-2.5">
        <img
          src={thumb}
          alt={track?.title || 'Track'}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlayTrack?.(track, shelfItems);
          }}
          aria-label={`Play ${track?.title || 'track'}`}
          className={`absolute bottom-2 right-2 w-9 h-9 rounded-full flex items-center justify-center shadow-lg transition-all ${
            active
              ? 'bg-amber-400 text-black opacity-100 scale-100'
              : 'bg-amber-500 text-black opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0'
          }`}
        >
          {active && isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>
      </div>
      <p className={`text-xs sm:text-sm font-semibold truncate ${active ? 'text-amber-400' : 'text-white'}`}>
        {track?.title || 'Untitled Track'}
      </p>
      <div className="flex items-center justify-between gap-1 mt-0.5">
        <p className="text-[11px] text-neutral-400 truncate">
          {track?.artist || track?.channel || 'Unknown Artist'}
        </p>
        {onAddToQueue && (
          <button
            type="button"
            onClick={(e) => onAddToQueue(track, e)}
            title="Add to Queue"
            aria-label={`Add ${track?.title || 'track'} to queue`}
            className="text-neutral-500 hover:text-amber-400 p-1 rounded-lg transition-colors shrink-0"
          >
            <ListPlus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

function ShelfSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-14 rounded-xl bg-white/[0.04] border border-white/[0.06]" />
        ))}
      </div>
      <div className="space-y-3">
        <div className="h-5 w-48 rounded-lg bg-white/[0.06]" />
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="shrink-0 w-36 sm:w-44 h-48 rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function UnifiedHomeFeed({
  authToken = null,
  currentSong = null,
  isPlaying = false,
  onPlayTrack,
  onAddToQueue,
}) {
  const [selectedLang, setSelectedLang] = useState('All');
  const [selectedMood, setSelectedMood] = useState('');

  const cacheKey = `home_feed:${authToken ? 'auth' : getGuestId()}:${selectedMood}:${selectedLang}`;
  const initialCached = getCachedApi(cacheKey, HOME_FEED_CLIENT_TTL_MS);

  const [feed, setFeed] = useState(() => initialCached?.data || null);
  const [loading, setLoading] = useState(() => !initialCached?.data);

  const currentSongId = currentSong?.id || currentSong?.videoId || null;

  const fetchFeedPayload = useCallback(
    async ({ forceRefresh = false, mood = selectedMood, lang = selectedLang } = {}) => {
      const params = new URLSearchParams({ limit: '12' });
      if (forceRefresh) params.set('refresh', 'true');
      if (mood) params.set('mood', mood);
      if (lang && lang !== 'All') params.set('languages', lang);

      const headers = {
        Accept: 'application/json',
        'X-Guest-ID': getGuestId(),
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      let data = null;
      if (Date.now() >= homeFeed404CooldownUntil) {
        const res = await fetch(getApiUrl(`/api/home-feed?${params.toString()}`), { headers });
        if (res.ok) {
          data = await res.json();
        } else if (res.status === 404) {
          homeFeed404CooldownUntil = Date.now() + 5 * 60 * 1000;
        }
      }

      // Fallback to /api/recommendations/home-feed if /api/home-feed is 404 or not yet deployed
      if (!data?.success) {
        const fbRes = await fetch(getApiUrl(`/api/recommendations/home-feed?${params.toString()}`), { headers });
        if (fbRes.ok) {
          const fb = await fbRes.json();
          if (fb?.success) {
            data = {
              success: true,
              isColdStart: !fb.hasPersonalization,
              visibleSections: {
                jumpBackIn: false,
                becauseYouListened: false,
                timeMoodMix: true,
                madeForYou: Array.isArray(fb.popularAlbums) && fb.popularAlbums.length > 0,
                trendingRegional: true,
              },
              coldStartChips: { moods: ['Chill', 'Romantic', 'Acoustic', 'Party', 'Workout', 'Devotional'] },
              sections: {
                jumpBackIn: [],
                timeMoodMix: {
                  period: fb.timeSlot || 'evening',
                  label: 'Curated For Your Vibe',
                  subtitle: 'Personalized from cached catalog',
                  items: fb.popularRadio || fb.trendingSongs || [],
                },
                becauseYouListened: null,
                madeForYou: fb.popularAlbums?.length
                  ? [{ id: 'mix_popular_albums', title: 'Popular Albums & Mixes', subtitle: 'Curated hits', items: fb.popularAlbums }]
                  : [],
                trendingRegional: {
                  languages: ['Hindi', 'English', 'Punjabi', 'Bhojpuri', 'Lo-fi'],
                  items: fb.trendingSongs || [],
                  byLanguage: {},
                },
              },
            };
          }
        }
      }

      if (data?.success) {
        setCachedApi(`home_feed:${authToken ? 'auth' : getGuestId()}:${mood}:${lang}`, data);
        return data;
      }
      return null;
    },
    [authToken, selectedMood, selectedLang]
  );

  const handleManualRefresh = async () => {
    setLoading(true);
    try {
      const data = await fetchFeedPayload({ forceRefresh: true });
      if (data) setFeed(data);
    } catch {
      // Keep previous feed
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const cached = getCachedApi(cacheKey, HOME_FEED_CLIENT_TTL_MS);
    if (cached?.data && !cached.isStale) {
      return () => {
        active = false;
      };
    }

    fetchFeedPayload()
      .then((data) => {
        if (active && data) setFeed(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchFeedPayload, cacheKey]);

  if (loading && !feed) {
    return <ShelfSkeleton />;
  }

  if (!feed?.sections) return null;

  const { sections, visibleSections = {}, coldStartChips = {}, isColdStart } = feed;
  const jumpBackIn = sections.jumpBackIn || [];
  const timeMood = sections.timeMoodMix;
  const because = sections.becauseYouListened;
  const madeForYou = sections.madeForYou || [];
  const trending = sections.trendingRegional || {};
  const regionalLanguages = ['All', ...(trending.languages || [])];
  const trendingItems =
    selectedLang !== 'All' && trending.byLanguage?.[selectedLang]
      ? trending.byLanguage[selectedLang]
      : trending.items || [];

  return (
    <section aria-label="Unified Personalized Home Feed" className="space-y-6 md:space-y-8">
      {/* 1. Jump Back In — 2x3 / 2x4 Quick Access Grid */}
      {visibleSections.jumpBackIn && jumpBackIn.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-display font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" />
              <span>Jump Back In</span>
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {jumpBackIn.slice(0, 6).map((track) => {
              const tid = track.id || track.videoId;
              const thumb = track.thumbnail || `https://i.ytimg.com/vi/${tid}/mqdefault.jpg`;
              const active = currentSongId === tid;
              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() => onPlayTrack?.(track, jumpBackIn)}
                  className={`group flex items-center gap-2.5 rounded-xl p-1.5 pr-3 text-left border transition-all ${
                    active
                      ? 'bg-amber-500/15 border-amber-500/40'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.07]'
                  }`}
                >
                  <img src={thumb} alt={track.title} className="w-11 h-11 rounded-lg object-cover shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-semibold truncate ${active ? 'text-amber-400' : 'text-white'}`}>
                      {track.title}
                    </p>
                    <p className="text-[10px] text-neutral-400 truncate">{track.artist || 'Unknown'}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Cold Start Mood Chips */}
      {isColdStart && Array.isArray(coldStartChips.moods) && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <span className="text-[11px] font-semibold text-amber-400/90 uppercase tracking-wider shrink-0 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" /> Vibes:
          </span>
          {coldStartChips.moods.map((mood) => {
            const active = selectedMood === mood.toLowerCase();
            return (
              <button
                key={mood}
                type="button"
                onClick={() => setSelectedMood(active ? '' : mood.toLowerCase())}
                className={`px-3 py-1 rounded-full text-xs font-medium shrink-0 border transition-colors ${
                  active
                    ? 'bg-amber-500 text-black border-amber-400 font-semibold'
                    : 'bg-white/[0.04] hover:bg-white/[0.09] text-neutral-300 border-white/[0.08]'
                }`}
              >
                {mood}
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Time & Mood Mix */}
      {timeMood?.items?.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold text-white">{timeMood.label}</h2>
              {timeMood.subtitle && <p className="text-xs text-neutral-400">{timeMood.subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={handleManualRefresh}
              title="Refresh Home Feed"
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-neutral-300 border border-white/[0.08] transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
            {timeMood.items.map((track) => (
              <TrackCard
                key={track.id || track.videoId}
                track={track}
                shelfItems={timeMood.items}
                currentSongId={currentSongId}
                isPlaying={isPlaying}
                onPlayTrack={onPlayTrack}
                onAddToQueue={onAddToQueue}
              />
            ))}
          </div>
        </div>
      )}

      {/* 4. Because You Listened To */}
      {visibleSections.becauseYouListened && because?.items?.length > 0 && (
        <div className="space-y-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-amber-400 font-semibold">Because you listened to</p>
            <h2 className="text-base sm:text-lg font-display font-bold text-white truncate">
              {because.seedTitle || because.seedArtist}
            </h2>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
            {because.items.map((track) => (
              <TrackCard
                key={track.id || track.videoId}
                track={track}
                shelfItems={because.items}
                currentSongId={currentSongId}
                isPlaying={isPlaying}
                onPlayTrack={onPlayTrack}
                onAddToQueue={onAddToQueue}
              />
            ))}
          </div>
        </div>
      )}

      {/* 5. Made For You Curated Mixes */}
      {visibleSections.madeForYou &&
        madeForYou.map(
          (mix) =>
            mix?.items?.length > 0 && (
              <div key={mix.id} className="space-y-3">
                <div>
                  <h2 className="text-base sm:text-lg font-display font-bold text-white">{mix.title}</h2>
                  {mix.subtitle && <p className="text-xs text-neutral-400">{mix.subtitle}</p>}
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
                  {mix.items.map((track) => (
                    <TrackCard
                      key={`${mix.id}_${track.id || track.videoId}`}
                      track={track}
                      shelfItems={mix.items}
                      currentSongId={currentSongId}
                      isPlaying={isPlaying}
                      onPlayTrack={onPlayTrack}
                      onAddToQueue={onAddToQueue}
                    />
                  ))}
                </div>
              </div>
            )
        )}

      {/* 6. Trending & Regional Language Shelves */}
      {trendingItems.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-display font-bold text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-amber-400" />
              <span>Trending &amp; Regional</span>
            </h2>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {regionalLanguages.map((lang) => {
                const active = selectedLang === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setSelectedLang(lang)}
                    className={`px-3 py-1 rounded-full text-xs font-medium shrink-0 border transition-colors ${
                      active
                        ? 'bg-amber-500 text-black border-amber-400 font-semibold'
                        : 'bg-white/[0.04] hover:bg-white/[0.09] text-neutral-300 border-white/[0.08]'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
            {trendingItems.map((track) => (
              <TrackCard
                key={`tr_${track.id || track.videoId}`}
                track={track}
                shelfItems={trendingItems}
                currentSongId={currentSongId}
                isPlaying={isPlaying}
                onPlayTrack={onPlayTrack}
                onAddToQueue={onAddToQueue}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
