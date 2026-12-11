import { Search } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { KIND_LABELS, SEARCH_KINDS, type SearchFilters } from "../schema";

const selectClass =
  "h-11 w-full rounded-md border border-input bg-card px-3 text-[17px]";

/** Plain GET form: works without JavaScript and keeps filters in the URL. */
export function SearchForm({
  action,
  filters,
  people,
  allowAllGroups,
}: {
  action: string;
  filters: SearchFilters;
  people: { id: string; name: string }[];
  allowAllGroups: boolean;
}) {
  const hasFilters = Boolean(
    filters.type || filters.person || filters.from || filters.to,
  );
  return (
    <form
      action={action}
      method="get"
      role="search"
      className="flex flex-col gap-3"
    >
      <Label htmlFor="q">Search memories</Label>
      <div className="flex gap-2">
        <Input
          id="q"
          name="q"
          type="search"
          defaultValue={filters.q}
          placeholder="Words, names, places"
          className="text-[17px]"
          maxLength={200}
          enterKeyHint="search"
        />
        <button type="submit" className={buttonVariants({ size: "lg" })}>
          <Search aria-hidden /> Search
        </button>
      </div>
      <details open={hasFilters} className="rounded-lg bg-linen p-3">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
          Filters
        </summary>
        <div className="flex flex-col gap-3 pt-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="type">Type</Label>
            <select
              id="type"
              name="type"
              defaultValue={filters.type ?? ""}
              className={selectClass}
            >
              <option value="">Everything</option>
              {SEARCH_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}s
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="person">Shared by</Label>
            <select
              id="person"
              name="person"
              defaultValue={filters.person ?? ""}
              className={selectClass}
            >
              <option value="">Anyone</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="from">From</Label>
              <Input
                id="from"
                name="from"
                type="date"
                defaultValue={filters.from ?? ""}
                className="text-[17px]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="to">To</Label>
              <Input
                id="to"
                name="to"
                type="date"
                defaultValue={filters.to ?? ""}
                className="text-[17px]"
              />
            </div>
          </div>
          {allowAllGroups && (
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                name="scope"
                value="all"
                defaultChecked={filters.scope === "all"}
                className="size-5"
              />
              Search all my groups
            </label>
          )}
        </div>
      </details>
    </form>
  );
}
