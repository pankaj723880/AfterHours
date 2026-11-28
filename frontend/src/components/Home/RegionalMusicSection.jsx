import React, { useState, useEffect, useCallback } from 'react';
import { MapPin, Play, MoreVertical, RefreshCw, Globe } from 'lucide-react';
import { getApiUrl } from '../../utils/apiUrl';
import { REGIONAL_SEED_POOLS } from '../../constants/regionalSeedPools';
import { locationAnalyticsService, mapGeoToLoopraRegionId } from '../../services/locationAnalyticsService';
import { isCleanMusicTrack } from '../../services/songFilter';

export const REGIONS = [
  { id: 'all-india', label: 'All India (Hindi)', state: 'All India', query: 'latest hindi trending songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-uttar-pradesh', label: 'Uttar Pradesh', state: 'Uttar Pradesh', query: 'latest uttar pradesh bhojpuri awadhi hindi hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-bihar', label: 'Bihar', state: 'Bihar', query: 'latest bihar bhojpuri maithili magahi hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-uttarakhand', label: 'Uttarakhand', state: 'Uttarakhand', query: 'garhwali kumaoni uttarakhand hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-himachal-pradesh', label: 'Himachal Pradesh', state: 'Himachal Pradesh', query: 'himachali pahadi nati hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-jharkhand', label: 'Jharkhand', state: 'Jharkhand', query: 'nagpuri khortha jharkhand hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-punjab', label: 'Punjab', state: 'Punjab', query: 'latest punjabi hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-maharashtra', label: 'Maharashtra', state: 'Maharashtra', query: 'latest marathi hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-tamil-nadu', label: 'Tamil Nadu', state: 'Tamil Nadu', query: 'latest tamil hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-telangana', label: 'Telangana', state: 'Telangana', query: 'latest telugu telangana hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-karnataka', label: 'Karnataka', state: 'Karnataka', query: 'latest kannada hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-kerala', label: 'Kerala', state: 'Kerala', query: 'latest malayalam hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-west-bengal', label: 'West Bengal', state: 'West Bengal', query: 'latest bengali hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-gujarat', label: 'Gujarat', state: 'Gujarat', query: 'latest gujarati garba hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-rajasthan', label: 'Rajasthan', state: 'Rajasthan', query: 'latest rajasthani marwadi hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-madhya-pradesh', label: 'Madhya Pradesh', state: 'Madhya Pradesh', query: 'latest madhya pradesh bundeli malwi hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-odisha', label: 'Odisha', state: 'Odisha', query: 'latest odia sambalpuri hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-assam', label: 'Assam', state: 'Assam', query: 'latest assamese bihu hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-haryana', label: 'Haryana', state: 'Haryana', query: 'latest haryanvi hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-chhattisgarh', label: 'Chhattisgarh', state: 'Chhattisgarh', query: 'latest chhattisgarhi karma hit songs official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'state-delhi', label: 'Delhi', state: 'Delhi', query: 'latest delhi pop hindi hits official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
  { id: 'global', label: 'Global', state: 'Global', query: 'global top hits english pop official audio -shorts -#shorts -ringtone -comedy -status -trailer' },
];

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const REGION_STORAGE_KEY = 'loopra_user_region';
const REGION_META_KEY = 'loopra_user_region_v2';
const LANGUAGE_STORAGE_KEY = 'loopra_user_language';

const LEGACY_ID_MAP = {
  'in-hindi': 'all-india',
  'in-bhojpuri': 'state-bihar',
  'in-maithili': 'state-bihar',
  'in-magahi': 'state-bihar',
  'in-angika': 'state-bihar',
  'in-garhwali': 'state-uttarakhand',
  'in-kumaoni': 'state-uttarakhand',
  'in-himachali': 'state-himachal-pradesh',
  'in-jharkhand': 'state-jharkhand',
  'in-punjab': 'state-punjab',
  'in-maharashtra': 'state-maharashtra',
  'in-tamil': 'state-tamil-nadu',
  'in-telugu': 'state-telangana',
  'in-karnataka': 'state-karnataka',
  'in-kerala': 'state-kerala',
  'in-bengal': 'state-west-bengal',
  'in-gujarat': 'state-gujarat'
};

const LANGUAGE_TO_POOL_ID = {
  'Hindi': 'all-india',
  'Bhojpuri': 'state-bihar',
  'Garhwali': 'state-uttarakhand',
  'Kumaoni': 'state-uttarakhand',
  'Maithili': 'state-bihar',
  'Magahi': 'state-bihar',
  'Pahadi / Himachali': 'state-himachal-pradesh',
  'Nagpuri / Khortha': 'state-jharkhand',
  'Punjabi': 'state-punjab',
  'Marathi': 'state-maharashtra',
  'Tamil': 'state-tamil-nadu',
  'Telugu': 'state-telangana',
  'Kannada': 'state-karnataka',
  'Malayalam': 'state-kerala',
  'Bengali': 'state-west-bengal',
  'Gujarati': 'state-gujarat',
  'Rajasthani': 'state-rajasthan',
  'Odia': 'state-odisha',
  'Assamese': 'state-assam',
  'Haryanvi': 'state-haryana',
  'Chhattisgarhi': 'state-chhattisgarh',
  'English': 'global'
};

const LANGUAGES = [
  'All / Regional',
  'Hindi',
  'Bhojpuri',
  'Garhwali',
  'Kumaoni',
  'Maithili',
  'Magahi',
  'Pahadi / Himachali',
  'Nagpuri / Khortha',
  'Punjabi',
  'Marathi',
  'Tamil',
  'Telugu',
  'Kannada',
  'Malayalam',
  'Bengali',
  'Gujarati',
  'Rajasthani',
  'Odia',
  'Assamese',
  'Haryanvi',
  'Chhattisgarhi',
  'English'
];

function loadSavedRegionMeta() {
  try {
    const raw = localStorage.getItem(REGION_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.regionId) {
        const mappedId = LEGACY_ID_MAP[parsed.regionId] || parsed.regionId;
        return { ...parsed, regionId: mappedId };
      }
    }
    const legacy = localStorage.getItem(REGION_STORAGE_KEY);
    if (legacy) {
      const mappedId = LEGACY_ID_MAP[legacy] || legacy;
      return { regionId: mappedId, source: 'manual', label: '' };
    }
  } catch (_) {}
  return { regionId: 'all-india', source: 'default', label: '' };
}

