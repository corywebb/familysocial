import "server-only";

/**
 * Mux boundary. Not configured yet (no MUX_TOKEN_ID / MUX_TOKEN_SECRET).
 *
 * TODO(mux): when keys exist, `requestUploads` should call `createDirectUpload`
 * for videos (passthrough = media.id, playback_policy ['signed'], cors_origin =
 * app URL), `/api/webhooks/mux` should set mux_asset_id / mux_playback_id /
 * duration_s / status, and the viewer should use `signedPlaybackToken` with
 * @mux/mux-player-react. Until then videos use the spec's fallback: originals in
 * Storage, played with <video> from a signed URL.
 */
export function muxEnabled() {
  return Boolean(process.env.MUX_TOKEN_ID && process.env.MUX_TOKEN_SECRET);
}

export async function createDirectUpload(): Promise<never> {
  throw new Error("Mux is not configured");
}

export async function signedPlaybackToken(): Promise<never> {
  throw new Error("Mux is not configured");
}
