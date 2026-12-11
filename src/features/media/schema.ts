import { z } from "zod";

export const MB = 1024 ** 2;
export const MAX_FILES = 50;
export const MAX_IMAGE_BYTES = 200 * MB;
// TODO(mux): with Mux direct uploads the spec allows 2 GB per video. Until then
// videos go to Storage, whose `media` bucket caps each object at 200 MB
// (local Supabase also has a global 50 MiB cap in supabase/config.toml).
export const MAX_VIDEO_BYTES = 200 * MB;

export type MediaKind = "image" | "video";

export function kindOf(mime: string): MediaKind | null {
  if (/^image\/[\w.+-]+$/.test(mime)) return "image";
  if (/^video\/[\w.+-]+$/.test(mime)) return "video";
  return null;
}

/** Strip path parts and characters Storage keys don't like; keep the extension. */
export function safeFileName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+/, "")
    .slice(-120);
  return cleaned || "file";
}

export const UploadFile = z
  .object({
    name: z.string().trim().min(1).max(255),
    type: z.string().max(100),
    size: z.number().int().positive(),
    takenAt: z.iso.datetime({ offset: true }).nullable(),
  })
  .superRefine((f, ctx) => {
    const kind = kindOf(f.type);
    if (!kind) {
      ctx.addIssue({
        code: "custom",
        message: `${f.name} isn't a photo or video.`,
      });
      return;
    }
    const max = kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    if (f.size > max)
      ctx.addIssue({
        code: "custom",
        message: `${f.name} is too big. The limit is ${max / MB} MB.`,
      });
  });

export const RequestUploadsInput = z.object({
  groupId: z.uuid(),
  albumId: z.uuid().nullable().default(null),
  postId: z.uuid().nullable().default(null),
  files: z
    .array(UploadFile)
    .min(1, "Choose at least one photo or video.")
    .max(MAX_FILES, `You can add up to ${MAX_FILES} at a time.`),
});
export type RequestUploadsInput = z.input<typeof RequestUploadsInput>;

export const CompleteUploadInput = z.object({
  groupId: z.uuid(),
  mediaId: z.uuid(),
});

export const CreateAlbumInput = z.object({
  groupId: z.uuid(),
  title: z
    .string()
    .trim()
    .min(1, "Give the album a name.")
    .max(200, "Keep the name under 200 characters."),
});

/** Whether adding `incoming` bytes stays within the group's limit. */
export function checkQuota(used: number, limit: number, incoming: number) {
  return used + incoming <= limit;
}

export type StorageLevel = "ok" | "near" | "full";

/** "near" from 90% used, "full" at or past the limit. */
export function storageLevel(used: number, limit: number): StorageLevel {
  if (limit <= 0 || used >= limit) return "full";
  return used / limit >= 0.9 ? "near" : "ok";
}

export function formatBytes(bytes: number) {
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  const n = i === 0 ? String(v) : v < 10 ? v.toFixed(1) : Math.round(v);
  return `${n} ${units[i]}`;
}
