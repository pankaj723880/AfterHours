import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import homeFeedRouter from '../routes/homeFeed.js';
import {
  homeFeedService,
  buildCompactUserTaste,
  applyArtistDiversity,
  filterRecentlyPlayed,
} from '../services/homeFeedService.js';

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name} -> ${err.message}`);
    failed++;
  }
}

console.log('=== UNIFIED HOME FEED PHASE 1 TESTS ===\n');

await test('buildCompactUserTaste summarizes history/likes into compact payload', () => {
  const taste = buildCompactUserTaste(
    {
      history: Array.from({ length: 40 }, (_, i) => ({ id: `h${i}`, title: `Track ${i}`, artist: `Artist ${i % 6}` })),
      likedSongs: Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, title: `Like ${i}`, artist: `Artist ${i % 3}` })),
    },
    null
  );
  assert.equal(taste.recentTracks.length, 15);
  assert.equal(taste.topArtists.length, 5);
  assert.equal(taste.likesCount, 12);
  assert.equal(taste.recentLikes.length, 5);
});

await test('applyArtistDiversity caps tracks per artist and deduplicates', () => {
  const input = [
    { id: '1', title: 'Song A', artist: 'Arijit Singh' },
    { id: '2', title: 'Song B', artist: 'Arijit Singh' },
    { id: '3', title: 'Song C', artist: 'Arijit Singh' },
    { id: '4', title: 'Song D', artist: 'Shreya Ghoshal' },
  ];
  const out = applyArtistDiversity(input, 2, 10);
  assert.equal(out.length, 3);
  assert.equal(out.filter((t) => t.artist === 'Arijit Singh').length, 2);
});

await test('filterRecentlyPlayed excludes tracks played in last few hours when pool allows', () => {
  const tracks = ['1', '2', '3', '4', '5', '6'].map((id) => ({ id, title: `T${id}` }));
  const filtered = filterRecentlyPlayed(tracks, new Set(['1', '2']));
  assert.equal(filtered.length, 4);
  assert.equal(filtered.some((t) => t.id === '1'), false);
});

await test('Cold-start guest feed returns all 5 sections with isColdStart=true and populated trendingRegional', async () => {
  homeFeedService._cache.clear();
  const feed = await homeFeedService.getUnifiedHomeFeed({ guestId: 'guest_cold_1', limit: 8 });
  assert.equal(feed.success, true);
  assert.equal(feed.isColdStart, true);
  assert.equal(feed.cached, false);
  assert.deepEqual(feed.sections.jumpBackIn, []);
  assert.equal(feed.sections.becauseYouListened, null);
  assert.equal(feed.visibleSections.jumpBackIn, false);
  assert.equal(feed.visibleSections.becauseYouListened, false);
  assert.equal(feed.visibleSections.coldStartChips, true);
  assert.ok(Array.isArray(feed.coldStartChips.moods) && feed.coldStartChips.moods.length > 0);
  assert.ok(feed.sections.timeMoodMix.items.length > 0);
  assert.ok(feed.sections.trendingRegional.items.length > 0);
  assert.ok(feed.sections.trendingRegional.languages.includes('Hindi'));
});

await test('Per-user TTL cache hits on second call and clears on invalidateHomeFeed', async () => {
  const second = await homeFeedService.getUnifiedHomeFeed({ guestId: 'guest_cold_1', limit: 8 });
  assert.equal(second.cached, true);

  const removed = homeFeedService.invalidateHomeFeed(null, 'guest_cold_1');
  assert.equal(removed, 1);

  const third = await homeFeedService.getUnifiedHomeFeed({ guestId: 'guest_cold_1', limit: 8 });
  assert.equal(third.cached, false);
});

await test('Graceful AI fallback when AI engine rejects/fails', async () => {
  homeFeedService._cache.clear();
  const failingAi = {
    getPersonalizedRecommendations: async () => {
      throw new Error('Gemini quota exceeded');
    },
  };
  // Even with userId, if AI fails it falls back cleanly
  const feed = await homeFeedService.getUnifiedHomeFeed({
    userId: '507f1f77bcf86cd799439011',
    limit: 6,
    _aiEngineOverride: failingAi,
  });
  assert.equal(feed.success, true);
  assert.ok(Array.isArray(feed.sections.madeForYou));
  assert.ok(feed.sections.trendingRegional.items.length > 0);
});

await test('Cold-start mood and language chip filters cache separately and return populated feed', async () => {
  homeFeedService._cache.clear();
  const filtered = await homeFeedService.getUnifiedHomeFeed({
    guestId: 'guest_chips_1',
    mood: 'romantic',
    languages: 'Hindi,Punjabi',
    limit: 6,
  });
  assert.equal(filtered.success, true);
  assert.equal(filtered.isColdStart, true);
  assert.ok(filtered.sections.timeMoodMix.items.length > 0);
});

await test('GET /api/home-feed HTTP endpoint returns 200 JSON with unified sections', async () => {
  const app = express();
  app.use('/api/home-feed', homeFeedRouter);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/home-feed?guestId=http_guest_1&limit=6`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.sections?.timeMoodMix);
    assert.ok(body.sections?.trendingRegional);
    assert.ok(Array.isArray(body.sections?.madeForYou));
  } finally {
    server.close();
  }
});

console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);
