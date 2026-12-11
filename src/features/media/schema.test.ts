import { describe, expect, it } from "vitest";

import { fallbackTakenAt, readTakenAt } from "./exif";
import {
  checkQuota,
  formatBytes,
  kindOf,
  MAX_FILES,
  MB,
  RequestUploadsInput,
  safeFileName,
  storageLevel,
} from "./schema";
import { runPool } from "./upload-queue";

const g1 = "11111111-1111-4111-8111-111111111111";
const file = (
  o: Partial<{
    name: string;
    type: string;
    size: number;
    takenAt: string | null;
  }> = {},
) => ({
  name: "IMG_0001.jpg",
  type: "image/jpeg",
  size: 2 * MB,
  takenAt: "2026-07-04T12:00:00.000Z",
  ...o,
});

describe("RequestUploadsInput", () => {
  it("accepts photos and videos", () => {
    const r = RequestUploadsInput.safeParse({
      groupId: g1,
      files: [
        file(),
        file({ name: "clip.mov", type: "video/quicktime", takenAt: null }),
      ],
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.albumId).toBeNull();
  });
  it("rejects other file types", () => {
    expect(
      RequestUploadsInput.safeParse({
        groupId: g1,
        files: [file({ type: "application/pdf" })],
      }).success,
    ).toBe(false);
  });
  it("rejects oversized files", () => {
    expect(
      RequestUploadsInput.safeParse({
        groupId: g1,
        files: [file({ size: 201 * MB })],
      }).success,
    ).toBe(false);
    expect(
      RequestUploadsInput.safeParse({
        groupId: g1,
        files: [file({ type: "video/mp4", size: 201 * MB })],
      }).success,
    ).toBe(false);
  });
  it("rejects zero, or more than 50, files", () => {
    expect(
      RequestUploadsInput.safeParse({ groupId: g1, files: [] }).success,
    ).toBe(false);
    const many = Array.from({ length: MAX_FILES + 1 }, () => file());
    expect(
      RequestUploadsInput.safeParse({ groupId: g1, files: many }).success,
    ).toBe(false);
    expect(
      RequestUploadsInput.safeParse({ groupId: g1, files: many.slice(1) })
        .success,
    ).toBe(true);
  });
  it("rejects a bad group id or date", () => {
    expect(
      RequestUploadsInput.safeParse({ groupId: "nope", files: [file()] })
        .success,
    ).toBe(false);
    expect(
      RequestUploadsInput.safeParse({
        groupId: g1,
        files: [file({ takenAt: "yesterday" })],
      }).success,
    ).toBe(false);
  });
});

describe("helpers", () => {
  it("kindOf", () => {
    expect(kindOf("image/heic")).toBe("image");
    expect(kindOf("video/quicktime")).toBe("video");
    expect(kindOf("text/html")).toBeNull();
    expect(kindOf("")).toBeNull();
  });
  it("safeFileName strips paths and odd characters", () => {
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
    expect(safeFileName("Grandma's party 🎂.JPG")).toBe("Grandma-s-party-.JPG");
    expect(safeFileName("///")).toBe("file");
  });
  it("formatBytes", () => {
    expect(formatBytes(512)).toBe("512 bytes");
    expect(formatBytes(1.5 * MB)).toBe("1.5 MB");
    expect(formatBytes(5 * 1024 ** 3)).toBe("5.0 GB");
  });
});

describe("quota", () => {
  const limit = 100;
  it("allows uploads up to the limit", () => {
    expect(checkQuota(50, limit, 50)).toBe(true);
    expect(checkQuota(50, limit, 51)).toBe(false);
    expect(checkQuota(0, 0, 1)).toBe(false);
  });
  it("storageLevel", () => {
    expect(storageLevel(10, limit)).toBe("ok");
    expect(storageLevel(90, limit)).toBe("near");
    expect(storageLevel(100, limit)).toBe("full");
    expect(storageLevel(0, 0)).toBe("full");
  });
});

describe("readTakenAt", () => {
  const lastModified = Date.UTC(2025, 0, 2, 3, 4, 5);
  it("uses EXIF DateTimeOriginal for images", async () => {
    const d = new Date(Date.UTC(2024, 5, 1, 10, 0, 0));
    await expect(
      readTakenAt({ type: "image/jpeg", lastModified }, async () => ({
        DateTimeOriginal: d,
      })),
    ).resolves.toBe(d.toISOString());
  });
  it("falls back to lastModified when EXIF is missing, invalid or throws", async () => {
    const want = new Date(lastModified).toISOString();
    await expect(
      readTakenAt({ type: "image/png", lastModified }, async () => undefined),
    ).resolves.toBe(want);
    await expect(
      readTakenAt({ type: "image/jpeg", lastModified }, async () => ({
        DateTimeOriginal: "garbage",
      })),
    ).resolves.toBe(want);
    await expect(
      readTakenAt({ type: "image/heic", lastModified }, async () => {
        throw new Error("bad");
      }),
    ).resolves.toBe(want);
  });
  it("doesn't parse videos", async () => {
    let called = false;
    await readTakenAt({ type: "video/mp4", lastModified }, async () => {
      called = true;
      return {};
    });
    expect(called).toBe(false);
  });
  it("returns null with no usable date", () => {
    expect(fallbackTakenAt(0)).toBeNull();
    expect(fallbackTakenAt(undefined)).toBeNull();
  });
});

describe("runPool", () => {
  it("runs everything with at most N at once", async () => {
    let running = 0;
    let peak = 0;
    const done: number[] = [];
    await runPool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      done.push(n);
      running--;
    });
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(peak).toBe(3);
  });
});
