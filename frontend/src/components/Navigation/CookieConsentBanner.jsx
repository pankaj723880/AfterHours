import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';

const CONSENT_STORAGE_KEY = 'loopra_cookie_consent';
const TRACKING_OPTOUT_KEY = 'loopra_tracking_opt_out';

const getCookieConsentStatus = () => {
  if (typeof window === 'undefined') return 'pending';
  try {
    return localStorage.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
};

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(() => !getCookieConsentStatus());

  const handleDecision = (choice) => {
    const allowNonEssential = choice === 'accepted';
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, choice);
      localStorage.setItem(TRACKING_OPTOUT_KEY, allowNonEssential ? 'false' : 'true');
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
    window.dispatchEvent(
      new CustomEvent('loopra:consent-updated', {
        detail: { consent: choice, allowNonEssential }
      })
    );
    setVisible(false);
  };

  const handleOpenCookiePolicy = () => {
    window.dispatchEvent(
      new CustomEvent('loopra:open-legal-modal', {
        detail: { tab: 'cookies' }
      })
    );
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie and privacy consent"
      className="fixed bottom-20 md:bottom-5 left-3 right-3 md:left-auto md:right-5 md:max-w-md z-[60] bg-[#111114]/95 backdrop-blur-xl border border-amber-500/25 rounded-2xl p-4 shadow-2xl shadow-black/70 text-neutral-200"
    >
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="w-4 h-4 text-amber-400" />
        </div>
        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-xs sm:text-sm font-semibold text-white tracking-wide">
              Privacy &amp; Cookie Preferences
            </h3>
            <button
              type="button"
              onClick={() => handleDecision('declined')}
              aria-label="Dismiss and decline non-essential cookies"
              className="text-neutral-400 hover:text-white p-0.5 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] sm:text-xs text-neutral-400 leading-relaxed">
            Loopra uses essential storage for playback and sign-in, plus optional analytics for personalized recommendations.{' '}
            <button
              type="button"
              onClick={handleOpenCookiePolicy}
              className="text-amber-400 hover:text-amber-300 underline underline-offset-2 font-medium"
            >
              Cookie Policy
            </button>
          </p>
          <div className="flex items-center justify-end gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => handleDecision('declined')}
              className="px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-medium bg-neutral-800/80 hover:bg-neutral-700/80 text-neutral-300 border border-neutral-700/70 transition-colors"
            >
              Decline Non-Essential
            </button>
            <button
              type="button"
              onClick={() => handleDecision('accepted')}
              className="px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-black transition-colors shadow-sm shadow-amber-500/20"
            >
              Accept All
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
