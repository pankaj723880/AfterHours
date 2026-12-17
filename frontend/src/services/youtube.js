import { getApiUrl } from '../utils/apiUrl.js';

/**
 * Fetches category videos through the backend YouTube search proxy.
 * Secret YouTube Data API keys must remain on the backend only.
 */
export const fetchCategoryVideos = async (query, maxResults = 25) => {
  const url = getApiUrl(`/api/youtube/search?q=${encodeURIComponent(query)}&maxResults=${encodeURIComponent(maxResults)}`);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`YouTube search proxy failed (${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data?.items)
    ? data.items.map((item) => {
        const videoId = item.id?.videoId || item.id;
        return {
          id: videoId,
          title: (item.snippet?.title || item.title || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'),
          channel: item.snippet?.channelTitle || item.channel || '',
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        };
      })
    : [];
};
