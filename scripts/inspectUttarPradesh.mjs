import { REGIONAL_SEED_POOLS } from '../frontend/src/constants/regionalSeedPools.js';

const up = REGIONAL_SEED_POOLS['state-uttar-pradesh'] || [];
console.log('Total UP tracks:', up.length);

async function testTrack(t, i) {
  const vid = t.youtubeId || t.id;
  let imgStatus = 0;
  let imgBytes = 0;
  try {
    const res = await fetch(`https://i.ytimg.com/vi/${vid}/hqdefault.jpg`, { signal: AbortSignal.timeout(4000) });
    imgStatus = res.status;
    const buf = await res.arrayBuffer();
    imgBytes = buf.byteLength;
  } catch (e) {
    imgStatus = 500;
  }

  let oEmbedStatus = 0;
  let ytTitle = '';
  let ytAuthor = '';
  try {
    const oRes = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${vid}&format=json`, { signal: AbortSignal.timeout(4000) });
    oEmbedStatus = oRes.status;
    if (oRes.status === 200) {
      const d = await oRes.json();
      ytTitle = d.title || '';
      ytAuthor = d.author_name || '';
    }
  } catch (e) {
    oEmbedStatus = 500;
  }

  const isGrey = imgBytes <= 1500;
  const isBadImg = imgStatus !== 200 || isGrey;
  const isBadOEmbed = oEmbedStatus !== 200;

  return {
    index: i,
    vid,
    title: t.title,
    artist: t.artist,
    language: t.language,
    imgStatus,
    imgBytes,
    oEmbedStatus,
    ytTitle,
    ytAuthor,
    isIssue: isBadImg || isBadOEmbed
  };
}

async function main() {
  const BATCH_SIZE = 10;
  const results = [];
  for (let i = 0; i < up.length; i += BATCH_SIZE) {
    const batch = up.slice(i, i + BATCH_SIZE);
    const batchRes = await Promise.all(batch.map((t, idx) => testTrack(t, i + idx)));
    results.push(...batchRes);
  }

  const issues = results.filter(r => r.isIssue);
  console.log(`\n--- AUDIT OF ALL ${results.length} UTTAR PRADESH TRACKS ---`);
  results.forEach(r => {
    console.log(`${r.index + 1}. [${r.vid}] "${r.title}" by "${r.artist}" (${r.language})`);
    console.log(`   -> img: ${r.imgStatus} (${r.imgBytes}B) | oEmbed: ${r.oEmbedStatus} | YT: "${r.ytTitle}" by "${r.ytAuthor}"`);
  });

  console.log('\n--- SUMMARY ---');
  console.log(`Total tracks: ${results.length}`);
  console.log(`Unique video IDs: ${new Set(results.map(r => r.vid)).size}`);
  console.log(`Total issues: ${issues.length}`);
  if (issues.length > 0) {
    console.error('Issues:', JSON.stringify(issues, null, 2));
  } else {
    console.log('SUCCESS: ALL 50 UTTAR PRADESH TRACKS ARE 100% VERIFIED WITH WORKING HQDEFAULT THUMBNAILS & OEMBED!');
  }
}

main().catch(console.error);
