import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { CinematicIntro } from './components/CinematicIntro.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Footer } from './components/Footer.tsx';
import { Header, type PublicRoute } from './components/Header.tsx';
import { HomePage } from './components/HomePage.tsx';
import {
  SEED_NOTARIES,
  SEED_PRICING_RULES,
  SEED_SERVICES,
  SEED_SITE_HIGHLIGHTS,
} from './data/seedCatalog.ts';
import type {
  AuthUser,
  ClientAuthUser,
  NotaryOffice,
  OrderTrackingSummary,
  PricingRule,
  ServiceItem,
  SiteHighlight,
} from './types/certi.ts';
import { safeJsonResponse } from './utils/http.ts';

// Pre-wired chunk loaders so routes split cleanly AND can be warmed silently in idle / hover
const loadServicesPage = () => import('./components/ServicesPage.tsx');
const loadRequestFlowPage = () => import('./components/RequestFlowPage.tsx');
const loadTrackingPage = () => import('./components/TrackingPage.tsx');
const loadClientAuthPage = () => import('./components/ClientAuthPage.tsx');
const loadClientPortalPage = () => import('./components/ClientPortalPage.tsx');
const loadAdminLoginPage = () => import('./components/AdminLoginPage.tsx');
const loadAdminDashboard = () => import('./components/AdminDashboard.tsx');

const ServicesPage = lazy(() =>
  loadServicesPage().then((m) => ({ default: m.ServicesPage })),
);
const RequestFlowPage = lazy(() =>
  loadRequestFlowPage().then((m) => ({ default: m.RequestFlowPage })),
);
const TrackingPage = lazy(() =>
  loadTrackingPage().then((m) => ({ default: m.TrackingPage })),
);
const ClientAuthPage = lazy(() =>
  loadClientAuthPage().then((m) => ({ default: m.ClientAuthPage })),
);
const ClientPortalPage = lazy(() =>
  loadClientPortalPage().then((m) => ({ default: m.ClientPortalPage })),
);
const AdminLoginPage = lazy(() =>
  loadAdminLoginPage().then((m) => ({ default: m.AdminLoginPage })),
);
const AdminDashboard = lazy(() =>
  loadAdminDashboard().then((m) => ({ default: m.AdminDashboard })),
);

function prefetchRouteModule(route: PublicRoute): void {
  switch (route) {
    case 'services':
      void loadServicesPage();
      break;
    case 'request':
      void loadRequestFlowPage();
      break;
    case 'tracking':
      void loadTrackingPage();
      break;
    case 'client-login':
      void loadClientAuthPage();
      break;
    case 'client-panel':
      void loadClientPortalPage();
      break;
    case 'admin-login':
      void loadAdminLoginPage();
      break;
    case 'admin-panel':
      void loadAdminDashboard();
      break;
    default:
      break;
  }
}

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-slate-50 px-4">
      <div className="text-center space-y-2">
        <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#0A2540]/20 border-t-[#C9A227] animate-spin" />
        <p className="text-xs font-medium text-slate-500">Carregando módulo seguro...</p>
      </div>
    </div>
  );
}

