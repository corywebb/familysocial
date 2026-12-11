import { z } from "zod";

export const GroupId = z.uuid();
export const GroupType = z.enum(["family", "general"]);

export const GroupName = z
  .string()
  .trim()
  .min(1, "Give your group a name.")
  .max(80, "Use 80 characters or fewer.");

export const CreateGroupInput = z.object({
  name: GroupName,
  type: GroupType.default("family"),
});

export const RenameGroupInput = z.object({
  groupId: GroupId,
  name: GroupName,
});

export const DeleteGroupInput = z.object({ groupId: GroupId });

export const ChangeRoleInput = z.object({
  groupId: GroupId,
  userId: z.uuid(),
  role: z.enum(["admin", "member"]),
});

export const RemoveMemberInput = z.object({
  groupId: GroupId,
  userId: z.uuid(),
});

export const LeaveGroupInput = z.object({ groupId: GroupId });

export const groupTypeLabel = {
  family: "Family",
  general: "Group",
} as const;

export const roleLabel = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
} as const;
