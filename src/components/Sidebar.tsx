import {
  Bell,
  FileText,
  Folder,
  Globe,
  Landmark,
  LayoutGrid,
  Settings,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { useCivix } from '../context/CivixContext';
import { useI18n } from '../context/I18nContext';
import { TranslationKey } from '../lib/i18n';
import { NavSection, UserRole } from '../types/civix';
import { CivicSidebarGraphic } from './CivicVisuals';
import { CivixLogo } from './CivixLogo';

type NavEntry = {
  id: NavSection;
  labelKey?: TranslationKey;
  label?: string;
  icon: typeof LayoutGrid;
  roles?: UserRole[];
};

const NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutGrid },
  { id: 'complaints', labelKey: 'nav.complaints', icon: FileText },
  { id: 'cases', labelKey: 'nav.cases', icon: Folder },
  { id: 'community', label: 'Community', icon: Globe },
  {
    id: 'operations',
    label: 'Operations',
    icon: Wrench,
    roles: ['officer', 'field_worker', 'super_admin'],
  },
  {
    id: 'governance',
    label: 'Governance',
    icon: Landmark,
    roles: ['super_admin'],
  },
  { id: 'notifications', labelKey: 'nav.notifications', icon: Bell },
  { id: 'profile', labelKey: 'nav.profile', icon: User },
  { id: 'settings', labelKey: 'nav.settings', icon: Settings },
];

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const { activeNav, setActiveNav, unreadCount, profile } = useCivix();
  const { t } = useI18n();

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.roles || (profile?.role && item.roles.includes(profile.role))
  );

  const handleSelect = (id: NavSection) => {
    setActiveNav(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="civix-sidebar flex flex-col h-full rounded-xl p-3.5 select-none">
      <div className="flex justify-end lg:hidden mb-1">
        <button
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="p-1.5 rounded-lg text-[#5e5878] dark:text-[#b4acd0] hover:bg-[#f2eef9] dark:hover:bg-[#2a2445] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>

      {/* Brand lockup */}
      <button
        onClick={() => handleSelect('dashboard')}
        className="flex flex-col items-center text-center pt-2 pb-5 mb-2 border-b border-[#efebf7] dark:border-[#2e2849] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b32b8] rounded-lg"
      >
        <CivixLogo className="w-[54px] h-[44px] mb-1.5" />
        <span className="font-display text-[17px] font-bold tracking-[0.06em] text-[#1b1734] dark:text-[#f2effa] leading-none">
          CIVIX
        </span>
        <span className="text-[11px] font-medium text-[#645d7d] dark:text-[#a8a0c2] mt-1">
          {t('brand.subtitle')}
        </span>
      </button>

      {/* Navigation items */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-1">
        {visibleItems.map(({ id, labelKey, label, icon: Icon }) => {
          const isActive = activeNav === id;
          return (
            <button
              key={id}
              onClick={() => handleSelect(id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'civix-nav-active text-white'
                  : 'text-[#312b4a] dark:text-[#dcd6ef] hover:bg-[#f4f1fa] dark:hover:bg-[#272241]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`w-[17px] h-[17px] shrink-0 ${
                    isActive ? 'text-white' : 'text-[#5b5475] dark:text-[#b1a8cf]'
                  }`}
                  strokeWidth={1.75}
                />
                <span>{labelKey ? t(labelKey) : label}</span>
              </span>
              {id === 'notifications' && unreadCount > 0 && (
                <span
                  className={`min-w-[20px] h-[18px] px-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-[#f8e1ed] dark:bg-pink-950/60 text-[#be185d] dark:text-pink-300'
                  }`}
                >
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom civic service graphic card */}
      <div className="mt-4 rounded-lg overflow-hidden bg-[#f8f5fc] dark:bg-[#211d36] border border-[#e7dff3] dark:border-[#342e52] shrink-0">
        <div className="px-3 pt-3 pb-1 flex items-center justify-center">
          <CivicSidebarGraphic className="w-full h-[68px]" />
        </div>
        <div className="px-3 py-2 text-center border-t border-[#efe9f7] dark:border-[#2e2849]">
          <p className="text-[11px] font-semibold text-[#2d2549] dark:text-[#e4def4] leading-snug">
            Smart Civic Governance
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[212px] xl:w-[220px] shrink-0 h-[calc(100vh-32px)] sticky top-4">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close overlay"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-[#1b1734]/35 backdrop-blur-[1px] cursor-pointer"
          />
          <aside className="relative w-[248px] max-w-[82vw] h-full p-3 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
