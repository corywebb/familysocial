import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ConfirmAction } from "@/components/confirm-action";
import {
  Card,
  PageColumn,
  PageSkeleton,
  SectionTitle,
} from "@/components/page";
import { UpgradePrompt } from "@/features/billing/components/upgrade-prompt";
import { memberCapStatus } from "@/features/billing/queries";
import {
  changeRole,
  leaveGroup,
  removeMember,
} from "@/features/groups/actions";
import { getGroup, getMyProfile, listMembers } from "@/features/groups/queries";
import { roleLabel } from "@/features/groups/schema";
import { revokeInvite } from "@/features/invites/actions";
import { InvitePanel } from "@/features/invites/components/invite-panel";
import { listActiveInvites } from "@/features/invites/queries";
import { requireUserOrRedirect } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Members" };

export default function MembersPage(props: PageProps<"/g/[groupId]/members">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Members {...props} />
    </Suspense>
  );
}

async function Members({
  params,
  searchParams,
}: PageProps<"/g/[groupId]/members">) {
  const [{ groupId }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const userId = await requireUserOrRedirect(supabase, `/g/${groupId}/members`);
  const group = await getGroup(supabase, groupId);
  if (!group) notFound();

  const isAdmin = group.role !== "member";
  const [members, invites, me] = await Promise.all([
    listMembers(supabase, group.id),
    isAdmin ? listActiveInvites(supabase, group.id) : Promise.resolve([]),
    getMyProfile(supabase, userId),
  ]);
  const tz = me?.timezone ?? "UTC";
  const cap = isAdmin
    ? await memberCapStatus(supabase, group.id, members.length)
    : null;
  const justCreated = query.new === "1";

  return (
    <PageColumn>
      {isAdmin && (
        <section aria-labelledby="invite" className="flex flex-col gap-3">
          <SectionTitle id="invite">
            {justCreated ? "Now invite your family" : "Invite people"}
          </SectionTitle>
          <UpgradePrompt groupId={group.id} status={cap} reason="members" />
          <Card>
            <InvitePanel groupId={group.id} groupName={group.name} />
          </Card>
          {invites.length > 0 && (
            <details className="rounded-md">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
                Invite links in use ({invites.length})
              </summary>
              <ul className="mt-2 flex flex-col gap-3">
                {invites.map((inv) => (
                  <li
                    key={inv.id}
                    className="flex flex-col gap-2 rounded-md bg-linen p-3"
                  >
                    <p className="text-[15px]">
                      Made by {inv.createdBy} on {formatDate(inv.createdAt, tz)}
                      . Used {inv.useCount}{" "}
                      {inv.useCount === 1 ? "time" : "times"}. Works until{" "}
                      {formatDate(inv.expiresAt, tz)}.
                    </p>
                    <ConfirmAction
                      action={revokeInvite}
                      fields={{ groupId: group.id, inviteId: inv.id }}
                      label="Turn off this link"
                      confirm={{
                        message:
                          "Turn off this link? Anyone who hasn't joined yet will need a new one. This can't be undone.",
                        confirmLabel: "Turn it off",
                      }}
                    />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      <section aria-labelledby="members" className="flex flex-col gap-3">
        <SectionTitle id="members">
          {members.length} {members.length === 1 ? "member" : "members"}
        </SectionTitle>
        <ul className="flex flex-col gap-3">
          {members.map((m) => {
            const isMe = m.userId === userId;
            const canManage = isAdmin && !isMe && m.role !== "owner";
            return (
              <li
                key={m.userId}
                className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-card"
              >
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-evergreen-soft font-semibold text-evergreen"
                  >
                    {m.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold break-words">
                      {m.name}
                      {isMe && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          (you)
                        </span>
                      )}
                    </span>
                    <span className="text-[15px] text-muted-foreground">
                      {roleLabel[m.role]} · joined {formatDate(m.joinedAt, tz)}
                    </span>
                  </span>
                </div>
                {canManage && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <ConfirmAction
                      action={changeRole}
                      fields={{
                        groupId: group.id,
                        userId: m.userId,
                        role: m.role === "admin" ? "member" : "admin",
                      }}
                      label={
                        m.role === "admin" ? "Make a member" : "Make an admin"
                      }
                    />
                    <ConfirmAction
                      action={removeMember}
                      fields={{ groupId: group.id, userId: m.userId }}
                      label="Remove"
                      variant="ghost"
                      confirm={{
                        message: `Remove ${m.name} from ${group.name}? They won't see anything here anymore. What they shared stays.`,
                        confirmLabel: `Remove ${m.name}`,
                      }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {isAdmin && (
          <p className="text-[15px] text-muted-foreground">
            Admins can invite and remove people. The owner can also delete the
            group.
          </p>
        )}
      </section>

      {group.role !== "owner" && (
        <section aria-labelledby="leave" className="flex flex-col gap-3">
          <SectionTitle id="leave">Leave this group</SectionTitle>
          <ConfirmAction
            action={leaveGroup}
            fields={{ groupId: group.id }}
            label={`Leave ${group.name}`}
            variant="ghost"
            confirm={{
              message: `You'll stop seeing ${group.name}. To come back, you'll need a new invite.`,
              confirmLabel: "Leave group",
            }}
          />
        </section>
      )}
    </PageColumn>
  );
}
