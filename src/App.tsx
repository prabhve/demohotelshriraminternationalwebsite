import { useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { SiteContentProvider } from './context/SiteContentContext';
import { SiteLayout } from './components/layout/SiteLayout';
import { AppRoutes } from './routes/AppRoutes';
import { getMotionPolicy } from './hooks/useEffectiveReducedMotion';

export default function App() {
  const motionPolicy = getMotionPolicy();

  useEffect(() => {
    document.documentElement.dataset.motionPolicy = motionPolicy;
  }, [motionPolicy]);

  return (
    <MotionConfig reducedMotion={motionPolicy}>
      <BrowserRouter>
        <SiteContentProvider>
          <SiteLayout>
            <AppRoutes />
          </SiteLayout>
        </SiteContentProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
