import React, { useEffect, useState, useCallback } from 'react';
import { ThemeProvider } from './store/ThemeContext';
import { LogiTrackProvider } from './store/LogiTrackContext';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { BentoSection } from './components/BentoSection';
import { SyncShowcaseSection } from './components/SyncShowcaseSection';
import { PricingSection } from './components/PricingSection';
import { ApkDownloadSection } from './components/ApkDownloadSection';
import { Footer } from './components/Footer';
import { CommandTowerView } from './components/CommandTowerView';
import { PublicTrackerView } from './components/PublicTrackerView';
import { ApkModal } from './components/ApkModal';

type RouteView =
  | { kind: 'portal' }
  | { kind: 'torre' }
  | { kind: 'track'; code: string };

function resolveRouteFromHash(): RouteView {
  if (typeof window === 'undefined') return { kind: 'portal' };
  const h = window.location.hash || '';
  if (h.startsWith('#torre')) return { kind: 'torre' };
  if (h.startsWith('#track/')) {
    const code = h.slice('#track/'.length).trim() || 'LT-1048';
    return { kind: 'track', code };
  }
  return { kind: 'portal' };
}

const LogiTrackShell: React.FC = () => {
  const [route, setRoute] = useState<RouteView>(resolveRouteFromHash);
  const [apkModalOpen, setApkModalOpen] = useState(false);

  useEffect(() => {
    const onHashChange = () => {
      const nextRoute = resolveRouteFromHash();
      setRoute(nextRoute);
      if (nextRoute.kind !== 'portal') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const openTower = useCallback(() => {
    if (window.location.hash !== '#torre') {
      window.location.hash = '#torre';
    }
    setRoute({ kind: 'torre' });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const backToPortal = useCallback(() => {
    if (window.location.hash !== '#inicio') {
      window.location.hash = '#inicio';
    }
    setRoute({ kind: 'portal' });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  if (route.kind === 'torre') {
    return <CommandTowerView onBackToPortal={backToPortal} />;
  }

  if (route.kind === 'track') {
    return (
      <PublicTrackerView
        trackingCode={route.code}
        onBackToPortal={backToPortal}
        onOpenTower={openTower}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--ink)]">
      <Navbar onOpenTower={openTower} onOpenApkModal={() => setApkModalOpen(true)} />
      <main className="flex-1">
        <HeroSection onOpenTower={openTower} onOpenApkModal={() => setApkModalOpen(true)} />
        <BentoSection />
        <SyncShowcaseSection />
        <PricingSection onOpenTower={openTower} />
        <ApkDownloadSection onOpenApkModal={() => setApkModalOpen(true)} />
      </main>
      <Footer />
      <ApkModal open={apkModalOpen} onClose={() => setApkModalOpen(false)} />
    </div>
  );
};

export const App: React.FC = () => (
  <ThemeProvider>
    <LogiTrackProvider>
      <LogiTrackShell />
    </LogiTrackProvider>
  </ThemeProvider>
);

export default App;
