---
name: media-upload
description: Use for anything touching photo or video upload, display, storage paths, quotas, Mux, or copying media when a post goes to several groups in familysocial.
---

# Media upload and display

## Storage layout

- One private bucket: `media`.
- Path: `{group_id}/{media_id}/{original_filename}`. The first path segment is what the storage policy checks with `is_group_member`.
- A `media` row exists for every object: `group_id`, `uploader_id`, `kind`, `storage_path`, `bytes`, `taken_at`, `width`, `height`, `status`, plus Mux ids for video.

## Upload flow

1. **Pick:** multi-select `<input type="file" accept="image/*,video/*" multiple>`. On the client, read EXIF `DateTimeOriginal` (use `exifr`) for `taken_at`; fall back to `file.lastModified`.
2. **Request:** Server Action `requestUploads({ groupId, albumId?, postId?, files: [{ name, type, size, takenAt }] })`:
   - validate with Zod (allowed types, max 200 MB per image, 2 GB per video, max 50 files per call);
   - `requireMember`;
   - check `group_storage_usage.bytes_used + total <= groups.storage_limit_bytes`, otherwise return `{ ok: false, reason: 'storage_full' }` so the UI can show the upgrade prompt to the owner and a friendly message to members;
   - insert `media` rows with `status = 'uploading'`;
   - images: `supabase.storage.from('media').createSignedUploadUrl(path)`;
   - videos: create a Mux direct upload with `passthrough = media.id`, `playback_policy: ['signed']`, `cors_origin` = app URL.
3. **Upload:** in parallel (3 at a time) with per-file progress. Large images use resumable (TUS) uploads.
4. **Complete:** images → `completeUpload(mediaId)` sets `status = 'ready'` and reads width/height. Videos → `/api/webhooks/mux` (verify signature) on `video.asset.ready` sets `mux_asset_id`, `mux_playback_id`, `duration_s`, `status = 'ready'`; on `video.asset.errored` sets `failed`.
5. **Cleanup:** a daily cron deletes rows (and objects) stuck in `uploading` for more than 24 hours.

## Display

- Images: server-generated signed transformation URLs (`width` 400 for grids, 1200 for the viewer, `resize: 'contain'`), short expiry (1 hour). Never public URLs.
- Video: mint a Mux signed playback token server-side after `requireMember`; use `@mux/mux-player-react`. Poster from Mux thumbnail (also signed).
- Grids sort by `taken_at desc nulls last, created_at desc`.
- Viewer: full screen, swipe between items, download original (signed URL with `download` option).

## Post to several groups

Each target group gets its own copy so groups stay self-contained:

1. Upload once into the first target group's folder.
2. For every other target, after the first upload is `ready`, use the admin client in a server-only helper to `storage.copy(src, '{otherGroupId}/{newMediaId}/{name}')` and insert a new `media` row for that group. For video, reuse the Mux asset but store a separate `media` row per group (playback is gated by our membership check, not by Mux).
3. Bytes count against each group's quota.

## Pitfalls

- HEIC: iOS Safari usually converts to JPEG on upload; if a HEIC arrives, keep the original and rely on transformations for display.
- Never trust `size`/`type` from the client for quota alone; reconcile `bytes` from the stored object in `completeUpload`.
- Location data: originals keep EXIF (including GPS); transformation outputs drop it, so grids and the viewer never expose location. Downloads of originals include location data, so the download button says "Original (includes photo details)".
