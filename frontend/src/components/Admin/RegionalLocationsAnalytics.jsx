import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { MapPin, RefreshCw, Globe, Navigation, Power, ChevronDown, ChevronRight, User, Scissors, Trash2, CheckCircle2 } from 'lucide-react';
import { useUiConfig } from '../../context/UiConfigContext';

export default function RegionalLocationsAnalytics({ token, backendUrl }) {
  const { isVisible, updateVisibility } = useUiConfig();
  const isRegionalEnabled = isVisible('section.regionalMusic') !== false;
  const [isToggling, setIsToggling] = useState(false);
  const [isTrimming, setIsTrimming] = useState(false);
  const [trimNotice, setTrimNotice] = useState('');
  const [data, setData] = useState({ total: 0, byCountry: [], byRegion: [], byCity: [], recentLocations: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedUsers, setExpandedUsers] = useState({});

  const fetchLocations = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      let res = await fetch(`${backendUrl}/api/admin/locations`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.status === 404 && typeof window !== 'undefined' && window.location.hostname === 'localhost') {
        res = await fetch('/api/admin/locations', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
      }
      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch (_) {
        throw new Error(`Location API returned non-JSON response (HTTP ${res.status}). Check backend/proxy URL.`);
      }
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `Failed to load location analytics (HTTP ${res.status})`);
      }
      setData(json);
    } catch (err) {
      setError(err.message || 'Unable to fetch regional locations');
    } finally {
      setLoading(false);
    }
  }, [token, backendUrl]);

  useEffect(() => {
    fetchLocations();
  }, [fetchLocations]);

  const handleTrimLocations = async () => {
    if (!token) return;
    setIsTrimming(true);
    setTrimNotice('');
    try {
      let res = await fetch(`${backendUrl}/api/admin/locations/trim`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      if (res.status === 404 && typeof window !== 'undefined' && window.location.hostname === 'localhost') {
        res = await fetch('/api/admin/locations/trim', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });
      }
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setTrimNotice(json.message || `Trimmed excess entries. Users capped at 20 entries.`);
        await fetchLocations();
      } else {
        setError(json.error || 'Failed to trim location entries');
      }
    } catch (err) {
      setError(err.message || 'Failed to trim location entries');
    } finally {
      setIsTrimming(false);
      setTimeout(() => setTrimNotice(''), 6000);
    }
  };

  const handleClearUser = async (targetKey, label) => {
    if (!token) return;
    const confirmed = window.confirm(`Clear all stored location history for ${label}?`);
    if (!confirmed) return;

    try {
      let res = await fetch(`${backendUrl}/api/admin/locations/user/${encodeURIComponent(targetKey)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.status === 404 && typeof window !== 'undefined' && window.location.hostname === 'localhost') {
        res = await fetch(`/api/admin/locations/user/${encodeURIComponent(targetKey)}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
      }
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setTrimNotice(`Cleared ${json.deletedCount || 0} locations for ${label}`);
        await fetchLocations();
      } else {
        setError(json.error || `Failed to clear locations for ${label}`);
      }
    } catch (err) {
      setError(err.message || 'Failed to clear user location history');
    }
  };

  const handleDeleteLocation = async (locId) => {
    if (!token || !locId) return;
    try {
      let res = await fetch(`${backendUrl}/api/admin/locations/${locId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.status === 404 && typeof window !== 'undefined' && window.location.hostname === 'localhost') {
        res = await fetch(`/api/admin/locations/${locId}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
      }
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setData(prev => ({
          ...prev,
          total: Math.max(0, (prev.total || 1) - 1),
          recentLocations: (prev.recentLocations || []).filter(l => l._id !== locId)
        }));
      }
    } catch (_) {}
  };

  const formatAccuracy = (accuracyMeters) => {
    if (accuracyMeters == null || !Number.isFinite(Number(accuracyMeters))) {
      return { text: '±—', tier: 'unknown', badgeClass: 'bg-neutral-800 text-neutral-500 border-neutral-700' };
    }
    const meters = Math.round(Number(accuracyMeters));
    if (meters >= 1000) {
      const km = (meters / 1000).toFixed(1).replace(/\.0$/, '');
      return {
        text: `±${km}km`,
        tier: 'coarse',
        badgeClass: 'bg-neutral-800/90 text-neutral-300 border-neutral-700'
      };
    }
    if (meters <= 200) {
      return {
        text: `±${meters}m`,
        tier: 'high',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      };
    }
    return {
      text: `±${meters}m`,
      tier: 'medium',
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30'
    };
  };

  const groupedByUser = useMemo(() => {
    const groups = new Map();
    for (const loc of (data.recentLocations || [])) {
      const uid = loc.userId?._id || loc.userId?.email || loc.userId?.username;
      const key = uid ? `user:${uid}` : `session:${loc.sessionId || 'guest'}`;
      const label = loc.userId?.displayName || loc.userId?.username || loc.userId?.email || (loc.sessionId ? `Guest (${loc.sessionId.slice(0, 10)})` : 'Guest');
      if (!groups.has(key)) {
        groups.set(key, { key, label, email: loc.userId?.email || '', locations: [] });
      }
      groups.get(key).locations.push(loc);
    }
    return Array.from(groups.values());
  }, [data.recentLocations]);

  const toggleUserExpand = (key) => {
    setExpandedUsers(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <MapPin className="w-5 h-5 text-amber-400" />
            <span>User Locations & Regional Analytics</span>
          </h2>
          <p className="text-xs text-neutral-400">
            Permitted user locations saved with explicit browser Geolocation consent (capped at 20 most recent entries per user)
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={isToggling}
            onClick={async () => {
              setIsToggling(true);
              try {
                await updateVisibility({ 'section.regionalMusic': !isRegionalEnabled }, token);
              } finally {
                setIsToggling(false);
              }
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 ${
              isRegionalEnabled
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40'
                : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border-rose-500/40'
            }`}
            title="Toggle Location Prompt & Home Regional Music Section"
          >
            <Power className="w-3.5 h-3.5" />
            <span>{isRegionalEnabled ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={handleTrimLocations}
            disabled={isTrimming || loading}
            className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-amber-300 border border-neutral-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Trim old entries across database: keeps at most 20 recent locations per user"
          >
            <Scissors className={`w-3.5 h-3.5 ${isTrimming ? 'animate-spin' : ''}`} />
            <span>Trim to 20/User</span>
          </button>

          <button
            type="button"
            onClick={fetchLocations}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-white border border-neutral-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {trimNotice && (
        <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{trimNotice}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Row 1: Compact Metric Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3 rounded-xl bg-neutral-900/80 border border-neutral-800">
          <p className="text-[10px] font-mono uppercase text-neutral-400">Permitted Locations</p>
          <p className="text-lg font-black text-white mt-0.5">{data.total || 0}</p>
        </div>
        <div className="p-3 rounded-xl bg-neutral-900/80 border border-neutral-800">
          <p className="text-[10px] font-mono uppercase text-neutral-400">Top Country</p>
          <p className="text-sm font-bold text-amber-400 mt-1 truncate">
            {data.byCountry?.[0]?.country || '—'} {data.byCountry?.[0] ? `(${data.byCountry[0].count})` : ''}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-neutral-900/80 border border-neutral-800">
          <p className="text-[10px] font-mono uppercase text-neutral-400">Top City</p>
          <p className="text-sm font-bold text-emerald-400 mt-1 truncate">
            {data.byCity?.[0]?.city || '—'} {data.byCity?.[0] ? `(${data.byCity[0].count})` : ''}
          </p>
        </div>
      </div>

      {/* Row 2: Compact Breakdown Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <div className="p-3 rounded-xl bg-neutral-900/70 border border-neutral-800 space-y-1.5">
          <h3 className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1">
            <Globe className="w-3 h-3 text-amber-400" />
            <span>By Country</span>
          </h3>
          <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
            {(data.byCountry || []).length === 0 ? (
              <span className="text-[11px] text-neutral-500">No data</span>
            ) : (
              data.byCountry.map((item) => (
                <span key={item.country} className="px-2 py-0.5 rounded-md bg-neutral-800 text-[11px] text-neutral-200">
                  {item.country} <strong className="text-amber-400">{item.count}</strong>
                </span>
              ))
            )}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-neutral-900/70 border border-neutral-800 space-y-1.5">
          <h3 className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400">By State / Region</h3>
          <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
            {(data.byRegion || []).length === 0 ? (
              <span className="text-[11px] text-neutral-500">No data</span>
            ) : (
              data.byRegion.map((item, i) => (
                <span key={`${item.state}-${i}`} className="px-2 py-0.5 rounded-md bg-neutral-800 text-[11px] text-neutral-200">
                  {item.state} <strong className="text-amber-400">{item.count}</strong>
                </span>
              ))
            )}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-neutral-900/70 border border-neutral-800 space-y-1.5">
          <h3 className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-400">By City</h3>
          <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
            {(data.byCity || []).length === 0 ? (
              <span className="text-[11px] text-neutral-500">No data</span>
            ) : (
              data.byCity.map((item, i) => (
                <span key={`${item.city}-${i}`} className="px-2 py-0.5 rounded-md bg-neutral-800 text-[11px] text-neutral-200">
                  {item.city} <strong className="text-emerald-400">{item.count}</strong>
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* User-Grouped Expandable Location List */}
      <div className="rounded-2xl bg-neutral-900/70 border border-neutral-800 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Navigation className="w-4 h-4 text-amber-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-300">
              Users & Recorded Locations ({groupedByUser.length})
            </h3>
          </div>
          <span className="text-[11px] text-neutral-500">Click a user to expand (max 20 entries)</span>
        </div>

        {groupedByUser.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-neutral-500">
            No permitted user locations recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-neutral-800/80">
            {groupedByUser.map((group) => {
              const isOpen = Boolean(expandedUsers[group.key]);
              const latest = group.locations[0];
              const latestPlace = [latest?.city, latest?.state, latest?.country].filter(Boolean).join(', ') || 'Unknown';
              return (
                <div key={group.key}>
                  <div className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-neutral-800/50 transition">
                    <button
                      type="button"
                      onClick={() => toggleUserExpand(group.key)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                      )}
                      <User className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      <span className="text-xs font-bold text-white truncate">{group.label}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-mono font-bold shrink-0">
                        {group.locations.length} / 20
                      </span>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right hidden sm:block">
                        <span className="text-[11px] text-neutral-300 mr-2">{latestPlace}</span>
                        <span className="text-[10px] text-neutral-500 font-mono">
                          {latest?.lastSeenAt
                            ? new Date(latest.lastSeenAt).toLocaleString()
                            : (latest?.createdAt ? new Date(latest.createdAt).toLocaleString() : '—')}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleClearUser(group.key, group.label)}
                        className="p-1.5 rounded-lg bg-neutral-800 hover:bg-rose-500/20 text-neutral-400 hover:text-rose-300 border border-neutral-700/60 hover:border-rose-500/40 text-[11px] font-medium flex items-center gap-1 transition cursor-pointer"
                        title={`Clear all location history for ${group.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden md:inline text-[10px]">Clear History</span>
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="bg-neutral-950/60 border-t border-neutral-800/70 px-4 py-2 pl-10 space-y-2">
                      {group.locations.map((loc) => {
                        const acc = formatAccuracy(loc.accuracyMeters);
                        return (
                          <div
                            key={loc._id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2 border-b border-neutral-800/50 last:border-b-0 text-xs"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="text-neutral-200 font-medium">
                                {[loc.city, loc.district, loc.state, loc.country].filter(Boolean).join(', ') || 'Unknown Location'}
                              </div>
                              {loc.subregion && (
                                <div className="text-[10px] text-amber-400 font-mono">
                                  Region: {loc.subregion}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-3 text-[11px] flex-wrap">
                              <span className="font-mono text-amber-300 text-[11px]">
                                {Number(loc.latitude).toFixed(4)}, {Number(loc.longitude).toFixed(4)}
                              </span>

                              {acc && (
                                <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold inline-flex items-center gap-1 ${acc.badgeClass}`} title={`Estimated accuracy: ${acc.text}`}>
                                  <span>{acc.text}</span>
                                  <span className="text-[9px] opacity-75 font-normal">({acc.tier})</span>
                                </span>
                              )}

                              <div className="text-right">
                                {loc.seenCount > 1 ? (
                                  <div className="flex items-center gap-1.5 justify-end">
                                    <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono font-bold text-[9px]" title={`Seen ${loc.seenCount} times within 300m / 15m window`}>
                                      {loc.seenCount}x seen
                                    </span>
                                    <span className="text-neutral-400 text-[10px] font-mono">
                                      {new Date(loc.lastSeenAt || loc.updatedAt).toLocaleTimeString()}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-neutral-400 text-[10px] font-mono">
                                    {loc.createdAt ? new Date(loc.createdAt).toLocaleString() : '—'}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => handleDeleteLocation(loc._id)}
                                className="p-1 rounded hover:bg-rose-500/20 text-neutral-500 hover:text-rose-300 transition cursor-pointer"
                                title="Delete this entry"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
