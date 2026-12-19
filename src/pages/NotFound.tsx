import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[58vh] flex-col items-center justify-center py-10 text-center">
      <span className="font-display inline-flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#FFF1E8] text-[#B54311]">
        <Compass className="h-7 w-7" strokeWidth={1.7} aria-hidden="true" />
      </span>
      <p className="mt-5 text-xs font-bold text-[#B54311]">404 · Page not found</p>
      <h1 className="mt-2 max-w-[16ch] text-[32px] leading-[1.08] font-semibold tracking-[-0.04em] sm:text-[40px]">
        This page took a wrong turn.
      </h1>
      <p className="mt-3 max-w-[46ch] text-sm leading-relaxed text-[#6B6B67]">
        The address you opened isn&apos;t part of the Financer workspace. Head back to your
        overview or jump into the ledger.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Button asChild>
          <Link to="/">
            <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Back to Dashboard
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/transactions">Open Transactions</Link>
        </Button>
      </div>
    </div>
  );
}
