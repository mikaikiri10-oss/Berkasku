import React from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  FileText,
  Home,
  LayoutGrid,
  Lock,
  Settings,
  Wallet,
} from 'lucide-react';
import type {NavTab} from '../types/models';
import {PWAInstallButton} from './PWAInstallButton';

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onLockNow: () => void;
  ownerName: string;
  urgentReminderCount: number;
  children: React.ReactNode;
}

const MAIN_NAV_ITEMS: Array<{
  id: Exclude<NavTab, 'pengaturan'>;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {id: 'beranda', label: 'Beranda', icon: Home},
  {id: 'aktivitas', label: 'Aktivitas', icon: ArrowLeftRight},
  {id: 'kategori', label: 'Kategori', icon: LayoutGrid},
  {id: 'dokumen', label: 'Dokumen', icon: FileText},
  {id: 'laporan', label: 'Laporan', icon: BarChart3},
];

const TAB_TITLES: Record<NavTab, string> = {
  beranda: 'Beranda',
  aktivitas: 'Aktivitas Keuangan',
  kategori: 'Kategori',
  dokumen: 'Dokumen Pribadi',
  laporan: 'Laporan Offline',
  pengaturan: 'Pengaturan',
};

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  onLockNow,
  ownerName,
  urgentReminderCount,
  children,
}) => {
  return (
    <div className="min-h-dvh bg-[#F1F7F6] text-[#102A28] flex flex-col lg:flex-row">
      {/* Desktop Sidebar Navigation (expanded on 1024px+ viewports) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-68 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh bg-white/85 backdrop-blur-md border-r border-[#DCECE9] px-5 py-6 justify-between">
        <div>
          <button
            type="button"
            onClick={() => onSelectTab('beranda')}
            className="flex items-center gap-3 w-full text-left mb-8 cursor-pointer"
          >
            <div className="w-11 h-11 rounded-2xl hero-teal-card flex items-center justify-center text-white shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="block text-lg font-bold tracking-tight text-[#102A28] truncate">
                MyPersonal
              </span>
              <span className="block text-xs text-[#4A6663] truncate">{ownerName}</span>
            </div>
          </button>

          <nav className="space-y-1.5" aria-label="Navigasi utama">
            {MAIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full min-h-[46px] px-4 rounded-2xl flex items-center justify-between text-sm font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0D9488] text-white shadow-[0_8px_18px_-6px_rgba(13,148,136,0.45)]'
                      : 'text-[#4A6663] hover:bg-[#E7F5F2] hover:text-[#0F766E]'
                  }`}
                >
                  <span className="flex items-center gap-3 whitespace-nowrap">
                    <Icon className="w-5 h-5 shrink-0" />
                    {item.label}
                  </span>
                  {item.id === 'dokumen' && urgentReminderCount > 0 && (
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        isActive ? 'text-white/95' : 'text-[#DC2626]'
                      }`}
                    >
                      {urgentReminderCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-[#E3F2EF]">
          <button
            type="button"
            onClick={() => onSelectTab('pengaturan')}
            className={`w-full min-h-[44px] px-4 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === 'pengaturan'
                ? 'bg-[#E3F2EF] text-[#0F766E]'
                : 'text-[#4A6663] hover:bg-[#F1F7F6] hover:text-[#102A28]'
            }`}
          >
            <Settings className="w-5 h-5 shrink-0" />
            <span>Pengaturan</span>
          </button>
          <button
            type="button"
            onClick={onLockNow}
            className="w-full min-h-[44px] px-4 rounded-2xl flex items-center gap-3 text-sm font-semibold text-[#4A6663] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors cursor-pointer"
          >
            <Lock className="w-5 h-5 shrink-0" />
            <span>Kunci Aplikasi</span>
          </button>
          <div className="pt-2">
            <PWAInstallButton compact />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Sticky Mobile Top Bar (<= 56px) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-[#F1F7F6]/90 backdrop-blur-md border-b border-[#DCECE9]/70 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl hero-teal-card flex items-center justify-center text-white shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <h1 className="text-base font-bold text-[#102A28] truncate">
              {activeTab === 'beranda' ? 'MyPersonal' : TAB_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onLockNow}
              aria-label="Kunci aplikasi"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#4A6663] hover:bg-white/80 hover:text-[#0F766E] transition-colors cursor-pointer"
            >
              <Lock className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('pengaturan')}
              aria-label="Pengaturan"
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                activeTab === 'pengaturan'
                  ? 'bg-[#0D9488] text-white'
                  : 'text-[#4A6663] hover:bg-white/80 hover:text-[#0F766E]'
              }`}
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Content Workspace */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-8 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Fixed 5-Tab Bottom Navigation Bar on Mobile / Tablet */}
      <nav
        aria-label="Menu navigasi bawah"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DCECE9] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 max-w-xl mx-auto">
          {MAIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                  isActive ? 'text-[#0D9488]' : 'text-[#6A8582] hover:text-[#0F766E]'
                }`}
              >
                <span
                  className={`flex items-center justify-center w-10 h-7 rounded-xl transition-colors ${
                    isActive ? 'bg-[#E3F2EF]' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[10px] font-semibold tracking-tight mt-0.5 whitespace-nowrap">
                  {item.label}
                </span>
                {item.id === 'dokumen' && urgentReminderCount > 0 && (
                  <span className="absolute top-1.5 right-[22%] text-[10px] font-bold text-[#DC2626] tabular-nums">
                    {urgentReminderCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
