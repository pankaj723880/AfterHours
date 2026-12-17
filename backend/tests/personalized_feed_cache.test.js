import assert from 'node:assert/strict';
import {
  personalizedFeedService,
  getTimeSlot,
  buildCompactUserSignal,
} from '../services/personalizedFeedService.js';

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

console.log('=== PERSONALIZED FEED CACHE & COMPACT SIGNAL TESTS ===\n');

await test('getTimeSlot maps hours to morning, afternoon, evening, late_night', () => {
  assert.equal(getTimeSlot(new Date(2026, 0, 1, 8, 0)), 'morning');
  assert.equal(getTimeSlot(new Date(2026, 0, 1, 14, 0)), 'afternoon');
  assert.equal(getTimeSlot(new Date(2026, 0, 1, 19, 0)), 'evening');
  assert.equal(getTimeSlot(new Date(2026, 0, 1, 23, 0)), 'late_night');
  assert.equal(getTimeSlot(new Date(2026, 0, 1, 2, 0)), 'late_night');
});

await test('buildCompactUserSignal caps topArtists (5), topGenres (4), preferredLanguages (3), recentTrackIds (15)', () => {
  const signal = buildCompactUserSignal({
    topArtists: Array.from({ length: 10 }, (_, i) => ({ name: `Artist ${i}` })),
    topGenres: Array.from({ length: 8 }, (_, i) => ({ name: `Genre ${i}` })),
    preferredLanguages: Array.from({ length: 6 }, (_, i) => ({ name: `Lang ${i}` })),
    recentTracks: Array.from({ length: 30 }, (_, i) => ({ trackId: `t_${i}` })),
    dislikedTrackIds: ['d1', 'd2'],
  });
  assert.equal(signal.topArtists.length, 5);
  assert.equal(signal.topGenres.length, 4);
  assert.equal(signal.preferredLanguages.length, 3);
  assert.equal(signal.recentTrackIds.length, 15);
  assert.equal(signal.dislikedCount, 2);
});

await test('getPersonalizedHomeFeed serves cached response within TTL and invalidates on new event', async () => {
  personalizedFeedService._homeFeedCache.clear();
  const first = await personalizedFeedService.getPersonalizedHomeFeed({ userId: 'u_cache_1', limit: 6 });
  assert.equal(first.success, true);
  assert.equal(first.cached, false);

  const second = await personalizedFeedService.getPersonalizedHomeFeed({ userId: 'u_cache_1', limit: 6 });
  assert.equal(second.cached, true);

  const removed = personalizedFeedService.invalidateHomeFeedCache('u_cache_1', null);
  assert.equal(removed, 1);

  const third = await personalizedFeedService.getPersonalizedHomeFeed({ userId: 'u_cache_1', limit: 6 });
  assert.equal(third.cached, false);
});

await test('getPersonalizedHomeFeed bypasses cache when forceRefresh is true', async () => {
  const fresh = await personalizedFeedService.getPersonalizedHomeFeed({
    userId: 'u_cache_1',
    limit: 6,
    forceRefresh: true,
  });
  assert.equal(fresh.cached, false);
});

console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);
