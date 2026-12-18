import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthGateView } from './components/AuthGateView';
import { CasesView } from './components/CasesView';
import { CommunityHubView } from './components/CommunityHubView';
import { ComplaintsView } from './components/ComplaintsView';
import { DashboardView } from './components/DashboardView';
import { GovernanceView } from './components/GovernanceView';
import {
  ComplaintDetailDrawer,
  NewComplaintModal,
  SupportModal,
} from './components/Modals';
import { NotificationsView } from './components/NotificationsView';
import { OperationsView } from './components/OperationsView';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { SplashScreen } from './components/SplashScreen';
import { TopBar } from './components/TopBar';
import { useCivix } from './context/CivixContext';
import { COMPLAINT_CATEGORIES, ComplaintCategory } from './types/civix';

export default function App() {
  const {
    user,
    authReady,
    activeNav,
    complaints,
    openComplaintDetail,
    openNewComplaintWithPrefill,
    setActiveNav,
    setSearchQuery,
    toast,
    dismissToast,
  } = useCivix();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const handledUrlParamsRef = useRef(false);
  const handleSplashComplete = useCallback(() => setShowSplash(false), []);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Handle QR Code Registration & Shared Tracking deep-links
  useEffect(() => {
    if (!authReady || !user || handledUrlParamsRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const register = params.get('register');
    const track = params.get('track');

    if (register === '1') {
      handledUrlParamsRef.current = true;
      const rawCat = params.get('category') as ComplaintCategory | null;
      const ward = params.get('ward') || undefined;
      const location = params.get('location') || undefined;
      const isEmergency = params.get('emergency') === '1';
      openNewComplaintWithPrefill({
        category: rawCat && COMPLAINT_CATEGORIES.includes(rawCat) ? rawCat : undefined,
        ward,
        location,
        isEmergency,
        priority: isEmergency ? 'Urgent' : undefined,
      });
      window.history.replaceState({}, '', window.location.pathname);
    } else if (track) {
      const target = complaints.find(
        (c) => c.referenceCode.toLowerCase() === track.toLowerCase()
      );
      if (target) {
        handledUrlParamsRef.current = true;
        openComplaintDetail(target.id);
        window.history.replaceState({}, '', window.location.pathname);
      } else if (complaints.length > 0) {
        handledUrlParamsRef.current = true;
        setSearchQuery(track);
        setActiveNav('complaints');
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [
    authReady,
    user,
    complaints,
    openComplaintDetail,
    openNewComplaintWithPrefill,
    setActiveNav,
    setSearchQuery,
  ]);

  return (
    <>
      {quotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 w-full bg-amber-50 dark:bg-amber-950/90 border-b border-amber-200 dark:border-amber-800 px-4 py-2 text-[12.5px] text-amber-900 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" strokeWidth={1.75} />
            <span>
              The demo Google Maps API key has exceeded its daily quota limit (100 requests/day). Map tiles or place search may pause until reset.{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline hover:opacity-80"
              >
                Learn how to attach your own key
              </a>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setQuotaExceeded(false)}
            aria-label="Dismiss maps quota alert"
            className="p-1 rounded hover:bg-amber-100 dark:hover:bg-amber-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {!authReady || !user ? (
        <AuthGateView />
      ) : (
        <div className="min-h-screen p-3 sm:p-4 lg:p-4">
          <div className="max-w-[1440px] mx-auto flex gap-4 xl:gap-5 items-start">
            <Sidebar
              mobileOpen={mobileNavOpen}
              onCloseMobile={() => setMobileNavOpen(false)}
            />

            <main className="flex-1 min-w-0">
              <TopBar onOpenMobileNav={() => setMobileNavOpen(true)} />

              {activeNav === 'dashboard' && <DashboardView />}
              {activeNav === 'complaints' && <ComplaintsView />}
              {activeNav === 'cases' && <CasesView />}
              {activeNav === 'community' && <CommunityHubView />}
              {activeNav === 'operations' && <OperationsView />}
              {activeNav === 'governance' && <GovernanceView />}
              {activeNav === 'notifications' && <NotificationsView />}
              {activeNav === 'profile' && <ProfileView />}
              {activeNav === 'settings' && <SettingsView />}
            </main>
          </div>

          {/* Interactive Modals & Detail Drawer */}
          <NewComplaintModal />
          <ComplaintDetailDrawer />
          <SupportModal />

          {/* Toast Feedback */}
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-5 right-5 z-[60] max-w-sm rounded-lg bg-[#1b1734] dark:bg-[#2b2548] border border-white/10 text-white px-3.5 py-2.5 shadow-[0_8px_20px_-6px_rgba(27,23,52,0.35)] flex items-center gap-2.5"
            >
              {toast.tone === 'success' && (
                <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" strokeWidth={1.75} />
              )}
              {toast.tone === 'info' && (
                <Info className="w-4 h-4 text-[#c4b5fd] shrink-0" strokeWidth={1.75} />
              )}
              {toast.tone === 'error' && (
                <AlertCircle className="w-4 h-4 text-[#fb7185] shrink-0" strokeWidth={1.75} />
              )}
              <span className="text-[13px] font-medium flex-1 leading-snug">{toast.message}</span>
              <button
                onClick={dismissToast}
                aria-label="Dismiss notification"
                className="p-1 text-white/70 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
      )}

      {showSplash && <SplashScreen onComplete={handleSplashComplete} />}
    </>
  );
}
