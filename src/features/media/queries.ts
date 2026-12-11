import "server-only";

import type { createClient } from "@/lib/supabase/server";

import { storageLevel } from "./schema";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Signed URLs are short-lived; pages re-sign on every render. */
export const SIGNED_URL_SECONDS = 60 * 60;

/**
 * Image transformations need Supabase Pro (and are off in local config.toml).
 * Turn on with SUPABASE_IMAGE_TRANSFORMATIONS=true; otherwise grids get the
 * plain signed original.
 */
const transformsOn = () =>
  process.env.SUPABASE_IMAGE_TRANSFORMATIONS === "true";

type MediaRow = {
  id: string;
  kind: string;
  storage_path: string;
  taken_at: string | null;
  created_at: string;
  status: string;
};

export type MediaItem = {
  id: string;
  kind: "image" | "video";
  thumbUrl: string;
  fullUrl: string;
  takenAt: string | null;
  name: string;
};

/**
 * Sign display URLs for media rows. Rows whose object isn't in Storage yet
 * (upload still running or abandoned) fail to sign and are left out.
 */
export async function signMedia(
  supabase: ServerClient,
  rows: MediaRow[],
  { thumbWidth = 400, fullWidth = 1200 } = {},
): Promise<MediaItem[]> {
  if (!rows.length) return [];
  const bucket = supabase.storage.from("media");
  const { data: plain } = await bucket.createSignedUrls(
    rows.map((r) => r.storage_path),
    SIGNED_URL_SECONDS,
  );
  const plainByPath = new Map(
    (plain ?? [])
      .filter((s) => !s.error && s.signedUrl)
      .map((s) => [s.path, s.signedUrl]),
  );

  const items = await Promise.all(
    rows.map(async (r): Promise<MediaItem | null> => {
      const original = plainByPath.get(r.storage_path);
      if (!original) return null;
      const kind = r.kind === "video" ? "video" : "image";
      let thumbUrl = original;
      let fullUrl = original;
      if (kind === "image" && transformsOn()) {
        const [t, f] = await Promise.all(
          [thumbWidth, fullWidth].map((width) =>
            bucket.createSignedUrl(r.storage_path, SIGNED_URL_SECONDS, {
              transform: {
                width,
                resize: width === thumbWidth ? "cover" : "contain",
              },
            }),
          ),
        );
        thumbUrl = t.data?.signedUrl ?? original;
        fullUrl = f.data?.signedUrl ?? original;
      }
      return {
        id: r.id,
        kind,
        thumbUrl,
        fullUrl,
        takenAt: r.taken_at,
        name: r.storage_path.split("/").pop() ?? "photo",
      };
    }),
  );
  return items.filter((i): i is MediaItem => i !== null);
}

const MEDIA_COLUMNS = "id, kind, storage_path, taken_at, created_at, status";

/**
 * Images show once 'ready'. Videos stay 'uploading' until Mux is wired
 * (complete_media_upload only finalises images), so show any non-failed video
 * whose object exists.
 */
const visible = "status.eq.ready,and(kind.eq.video,status.neq.failed)";

export async function listAlbums(supabase: ServerClient, groupId: string) {
  const { data, error } = await supabase
    .from("albums")
    .select(
      "id, title, event_id, cover_media_id, created_at, media!media_album_id_fkey(count)",
    )
    .eq("group_id", groupId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  const covers = await Promise.all(
    data.map(async (a) => {
      let q = supabase
        .from("media")
        .select(MEDIA_COLUMNS)
        .eq("group_id", groupId)
        .eq("kind", "image")
        .eq("status", "ready");
      q = a.cover_media_id
        ? q.eq("id", a.cover_media_id)
        : q
            .eq("album_id", a.id)
            .order("taken_at", { ascending: false, nullsFirst: false });
      const { data: rows } = await q.limit(1);
      const [item] = await signMedia(supabase, rows ?? []);
      return item?.thumbUrl ?? null;
    }),
  );

  return data.map((a, i) => ({
    id: a.id,
    title: a.title,
    isEvent: a.event_id !== null,
    count: a.media[0]?.count ?? 0,
    coverUrl: covers[i],
  }));
}

/** Album with its media sorted taken_at desc nulls last, then newest added. */
export async function getAlbum(
  supabase: ServerClient,
  groupId: string,
  albumId: string,
) {
  const { data: album } = await supabase
    .from("albums")
    .select("id, title, event_id")
    .eq("group_id", groupId)
    .eq("id", albumId)
    .maybeSingle();
  if (!album) return null;

  const { data: rows, error } = await supabase
    .from("media")
    .select(MEDIA_COLUMNS)
    .eq("group_id", groupId)
    .eq("album_id", albumId)
    .or(visible)
    .order("taken_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;

  return {
    id: album.id,
    title: album.title,
    eventId: album.event_id,
    items: await signMedia(supabase, rows),
  };
}

/** Bytes used of the group's limit, with a level for the upgrade hint. */
export async function getStorage(supabase: ServerClient, groupId: string) {
  const [{ data: group }, { data: usage }] = await Promise.all([
    supabase
      .from("groups")
      .select("storage_limit_bytes")
      .eq("id", groupId)
      .maybeSingle(),
    supabase
      .from("group_storage_usage")
      .select("bytes_used")
      .eq("group_id", groupId)
      .maybeSingle(),
  ]);
  const used = usage?.bytes_used ?? 0;
  const limit = group?.storage_limit_bytes ?? 0;
  return { used, limit, level: storageLevel(used, limit) };
}

/** Signed download URL for the original (keeps EXIF, including location). */
export async function signOriginalDownload(
  supabase: ServerClient,
  groupId: string,
  mediaId: string,
) {
  const { data: row } = await supabase
    .from("media")
    .select("storage_path")
    .eq("group_id", groupId)
    .eq("id", mediaId)
    .maybeSingle();
  if (!row) return null;
  const name = row.storage_path.split("/").pop() ?? "original";
  const { data } = await supabase.storage
    .from("media")
    .createSignedUrl(row.storage_path, 5 * 60, { download: name });
  return data?.signedUrl ?? null;
}
