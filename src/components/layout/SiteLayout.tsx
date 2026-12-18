import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { Header } from '../navigation/Header';
import { Footer } from '../navigation/Footer';
import { IntroCurtain } from '../motion/IntroCurtain';
import { ScrollProgressBar } from '../motion/ScrollProgressBar';
import { SmoothScrollProvider } from '../motion/SmoothScrollProvider';
import { FloatingConcierge } from '../interactions/FloatingConcierge';
import { usePageSeo } from '../../hooks/usePageSeo';
import { trackMonitoringEvent } from '../../services/monitoringService';

interface SiteLayoutProps {
  children: ReactNode;
}

export function SiteLayout({ children }: SiteLayoutProps) {
  const { pathname } = useLocation();
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const isAdminRoute = pathname.startsWith('/admin');

  usePageSeo(pathname);

  useEffect(() => {
    if (!isAdminRoute) {
      void trackMonitoringEvent('page_view', pathname, document.title || pathname);
    }
  }, [pathname, isAdminRoute]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  if (isAdminRoute) {
    return (
      <div className="min-h-[100dvh] bg-[#F4F5F6] text-[#111827] overflow-x-clip">
        <main id="main-content">{children}</main>
      </div>
    );
  }

  return (
    <SmoothScrollProvider>
      <div className="min-h-[100dvh] flex flex-col bg-[#FCFAF6] text-[#242724] overflow-x-clip pb-[calc(3rem+env(safe-area-inset-bottom))] md:pb-0">
        <IntroCurtain />
        <ScrollProgressBar />

        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#202D29] focus:text-[#FCFAF6] focus:text-sm"
        >
          Skip to main content
        </a>

        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <Header />

        <motion.main
          id="main-content"
          key={pathname}
          initial={{ opacity: 0.01, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="flex-1"
        >
          {children}
        </motion.main>

        <Footer />
        <FloatingConcierge />
      </div>
    </SmoothScrollProvider>
  );
}
