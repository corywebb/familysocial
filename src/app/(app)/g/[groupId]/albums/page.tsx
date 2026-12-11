import { Images } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageColumn, PageSkeleton, SectionTitle } from "@/components/page";
import { getGroup } from "@/features/groups/queries";
import { NewAlbumForm } from "@/features/media/components/new-album-form";
import { StorageMeter } from "@/features/media/components/storage-meter";
import { getStorage, listAlbums } from "@/features/media/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Albums" };

export default function AlbumsPage(props: PageProps<"/g/[groupId]/albums">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Albums {...props} />
    </Suspense>
  );
}

async function Albums({ params }: PageProps<"/g/[groupId]/albums">) {
  const { groupId } = await params;
  const supabase = await createClient();
  await requireUserOrRedirect(supabase, `/g/${groupId}/albums`);
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();
  const [albums, storage] = await Promise.all([
    listAlbums(supabase, group.id),
    getStorage(supabase, group.id),
  ]);

  return (
    <PageColumn>
      <details className="rounded-lg bg-card p-4 shadow-card">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
          New album
        </summary>
        <div className="mt-3">
          <NewAlbumForm groupId={group.id} />
        </div>
      </details>

      <section aria-labelledby="albums" className="flex flex-col gap-3">
        <SectionTitle id="albums">Albums</SectionTitle>
        {albums.length === 0 ? (
          <p className="text-muted-foreground">
            No albums yet. Make one, or add an event and its album appears here.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-3">
            {albums.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/g/${group.id}/albums/${a.id}`}
                  className="flex flex-col gap-1 rounded-lg bg-card p-2 shadow-card"
                >
                  <span className="flex aspect-square items-center justify-center overflow-hidden rounded-md bg-linen">
                    {a.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URL
                      <img
                        src={a.coverUrl}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : (
                      <Images
                        className="size-10 text-muted-foreground"
                        aria-hidden
                      />
                    )}
                  </span>
                  <span className="font-semibold break-words">{a.title}</span>
                  <span className="text-[15px] text-muted-foreground">
                    {a.count === 1 ? "1 item" : `${a.count} items`}
                    {a.isEvent ? " · Event" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <StorageMeter {...storage} isOwner={group.role === "owner"} />
    </PageColumn>
  );
}
