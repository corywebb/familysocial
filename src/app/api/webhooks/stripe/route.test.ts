import Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const createAdminClient = vi.fn(() => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient }));

const SECRET = "whsec_test_secret";
const payload = JSON.stringify({
  id: "evt_1",
  object: "event",
  type: "invoice.paid",
  data: { object: { secret_note: "do-not-echo" } },
});

function post(body: string, signature?: string) {
  return new Request("http://localhost/api/webhooks/stripe", {
    method: "POST",
    body,
    headers: signature ? { "stripe-signature": signature } : {},
  });
}

describe("POST /api/webhooks/stripe", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_123");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    createAdminClient.mockClear();
  });

  it("returns 400 on a bad signature and never echoes the payload", async () => {
    const { POST } = await import("./route");
    const res = await POST(post(payload, "t=1,v1=deadbeef"));
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain("do-not-echo");
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("returns 400 when the signature header is missing", async () => {
    const { POST } = await import("./route");
    expect((await POST(post(payload))).status).toBe(400);
  });

  it("rejects a body changed after signing", async () => {
    const { POST } = await import("./route");
    const header = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: SECRET,
    });
    const res = await POST(post(payload.replace("invoice", "xnvoice"), header));
    expect(res.status).toBe(400);
  });

  it("accepts a correctly signed raw body", async () => {
    const { POST } = await import("./route");
    const header = Stripe.webhooks.generateTestHeaderString({
      payload,
      secret: SECRET,
    });
    const res = await POST(post(payload, header));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, result: "ignored" });
  });

  it("returns 503 when billing isn't configured", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    const { POST } = await import("./route");
    expect((await POST(post(payload, "t=1,v1=x"))).status).toBe(503);
  });
});
