"use client";

import { CircleAlert, CircleCheck, ImagePlus, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";

import { FormError } from "@/components/form";
import { Button } from "@/components/ui/button";

import { completeUpload, requestUploads, type UploadTicket } from "../actions";
import { readTakenAt } from "../exif";
import { MAX_FILES } from "../schema";
import { putWithProgress, runPool } from "../upload-queue";

type Status = "waiting" | "uploading" | "done" | "failed";
type Row = { key: string; name: string; progress: number; status: Status };

const PARALLEL = 3;

export function Uploader({
  groupId,
  albumId,
  postId,
  label = "Add photos and videos",
  onDone,
}: {
  groupId: string;
  albumId?: string;
  postId?: string;
  label?: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  // Per-row retry needs the file and its ticket.
  const jobs = useRef(new Map<string, { file: File; ticket: UploadTicket }>());

  const patch = (key: string, p: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  async function uploadOne(key: string) {
    const job = jobs.current.get(key);
    if (!job) return;
    patch(key, { status: "uploading", progress: 0 });
    try {
      await putWithProgress(job.ticket.signedUrl, job.file, (f) =>
        patch(key, { progress: f }),
      );
      const res = await completeUpload({
        groupId,
        mediaId: job.ticket.mediaId,
      });
      if (!res.ok) throw new Error(res.error);
      patch(key, { status: "done", progress: 1 });
    } catch {
      patch(key, { status: "failed" });
    }
  }

  async function onPick(files: File[]) {
    setError(undefined);
    if (!files.length) return;
    if (files.length > MAX_FILES) {
      setError(
        `You can add up to ${MAX_FILES} at a time. Choose fewer and try again.`,
      );
      return;
    }
    setBusy(true);
    try {
      const { default: exifr } = await import("exifr");
      const meta = await Promise.all(
        files.map(async (f) => ({
          name: f.name,
          type: f.type,
          size: f.size,
          takenAt: await readTakenAt(f, (x) =>
            exifr.parse(x as File, ["DateTimeOriginal"]),
          ),
        })),
      );
      const res = await requestUploads({
        groupId,
        albumId: albumId ?? null,
        postId: postId ?? null,
        files: meta,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const batch = res.uploads.map((t) => {
        const key = t.mediaId;
        jobs.current.set(key, { file: files[t.index], ticket: t });
        return {
          key,
          name: files[t.index].name,
          progress: 0,
          status: "waiting" as Status,
        };
      });
      setRows((rs) => [...batch, ...rs]);
      await runPool(batch, PARALLEL, (r) => uploadOne(r.key));
      router.refresh();
      onDone?.();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function retry(key: string) {
    await uploadOne(key);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <label
        htmlFor={inputId}
        aria-disabled={busy}
        className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-primary px-4 font-semibold text-primary-foreground has-disabled:opacity-50"
      >
        <ImagePlus className="size-5" aria-hidden />
        {busy ? "Uploading…" : label}
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/*,video/*"
          multiple
          disabled={busy}
          className="sr-only"
          onChange={(e) => onPick(Array.from(e.target.files ?? []))}
        />
      </label>
      <FormError message={error} />
      {rows.length > 0 && (
        <ul aria-label="Uploads" className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.key} className="flex min-h-11 items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate">{r.name}</span>
                {r.status !== "failed" && (
                  <progress
                    className="h-2 w-full accent-evergreen"
                    max={1}
                    value={r.progress}
                    aria-label={`${r.name} upload progress`}
                  />
                )}
              </span>
              {r.status === "done" && (
                <span className="flex items-center gap-1 text-evergreen">
                  <CircleCheck className="size-5" aria-hidden /> Done
                </span>
              )}
              {r.status === "failed" && (
                <>
                  <CircleAlert
                    className="size-5 text-danger"
                    aria-label="Failed"
                  />
                  <Button variant="outline" onClick={() => retry(r.key)}>
                    <RotateCw aria-hidden /> Try again
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
