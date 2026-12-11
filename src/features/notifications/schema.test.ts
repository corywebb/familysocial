import { describe as group, expect, it } from "vitest";

import {
  allowsPush,
  audience,
  bucketDigest,
  commentRecipients,
  describe,
  GroupNotifySettingsInput,
  hrefFor,
  newThingsLine,
  pushText,
} from "./schema";

const A = "a";
const B = "b";
const C = "c";

group("allowsPush", () => {
  it("sends everything on all", () => {
    expect(allowsPush("all", "new_post")).toBe(true);
    expect(allowsPush("all", "reply")).toBe(true);
  });
  it("sends only highlights on highlights", () => {
    for (const t of [
      "mention",
      "tag",
      "reply",
      "discussion_reply",
      "event_reminder",
      "photo_prompt",
    ])
      expect(allowsPush("highlights", t)).toBe(true);
    for (const t of ["new_post", "comment", "new_event", "new_member"])
      expect(allowsPush("highlights", t)).toBe(false);
  });
  it("sends nothing on off", () => {
    expect(allowsPush("off", "mention")).toBe(false);
  });
});

group("audience", () => {
  it("drops the actor, duplicates, blanks and excluded people", () => {
    expect(audience([A, B, B, C, null], A, [C])).toEqual([B]);
  });
});

group("commentRecipients", () => {
  it("tells the post author about a comment", () => {
    expect(
      commentRecipients({
        actorId: A,
        contentAuthorId: B,
        parentAuthorId: null,
      }),
    ).toEqual([{ userId: B, type: "comment" }]);
  });
  it("tells the parent author about a reply and the post author once", () => {
    expect(
      commentRecipients({ actorId: A, contentAuthorId: B, parentAuthorId: C }),
    ).toEqual([
      { userId: C, type: "reply" },
      { userId: B, type: "comment" },
    ]);
    expect(
      commentRecipients({ actorId: A, contentAuthorId: B, parentAuthorId: B }),
    ).toEqual([{ userId: B, type: "reply" }]);
  });
  it("never notifies yourself", () => {
    expect(
      commentRecipients({ actorId: A, contentAuthorId: A, parentAuthorId: A }),
    ).toEqual([]);
  });
});

group("copy", () => {
  it("writes plain sentences", () => {
    expect(describe("new_post", "Grandma Rose")).toBe(
      "Grandma Rose shared a new post.",
    );
    expect(describe("photo_prompt", null)).toBe(
      "Share your photos from the event.",
    );
    expect(describe("tag", null)).toBe("Someone tagged you in a post.");
  });
  it("keeps push text generic", () => {
    expect(pushText("comment", "Webb Family")).toEqual({
      title: "Webb Family",
      body: "New comment",
    });
  });
  it("says how many new things", () => {
    expect(newThingsLine(3, "Webb Family")).toBe("3 new things in Webb Family");
    expect(newThingsLine(1, "Webb Family")).toBe("1 new thing in Webb Family");
  });
  it("links to the right place", () => {
    expect(hrefFor("g", "new_event", { event_id: "e" })).toBe("/g/g/events/e");
    expect(hrefFor("g", "discussion_reply", { discussion_id: "d" })).toBe(
      "/g/g/discussions/d",
    );
    expect(hrefFor("g", "new_post", { post_id: "p" })).toBe("/g/g");
  });
});

group("bucketDigest", () => {
  it("counts per group and skips quiet groups", () => {
    const out = bucketDigest(
      [
        { id: "g1", name: "Webb Family" },
        { id: "g2", name: "Book club" },
        { id: "g3", name: "Quiet" },
      ],
      [
        { groupId: "g1", kind: "post" },
        { groupId: "g1", kind: "post" },
        { groupId: "g1", kind: "event" },
        { groupId: "g2", kind: "discussion" },
        { groupId: "other", kind: "post" },
      ],
    );
    expect(out).toEqual([
      {
        groupId: "g1",
        name: "Webb Family",
        post: 2,
        event: 1,
        discussion: 0,
        total: 3,
      },
      {
        groupId: "g2",
        name: "Book club",
        post: 0,
        event: 0,
        discussion: 1,
        total: 1,
      },
    ]);
  });
});

group("GroupNotifySettingsInput", () => {
  it("reads a checkbox and rejects unknown levels", () => {
    const groupId = "6f1c1f9e-5d0a-4c3b-9b5e-2f8f7a1d2c3b";
    expect(
      GroupNotifySettingsInput.parse({
        groupId,
        notifyLevel: "off",
        digest: "on",
      }).digest,
    ).toBe(true);
    expect(
      GroupNotifySettingsInput.parse({ groupId, notifyLevel: "all" }).digest,
    ).toBe(false);
    expect(
      GroupNotifySettingsInput.safeParse({ groupId, notifyLevel: "loud" })
        .success,
    ).toBe(false);
  });
});
