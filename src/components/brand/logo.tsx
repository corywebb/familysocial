/* eslint-disable @next/next/no-img-element -- static brand SVGs; no optimization needed */

/** Horizontal lockup. Switches to the reverse version in dark mode. */
export function Logo({ className = "h-8 w-auto" }: { className?: string }) {
  return (
    <picture>
      <source
        srcSet="/brand/familysocial-logo-reverse.svg"
        media="(prefers-color-scheme: dark)"
      />
      <img
        src="/brand/familysocial-logo.svg"
        alt="FamilySocial"
        className={className}
        width={318}
        height={60}
      />
    </picture>
  );
}

/** The house mark alone, for small headers. */
export function Mark({ className = "size-8" }: { className?: string }) {
  return (
    <img
      src="/brand/familysocial-mark.svg"
      alt=""
      aria-hidden
      className={className}
      width={64}
      height={64}
    />
  );
}
