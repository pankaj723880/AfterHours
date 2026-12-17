import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createInitialPlayerState,
  createShuffledIndices,
  enqueuePlayNext,
  enqueueAddToQueue,
  resolveNextTrack,
  popPreviousTrack,
} from '../../frontend/src/utils/playbackQueueEngine.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name} -> ${err.message}`);
    failed++;
  }
}

const song = (id) => ({ id, title: `Song ${id}` });

console.log('=== PLAYBACK QUEUE ENGINE UNIT TESTS ===\n');

test('createInitialPlayerState initializes 4-part structure', () => {
  const s = createInitialPlayerState();
  assert.equal(s.currentTrack, null);
  assert.deepEqual(s.userQueue, []);
  assert.deepEqual(s.contextQueue, []);
  assert.deepEqual(s.history, []);
  assert.equal(s.repeatMode, 'off');
  assert.equal(s.shuffle, false);
  assert.equal(s.autoplay, true);
});

test('Priority 1: Repeat One replays currentTrack without touching userQueue or contextQueue', () => {
  const s = {
    ...createInitialPlayerState(),
    currentTrack: song('A'),
    userQueue: [song('Q1')],
    contextQueue: [song('A'), song('B')],
    contextIndex: 0,
    repeatMode: 'one',
  };
  const res = resolveNextTrack(s);
  assert.equal(res.action, 'repeat-one');
  assert.equal(res.track.id, 'A');
  assert.equal(res.state.userQueue.length, 1);
  assert.equal(res.state.contextIndex, 0);
});

test('Priority 2: userQueue (FIFO) plays before contextQueue and pushes currentTrack to history', () => {
  const s = {
    ...createInitialPlayerState(),
    currentTrack: song('A'),
    userQueue: [song('Q1'), song('Q2')],
    contextQueue: [song('A'), song('B')],
    contextIndex: 0,
  };
  const res1 = resolveNextTrack(s);
  assert.equal(res1.action, 'play-user-queue');
  assert.equal(res1.track.id, 'Q1');
  assert.equal(res1.state.userQueue.map((t) => t.id).join(','), 'Q2');
  assert.equal(res1.state.history.map((t) => t.id).join(','), 'A');

  const res2 = resolveNextTrack(res1.state);
  assert.equal(res2.action, 'play-user-queue');
  assert.equal(res2.track.id, 'Q2');
  assert.equal(res2.state.userQueue.length, 0);
});

test('Priority 3: contextQueue advances sequentially when userQueue is empty', () => {
  const s = {
    ...createInitialPlayerState(),
    currentTrack: song('A'),
    contextQueue: [song('A'), song('B'), song('C')],
    contextIndex: 0,
  };
  const res = resolveNextTrack(s);
  assert.equal(res.action, 'play-context');
  assert.equal(res.track.id, 'B');
  assert.equal(res.state.contextIndex, 1);
});

test('Priority 4: Repeat All wraps contextQueue to index 0 at end of list', () => {
  const s = {
    ...createInitialPlayerState(),
    currentTrack: song('B'),
    contextQueue: [song('A'), song('B')],
    contextIndex: 1,
    repeatMode: 'all',
  };
  const res = resolveNextTrack(s);
  assert.equal(res.action, 'repeat-all');
  assert.equal(res.track.id, 'A');
  assert.equal(res.state.contextIndex, 0);
});

test('Priority 5: Autoplay triggers when all queues end and repeatMode is off', () => {
  const s = {
    ...createInitialPlayerState(),
    currentTrack: song('B'),
    contextQueue: [song('A'), song('B')],
    contextIndex: 1,
    repeatMode: 'off',
    autoplay: true,
  };
  const res = resolveNextTrack(s);
  assert.equal(res.action, 'autoplay');
  assert.equal(res.track, null);
});

test('Play Next unshifts to front and Add to Queue pushes to back (deduplicated)', () => {
  let q = enqueueAddToQueue([], song('1'));
  q = enqueueAddToQueue(q, song('2'));
  q = enqueueAddToQueue(q, song('1')); // duplicate ignored
  assert.deepEqual(q.map((t) => t.id), ['1', '2']);

  q = enqueuePlayNext(q, song('2')); // moves 2 to front
  assert.deepEqual(q.map((t) => t.id), ['2', '1']);
});

test('Fisher-Yates createShuffledIndices produces permutation with pinIndex at position 0', () => {
  const order = createShuffledIndices(8, 3);
  assert.equal(order.length, 8);
  assert.equal(order[0], 3);
  assert.deepEqual([...order].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('Shuffle mode traverses pre-shuffled indices without repeating tracks', () => {
  let state = {
    ...createInitialPlayerState(),
    currentTrack: song('0'),
    contextQueue: [song('0'), song('1'), song('2'), song('3')],
    contextIndex: 0,
    shuffledIndices: createShuffledIndices(4, 0),
    shuffle: true,
    autoplay: false,
  };
  const played = ['0'];
  for (let i = 0; i < 3; i++) {
    const res = resolveNextTrack(state);
    assert.equal(res.action, 'play-context');
    played.push(res.track.id);
    state = res.state;
  }
  assert.equal(new Set(played).size, 4);
  const endRes = resolveNextTrack(state);
  assert.equal(endRes.action, 'stop');
});

test('popPreviousTrack pops LIFO history stack', () => {
  const s = {
    ...createInitialPlayerState(),
    currentTrack: song('C'),
    history: [song('A'), song('B')],
  };
  const res = popPreviousTrack(s);
  assert.equal(res.action, 'play-previous');
  assert.equal(res.track.id, 'B');
  assert.deepEqual(res.state.history.map((t) => t.id), ['A']);
});

test('App.jsx wires userQueue, replaceContextQueue, and >=85% progress prefetching with ref guard', () => {
  const __filename = fileURLToPath(import.meta.url);
  const appPath = path.resolve(path.dirname(__filename), '..', '..', 'frontend', 'src', 'App.jsx');
  const appCode = fs.readFileSync(appPath, 'utf8');
  assert.ok(appCode.includes('replaceContextQueue'), 'App.jsx must expose replaceContextQueue');
  assert.ok(appCode.includes('prefetchedTrackIdRef'), 'App.jsx must guard 85% prefetching with prefetchedTrackIdRef');
  assert.ok(appCode.includes('progress < 0.85'), 'App.jsx must trigger prefetch at >= 85% progress');
  assert.ok(appCode.includes('enqueueAddToQueue') && appCode.includes('enqueuePlayNext'), 'App.jsx must wire addToQueue and playNext to userQueue helpers');
});

console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);
