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

export function Sidebar() {
  const { isAdmin } = useAuth();

  return (
    <aside
      aria-label="Primary navigation"
      className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-[#26374A] bg-[#090F1C] min-h-[calc(100vh-4rem)] p-4 justify-between"
    >
      <nav className="space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = ICON_MAP[item.key] || Home;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150',
                  isActive
                    ? 'bg-[#131F30] text-[#C7F36B] border border-[#26374A]'
                    : 'text-[#A8B4C5] hover:text-white hover:bg-[#131F30]/60 border border-transparent',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        {isAdmin && (
          <div className="pt-4 mt-4 border-t border-[#26374A]">
            <p className="px-3.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#A8B4C5]">
              Administration
            </p>
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150',
                  isActive
                    ? 'bg-[#131F30] text-[#39C6B5] border border-[#26374A]'
                    : 'text-[#A8B4C5] hover:text-white hover:bg-[#131F30]/60 border border-transparent',
                ].join(' ')
              }
            >
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Admin Dashboard</span>
            </NavLink>
          </div>
        )}
      </nav>

      <div className="rounded-xl bg-[#131F30] border border-[#26374A] p-3.5 space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-white">Phase 1 Foundation</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#C7F36B]/15 text-[#C7F36B]">
            Active
          </span>
        </div>
        <p className="text-xs text-[#A8B4C5] leading-relaxed">
          Auth, API health &amp; Socket.IO shell ready for Phase 2 live cricket.
        </p>
      </div>
    </aside>
  );
}
