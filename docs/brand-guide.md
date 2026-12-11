# FamilySocial — brand guide

FamilySocial gives each family or small group its own private place to share life: events, photos, posts and threaded conversation, kept as an archive the group can look back on for years. The brand should feel like **coming home with the porch light on**: warm, calm, private and easy for a grandparent to use.

> Source of truth: the FamilySocial design system artifact (https://claude.ai/artifact/PjpdkEHTCogTpRwqkEJdEj). Logo files live in `public/brand/`; tokens in `docs/brand-tokens.json`.

> "FamilySocial" is a working name. The mark, palette and type are built to survive a rename: only the wordmark changes.

## Brand idea: the lit window

The logo is a soft-cornered house with a four-pane window. One pane is lit in marigold. The house stands for the private, members-only space. The four panes are the people in it. The lit pane means someone is home and something new is waiting, without any badge count or alarm.

Personality: **warm, steady, plain-spoken, a little nostalgic**. Not: hyped, clever, loud or "social media."

## Voice and writing

Write the way a thoughtful family member would leave a note on the fridge.

- **Plain words, short sentences.** "Add photos from Lucy's graduation", not "Upload media to event."
- **People and moments first.** Name the person and the occasion; leave the feature out of it.
- **Calm, never urgent.** No streaks, no "Don't miss out!", no exclamation marks in the UI, no emoji in system copy (people can use as many as they like in their own posts).
- **Archive language over feed language.** Use *memories, album, keep, look back*. Avoid *engagement, viral, followers, trending, content*.
- **Sentence case everywhere**, including buttons: "Create event", "Invite family".
- **Kind errors.** Say what happened and what to do: "That photo didn't upload. Check your connection and try again."

| Instead of | Write |
| --- | --- |
| Upload media | Add photos |
| 3 new notifications | 3 new things in Webb Family |
| Engagement is up! | Grandma added 12 photos to Thanksgiving |
| Join the conversation | Reply |
| Post to multiple groups | Share with more groups |

Tagline: **Your family's place to keep what matters.** Short form: **Life, kept together.**

## Logo

Files are in **Logos**. Use the SVGs everywhere you can.

| File | Use |
| --- | --- |
| `familysocial-logo.svg` | Primary horizontal lockup on paper, linen or card. |
| `familysocial-logo-reverse.svg` | Lockup on dark surfaces (dark theme paper `#1A1613` or evergreen). |
| `familysocial-logo-mono.svg` | One-colour uses: print, embossing, watermarks. Set CSS `color`. |
| `familysocial-mark.svg` | The house alone: avatars, loading states, small headers. |
| `familysocial-mark-mono.svg` | Single-ink mark with the window cut out. |
| `familysocial-wordmark.svg` / `-mono` | Name only, when the mark already appears nearby. |
| `familysocial-app-icon.svg` + PNGs 512, 192, 180 | App icon, PWA manifest, apple-touch-icon, favicon. |

**Construction.** The wordmark is Fraunces SemiBold, outlined, with "Family" in `ink` and "Social" in `hearth`. The mark sits at the wordmark's full cap-plus-descender height.

**Clear space.** Keep space at least the width of the window (about a third of the mark's height) on every side.

**Minimum size.** Lockup 120px wide on screen, 30mm in print. Mark 20px. Below 24px use the app icon, whose panes are tuned to stay readable at 32px.

**Don't:** recolour the lit pane anything but marigold; light more than one pane; add a heart, chat bubble or people to the house; outline, stretch, rotate or add shadows; set the wordmark in another font; put the full-colour logo on photos (use the mono version in paper or ink instead).

## Colour

Warm neutrals do most of the work. Brand colour is used sparingly, so when it appears it means something. Rough balance per screen: **70% paper and linen, 20% ink, 10% hearth, evergreen and marigold together.**

| Role | Token | Light | Dark | Notes |
| --- | --- | --- | --- | --- |
| Brand primary | `hearth` | #B5462A | #E57A5C | Logo, the one primary action per view, links. Text on it: `on-hearth`. |
| Deep secondary | `evergreen` | #1F4A40 | #86C0AA | Secondary buttons, events, calendar, success. |
| Accent | `marigold` | #E8A838 | #F0BB55 | The lit window: memories, highlights, unread dot. Fill only, never text on paper. |
| Page | `paper` | #FBF7F0 | #1A1613 | |
| Sunken | `linen` | #F3EBDF | #231E1A | |
| Raised | `card` | #FFFFFF | #2B2521 | |
| Text | `ink` / `ink-muted` | #2A211B / #6B5D52 | #F4ECE2 / #B9AB9E | |
| Error | `danger` | #A11F2E | #F28B8F | Always with an icon and words; it sits close to hearth in lightness. |

Each brand colour has a `-soft` tint for backgrounds. Every text pairing listed in the token notes meets WCAG AA (4.5:1) in both themes. Control borders (`line-strong`) and the `focus` ring meet 3:1.

**Group colours.** When groups need telling apart (the group switcher, a calendar showing several groups), use the soft tints with an initial or the group photo. Never rely on hue alone.

## Typography

- **Fraunces** (display serif, 600) for page titles, group, event and album names, and marketing headlines. It gives the album, keepsake feel. Use it at 23px and up only.
- **Atkinson Hyperlegible Next** (400 and 600) for everything else. It was designed for low-vision readers, so letters like I/l/1 and O/0 stay distinct for grandparents.
- **Base size 17px**, line height 26px. Content text never goes below 15px. Captions at 13px are for badges and counts only.
- Both fonts are free on Google Fonts. In the Next.js app load them with `next/font/google` (`Fraunces`, `Atkinson_Hyperlegible_Next`).

## Shape, space and depth

- **Soft, not bubbly.** Buttons and inputs `radius-md` (12px), cards and sheets `radius-lg` (20px), avatars and group chips round. The rounded house corners set the tone.
- **Spacing on a 4px grid**; 16px page gutter on mobile; 24px between feed cards.
- **Touch targets at least 44px** (`tap`).
- **Depth is quiet:** a soft warm `shadow-card` on paper, or a `line` border on linen. No heavy shadows or glassy blur.

## Iconography

Use **Lucide** icons (already in the app as `lucide-react`) at 24px with a 1.75 stroke and round caps and joins, coloured `ink` or `ink-muted`. Pair icons with text labels in navigation. The house mark is not an icon: don't use it for "Home"; use Lucide `house` there.

## Photography and imagery

The members' own photos are the imagery. In marketing, use candid, natural-light moments of real gatherings (backyards, kitchens, ball fields, recitals), warm in tone, never stock-perfect or posed. Don't use generic illustrations of diverse cartoon people, or phones floating in space. When a placeholder is needed, use a `linen` block with the mono mark in `line-strong`.

## UI principles

1. **Calm by design.** Chronological feeds, no public like counts, no red badge counts. New things are marked with the marigold dot.
2. **One primary action per view** in `hearth`. Everything else is evergreen-outline or quiet.
3. **Grandparent test.** If someone over 75 can't find it on the first try, the label or the size is wrong.
4. **Events are the backbone.** Event cards get evergreen accents; memories and "On this day" get marigold.

## Using this system

Colours are semantic tokens with a light and a dark theme; light is the fallback. Map them onto the app's shadcn variables in `src/app/globals.css`:

| shadcn variable | Token |
| --- | --- |
| `--background` | `paper` |
| `--foreground` | `ink` |
| `--card`, `--popover` | `card` |
| `--primary` / `--primary-foreground` | `hearth` / `on-hearth` |
| `--secondary` / `--secondary-foreground` | `evergreen-soft` / `evergreen` |
| `--muted` / `--muted-foreground` | `linen` / `ink-muted` |
| `--accent` / `--accent-foreground` | `marigold-soft` / `ink` |
| `--destructive` | `danger` |
| `--border` | `line` |
| `--input` | `line-strong` |
| `--ring` | `focus` |
| `--radius` | `radius-md` (0.75rem) |

Keyboard focus: a 2px gap in the page colour, then a 2px `focus` ring.
