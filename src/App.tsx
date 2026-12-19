import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

import { AppErrorBoundary } from '@/components/layout/AppErrorBoundary';
import { FinanceProvider } from '@/context/FinanceProvider';
import { NotificationProvider } from '@/context/NotificationProvider';
import { AppRoutes } from '@/routes/AppRoutes';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <NotificationProvider>
        <FinanceProvider>
          <ScrollToTop />
          <AppRoutes />
        </FinanceProvider>
      </NotificationProvider>
    </AppErrorBoundary>
  );
}
