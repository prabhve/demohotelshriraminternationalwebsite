import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { SiteContentProvider } from './context/SiteContentContext';
import { SiteLayout } from './components/layout/SiteLayout';
import { AppRoutes } from './routes/AppRoutes';

export default function App() {
  return (
    <MotionConfig reducedMotion="never">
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
