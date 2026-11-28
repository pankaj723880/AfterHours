import React from 'react';

/**
 * RouteLoadingSkeleton
 * Clean, dark, high-performance loading skeleton in Loopra dark theme (#09090b)
 * Used as the Suspense fallback when switching pages or routes, ensuring
 * the viewport never flashes a raw black screen or blanks out the UI.
 */
export default function RouteLoadingSkeleton({ isFullscreen = false, title = '' }) {
  if (isFullscreen) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading page"
        className="fixed inset-0 z-50 bg-[#09090b] flex flex-col items-center justify-center p-6 select-none animate-fadeIn"
      >
        {/* Ambient subtle amber glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col items-center gap-4 text-center max-w-xs">
          {/* Loopra Logo Watermark with Pulse */}
          <div className="relative w-16 h-16 rounded-2xl bg-neutral-900/80 border border-amber-500/20 p-2.5 flex items-center justify-center shadow-lg shadow-amber-500/5">
            <img
              src="/loopra-logo.png"
              alt="Loopra"
              className="w-full h-full object-contain animate-pulse"
              onError={(e) => {
                e.target.style.display = 'none';
              }}
            />
            {/* Subtle orbital spinner ring around logo */}
            <div className="absolute inset-0 rounded-2xl border-2 border-transparent border-t-amber-400 border-r-amber-500/50 animate-spin" />
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-neutral-200 tracking-wide">
              {title || 'Loading view...'}
            </p>
            <p className="text-xs text-neutral-400 tracking-wider uppercase font-medium">
              Loopra Audio Sanctuary
            </p>
          </div>

          {/* Shimmering Progress Bar */}
          <div className="w-40 h-1 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800/80 mt-2">
            <div className="h-full w-24 bg-gradient-to-r from-transparent via-amber-400 to-transparent rounded-full animate-shimmer" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading content"
      className="w-full min-h-[60vh] bg-[#09090b] text-neutral-300 p-3 sm:p-6 space-y-6 select-none animate-fadeIn"
    >
      {/* Top Banner / Hero Skeleton */}
      <div className="relative w-full h-36 sm:h-48 rounded-2xl bg-neutral-900/50 border border-neutral-800/60 overflow-hidden flex flex-col justify-end p-4 sm:p-6 shadow-inner">
        <div className="absolute top-0 right-0 w-64 h-36 bg-amber-500/5 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 space-y-2.5 max-w-md">
          <div className="h-4 w-28 rounded-md bg-amber-500/20 animate-pulse" />
          <div className="h-7 sm:h-9 w-56 sm:w-72 rounded-lg bg-neutral-800/80 animate-pulse" />
          <div className="h-3.5 w-40 rounded-md bg-neutral-800/50 animate-pulse" />
        </div>
      </div>

      {/* Row Controls / Tabs Skeleton */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-hide">
        <div className="h-8 w-20 rounded-xl bg-amber-500/15 border border-amber-500/30 shrink-0 animate-pulse" />
        <div className="h-8 w-24 rounded-xl bg-neutral-900/60 border border-neutral-800/60 shrink-0 animate-pulse" />
        <div className="h-8 w-24 rounded-xl bg-neutral-900/60 border border-neutral-800/60 shrink-0 animate-pulse" />
        <div className="h-8 w-28 rounded-xl bg-neutral-900/60 border border-neutral-800/60 shrink-0 animate-pulse" />
      </div>

      {/* Grid of Track / Content Cards Skeleton */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-5 w-36 rounded-md bg-neutral-800/70 animate-pulse" />
          <div className="h-4 w-16 rounded-md bg-neutral-800/40 animate-pulse" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
          {[...Array(6)].map((_, idx) => (
            <div
              key={idx}
              className="flex flex-col p-2.5 sm:p-3 rounded-2xl bg-neutral-900/40 border border-neutral-800/50 space-y-2.5"
            >
              {/* Artwork Box */}
              <div className="relative aspect-square w-full rounded-xl bg-neutral-900/80 border border-neutral-800/60 overflow-hidden flex items-center justify-center">
                <div className="w-8 h-8 rounded-full bg-neutral-800/40 animate-pulse" />
              </div>
              {/* Titles */}
              <div className="space-y-1.5 pt-0.5">
                <div className="h-3.5 w-4/5 rounded bg-neutral-800/80 animate-pulse" />
                <div className="h-2.5 w-3/5 rounded bg-neutral-800/40 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
