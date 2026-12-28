import { NavLink } from 'react-router-dom';
import {
  Home,
  Radio,
  Target,
  Trophy,
  MessageSquare,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { NAV_ITEMS } from '../../utils/constants';
import { useAuth } from '../../hooks/useAuth';

const ICON_MAP = {
  home: Home,
  live: Radio,
  predictions: Target,
  leaderboard: Trophy,
  chat: MessageSquare,
  ask: Sparkles,
};

export function MobileNavigation({ isOpen, onClose }) {
  const { isAdmin } = useAuth();

  return (
    <>
      {/* Slide-down drawer on mobile */}
      {isOpen && (
        <div className="lg:hidden fixed inset-x-0 top-16 z-30 bg-[#090F1C] border-b border-[#26374A] p-4 shadow-card">
          <nav aria-label="Mobile navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = ICON_MAP[item.key] || Home;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  onClick={onClose}
                  className={({ isActive }) =>
                    [
                      'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-[#131F30] text-[#C7F36B] border border-[#26374A]'
                        : 'text-[#A8B4C5] hover:text-white hover:bg-[#131F30]/60',
                    ].join(' ')
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}

            {isAdmin && (
              <NavLink
                to="/admin"
                onClick={onClose}
                className={({ isActive }) =>
                  [
                    'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#131F30] text-[#39C6B5] border border-[#26374A]'
                      : 'text-[#A8B4C5] hover:text-white hover:bg-[#131F30]/60',
                  ].join(' ')
                }
              >
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Admin Dashboard</span>
              </NavLink>
            )}
          </nav>
        </div>
      )}

      {/* Compact bottom bar for quick mobile switching */}
      <nav
        aria-label="Quick mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-[#090F1C]/95 backdrop-blur border-t border-[#26374A] px-2 flex items-center justify-around"
      >
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = ICON_MAP[item.key] || Home;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                [
                  'flex flex-col items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors',
                  isActive ? 'text-[#C7F36B]' : 'text-[#A8B4C5] hover:text-white',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate max-w-[60px]">{item.label.split(' ')[0]}</span>
            </NavLink>
          );
        })}
      </nav>
    </>
  );
}
