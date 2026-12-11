/** When a photo was taken: EXIF DateTimeOriginal if readable, else the file's lastModified. */
export async function readTakenAt(
  file: Pick<File, "lastModified" | "type">,
  parse: (f: unknown) => Promise<{ DateTimeOriginal?: unknown } | undefined>,
): Promise<string | null> {
  if (file.type.startsWith("image/")) {
    try {
      const tags = await parse(file);
      const d = tags?.DateTimeOriginal;
      if (d instanceof Date && !Number.isNaN(d.getTime()))
        return d.toISOString();
    } catch {
      // No EXIF or unreadable format (e.g. some HEIC/PNG): fall back below.
    }
  }
  return fallbackTakenAt(file.lastModified);
}

export function fallbackTakenAt(lastModified: number | undefined) {
  if (!lastModified || !Number.isFinite(lastModified) || lastModified <= 0)
    return null;
  return new Date(lastModified).toISOString();
}
