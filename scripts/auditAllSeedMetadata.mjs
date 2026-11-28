import fs from 'fs';

async function main() {
  const mod = await import('../frontend/src/constants/regionalSeedPools.js');
  const pools = mod.REGIONAL_SEED_POOLS;

  const trackMap = new Map();
  for (const [poolKey, tracks] of Object.entries(pools)) {
    for (const t of tracks) {
      const vid = t.youtubeId || t.videoId || t.id;
      if (!trackMap.has(vid)) {
        trackMap.set(vid, {
          id: vid,
          title: t.title,
          artist: t.artist,
          poolKeys: [poolKey]
        });
      } else {
        trackMap.get(vid).poolKeys.push(poolKey);
      }
    }
  }

  const allTracks = Array.from(trackMap.values());
  console.log(`Auditing ${allTracks.length} unique tracks via YouTube oEmbed and image verification...`);

  const results = {
    validMatches: [],
    mismatches: [],
    unavailableVideos: [],
    greyThumbnails: []
  };

  const BATCH_SIZE = 15;
  for (let i = 0; i < allTracks.length; i += BATCH_SIZE) {
    const batch = allTracks.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map(async (track) => {
      // 1. Verify thumbnail image
      try {
        const imgRes = await fetch(`https://i.ytimg.com/vi/${track.id}/hqdefault.jpg`);
        if (imgRes.status !== 200) {
          results.unavailableVideos.push({ ...track, reason: `Thumbnail HTTP ${imgRes.status}` });
          return;
        }
        const buf = await imgRes.arrayBuffer();
        if (buf.byteLength <= 1500) {
          results.greyThumbnails.push({ ...track, reason: `1097-byte grey image (${buf.byteLength}b)` });
          return;
        }
      } catch (e) {
        results.unavailableVideos.push({ ...track, reason: `Image fetch error: ${e.message}` });
        return;
      }

      // 2. Fetch oEmbed metadata
      try {
        const oembedRes = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${track.id}&format=json`);
        if (oembedRes.status !== 200) {
          results.unavailableVideos.push({ ...track, reason: `oEmbed HTTP ${oembedRes.status}` });
          return;
        }
        const data = await oembedRes.json();
        const ytTitle = (data.title || '').toLowerCase();
        const ytAuthor = (data.author_name || '').toLowerCase();

        // Check if title or artist words match
        const cleanWords = (str) => str.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2);
        const titleWords = cleanWords(track.title);
        const artistWords = cleanWords(track.artist);

        const hasTitleMatch = titleWords.some(w => ytTitle.includes(w));
        const hasArtistMatch = artistWords.some(w => ytTitle.includes(w) || ytAuthor.includes(w));

        if (hasTitleMatch || hasArtistMatch) {
          results.validMatches.push({ ...track, ytTitle: data.title, ytAuthor: data.author_name });
        } else {
          results.mismatches.push({
            ...track,
            ytTitle: data.title,
            ytAuthor: data.author_name,
            reason: 'Title/Artist keyword mismatch'
          });
        }
      } catch (e) {
        results.unavailableVideos.push({ ...track, reason: `oEmbed fetch error: ${e.message}` });
      }
    }));
    await new Promise(r => setTimeout(r, 100));
  }

  console.log('\n--- AUDIT SUMMARY ---');
  console.log(`Total tracks audited: ${allTracks.length}`);
  console.log(`Valid matches: ${results.validMatches.length}`);
  console.log(`Mismatches: ${results.mismatches.length}`);
  console.log(`Unavailable videos: ${results.unavailableVideos.length}`);
  console.log(`Grey thumbnails: ${results.greyThumbnails.length}`);

  fs.writeFileSync('scripts/audit_results.json', JSON.stringify(results, null, 2), 'utf8');
  console.log('Saved detailed results to scripts/audit_results.json');
}

main().catch(console.error);
