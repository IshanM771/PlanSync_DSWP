import {
  Check,
  Compass,
  Copy,
  FlaskConical,
  Home,
  Moon,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { Group, NavPage } from '../types/plansync';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  activeGroup: Group | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavPage; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'group', label: 'My Group', icon: Users },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'lab', label: 'Data Science Lab', icon: FlaskConical },
];

export function Sidebar({
  activePage,
  onNavigate,
  activeGroup,
  darkMode,
  onToggleDarkMode,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    if (!activeGroup) return;
    void navigator.clipboard?.writeText(activeGroup.inviteCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div>
        {/* Brand Block */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              onNavigate('home');
              onCloseMobile();
            }}
            className="text-left focus-visible:rounded-md"
          >
            <span className="block font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              PlanSync
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              Better together
            </span>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden p-2 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary navigation" className="px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive
                      ? 'text-teal-700 dark:text-teal-300'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Group Summary */}
        <div className="mx-3 mt-2 pt-4 border-t border-slate-200 dark:border-slate-800 px-3">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active session
          </p>
          {activeGroup ? (
            <div className="mt-2 space-y-1.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeGroup.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {activeGroup.city} · {activeGroup.members.length}{' '}
                {activeGroup.members.length === 1 ? 'member' : 'members'}
              </p>
              <div className="pt-1 flex items-center justify-between gap-2">
                <code className="font-mono text-xs font-medium tracking-wider text-slate-800 dark:text-slate-200">
                  {activeGroup.inviteCode}
                </code>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  aria-label="Copy invite code"
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-2 space-y-1">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No active group yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Lab automatically uses 3 illustrative demo profiles until you create or join a group.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Footer Controls & Research Attribution */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <span>{darkMode ? 'Dark appearance' : 'Light appearance'}</span>
          {darkMode ? (
            <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4 text-slate-500" aria-hidden="true" />
          )}
        </button>

        <div className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          <p className="font-medium text-slate-700 dark:text-slate-300">
            Rule-based university research prototype
          </p>
          <p className="mt-0.5">
            Data Science with Python · WS 2026/27
          </p>
          <p>Pratham, Ishan, Jharna</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