function CertiShell() {
  const [route, setRoute] = useState<PublicRoute>('home');
  const [services, setServices] = useState<ServiceItem[]>(SEED_SERVICES);
  const [notaries, setNotaries] = useState<NotaryOffice[]>(SEED_NOTARIES);
  const [pricingRules, setPricingRules] = useState<PricingRule[]>(SEED_PRICING_RULES);
  const [siteHighlights, setSiteHighlights] = useState<SiteHighlight[]>(SEED_SITE_HIGHLIGHTS);

  // Pre-selections when navigating from Services / Home into RequestFlow
  const [presetServiceId, setPresetServiceId] = useState<string | undefined>(undefined);
  const [presetUf, setPresetUf] = useState<string | undefined>(undefined);
  const [presetCity, setPresetCity] = useState<string | undefined>(undefined);

  // Latest created order for instant redirect to TrackingPage or ClientPortalPage
  const [latestTracking, setLatestTracking] = useState<OrderTrackingSummary | null>(null);

  // Client session strictly in React memory
  const [clientToken, setClientToken] = useState<string | null>(null);
  const [clientUser, setClientUser] = useState<ClientAuthUser | null>(null);

  // 6-second cinematic logo reveal on initial site entry
  const [showIntro, setShowIntro] = useState(true);
  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
  }, []);

  // Admin session strictly in React memory
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [adminSessionError, setAdminSessionError] = useState<string>('');

  const loadPublicCatalog = useCallback(async () => {
    try {
      const response = await fetch('/api/public/bootstrap');
      if (!response.ok) return;
      const data = await safeJsonResponse<{
        services?: ServiceItem[];
        notaries?: NotaryOffice[];
        pricingRules?: PricingRule[];
        siteHighlights?: SiteHighlight[];
      }>(response);
      if (Array.isArray(data.services)) setServices(data.services);
      if (Array.isArray(data.notaries)) setNotaries(data.notaries);
      if (Array.isArray(data.pricingRules)) setPricingRules(data.pricingRules);
      if (Array.isArray(data.siteHighlights)) setSiteHighlights(data.siteHighlights);
    } catch (err) {
      console.warn('Usando catálogo inicial enquanto servidor carrega:', err);
    }
  }, []);

  useEffect(() => {
    void loadPublicCatalog();
  }, [loadPublicCatalog]);

  // Silently warm primary navigation chunks during browser idle time for zero-delay route switches
  useEffect(() => {
    const warmChunks = () => {
      void loadServicesPage();
      void loadRequestFlowPage();
      void loadTrackingPage();
      void loadClientAuthPage();
    };
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(warmChunks, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmChunks, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  const navigate = useCallback((next: PublicRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleStartRequest = useCallback(
    (serviceId?: string, uf?: string, city?: string) => {
      setPresetServiceId(serviceId);
      setPresetUf(uf);
      setPresetCity(city);
      navigate('request');
    },
    [navigate],
  );

  const handleClientAuthenticated = useCallback((token: string, user: ClientAuthUser) => {
    setClientToken(token);
    setClientUser(user);
  }, []);

  const handleClientLoginSuccess = useCallback(
    (token: string, user: ClientAuthUser) => {
      setClientToken(token);
      setClientUser(user);
      navigate('client-panel');
    },
    [navigate],
  );

  const handleClientLogout = useCallback(() => {
    setClientToken(null);
    setClientUser(null);
    navigate('home');
  }, [navigate]);

  const handleOrderCreated = useCallback(
    (tracking: OrderTrackingSummary, autoLoggedIn = false) => {
      setLatestTracking(tracking);
      if (clientToken || autoLoggedIn) {
        navigate('client-panel');
      } else {
        navigate('tracking');
      }
    },
    [clientToken, navigate],
  );

  const handleAdminLoginSuccess = useCallback(
    (token: string, user: AuthUser) => {
      setAdminSessionError('');
      setAdminToken(token);
      setAdminUser(user);
      navigate('admin-panel');
    },
    [navigate],
  );

  const handleAdminLogout = useCallback(() => {
    setAdminSessionError('');
    setAdminToken(null);
    setAdminUser(null);
    navigate('home');
  }, [navigate]);

  const handleAdminSessionExpired = useCallback(() => {
    setAdminToken(null);
    setAdminUser(null);
    setAdminSessionError('Sua sessão administrativa expirou ou foi reiniciada. Entre novamente para continuar.');
    navigate('admin-login');
  }, [navigate]);

  const handleHeaderNavigate = useCallback(
    (next: PublicRoute) => {
      if (next === 'admin-login' && adminToken && adminUser) {
        navigate('admin-panel');
      } else if ((next === 'client-login' || next === 'client-panel') && clientToken && clientUser) {
        navigate('client-panel');
      } else {
        navigate(next);
      }
    },
    [adminToken, adminUser, clientToken, clientUser, navigate],
  );

  const handleFooterNavigate = useCallback(
    (next: PublicRoute) => {
      if (next === 'admin-login' && adminToken && adminUser) {
        navigate('admin-panel');
      } else {
        navigate(next);
      }
    },
    [adminToken, adminUser, navigate],
  );

  const handleViewServices = useCallback(() => navigate('services'), [navigate]);
  const handleGoTracking = useCallback(
    () => navigate(clientToken ? 'client-panel' : 'tracking'),
    [clientToken, navigate],
  );
  const handleGoHome = useCallback(() => navigate('home'), [navigate]);
  const handleOpenClientArea = useCallback(
    () => navigate(clientToken ? 'client-panel' : 'client-login'),
    [clientToken, navigate],
  );

  if (route === 'admin-panel' && adminToken && adminUser) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AdminDashboard
          token={adminToken}
          user={adminUser}
          onLogout={handleAdminLogout}
          onSessionExpired={handleAdminSessionExpired}
          onDataUpdated={loadPublicCatalog}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0A2540]">
      {showIntro && <CinematicIntro durationMs={6000} onComplete={handleIntroComplete} />}
      <Header
        activeRoute={route}
        clientUser={clientUser}
        onNavigate={handleHeaderNavigate}
        onPrefetchRoute={prefetchRouteModule}
      />

      <main className="flex-1">
        {route === 'home' && (
          <HomePage
            services={services}
            notaries={notaries}
            pricingRules={pricingRules}
            siteHighlights={siteHighlights}
            onStartRequest={handleStartRequest}
            onViewServices={handleViewServices}
            onGoTracking={handleGoTracking}
          />
        )}

        {route === 'services' && (
          <Suspense fallback={<RouteLoadingFallback />}>
            <ServicesPage
              services={services}
              notaries={notaries}
              pricingRules={pricingRules}
              onSelectService={handleStartRequest}
            />
          </Suspense>
        )}

        {route === 'request' && (
          <Suspense fallback={<RouteLoadingFallback />}>
            <RequestFlowPage
              services={services}
              notaries={notaries}
              pricingRules={pricingRules}
              initialServiceId={presetServiceId}
              initialUf={presetUf}
              initialCity={presetCity}
              clientUser={clientUser}
              onClientAuthenticated={handleClientAuthenticated}
              onOrderCreated={handleOrderCreated}
            />
          </Suspense>
        )}

        {route === 'tracking' && (
          <Suspense fallback={<RouteLoadingFallback />}>
            <TrackingPage
              initialTracking={latestTracking}
              clientUser={clientUser}
              onOpenClientArea={handleOpenClientArea}
            />
          </Suspense>
        )}

        {route === 'client-login' && (
          <Suspense fallback={<RouteLoadingFallback />}>
            <ClientAuthPage
              onLoginSuccess={handleClientLoginSuccess}
              onBackToSite={handleGoHome}
            />
          </Suspense>
        )}

        {route === 'client-panel' && clientToken && clientUser && (
          <Suspense fallback={<RouteLoadingFallback />}>
            <ClientPortalPage
              token={clientToken}
              user={clientUser}
              highlightedProtocol={latestTracking?.protocol}
              onStartRequest={handleStartRequest}
              onLogout={handleClientLogout}
            />
          </Suspense>
        )}

        {route === 'admin-login' && (
          <Suspense fallback={<RouteLoadingFallback />}>
            <AdminLoginPage
              initialError={adminSessionError}
              onLoginSuccess={handleAdminLoginSuccess}
              onBackToSite={handleGoHome}
            />
          </Suspense>
        )}
      </main>

      <Footer onNavigate={handleFooterNavigate} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CertiShell />
    </ErrorBoundary>
  );
}