function saveRegionMeta(meta) {
  try {
    localStorage.setItem(REGION_META_KEY, JSON.stringify(meta));
    localStorage.setItem(REGION_STORAGE_KEY, meta.regionId);
  } catch (_) {}
}

function mapLocationToRegionId(state = '', country = '', city = '', district = '') {
  return mapGeoToLoopraRegionId({ state, country, city, district });
}

function RegionalTrackCard({ song, onPlayTrack, onContextMenu, stateLabel }) {
  const vid = song.youtubeId || song.videoId || (typeof song.id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(song.id) ? song.id : null);
  const initialThumb = vid 
    ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
    : (song.thumbnail || '/loopra-logo.png');

  const [thumbSrc, setThumbSrc] = useState(initialThumb);
  const [fallbackStage, setFallbackStage] = useState(0);

  useEffect(() => {
    const src = vid
      ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`
      : (song.thumbnail || '/loopra-logo.png');
    setThumbSrc(src);
    setFallbackStage(0);
  }, [vid, song.thumbnail]);

  const handleThumbError = (e) => {
    const target = e?.currentTarget || e?.target;
    if (target) {
      target.style.display = 'block';
    }
    if (fallbackStage === 0 && vid) {
      setFallbackStage(1);
      setThumbSrc(`https://i.ytimg.com/vi/${vid}/mqdefault.jpg`);
    } else if (fallbackStage === 1 && vid) {
      setFallbackStage(2);
      setThumbSrc(`https://i.ytimg.com/vi/${vid}/default.jpg`);
    } else if (fallbackStage === 2) {
      setFallbackStage(3);
      setThumbSrc('/loopra-logo.png');
    } else {
      setFallbackStage(4);
      setThumbSrc('/favicon.svg');
    }
  };

  const handleCardClick = () => {
    onPlayTrack?.({
      ...song,
      thumbnail: thumbSrc,
      youtubeId: vid || song.youtubeId,
      videoId: vid || song.videoId
    });
  };

  return (
    <div
      onClick={handleCardClick}
      className="group relative flex-none w-36 sm:w-44 flex flex-col p-2.5 sm:p-3 rounded-2xl bg-neutral-900/60 hover:bg-neutral-800/80 border border-neutral-800/80 hover:border-amber-500/40 transition-all duration-300 cursor-pointer shadow-md active:scale-[0.98]"
    >
      <div className="relative mb-2.5 overflow-hidden rounded-xl aspect-square shadow-lg bg-neutral-950">
        <img
          src={thumbSrc}
          alt={song.title}
          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
          style={{ display: 'block' }}
          onError={handleThumbError}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          <div className="w-9 h-9 bg-gradient-to-r from-amber-400 to-orange-500 rounded-full flex items-center justify-center shadow-xl">
            <Play className="w-4 h-4 text-neutral-950 fill-current translate-x-[1px]" />
          </div>
        </div>
      </div>
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0 flex-1">
          <h3 className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-amber-400 transition-colors leading-tight">
            {song.title}
          </h3>
          <p className="text-[11px] text-neutral-400 truncate mt-1 font-medium">
            {song.artist || song.channel || stateLabel}
          </p>
        </div>
        {onContextMenu && (
          <button
            type="button"
            onClick={(e) => onContextMenu(e, { ...song, thumbnail: thumbSrc })}
            className="p-1 text-neutral-400 hover:text-white rounded-lg hover:bg-white/10 transition shrink-0 cursor-pointer"
            title="More Options"
            aria-label="More Options"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export default function RegionalMusicSection({
  onPlayTrack,
  onContextMenu,
  getCleanThumbnail,
  handleImageError,
  fallbackTracks = []
}) {
  const initialMeta = loadSavedRegionMeta();
  const [selectedRegionId, setSelectedRegionId] = useState(initialMeta.regionId);
  const [regionSource, setRegionSource] = useState(initialMeta.source || 'default');
  const [detectedLabel, setDetectedLabel] = useState(initialMeta.label || '');
  const [locationNotice, setLocationNotice] = useState('');
  const [isDetecting, setIsDetecting] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState(() => {
    try {
      return localStorage.getItem(LANGUAGE_STORAGE_KEY) || 'All / Regional';
    } catch (_) {
      return 'All / Regional';
    }
  });
  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);
  const [draftLanguage, setDraftLanguage] = useState(selectedLanguage);
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(false);

  const activeRegion = REGIONS.find(r => r.id === selectedRegionId) || REGIONS[0];

  const fetchRegionalTracks = useCallback(async (region, forceReshuffle = false, langOverride = null) => {
    const effectiveLang = langOverride || selectedLanguage;
    const targetPoolId = (effectiveLang && effectiveLang !== 'All / Regional' && LANGUAGE_TO_POOL_ID[effectiveLang])
      ? LANGUAGE_TO_POOL_ID[effectiveLang]
      : region.id;

    // Retrieve curated 100-song pool for region/language
    const nativePool = REGIONAL_SEED_POOLS[targetPoolId] || [];
    const hindiPool = REGIONAL_SEED_POOLS['in-hindi'] || [];
    const seededPool = nativePool.length > 0
      ? nativePool
      : hindiPool;

    const rotationKey = `loopra_regional_rotation_${targetPoolId}_${effectiveLang || 'all'}`;

    // 1. Maintain 100-song pool locally & pick 15 songs (ZERO external API calls)
    if (Array.isArray(seededPool) && seededPool.length > 0) {
      let picked = null;
      if (!forceReshuffle) {
        try {
          const saved = JSON.parse(localStorage.getItem(rotationKey) || 'null');
          if (saved && Array.isArray(saved.tracks) && saved.tracks.length === 15) {
            picked = saved.tracks;
          }
        } catch (_) {}
      }

      if (!picked) {
        // Fisher-Yates shuffle over the 100-song pool and select 15 unique tracks
        const copy = [...seededPool];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        const seen = new Set();
        picked = [];
        for (const t of copy) {
          if (t && t.id && !seen.has(t.id)) {
            seen.add(t.id);
            picked.push(t);
            if (picked.length >= 15) break;
          }
        }
        try {
          localStorage.setItem(rotationKey, JSON.stringify({ ts: Date.now(), tracks: picked }));
        } catch (_) {}
      }

      setTracks(picked);
      return;
    }

    // 2. Fallback to live search only if seeded pool is empty (with clean music track filter)
    const cacheKey = `loopra_regional_cache_${targetPoolId}_${effectiveLang || 'all'}`;
    try {
      const cachedRaw = localStorage.getItem(cacheKey);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (parsed && Array.isArray(parsed.tracks) && parsed.tracks.length > 0 && (Date.now() - parsed.ts < CACHE_TTL_MS)) {
          setTracks(parsed.tracks.slice(0, 15));
          return;
        }
      }
    } catch (_) {}

    setLoading(true);
    try {
      const res = await fetch(getApiUrl(`/api/search?q=${encodeURIComponent(region.query)}&limit=30`));
      if (res.ok) {
        const data = await res.json();
        const rawItems = Array.isArray(data?.items)
          ? data.items
          : (Array.isArray(data?.results) ? data.results : (Array.isArray(data) ? data : []));

        const cleaned = rawItems
          .map(item => {
            const vid = item.id?.videoId || item.videoId || (typeof item.id === 'string' ? item.id : null);
            const snip = item.snippet || {};
            return {
              ...item,
              id: vid,
              videoId: vid,
              title: snip.title || item.title || 'Regional Song',
              artist: snip.channelTitle || item.artist || item.channel || region.label,
              channel: snip.channelTitle || item.channel || region.label,
              thumbnail: snip.thumbnails?.high?.url || snip.thumbnails?.medium?.url || item.thumbnail || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            };
          })
          .filter(item => item.id && isCleanMusicTrack(item));

        if (cleaned.length > 0) {
          const top15 = cleaned.slice(0, 15);
          setTracks(top15);
          try {
            localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), tracks: top15 }));
          } catch (_) {}
          return;
        }
      }
    } catch (_) {}
    finally {
      setLoading(false);
    }

    // Default fallback to state or All-India seed pool (never generic Trending songs)
    const defaultFallback = REGIONAL_SEED_POOLS[region.id]?.slice(0, 15) || REGIONAL_SEED_POOLS['all-india']?.slice(0, 15) || fallbackTracks.slice(0, 15);
    if (defaultFallback.length > 0) {
      setTracks(defaultFallback);
    }
  }, [fallbackTracks, selectedLanguage]);

  useEffect(() => {
    fetchRegionalTracks(activeRegion);
  }, [activeRegion, fetchRegionalTracks]);

  // Sync immediately when silent location detection detects a fresh region on app open or resume
  useEffect(() => {
    const handleRegionDetected = (e) => {
      const { regionId, label, source } = e.detail || {};
      const mappedId = LEGACY_ID_MAP[regionId] || regionId;
      if (mappedId && REGIONS.some(r => r.id === mappedId)) {
        setSelectedRegionId(mappedId);
        if (source) setRegionSource(source);
        if (label) setDetectedLabel(label);
      }
    };

    const handleStorageChange = (e) => {
      if (e.key === 'loopra_user_region_v2' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          const mappedId = LEGACY_ID_MAP[parsed?.regionId] || parsed?.regionId;
          if (mappedId && REGIONS.some(r => r.id === mappedId)) {
            setSelectedRegionId(mappedId);
            if (parsed.source) setRegionSource(parsed.source);
            if (parsed.label) setDetectedLabel(parsed.label);
          }
        } catch (_) {}
      }
    };

    window.addEventListener('loopra:region:detected', handleRegionDetected);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('loopra:region:detected', handleRegionDetected);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const fallbackToIpLocation = useCallback(async (showDeniedHint = false) => {
    try {
      const res = await fetch('https://ipapi.co/json/');
      if (res.ok) {
        const ipData = await res.json();
        const city = ipData.city || '';
        const state = ipData.region || '';
        const country = ipData.country_name || '';
        const mapped = mapLocationToRegionId(state, country);
        const label = state || city || country;
        setSelectedRegionId(mapped);
        setRegionSource('ip');
        setDetectedLabel(label);
        saveRegionMeta({ regionId: mapped, source: 'ip', label });
      }
    } catch (_) {}
    if (showDeniedHint) {
      setLocationNotice('Location permission is blocked. Click the Tune / Lock icon in your browser address bar to allow Location, or pick a state manually.');
    }
  }, []);

  const handleDetectLocation = useCallback(async () => {
    setLocationNotice('');
    setIsDetecting(true);
    try {
      const sessionId = localStorage.getItem('afterhours_session_id') || null;
      const res = await locationAnalyticsService.requestAndSaveLocation({ sessionId });
      if (res?.success && res?.regionId) {
        const mappedId = LEGACY_ID_MAP[res.regionId] || res.regionId;
        setSelectedRegionId(mappedId);
        setRegionSource('gps');
        if (res.location?.state || res.location?.city) {
          const l = res.location.state ? `${res.location.state}${res.location.city ? ` (${res.location.city})` : ''}` : res.location.country;
          setDetectedLabel(l);
        }
      } else if (res?.reason === 'denied') {
        await fallbackToIpLocation(true);
      } else {
        await fallbackToIpLocation(false);
      }
    } catch (_) {
      await fallbackToIpLocation(false);
    } finally {
      setIsDetecting(false);
    }
  }, [fallbackToIpLocation]);

  const handleRegionChange = (e) => {
    const nextId = e.target.value;
    setSelectedRegionId(nextId);
    setRegionSource('manual');
    setDetectedLabel('');
    setLocationNotice('');
    saveRegionMeta({ regionId: nextId, source: 'manual', label: '' });
  };

  const handleLanguageDone = (e) => {
    e?.preventDefault();
    e?.stopPropagation();
    const chosenLang = draftLanguage;
    setSelectedLanguage(chosenLang);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, chosenLang);
    } catch (_) {}
    setIsLanguageModalOpen(false);
    fetchRegionalTracks(activeRegion, true, chosenLang);
  };

  const handleOpenLanguageModal = () => {
    setDraftLanguage(selectedLanguage);
    setIsLanguageModalOpen(true);
  };

  const displayTracks = tracks.length > 0 ? tracks : (REGIONAL_SEED_POOLS[activeRegion.id]?.slice(0, 15) || REGIONAL_SEED_POOLS['all-india']?.slice(0, 15) || []);

  return (
    <section className="space-y-3 sm:space-y-4 w-full min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg md:text-2xl font-display font-extrabold text-white tracking-tight truncate">
              Regional Music
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
              <MapPin className="w-3 h-3" />
              {detectedLabel || activeRegion.label}
              <span className="text-[9px] uppercase opacity-75">({regionSource})</span>
            </span>
          </div>
          <p className="text-neutral-400 mt-0.5 text-xs md:text-sm font-medium">
            Top songs &amp; Hindi hits curated for {activeRegion.label}
            {selectedLanguage && selectedLanguage !== 'All / Regional' && (
              <span className="ml-1.5 text-amber-400 font-semibold">• {selectedLanguage}</span>
            )}
          </p>
          {locationNotice && (
            <p className="text-[11px] text-amber-300/90 mt-1">{locationNotice}</p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleDetectLocation}
            disabled={isDetecting}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-amber-500/40 text-xs text-neutral-200 cursor-pointer transition disabled:opacity-50"
            title="Detect my state"
          >
            <MapPin className={`w-3.5 h-3.5 text-amber-400 ${isDetecting ? 'animate-pulse' : ''}`} />
            <span className="hidden sm:inline">{isDetecting ? 'Detecting...' : 'Detect'}</span>
          </button>

          <select
            value={selectedRegionId}
            onChange={handleRegionChange}
            aria-label="Select state"
            className="bg-neutral-900 border border-neutral-800 hover:border-amber-500/40 text-xs text-neutral-200 rounded-xl px-3 py-1.5 outline-none cursor-pointer transition max-w-[170px] sm:max-w-none truncate"
          >
            {REGIONS.map(r => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleOpenLanguageModal}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-amber-500/40 text-xs text-neutral-300 hover:text-amber-300 cursor-pointer transition"
            title="Choose specific language"
          >
            <Globe className="w-3.5 h-3.5 text-amber-400" />
            <span className="max-w-[70px] sm:max-w-[100px] truncate">{selectedLanguage === 'All / Regional' ? 'Language' : selectedLanguage}</span>
          </button>

          <button
            type="button"
            onClick={() => fetchRegionalTracks(activeRegion, true)}
            className="p-1.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-amber-500/40 text-neutral-400 hover:text-white transition cursor-pointer"
            title="Reshuffle 15 songs from pool"
            aria-label="Reshuffle regional tracks"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 scrollbar-hide">
        {displayTracks.map((song) => {
          const songKey = `${song.id || song.videoId || song.youtubeId}-${song.youtubeId || song.videoId || song.id}`;
          return (
            <RegionalTrackCard
              key={songKey}
              song={song}
              onPlayTrack={(trackWithThumb) => onPlayTrack?.(trackWithThumb || song, displayTracks)}
              onContextMenu={onContextMenu}
              stateLabel={activeRegion.label}
            />
          );
        })}
      </div>

      {isLanguageModalOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-sm"
          onClick={() => setIsLanguageModalOpen(false)}
        >
          <div
            className="relative z-10 w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-white mb-1">Select Language</h3>
            <p className="text-xs text-neutral-400 mb-4">
              Filter regional music by language
            </p>
            <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto mb-4 scrollbar-thin">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setDraftLanguage(lang)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border text-left transition cursor-pointer ${
                    draftLanguage === lang
                      ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsLanguageModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-400 hover:text-white bg-neutral-800 hover:bg-neutral-700 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLanguageDone}
                className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

