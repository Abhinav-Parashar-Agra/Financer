import { Skeleton } from '@/components/ui/skeleton';

export function PageLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading page…</span>
      <div className="space-y-2.5">
        <Skeleton className="h-8 w-52 rounded-xl" />
        <Skeleton className="h-4 w-full max-w-md" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-[188px] rounded-[24px]" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <Skeleton className="h-[380px] rounded-[24px] lg:col-span-8" />
        <Skeleton className="h-[380px] rounded-[24px] lg:col-span-4" />
      </div>
    </div>
  );
}
