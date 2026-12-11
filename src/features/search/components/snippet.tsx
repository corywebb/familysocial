import { parseSnippet } from "../schema";

/** A search snippet with matches highlighted. Text only: no HTML is ever injected. */
export function Snippet({ value }: { value: string | null }) {
  return (
    <>
      {parseSnippet(value).map((p, i) =>
        p.mark ? (
          <mark key={i} className="rounded-sm bg-accent px-0.5 text-foreground">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}
