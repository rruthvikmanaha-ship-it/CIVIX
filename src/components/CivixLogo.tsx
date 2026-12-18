import { useState } from 'react';

const LOGO_SRC = '/assets/aistudio/CIVIX_Logo_Concepts_Grid_0ca6c063.png';

/**
 * Displays the unified CIVIX V-window logo asset cleanly on both light and dark surfaces.
 */
export function CivixLogo({ className = 'w-12 h-10' }: { className?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span className="font-display font-bold tracking-[0.1em] text-[#1b1734] dark:text-white text-lg">
        CIVIX
      </span>
    );
  }

  return (
    <img
      src={LOGO_SRC}
      alt="CIVIX Logo"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(true)}
      className={`${className} object-contain select-none mix-blend-multiply dark:grayscale dark:brightness-[1.06] dark:contrast-[2.3] dark:invert dark:mix-blend-screen`}
    />
  );
}
