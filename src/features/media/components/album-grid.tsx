"use client";

import { ChevronLeft, ChevronRight, Download, Play, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { getOriginalUrl } from "../actions";

export type GridItem = {
  id: string;
  kind: "image" | "video";
  thumbUrl: string;
  fullUrl: string;
  takenAt: string | null;
  name: string;
};

export function AlbumGrid({
  groupId,
  items,
}: {
  groupId: string;
  items: GridItem[];
}) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ul className="grid grid-cols-3 gap-1" aria-label="Photos and videos">
        {items.map((m, i) => (
          <li key={m.id}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="relative block aspect-square w-full overflow-hidden rounded-sm bg-linen"
              aria-label={`Open ${m.kind === "video" ? "video" : "photo"} ${i + 1} of ${items.length}`}
            >
              {m.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URLs
                <img
                  src={m.thumbUrl}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover"
                />
              ) : (
                <>
                  <video
                    src={`${m.thumbUrl}#t=0.1`}
                    preload="metadata"
                    muted
                    playsInline
                    className="size-full object-cover"
                  />
                  <Play
                    className="absolute inset-0 m-auto size-10 rounded-full bg-ink/60 p-2 text-white"
                    aria-hidden
                  />
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
      {open !== null && items[open] && (
        <Viewer
          groupId={groupId}
          items={items}
          index={open}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

function Viewer({
  groupId,
  items,
  index,
  onIndex,
  onClose,
}: {
  groupId: string;
  items: GridItem[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const item = items[index];
  const dialogRef = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const [downloadError, setDownloadError] = useState<string>();
  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;
  const prev = useCallback(
    () => hasPrev && onIndex(index - 1),
    [hasPrev, index, onIndex],
  );
  const next = useCallback(
    () => hasNext && onIndex(index + 1),
    [hasNext, index, onIndex],
  );

  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prev, next]);

  async function download() {
    setDownloadError(undefined);
    const res = await getOriginalUrl({ groupId, mediaId: item.id });
    if (res.ok) window.location.assign(res.url);
    else setDownloadError(res.error);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={`${item.kind === "video" ? "Video" : "Photo"} ${index + 1} of ${items.length}`}
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-ink p-0 text-white backdrop:bg-ink"
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (dx > 50) prev();
        if (dx < -50) next();
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2 p-2">
          <span className="px-2">
            {index + 1} of {items.length}
          </span>
          <Button
            variant="ghost"
            className="text-white hover:bg-white/10 hover:text-white"
            onClick={() => dialogRef.current?.close()}
          >
            <X aria-hidden /> Close
          </Button>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center">
          {item.kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URLs
            <img
              key={item.id}
              src={item.fullUrl}
              alt={
                item.takenAt
                  ? `Photo taken ${new Date(item.takenAt).toLocaleString()}`
                  : "Photo"
              }
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            // TODO(mux): swap for <MuxPlayer> with a signed playback token.
            <video
              key={item.id}
              src={item.fullUrl}
              controls
              playsInline
              className="max-h-full max-w-full"
            />
          )}
          {hasPrev && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous"
              onClick={prev}
              className="absolute left-1 bg-ink/50 text-white hover:bg-ink/70 hover:text-white"
            >
              <ChevronLeft className="size-6" aria-hidden />
            </Button>
          )}
          {hasNext && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next"
              onClick={next}
              className="absolute right-1 bg-ink/50 text-white hover:bg-ink/70 hover:text-white"
            >
              <ChevronRight className="size-6" aria-hidden />
            </Button>
          )}
        </div>
        <div className="flex flex-col gap-2 p-3">
          {downloadError && <p role="alert">{downloadError}</p>}
          <Button
            variant="outline"
            className="bg-transparent text-white hover:bg-white/10 hover:text-white"
            onClick={download}
          >
            <Download aria-hidden /> Original (includes photo details)
          </Button>
        </div>
      </div>
    </dialog>
  );
}
