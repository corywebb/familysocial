import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { PageColumn, PageSkeleton, PageTitle } from "@/components/page";
import { getGroup } from "@/features/groups/queries";
import { AlbumGrid } from "@/features/media/components/album-grid";
import { Uploader } from "@/features/media/components/uploader";
import { getAlbum } from "@/features/media/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Album" };

export default function AlbumPage(
  props: PageProps<"/g/[groupId]/albums/[albumId]">,
) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Album {...props} />
    </Suspense>
  );
}

async function Album({ params }: PageProps<"/g/[groupId]/albums/[albumId]">) {
  const { groupId, albumId } = await params;
  if (!z.uuid().safeParse(albumId).success) notFound();
  const supabase = await createClient();
  await requireUserOrRedirect(supabase, `/g/${groupId}/albums/${albumId}`);
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();
  const album = await getAlbum(supabase, group.id, albumId);
  if (!album) notFound();

  return (
    <PageColumn>
      <Link
        href={`/g/${group.id}/albums`}
        className="flex min-h-11 items-center font-semibold text-primary"
      >
        All albums
      </Link>
      <PageTitle>{album.title}</PageTitle>
      {album.eventId && (
        <Link
          href={`/g/${group.id}/events/${album.eventId}`}
          className="flex min-h-11 items-center text-primary underline"
        >
          See the event
        </Link>
      )}
      <Uploader groupId={group.id} albumId={album.id} />
      {album.items.length === 0 ? (
        <p className="text-muted-foreground">
          No photos yet. Add the first ones.
        </p>
      ) : (
        <AlbumGrid groupId={group.id} items={album.items} />
      )}
    </PageColumn>
  );
}
