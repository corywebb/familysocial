import { describe, expect, it } from "vitest";

import { publicEnvSchema as publicSchema } from "./env-schema";

describe("publicSchema", () => {
  it("accepts a URL and key", () => {
    expect(
      publicSchema.safeParse({
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:56321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "key",
      }).success,
    ).toBe(true);
  });

  it("rejects a missing key or bad URL", () => {
    expect(
      publicSchema.safeParse({
        NEXT_PUBLIC_SUPABASE_URL: "not a url",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
      }).success,
    ).toBe(false);
  });
});
