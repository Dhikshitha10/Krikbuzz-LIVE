import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Menu, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/Button';
import { KrikbuzzLogo } from '../ui/KrikbuzzLogo';

export function Navbar({ isMobileMenuOpen, onToggleMobileMenu }) {
  const { isAuthenticated, user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 h-16 bg-[#090F1C]/95 backdrop-blur border-b border-[#26374A]">
      <div className="h-full px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMobileMenuOpen}
            className="lg:hidden p-2 rounded-lg text-[#A8B4C5] hover:text-white hover:bg-[#131F30] transition-colors"
          >
            {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <Link to="/" className="group">
            <KrikbuzzLogo size="sm" />
          </Link>

          <div
            className="hidden sm:inline-flex items-center gap-2 ml-2 px-2.5 py-1 rounded-full bg-[#131F30] border border-[#26374A]"
            title="Realtime match engine arrives in Phase 2"
          >
            <span className="h-2 w-2 rounded-full bg-[#39C6B5]" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A8B4C5]">
              Standby
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {isAuthenticated ? (
            <>
              {isAdmin && (
                <Link
                  to="/admin"
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#39C6B5]/15 text-[#39C6B5] border border-[#39C6B5]/30 hover:bg-[#39C6B5]/25 transition-colors"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Admin
                </Link>
              )}

              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#131F30] border border-[#26374A]">
                <UserIcon className="h-4 w-4 text-[#C7F36B]" aria-hidden="true" />
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-semibold text-white truncate max-w-[120px]">
                    {user?.name}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-[#A8B4C5]">
                    {user?.role}
                  </p>
                </div>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                leftIcon={LogOut}
                aria-label="Log out"
              >
                <span className="hidden sm:inline">Logout</span>
              </Button>
            </>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Log in
                </Button>
              </Link>
              <Link to="/signup">
                <Button variant="primary" size="sm">
                  Sign up
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
