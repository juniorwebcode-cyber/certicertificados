import { memo, useState } from 'react';
import { ArrowRight, Menu, User, UserCheck, X } from 'lucide-react';
import type { ClientAuthUser } from '../types/certi.ts';
import { BrandMark } from './BrandMark.tsx';

export type PublicRoute =
  | 'home'
  | 'services'
  | 'request'
  | 'tracking'
  | 'client-login'
  | 'client-panel'
  | 'admin-login'
  | 'admin-panel';

interface HeaderProps {
  activeRoute: PublicRoute;
  clientUser?: ClientAuthUser | null;
  onNavigate: (route: PublicRoute) => void;
  onPrefetchRoute?: (route: PublicRoute) => void;
}

export const Header = memo(function Header({
  activeRoute,
  clientUser,
  onNavigate,
  onPrefetchRoute,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { route: PublicRoute; label: string }[] = [
    { route: 'home', label: 'Início' },
    { route: 'services', label: 'Serviços' },
    { route: 'request', label: 'Solicitar' },
    { route: 'tracking', label: 'Acompanhar' },
  ];

  const handleNav = (route: PublicRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  const clientFirstName = clientUser?.name.trim().split(/\s+/)[0] || 'Cliente';
  const isClientRoute = activeRoute === 'client-login' || activeRoute === 'client-panel';

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200/90 shadow-[0_2px_16px_rgba(10,37,64,0.04)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand wordmark only */}
        <BrandMark onClick={() => handleNav('home')} />

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          aria-label="Navegação principal"
        >
          {navItems.map((item) => {
            const isActive = activeRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                onMouseEnter={() => onPrefetchRoute?.(item.route)}
                onFocus={() => onPrefetchRoute?.(item.route)}
                className={`group relative py-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C9A227] ${
                  isActive
                    ? 'text-[#0A2540] font-semibold'
                    : 'text-slate-600 hover:text-[#0A2540]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#C9A227] transition-transform duration-200 origin-left ${
                    isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Client Account Login / Panel + Primary CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          {clientUser ? (
            <button
              type="button"
              onClick={() => handleNav('client-panel')}
              onMouseEnter={() => onPrefetchRoute?.('client-panel')}
              className={`certi-btn-outline hidden sm:inline-flex items-center justify-center gap-2 px-4 py-2 text-xs lg:text-sm font-semibold rounded-full border whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] ${
                isClientRoute
                  ? 'bg-[#0A2540]/5 border-[#0A2540] text-[#0A2540]'
                  : 'bg-white border-slate-300 hover:border-[#0A2540] text-[#0A2540]'
              }`}
            >
              <UserCheck className="w-4 h-4 text-[#C9A227]" />
              <span>Olá, {clientFirstName}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('client-login')}
              onMouseEnter={() => onPrefetchRoute?.('client-login')}
              className={`certi-btn-outline hidden sm:inline-flex items-center justify-center gap-2 px-4 py-2 text-xs lg:text-sm font-semibold rounded-full border whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] ${
                isClientRoute
                  ? 'bg-[#0A2540]/5 border-[#0A2540] text-[#0A2540]'
                  : 'bg-white border-slate-300 hover:border-[#0A2540] text-[#0A2540]'
              }`}
            >
              <User className="w-4 h-4 text-[#C9A227]" />
              <span>Entrar</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNav('request')}
            onMouseEnter={() => onPrefetchRoute?.('request')}
            className="group certi-btn-primary hidden sm:inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0A2540] hover:bg-[#13365b] rounded-full whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
          >
            <span>Solicitar Certidão</span>
            <ArrowRight className="w-4 h-4 text-[#C9A227] transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 text-[#0A2540] hover:bg-slate-100 rounded-full transition-colors"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2 shadow-lg">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNav(item.route)}
              className={`w-full text-left px-4 py-3 text-sm font-medium rounded-xl transition-colors ${
                activeRoute === item.route
                  ? 'bg-slate-100 text-[#0A2540] font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => handleNav(clientUser ? 'client-panel' : 'client-login')}
            className="certi-btn-outline w-full px-5 py-3 text-sm font-semibold text-[#0A2540] bg-slate-50 border border-slate-300 rounded-full inline-flex items-center justify-center gap-2"
          >
            {clientUser ? (
              <>
                <UserCheck className="w-4 h-4 text-[#C9A227]" />
                <span>Meu Painel ({clientFirstName})</span>
              </>
            ) : (
              <>
                <User className="w-4 h-4 text-[#C9A227]" />
                <span>Entrar / Área do Cliente</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNav('request')}
            className="certi-btn-primary w-full mt-2 px-5 py-3.5 text-sm font-semibold text-white bg-[#0A2540] rounded-full inline-flex items-center justify-center gap-2"
          >
            <span>Solicitar Certidão</span>
            <ArrowRight className="w-4 h-4 text-[#C9A227]" />
          </button>
        </div>
      )}
    </header>
  );
});
