import {
  Bell,
  ChevronDown,
  FilePlus2,
  Globe,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import { AppLanguage, LANGUAGE_OPTIONS } from '../lib/i18n';
import { formatRelativeTime, getFirstName } from '../lib/validation';
import { ROLE_LABELS } from '../types/civix';

const CIVIC_SERVICES = [
  { name: 'Report Road Pothole', category: 'Roads & Infrastructure' },
  { name: 'Streetlight Repair Request', category: 'Street Lighting' },
  { name: 'Water & Drainage Leakage', category: 'Water & Drainage' },
  { name: 'Revenue Document Support', category: 'Revenue & Land' },
  { name: 'Waste Collection Pickup', category: 'Sanitation & Waste' },
];

export function TopBar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const {
    user,
    profile,
    searchQuery,
    setSearchQuery,
    complaints,
    notifications,
    unreadCount,
    markNotificationRead,
    openComplaintDetail,
    openNewComplaint,
    setActiveNav,
    signOutUser,
  } = useCivix();
  const { theme, toggleTheme } = useTheme();
  const { lang, setLang, t } = useI18n();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const displayName = profile?.displayName || user?.displayName || 'User';
  const firstName = getFirstName(displayName);
  const initial = (firstName[0] || 'U').toUpperCase();
  const roleLabel = profile ? ROLE_LABELS[profile.role] : 'Citizen';

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { complaints: [], services: [] };
    return {
      complaints: complaints
        .filter(
          (c) =>
            c.referenceCode.toLowerCase().includes(q) ||
            c.title.toLowerCase().includes(q) ||
            c.department.toLowerCase().includes(q) ||
            c.category.toLowerCase().includes(q) ||
            c.location.toLowerCase().includes(q)
        )
        .slice(0, 4),
      services: CIVIC_SERVICES.filter(
        (s) =>
          s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
      ).slice(0, 3),
    };
  }, [searchQuery, complaints]);

  const showDropdown =
    searchFocused &&
    searchQuery.trim().length > 0 &&
    (searchResults.complaints.length > 0 || searchResults.services.length > 0);

  return (
    <header className="flex items-center justify-between gap-2.5 mb-3.5">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <button
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden civix-card w-10 h-10 rounded-lg flex items-center justify-center text-[#2d2549] dark:text-[#e7e2f5] shrink-0 cursor-pointer"
        >
          <Menu className="w-[18px] h-[18px]" strokeWidth={1.75} />
        </button>

        <div ref={searchRef} className="relative flex-1 max-w-[500px]">
          <Search
            className="w-4 h-4 text-[#736c8c] dark:text-[#a8a0c2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('topbar.searchPlaceholder')}
            aria-label={t('topbar.searchPlaceholder')}
            className="w-full h-[40px] pl-10 pr-9 rounded-lg bg-white dark:bg-[#1d1930] border border-[#e3deef] dark:border-[#342e52] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] placeholder:text-[#7a7394] dark:placeholder:text-[#9890b3] shadow-[0_1px_2px_rgba(27,23,52,0.03)] focus:outline-none focus:border-[#7c56d4] focus:ring-2 focus:ring-[#7c56d4]/15 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#736c8c] dark:text-[#a8a0c2] hover:bg-[#f2eef9] dark:hover:bg-[#2c2648] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          )}

          {showDropdown && (
            <div className="absolute left-0 right-0 top-[46px] civix-card rounded-xl p-1.5 z-40">
              {searchResults.complaints.length > 0 && (
                <div className="mb-1">
                  <p className="px-2.5 py-1 text-[11px] font-medium text-[#756e8f] dark:text-[#a8a0c2]">
                    {t('nav.complaints')}
                  </p>
                  {searchResults.complaints.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        openComplaintDetail(c.id);
                        setSearchFocused(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#f4f1fa] dark:hover:bg-[#292344] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[#1b1734] dark:text-[#f2effa] truncate">
                          {c.referenceCode} · {c.title}
                        </p>
                        <p className="text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2] truncate">
                          {c.department}
                        </p>
                      </div>
                      <span className="text-[11px] font-medium text-[#5b32b8] dark:text-[#c4b5fd] shrink-0">
                        {c.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {searchResults.services.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[11px] font-medium text-[#756e8f] dark:text-[#a8a0c2]">
                    Civic Services
                  </p>
                  {searchResults.services.map((s) => (
                    <button
                      key={s.name}
                      onClick={() => {
                        openNewComplaint();
                        setSearchFocused(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#f4f1fa] dark:hover:bg-[#292344] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-[13px] text-[#1b1734] dark:text-[#f2effa]">{s.name}</span>
                      <span className="text-[11.5px] text-[#5b32b8] dark:text-[#c4b5fd]">File</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Language switcher */}
        <label className="hidden sm:inline-flex items-center gap-1.5 h-[40px] px-2.5 rounded-lg bg-white dark:bg-[#1d1930] border border-[#e3deef] dark:border-[#342e52] shadow-[0_1px_2px_rgba(27,23,52,0.03)] text-[#362f52] dark:text-[#dcd6ef]">
          <Globe className="w-[15px] h-[15px] text-[#5b32b8] dark:text-[#c4b5fd] shrink-0" strokeWidth={1.75} />
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as AppLanguage)}
            aria-label={t('settings.language')}
            className="bg-transparent text-[12px] font-medium focus:outline-none cursor-pointer pr-0.5 dark:bg-[#1d1930] dark:text-[#f2effa]"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.nativeLabel}
              </option>
            ))}
          </select>
        </label>

        {/* Theme toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? t('topbar.lightMode') : t('topbar.darkMode')}
          title={theme === 'dark' ? t('topbar.lightMode') : t('topbar.darkMode')}
          className="w-[40px] h-[40px] rounded-lg bg-white dark:bg-[#1d1930] hover:bg-[#f5f2fa] dark:hover:bg-[#292344] border border-[#e3deef] dark:border-[#342e52] shadow-[0_1px_2px_rgba(27,23,52,0.03)] flex items-center justify-center text-[#362f52] dark:text-[#f5d08a] transition-colors cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="w-[17px] h-[17px]" strokeWidth={1.75} />
          ) : (
            <Moon className="w-[17px] h-[17px]" strokeWidth={1.75} />
          )}
        </button>

        <div ref={notifRef} className="relative">
          <button
            onClick={() => setNotifOpen((v) => !v)}
            aria-label={`${t('dashboard.notifications')}${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
            className="relative w-[40px] h-[40px] rounded-lg bg-white dark:bg-[#1d1930] hover:bg-[#f5f2fa] dark:hover:bg-[#292344] border border-[#e3deef] dark:border-[#342e52] shadow-[0_1px_2px_rgba(27,23,52,0.03)] flex items-center justify-center text-[#362f52] dark:text-[#e7e2f5] transition-colors cursor-pointer"
          >
            <Bell className="w-[17px] h-[17px]" strokeWidth={1.75} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md bg-[#be185d] text-white text-[10px] font-semibold flex items-center justify-center border border-white dark:border-[#1d1930] tabular-nums">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-[46px] w-[312px] max-w-[88vw] civix-card rounded-xl p-2.5 z-50">
              <div className="flex items-center justify-between px-1.5 pb-2 border-b border-[#efebf7] dark:border-[#2f294d]">
                <span className="font-display text-[13.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                  {t('dashboard.notifications')}
                </span>
                <button
                  onClick={() => {
                    setNotifOpen(false);
                    setActiveNav('notifications');
                  }}
                  className="text-[12px] font-medium text-[#5b32b8] dark:text-[#c4b5fd] hover:underline cursor-pointer"
                >
                  {t('dashboard.viewAll')}
                </button>
              </div>
              <div className="max-h-[250px] overflow-y-auto divide-y divide-[#f2eef8] dark:divide-[#2b2546]">
                {notifications.length > 0 ? (
                  notifications.slice(0, 5).map((n) => (
                    <button
                      key={n.id}
                      onClick={() => {
                        void markNotificationRead(n.id, true);
                        setNotifOpen(false);
                        if (n.complaintId && complaints.some((c) => c.id === n.complaintId)) {
                          openComplaintDetail(n.complaintId);
                        } else {
                          setActiveNav('notifications');
                        }
                      }}
                      className="w-full text-left py-2.5 px-1.5 hover:bg-[#f7f5fc] dark:hover:bg-[#292344] rounded-lg flex items-start gap-2 cursor-pointer"
                    >
                      <span
                        className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                          n.read ? 'bg-[#d0c8e2] dark:bg-[#49426c]' : 'bg-[#5b32b8] dark:bg-[#a78bfa]'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] text-[#1b1734] dark:text-[#f2effa] leading-snug">
                          {n.message}
                        </p>
                        <p className="text-[11px] text-[#736c8c] dark:text-[#a8a0c2] mt-0.5 tabular-nums">
                          {n.complaintRef ? `${n.complaintRef} · ` : ''}
                          {formatRelativeTime(n.createdAtMs)}
                        </p>
                      </div>
                    </button>
                  ))
                ) : (
                  <p className="py-6 text-center text-[12.5px] text-[#736c8c] dark:text-[#a8a0c2]">
                    No notifications yet.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div ref={menuRef} className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="h-[40px] pl-1.5 pr-3 rounded-lg bg-white dark:bg-[#1d1930] hover:bg-[#f5f2fa] dark:hover:bg-[#292344] border border-[#e3deef] dark:border-[#342e52] shadow-[0_1px_2px_rgba(27,23,52,0.03)] flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={firstName}
                referrerPolicy="no-referrer"
                className="w-[28px] h-[28px] rounded-md object-cover"
              />
            ) : (
              <span className="w-[28px] h-[28px] rounded-md bg-[#5b32b8] text-white text-[12.5px] font-semibold flex items-center justify-center shrink-0">
                {initial}
              </span>
            )}
            <span className="text-[13px] font-medium text-[#1b1734] dark:text-[#f2effa] hidden sm:inline max-w-[120px] truncate">
              {firstName}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#6d6687] dark:text-[#a8a0c2] transition-transform duration-150 ${
                menuOpen ? 'rotate-180' : ''
              }`}
              strokeWidth={1.75}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-[46px] w-[236px] civix-card rounded-xl p-1.5 z-50"
            >
              <div className="px-3 py-2 border-b border-[#efebf7] dark:border-[#2f294d] mb-1">
                <p className="text-[13.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] truncate">
                  {displayName}
                </p>
                <p className="text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2] truncate">
                  {user?.email}
                </p>
                <p className="text-[11px] font-medium text-[#5b32b8] dark:text-[#c4b5fd] mt-1">
                  Role: {roleLabel}
                </p>
              </div>

              <button
                onClick={() => {
                  setMenuOpen(false);
                  openNewComplaint();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#282140] dark:text-[#ebe7f7] hover:bg-[#f4f1fa] dark:hover:bg-[#292344] transition-colors cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                {t('topbar.registerComplaint')}
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setActiveNav('profile');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#282140] dark:text-[#ebe7f7] hover:bg-[#f4f1fa] dark:hover:bg-[#292344] transition-colors cursor-pointer"
              >
                <UserIcon className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                {t('nav.profile')}
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setActiveNav('settings');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#282140] dark:text-[#ebe7f7] hover:bg-[#f4f1fa] dark:hover:bg-[#292344] transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                {t('nav.settings')}
              </button>

              <div className="border-t border-[#efebf7] dark:border-[#2f294d] mt-1 pt-1">
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    void signOutUser();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" strokeWidth={1.75} />
                  {t('topbar.signOut')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
