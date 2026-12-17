import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { SiteLayout } from './components/layout/SiteLayout';
import { AppRoutes } from './routes/AppRoutes';

export default function App() {
  return (
    <MotionConfig reducedMotion="never">
      <BrowserRouter>
        <SiteLayout>
          <AppRoutes />
        </SiteLayout>
      </BrowserRouter>
    </MotionConfig>
  );
}
