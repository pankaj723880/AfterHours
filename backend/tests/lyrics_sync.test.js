import assert from 'node:assert/strict';
import {
  parseLrc,
  parseTrackDurationSec,
  selectBestLyricsMatch,
  cleanTitleForLyrics,
} from '../../frontend/src/services/lyricsService.js';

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

console.log('=== LYRICS SYNC & MATCHING UNIT TESTS ===\n');

test('parseLrc parses multi-timestamp lines, 1-digit minutes, and [offset:] tag', () => {
  const raw = '[offset:+500]\n[0:10.50][1:05.00]Chorus line\n[00:20.25]Second line';
  const lines = parseLrc(raw);
  assert.equal(lines.length, 3);
  assert.equal(lines[0].time, 10);
  assert.equal(lines[0].text, 'Chorus line');
  assert.equal(lines[1].time, 19.75);
  assert.equal(lines[2].time, 64.5);
});

test('parseTrackDurationSec handles durationSec, mm:ss, and ISO PT durations', () => {
  assert.equal(parseTrackDurationSec({ durationSec: 215 }), 215);
  assert.equal(parseTrackDurationSec({ duration: '3:45' }), 225);
  assert.equal(parseTrackDurationSec({ duration: 'PT4M12S' }), 252);
});

test('selectBestLyricsMatch picks closest duration & artist over mismatched version', () => {
  const candidates = [
    {
      trackName: 'Kesariya (Slowed + Reverb)',
      artistName: 'Lofi Creator',
      duration: 310,
      syncedLyrics: '[00:15.00]Wrong slowed version',
    },
    {
      trackName: 'Kesariya',
      artistName: 'Arijit Singh',
      duration: 268,
      syncedLyrics: '[00:12.00]Mujhko itna bataye koi',
    },
  ];
  const match = selectBestLyricsMatch(candidates, 'Kesariya', 'Arijit Singh', 266);
  assert.equal(match.isSynced, true);
  assert.equal(match.syncMismatch, false);
  assert.equal(match.trackName, 'Kesariya');
  assert.equal(match.syncedLines[0].text, 'Mujhko itna bataye koi');
});

test('selectBestLyricsMatch disables sync and falls back to plainLyrics when duration differs > 25s', () => {
  const candidates = [
    {
      trackName: 'Tum Hi Ho',
      artistName: 'Arijit Singh',
      duration: 180,
      syncedLyrics: '[00:05.00]Hum tere bin\n[00:10.00]Ab reh nahi sakte',
    },
  ];
  const match = selectBestLyricsMatch(candidates, 'Tum Hi Ho', 'Arijit Singh', 260);
  assert.equal(match.isSynced, false);
  assert.equal(match.syncMismatch, true);
  assert.deepEqual(match.syncedLines, []);
  assert.ok(match.plainLyrics.includes('Hum tere bin'));
});

test('cleanTitleForLyrics strips YouTube clutter safely', () => {
  assert.equal(cleanTitleForLyrics('Heeriye (Official Video) | Jasleen Royal ft. Arijit Singh'), 'Heeriye');
});

console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);
