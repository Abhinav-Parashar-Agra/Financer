import { Component, type ErrorInfo, type ReactNode } from 'react';

import { BrandMark } from '@/components/layout/BrandMark';
import { Button } from '@/components/ui/button';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep diagnostics local to the browser console; nothing is sent anywhere.
    console.error('Financer UI error:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="app-canvas flex min-h-dvh items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-[28px] border border-[#ECE8E1] bg-white p-7 text-center shadow-card sm:p-9">
          <div className="mx-auto mb-5 flex justify-center">
            <BrandMark className="h-12 w-12 rounded-2xl" />
          </div>
          <p className="text-xs font-semibold text-[#B54311]">Demo preview ran into a problem</p>
          <h1 className="mt-2 font-display text-[26px] leading-tight font-semibold tracking-[-0.035em]">
            Something on this screen didn&apos;t load.
          </h1>
          <p className="mx-auto mt-3 max-w-[36ch] text-[13.5px] leading-relaxed text-[#6B6B67]">
            Your demo data lives in memory, so reloading starts from a clean fictional sample.
            No information has left this device.
          </p>
          <Button className="mt-6" onClick={() => window.location.reload()}>
            Reload Financer
          </Button>
        </div>
      </div>
    );
  }
}
