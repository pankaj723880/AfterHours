/**
 * Loopra 4-Part Playback Queue Engine
 * Pure, deterministic state helpers for:
 *  - currentTrack
 *  - userQueue (FIFO: Play Next unshifts, Add to Queue pushes)
 *  - contextQueue + contextIndex (playlist / album / search list)
 *  - history (LIFO stack for Previous button)
 *  - Fisher-Yates pre-shuffled indices
 */

export const createInitialPlayerState = () => ({
  currentTrack: null,
  userQueue: [],
  contextQueue: [],
  contextIndex: 0,
  shuffledIndices: [],
  history: [],
  shuffle: false,
  repeatMode: 'off', // 'off' | 'all' | 'one'
  autoplay: true,
});

const getTrackId = (track) => track?.id || track?.videoId || null;

/**
 * Generates a Fisher-Yates shuffled array of indices [0..length-1].
 * When `pinIndex` is valid, places `pinIndex` at position 0 so advancing
 * to position 1 never immediately repeats the currently playing track.
 */
export const createShuffledIndices = (length, pinIndex = -1) => {
  if (!Number.isInteger(length) || length <= 0) return [];
  const indices = Array.from({ length }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  if (Number.isInteger(pinIndex) && pinIndex >= 0 && pinIndex < length) {
    const pos = indices.indexOf(pinIndex);
    if (pos > 0) {
      [indices[0], indices[pos]] = [indices[pos], indices[0]];
    }
  }
  return indices;
};

/**
 * Play Next: inserts track at the front of userQueue (deduplicated).
 */
export const enqueuePlayNext = (userQueue = [], track) => {
  const id = getTrackId(track);
  if (!track || !id) return [...userQueue];
  const filtered = userQueue.filter((t) => getTrackId(t) !== id);
  return [track, ...filtered];
};

/**
 * Add to Queue: appends track to the end of userQueue (deduplicated).
 */
export const enqueueAddToQueue = (userQueue = [], track) => {
  const id = getTrackId(track);
  if (!track || !id) return [...userQueue];
  if (userQueue.some((t) => getTrackId(t) === id)) return [...userQueue];
  return [...userQueue, track];
};

/**
 * Resolves the next playback action following strict priority order:
 * 1. Repeat One -> replay currentTrack
 * 2. userQueue (FIFO) -> shift first item
 * 3. contextQueue -> next index (or next in shuffledIndices)
 * 4. Repeat All -> wrap contextQueue to start
 * 5. Autoplay -> signal caller to fetch recommendations
 */
export const resolveNextTrack = (state) => {
  const {
    currentTrack = null,
    userQueue = [],
    contextQueue = [],
    contextIndex = 0,
    shuffledIndices = [],
    shuffle = false,
    repeatMode = 'off',
    autoplay = true,
  } = state || {};

  // 1. Repeat One
  if (repeatMode === 'one' && currentTrack) {
    return { action: 'repeat-one', track: currentTrack, state };
  }

  // 2. Priority User Queue (FIFO)
  if (userQueue.length > 0) {
    const [nextTrack, ...restUserQueue] = userQueue;
    const nextHistory = currentTrack ? [...(state.history || []), currentTrack] : [...(state.history || [])];
    return {
      action: 'play-user-queue',
      track: nextTrack,
      state: {
        ...state,
        currentTrack: nextTrack,
        userQueue: restUserQueue,
        history: nextHistory,
      },
    };
  }

  // 3. Context Queue (sequential or Fisher-Yates shuffled)
  if (contextQueue.length > 0) {
    if (shuffle) {
      const order =
        Array.isArray(shuffledIndices) && shuffledIndices.length === contextQueue.length
          ? shuffledIndices
          : createShuffledIndices(contextQueue.length, contextIndex);
      const posInShuffle = order.indexOf(contextIndex);
      const nextShufflePos = posInShuffle >= 0 ? posInShuffle + 1 : 0;

      if (nextShufflePos < order.length) {
        const nextIdx = order[nextShufflePos];
        const nextTrack = contextQueue[nextIdx];
        const nextHistory = currentTrack ? [...(state.history || []), currentTrack] : [...(state.history || [])];
        return {
          action: 'play-context',
          track: nextTrack,
          state: {
            ...state,
            currentTrack: nextTrack,
            contextIndex: nextIdx,
            shuffledIndices: order,
            history: nextHistory,
          },
        };
      }
      // End of shuffled context -> check Repeat All
      if (repeatMode === 'all') {
        const reshuffled = createShuffledIndices(contextQueue.length, contextIndex);
        const nextIdx = reshuffled.length > 1 ? reshuffled[1] : reshuffled[0];
        const nextTrack = contextQueue[nextIdx];
        const nextHistory = currentTrack ? [...(state.history || []), currentTrack] : [...(state.history || [])];
        return {
          action: 'repeat-all',
          track: nextTrack,
          state: {
            ...state,
            currentTrack: nextTrack,
            contextIndex: nextIdx,
            shuffledIndices: reshuffled,
            history: nextHistory,
          },
        };
      }
    } else {
      const nextIdx = contextIndex + 1;
      if (nextIdx < contextQueue.length) {
        const nextTrack = contextQueue[nextIdx];
        const nextHistory = currentTrack ? [...(state.history || []), currentTrack] : [...(state.history || [])];
        return {
          action: 'play-context',
          track: nextTrack,
          state: {
            ...state,
            currentTrack: nextTrack,
            contextIndex: nextIdx,
            history: nextHistory,
          },
        };
      }
      // 4. Repeat All
      if (repeatMode === 'all') {
        const nextTrack = contextQueue[0];
        const nextHistory = currentTrack ? [...(state.history || []), currentTrack] : [...(state.history || [])];
        return {
          action: 'repeat-all',
          track: nextTrack,
          state: {
            ...state,
            currentTrack: nextTrack,
            contextIndex: 0,
            history: nextHistory,
          },
        };
      }
    }
  }

  // 5. Autoplay / Radio
  if (autoplay) {
    return { action: 'autoplay', track: null, state };
  }

  return { action: 'stop', track: null, state };
};

/**
 * Pops the most recently played track from history (LIFO).
 */
export const popPreviousTrack = (state) => {
  const history = state?.history || [];
  if (history.length === 0) {
    return { action: 'none', track: null, state };
  }
  const previousTrack = history[history.length - 1];
  const remainingHistory = history.slice(0, -1);
  return {
    action: 'play-previous',
    track: previousTrack,
    state: {
      ...state,
      currentTrack: previousTrack,
      history: remainingHistory,
    },
  };
};
