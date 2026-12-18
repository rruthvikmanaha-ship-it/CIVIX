import { ArrowRight, BellRing, FileCheck2, Lock, ShieldCheck } from 'lucide-react';
import { useCivix } from '../context/CivixContext';
import { CivicAuthIllustration } from './CivicVisuals';
import { CivixLogo } from './CivixLogo';

export function AuthGateView() {
  const { signInWithGoogle, authReady } = useCivix();

  return (
    <div className="min-h-screen p-4 sm:p-6 flex items-center justify-center">
      <div className="max-w-[920px] w-full civix-card rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left pastel institutional panel */}
        <div className="lg:col-span-6 bg-gradient-to-br from-[#f2e5f5] via-[#ece3f7] to-[#e0d8f5] dark:from-[#261f42] dark:via-[#211b3b] dark:to-[#1b1630] border-b lg:border-b-0 lg:border-r border-[#e4dcf0] dark:border-[#342e52] p-8 sm:p-9 flex flex-col justify-between min-h-[280px] lg:min-h-[480px]">
          <div className="flex items-center gap-3">
            <CivixLogo className="w-12 h-10" />
            <div>
              <p className="font-display text-[18px] font-bold tracking-[0.06em] text-[#1b1734] dark:text-[#f2effa] leading-none">
                CIVIX
              </p>
              <p className="text-[11.5px] font-medium text-[#5e5878] dark:text-[#b4acd0] mt-1">
                Smart Civic Platform
              </p>
            </div>
          </div>

          <div className="my-7">
            <h1 className="font-display text-[24px] sm:text-[26px] font-semibold text-[#1b1734] dark:text-[#f2effa] leading-[1.24] tracking-[-0.015em]">
              Transparent civic resolution, backed by verified records.
            </h1>
            <p className="text-[13.5px] text-[#4e4668] dark:text-[#c4bdd9] mt-3 leading-relaxed">
              Submit municipal complaints, monitor officer review stages, receive targeted updates, and inspect uploaded resolution evidence in one unified portal.
            </p>
          </div>

          <div className="rounded-lg border border-[#dfd5ef] dark:border-[#3a335c] bg-white/70 dark:bg-[#171326]/70 p-3 flex items-center justify-center">
            <CivicAuthIllustration className="w-full h-auto max-h-[118px]" />
          </div>
        </div>

        {/* Right sign-in panel */}
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center bg-white dark:bg-[#1a162b]">
          <p className="text-[12px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd]">
            Citizen &amp; Staff Portal
          </p>
          <h2 className="font-display text-[22px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-1.5">
            Sign in to continue
          </h2>
          <p className="text-[13.5px] text-[#5e5878] dark:text-[#b4acd0] mt-1.5 leading-relaxed">
            Access your complaints, assigned cases, and notifications securely.
          </p>

          <div className="space-y-3 my-6">
            <div className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-lg bg-[#f1ecfb] dark:bg-[#2a2347] text-[#5b32b8] dark:text-[#c4b5fd] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-[#1b1734] dark:text-[#f2effa]">Role-Based Portals</p>
                <p className="text-[12px] text-[#645d7d] dark:text-[#a8a0c2]">
                  Citizen, Officer, Field Worker, and Super Admin access.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-lg bg-[#ecf7f0] dark:bg-emerald-950/50 text-[#1a7a42] dark:text-emerald-300 flex items-center justify-center shrink-0">
                <FileCheck2 className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-[#1b1734] dark:text-[#f2effa]">Verified Resolution Evidence</p>
                <p className="text-[12px] text-[#645d7d] dark:text-[#a8a0c2]">
                  Camera capture or file upload required before resolution.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-lg bg-[#fdf0f6] dark:bg-pink-950/50 text-[#9d174d] dark:text-pink-300 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-[#1b1734] dark:text-[#f2effa]">Targeted Notifications</p>
                <p className="text-[12px] text-[#645d7d] dark:text-[#a8a0c2]">
                  Delivered strictly to the concerned citizen or staff member.
                </p>
              </div>
            </div>
          </div>

          <button
            disabled={!authReady}
            onClick={() => void signInWithGoogle()}
            className="w-full h-[44px] rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[13.5px] font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span>{authReady ? 'Sign in with Google' : 'Initializing...'}</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
          </button>

          <p className="flex items-center justify-center gap-1.5 text-[11.5px] text-[#756e8f] dark:text-[#9c94b8] mt-4">
            <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Secured with Google Authentication</span>
          </p>
        </div>
      </div>
    </div>
  );
}
