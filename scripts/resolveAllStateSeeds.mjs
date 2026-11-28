import fs from 'fs';
import path from 'path';

const CACHE_FILE = './scripts/seed_youtube_id_cache.json';
let idCache = {};
if (fs.existsSync(CACHE_FILE)) {
  try {
    idCache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
  } catch (_) {}
}

async function verifyThumbnail(vid) {
  if (!vid || typeof vid !== 'string' || vid.length !== 11) return false;
  try {
    const res = await fetch(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
    const buf = await res.arrayBuffer();
    return res.status === 200 && buf.byteLength > 1500;
  } catch (_) {
    return false;
  }
}

async function resolveSong(title, artist, state = '') {
  const cacheKey = `${title}__${artist}`.toLowerCase();
  if (idCache[cacheKey]) {
    const cachedId = idCache[cacheKey];
    if (await verifyThumbnail(cachedId)) {
      return cachedId;
    }
  }

  const queries = [
    `${title} ${artist} official song`,
    `${title} ${artist} audio`,
    `${title} ${state} song`
  ];

  for (const q of queries) {
    try {
      const res = await fetch(`http://localhost:5000/api/search?q=${encodeURIComponent(q)}&limit=3`);
      if (res.ok) {
        const data = await res.json();
        const items = data.items || data.results || [];
        for (const item of items) {
          const vid = item?.id?.videoId || item?.videoId || item?.id;
          if (vid && typeof vid === 'string' && vid.length === 11) {
            if (await verifyThumbnail(vid)) {
              idCache[cacheKey] = vid;
              fs.writeFileSync(CACHE_FILE, JSON.stringify(idCache, null, 2), 'utf8');
              return vid;
            }
          }
        }
      }
    } catch (e) {
      // Small pause if error
      await new Promise(r => setTimeout(r, 200));
    }
  }

  return null;
}

async function main() {
  const code = fs.readFileSync('./scripts/buildStateSeedPools.mjs', 'utf8');
  
  const lines = code.split('\n');
  const itemsToProcess = [];
  let currentState = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const stateMatch = line.match(/'(state-[a-z-]+)':\s*\{/);
    if (stateMatch) {
      currentState = stateMatch[1];
    }

    const trackMatch = line.match(/\{\s*id:\s*'([^']+)',\s*title:\s*'([^']+)',\s*artist:\s*'([^']+)'\s*\}/);
    if (trackMatch) {
      itemsToProcess.push({
        lineIndex: i,
        origId: trackMatch[1],
        title: trackMatch[2],
        artist: trackMatch[3],
        state: currentState
      });
    }
  }

  console.log(`Total state track items to inspect: ${itemsToProcess.length}`);

  const BATCH_SIZE = 6;
  for (let i = 0; i < itemsToProcess.length; i += BATCH_SIZE) {
    const batch = itemsToProcess.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map(async (item) => {
      // If original ID is already 100% valid
      if (!item.origId.includes('_') && item.origId.length === 11 && (await verifyThumbnail(item.origId))) {
        return;
      }

      const realId = await resolveSong(item.title, item.artist, item.state);
      if (realId) {
        lines[item.lineIndex] = lines[item.lineIndex].replace(`id: '${item.origId}'`, `id: '${realId}'`);
        console.log(`[${i}/${itemsToProcess.length}] ${item.title} -> ${realId}`);
      } else {
        console.warn(`[${i}/${itemsToProcess.length}] FAILED: ${item.title}`);
      }
    }));
    await new Promise(r => setTimeout(r, 80));
  }

  fs.writeFileSync('./scripts/buildStateSeedPools.mjs', lines.join('\n'), 'utf8');
  console.log('Successfully updated buildStateSeedPools.mjs! Now building regionalSeedPools.js...');

  // Automatically execute buildStateSeedPools to generate regionalSeedPools.js
  const { execSync } = await import('child_process');
  execSync('node scripts/buildStateSeedPools.mjs', { stdio: 'inherit' });
  console.log('ALL SEED POOLS SUCCESSFULLY REGENERATED WITH VERIFIED IDS!');
}

main().catch(console.error);
