# familysocial — Product Brief

> Working name. The living version of this brief is the Claude doc "Private Group Social App — Product Brief & MVP". This copy gives coding agents product context.

A private social network you spin up for each family or small group, built to replace the group text and become that group's searchable archive over the years.

## Problem

Families and small groups share their lives in group texts. Photos, plans and milestones scroll away, sit on five different phones, and can't be found later. Public social networks are built for reach and engagement, not for the 5 to 50 people who actually matter.

## Solution

Each group gets its own self-contained space: a feed of status updates, shared events, photo and video albums, threaded discussions and a calendar. Only members of a group can see its content. One person can belong to many groups (immediate family, extended family, church life group, softball team, college friends) and switch between them, or post once to several.

Everything is organized around events and is searchable, so the group builds a time capsule it can look back on: "Lucy's graduation", "Sadie's play, spring 2027".

## Who it's for

- **Primary:** the family organizer, usually a parent, who already runs the family group text and will set up and pay for the group.
- **Members:** everyone else, from grandparents to teenagers, who join free and need it to be dead simple.
- **Later:** organizers of church small groups, rec-league teams and friend groups.

## Positioning

- **An archive first, a feed second:** "never lose these moments," not "keep scrolling."
- **Events are the backbone:** photos and posts belong to events; members are prompted to add photos afterward.
- **Post once, share to several groups.**
- **Calm by design:** no ads, no algorithm, no public likes, no strangers.
- **A shared place, not a group chat:** unlike GroupMe or iMessage, events, albums and posts are the main things, and conversation happens in threaded comments and topic discussions around them. The test: users call it "a family album everyone adds to," not "a group chat with extra features."

## Business model

| Revenue stream | How it works | When |
| --- | --- | --- |
| Group subscription | Organizer pays per group, priced by storage; members join free | MVP |
| Free tier | Small groups and limited storage | MVP |
| Printed keepsakes | Yearbooks and event photo books | Phase 2 |
| Organization plan | Churches and leagues pay for many groups | Phase 3 |

## Success metrics

- The founding family stops using its group text within 3 months.
- Weekly share of members who post or react, per group.
- Share of groups with 2+ events and photos from 3+ members.
- Free-to-paid conversion and 12-month paid retention.

## MVP features (summary)

Accounts and groups (roles, invite links, multi-group switcher) · feed (posts, status updates with tagged people, link previews, post to several groups, threaded comments, reactions, chronological) · discussions (topics, threaded replies, pin/resolve, follow/mute, unread) · events (RSVP, event feed + album, post-event photo prompt, calendar) · albums and media (bulk upload, original dates, viewer, storage meter) · search and memories (filters, timeline, "On this day") · notifications (push, per-group levels, weekly email digest) · billing (free tier, paid group plan) · mobile-first PWA.

Full detail: [tech-spec.md](./tech-spec.md).

## Open product questions

Name and domain · free-tier limits · paid prices and storage tiers · participation for people who never install · history visibility for new members · whether a leaver's posts stay · minimum age and teen accounts · whether the church softball app becomes the first Team template.
