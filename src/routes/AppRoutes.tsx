import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';

import { AppShell } from '@/components/layout/AppShell';
import { PageLoading } from '@/components/layout/PageLoading';
import NotFoundPage from '@/pages/NotFound';

const DashboardPage = lazy(() => import('@/pages/Dashboard'));
const TransactionsPage = lazy(() => import('@/pages/Transactions'));
const BudgetsPage = lazy(() => import('@/pages/Budgets'));
const SavingsCentrePage = lazy(() => import('@/pages/Savings'));
const DreamBoardPage = lazy(() => import('@/pages/DreamBoard'));
const BigSavingsPage = lazy(() => import('@/pages/BigSavings'));
const EmergencyFundPage = lazy(() => import('@/pages/EmergencyFund'));
const AnalyticsPage = lazy(() => import('@/pages/Analytics'));
const SettingsPage = lazy(() => import('@/pages/Settings'));

function withSuspense(page: ReactNode) {
  return <Suspense fallback={<PageLoading />}>{page}</Suspense>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={withSuspense(<DashboardPage />)} />
        <Route path="transactions" element={withSuspense(<TransactionsPage />)} />
        <Route path="budgets" element={withSuspense(<BudgetsPage />)} />
        <Route path="savings" element={withSuspense(<SavingsCentrePage />)} />
        <Route path="dream-board" element={withSuspense(<DreamBoardPage />)} />
        <Route path="big-savings" element={withSuspense(<BigSavingsPage />)} />
        <Route path="emergency-fund" element={withSuspense(<EmergencyFundPage />)} />
        <Route path="analytics" element={withSuspense(<AnalyticsPage />)} />
        <Route path="settings" element={withSuspense(<SettingsPage />)} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
