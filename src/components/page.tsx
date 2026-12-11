import { cn } from "cn";

/** Mobile-first page column: 16px gutter, readable width on desktop. */
export function PageColumn({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-6",
        className,
      )}
    >
      {children}
    </main>
  );
}

export function PageTitle({
  children,
  as: Tag = "h1",
}: {
  children: React.ReactNode;
  /** Use "h2" inside group pages, where the group name is the h1. */
  as?: "h1" | "h2";
}) {
  return (
    <Tag className="font-display text-[30px] leading-9 font-semibold tracking-tight">
      {children}
    </Tag>
  );
}

export function SectionTitle({
  children,
  id,
}: {
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <h2
      id={id}
      className="font-display text-[23px] leading-[30px] font-semibold"
    >
      {children}
    </h2>
  );
}

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-lg bg-card p-4 shadow-card", className)}>
      {children}
    </div>
  );
}

/** Loading placeholder block. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("rounded-md bg-linen motion-safe:animate-pulse", className)}
    />
  );
}

export function PageSkeleton() {
  return (
    <PageColumn>
      <p className="sr-only" role="status">
        Loading
      </p>
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </PageColumn>
  );
}
