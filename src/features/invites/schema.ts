import { z } from "zod";

// Tokens are 32 random bytes, base64url: 43 characters.
export const InviteToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const CreateInviteInput = z.object({ groupId: z.uuid() });

export const RevokeInviteInput = z.object({
  groupId: z.uuid(),
  inviteId: z.uuid(),
});

export const AcceptInviteInput = z.object({ token: InviteToken });

/** Default lifetime of an invite link. */
export const INVITE_TTL_DAYS = 30;
