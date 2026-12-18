import { useEffect, useState } from 'react';
import { CivixLogo } from './CivixLogo';

const SPLASH_DURATION_MS = 10_000;
const FADE_OUT_MS = 600;
const LOGO_SRC = '/assets/aistudio/CIVIX_Logo_Concepts_Grid_0ca6c063.png';

interface SplashScreenProps {
  onComplete: () => void;
}

function getStageMessage(elapsedMs: number): string {
  if (elapsedMs < 2600) return 'Initializing civic governance portal';
  if (elapsedMs < 5400) return 'Preparing complaint and case services';
  if (elapsedMs < 8200) return 'Synchronizing department workspace';
  return 'Ready to continue';
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isExiting, setIsExiting] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const start = Date.now();
    const tickId = window.setInterval(() => {
      const next = Math.min(SPLASH_DURATION_MS, Date.now() - start);
      setElapsedMs(next);
    }, 100);

    const exitTimer = window.setTimeout(() => {
      setIsExiting(true);
    }, SPLASH_DURATION_MS);

    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, SPLASH_DURATION_MS + FADE_OUT_MS);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearInterval(tickId);
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  const handleSkip = () => {
    if (isExiting) return;
    setIsExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 220);
  };

  const remainingSeconds = Math.max(
    1,
    Math.ceil((SPLASH_DURATION_MS - elapsedMs) / 1000)
  );
  const isFinalMoment = elapsedMs >= SPLASH_DURATION_MS;
  const stageMessage = getStageMessage(elapsedMs);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading CIVIX civic management platform"
      className={`fixed inset-0 z-[100] civix-splash-bg overflow-hidden transition-opacity duration-500 ease-out ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle blueprint grid depth */}
      <div className="pointer-events-none absolute inset-0 civix-splash-grid opacity-70" />

      {/* Drifting blue ambient light fields (compositor-only transform/opacity) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-[520px] h-[520px] rounded-full civix-aurora-a"
        style={{
          background:
            'radial-gradient(circle, rgba(56, 189, 248, 0.24) 0%, rgba(37, 99, 235, 0) 70%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-24 w-[560px] h-[560px] rounded-full civix-aurora-b"
        style={{
          background:
            'radial-gradient(circle, rgba(96, 165, 250, 0.22) 0%, rgba(29, 78, 216, 0) 70%)',
        }}
      />

      {/* Orbital motion rings centered behind logo (separate from logo stacking context) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[46%] w-[320px] h-[320px] sm:w-[380px] sm:h-[380px] rounded-full border border-sky-200/20 civix-ripple-1"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[46%] w-[320px] h-[320px] sm:w-[380px] sm:h-[380px] rounded-full border border-sky-200/18 civix-ripple-2"
      />

      <svg
        aria-hidden="true"
        viewBox="0 0 360 360"
        className="pointer-events-none absolute left-1/2 top-[46%] w-[300px] h-[300px] sm:w-[356px] sm:h-[356px] civix-orbit-cw"
      >
        <circle
          cx="180"
          cy="180"
          r="164"
          fill="none"
          stroke="rgba(186, 230, 253, 0.22)"
          strokeWidth="1"
          strokeDasharray="6 10"
        />
        <circle
          cx="180"
          cy="180"
          r="164"
          fill="none"
          stroke="rgba(224, 242, 254, 0.65)"
          strokeWidth="2"
          strokeDasharray="52 980"
          strokeLinecap="round"
        />
        <circle cx="180" cy="16" r="3" fill="rgba(224, 242, 254, 0.9)" />
      </svg>

      <svg
        aria-hidden="true"
        viewBox="0 0 320 320"
        className="pointer-events-none absolute left-1/2 top-[46%] w-[244px] h-[244px] sm:w-[292px] sm:h-[292px] civix-orbit-ccw"
      >
        <circle
          cx="160"
          cy="160"
          r="142"
          fill="none"
          stroke="rgba(147, 197, 253, 0.2)"
          strokeWidth="1"
          strokeDasharray="44 18 4 18"
        />
        <circle
          cx="160"
          cy="160"
          r="142"
          fill="none"
          stroke="rgba(255, 255, 255, 0.45)"
          strokeWidth="1.5"
          strokeDasharray="36 860"
          strokeLinecap="round"
        />
      </svg>

      {/* Soft centered illumination behind the CIVIX logo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 w-[300px] h-[240px] rounded-full"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(147, 197, 253, 0.26) 0%, rgba(37, 99, 235, 0.08) 52%, transparent 75%)',
        }}
      />

      {/* Centered Logo — direct child of backdrop so mix-blend-screen knocks out white cleanly */}
      <div className="relative h-full w-full flex flex-col items-center justify-center px-6">
        <div
          className="relative flex items-center justify-center w-[220px] sm:w-[248px] h-[180px] sm:h-[196px]"
          style={{ marginBottom: '28px' }}
        >
          {!logoFailed ? (
            <img
              src={LOGO_SRC}
              alt="CIVIX Logo"
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => setLogoFailed(true)}
              className="w-[208px] sm:w-[228px] h-auto select-none civix-splash-logo-img"
            />
          ) : (
            <div className="flex flex-col items-center gap-3 civix-splash-logo-img">
              <CivixLogo className="w-16 h-20" />
              <span className="font-display text-4xl font-semibold tracking-[0.2em] text-white">
                CIVIX
              </span>
            </div>
          )}

          {/* Subtle diagonal light sheen sweeping past the emblem */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div
              className="h-full w-16 civix-sheen"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.22) 50%, transparent 100%)',
              }}
            />
          </div>
        </div>

        {/* Subtitle & 10-second linear progress indicator */}
        <p className="font-display text-[13px] sm:text-[14px] font-medium tracking-[0.14em] text-sky-100/95 text-center max-w-md mb-7">
          SMART CIVIC COMMUNITY MANAGEMENT
        </p>

        <div className="w-64 sm:w-72">
          <div className="h-[3px] w-full rounded-full bg-white/15 overflow-hidden">
            <div className="h-full w-full rounded-full bg-gradient-to-r from-sky-300 via-white to-sky-200 civix-progress-bar" />
          </div>

          <div className="mt-3 flex items-center justify-between gap-4 text-[12px] text-blue-100/80">
            <span className="truncate">{stageMessage}</span>
            <span className="tabular-nums shrink-0 font-medium text-white/95">
              {isFinalMoment ? '0s' : `${remainingSeconds}s`}
            </span>
          </div>
        </div>
      </div>

      {/* Unobtrusive accessible skip link */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute bottom-5 right-5 sm:bottom-7 sm:right-8 px-3 py-1.5 text-[12px] font-medium text-blue-100/75 hover:text-white transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/70 rounded-md"
      >
        Skip
      </button>
    </div>
  );
}
