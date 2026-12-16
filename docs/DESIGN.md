# Design

AREA's look on the web and Android clients: the logo, the colors in light and dark mode, the font, and the rules for each component. The interface is flat: no borders around cards, buttons or fields, and no shadows. Surfaces are told apart by their fill color only.

## Logo

The logo is three stacked layers: a rhombus on top and two chevrons below, drawn with round strokes. It sits in a square with a diagonal gradient, cut to the iOS squircle (continuous corners starting at 36.43% of the side) wherever we draw the corners ourselves. Store icons are full squares because iOS and Android apply their own mask.

```svg
<svg viewBox="0 0 64 64" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
  <g transform="translate(0 .75)">
    <path d="M32 14l16 8.5-16 8.5-16-8.5z" stroke="INK" />
    <path d="M16 31.5l16 8.5 16-8.5M16 40l16 8.5 16-8.5" stroke="REST" />
  </g>
</svg>
```

The rhombus uses the ink color, the chevrons the same color with less opacity. The logo stays two-tone even in a single color.

| Mode  | Gradient, top left to bottom right                | Ink       | Rest                   |
| ----- | ------------------------------------------------- | --------- | ---------------------- |
| Light | `#5F7E01` `#447F00` `#038013` `#02793E` `#05724D` | `#FFFFFF` | `rgba(255,255,255,.6)` |
| Dark  | `#B5E544` `#91E156` `#67DC66` `#27D576` `#02C98B` | `#111318` | `rgba(17,19,24,.45)`   |

The wordmark is "AREA" in uppercase, Onest Extrabold (800), with slightly wide letter spacing.

The generated files are in `app/assets/`, except the favicons, which the web export serves from `app/public/`:

| File                                      | Use                                                    |
| ----------------------------------------- | ------------------------------------------------------ |
| `icon.png`, `icon-dark.png`               | iOS icon in light and dark mode, 1024 px, opaque       |
| `android-icon-background.png`             | Android adaptive icon, light gradient                  |
| `android-icon-foreground.png`             | Android adaptive icon, logo inside the 72 dp safe zone |
| `android-icon-monochrome.png`             | Android themed icon, white logo that the system tints  |
| `splash-icon.png`, `splash-icon-dark.png` | Splash screen, on the light and dark page color        |
| `favicon.png`, `favicon-dark.png`         | Web favicon in light and dark mode, 48 px              |
| `logo.webp`, `logo-dark.webp`             | Logo inside the app, 160 px                            |

## Font

[Onest](https://fonts.google.com/specimen/Onest), from Google Fonts, for everything: logo, titles, text and interface.

| Role            | Size | Weight          |
| --------------- | ---- | --------------- |
| Page title      | 26   | Bold (700)      |
| Card title      | 16   | Bold (700)      |
| Body text       | 14   | Regular (400)   |
| Labels, buttons | 14   | Semibold (600)  |
| Badges, hints   | 12   | Semibold (600)  |
| Wordmark        | any  | Extrabold (800) |

Numbers that change, like counters and run times, use tabular figures (`fontVariant: ["tabular-nums"]`) so they don't shift.

## Colors

The neutrals are a cool gray with a hint of blue (Zinc). The brand color is the solid color at the center of the gradient, and it's the only color used for primary buttons and switches. The light mode uses the deep gradient with white on top, the dark mode the bright gradient with black on top, so both modes look like the same brand.

| Token           | Light     | Dark      | Use                                                       |
| --------------- | --------- | --------- | --------------------------------------------------------- |
| `page`          | `#F6F6F9` | `#0D0D11` | Screen background                                         |
| `surface`       | `#FFFFFF` | `#16161A` | Cards, top bar, dialogs                                   |
| `subtle`        | `#F0F0F3` | `#1F1F23` | Fields, secondary buttons, hovered rows and nav items     |
| `border`        | `#E1E1E5` | `#2D2D32` | Dividers between rows inside a card, never around it      |
| `border-strong` | `#CACAD0` | `#424247` | Not for controls: under 3:1 on `surface`                  |
| `text`          | `#15151B` | `#F1F1F9` | Text                                                      |
| `muted`         | `#6B6B73` | `#9D9DA6` | Secondary text, ghost buttons, placeholders, off controls |
| `accent`        | `#038013` | `#67DC66` | Primary buttons, switch track when on, nav count badge    |
| `accent-bg`     | `#E3F5E5` | `#14301B` | Selected nav item and tab                                 |
| `on-accent`     | `#FFFFFF` | `#111318` | Text and icons on `accent`                                |
| `secondary`     | `#047F21` | `#59DE65` | Links, focus ring                                         |

Status colors come in three parts: a background for badges and alerts, a foreground for their text, and a border kept for later use (flat alerts don't draw it).

| Status  | Light bg  | Light fg  | Dark bg   | Dark fg   |
| ------- | --------- | --------- | --------- | --------- |
| Error   | `#FEF0EE` | `#C8393A` | `#371614` | `#FF7E77` |
| Warning | `#FEF1E3` | `#996103` | `#321C00` | `#EA9602` |
| Success | `#E1FCE6` | `#047E39` | `#0B2913` | `#3CC96A` |
| Info    | `#ECF5FE` | `#006EBE` | `#0A233A` | `#61B0FE` |

| Status border | Light     | Dark      |
| ------------- | --------- | --------- |
| Error         | `#FEC8C3` | `#642724` |
| Warning       | `#FECE96` | `#563503` |
| Success       | `#ADE9B8` | `#0D4A22` |
| Info          | `#BADBFE` | `#0E3F6A` |

## Shape and spacing

| Token          | Value | Use                                              |
| -------------- | ----- | ------------------------------------------------ |
| Control radius | 12    | Buttons, fields, nav items                       |
| Card radius    | 18    | Cards, alerts, dialogs                           |
| Badge radius   | 8     | Badges, service chips                            |
| Control height | 38    | Buttons and fields                               |
| Card padding   | 18    | Inside cards; rows in a list use 13.5 vertically |
| Gap            | 14    | Between cards, and between blocks inside a card  |

Switches and avatars are fully round. Spacing is in density-independent pixels, which react-native-web renders as CSS pixels.

## Components

- **Cards**: `surface` on `page`, no border, no shadow. Rows in a list card are split by a 1 px `border` divider.
- **Primary button**: `accent` fill, `on-accent` text. One per screen or dialog, for the main action.
- **Secondary button**: `subtle` fill, `text` color.
- **Ghost button**: no fill, `muted` text, for Cancel and the like.
- **Field**: `subtle` fill, no border, a visible label above it. Focused: a 2 px `secondary` ring. Invalid: a 1 px inset `error-fg` ring and an error message below in `error-fg`.
- **Badge**: status background and foreground, with a 6 px dot in the foreground color before the label.
- **Alert**: status background, a title in the status foreground, the explanation in `muted`, and an optional secondary button on the right.
- **Switch**: iOS style, 46 × 28. The track is `accent` when on and a light gray when off (`#E3E3E8` light, `#3A3A40` dark). A white round thumb with a soft shadow slides across in 220 ms and stretches while pressed. The off track is below 3:1 against a card, so the shadowed thumb marks the control's edge and the state is always written next to it ("Active", "Paused"). It is a `role="switch"` with `aria-checked`, toggled by click, Enter or Space, with the `secondary` focus ring.
- **Radio**: a `muted` ring when unchecked, `accent` when checked.
- **Link**: `secondary`, semibold, underlined.

## Layout

### Navigation

Signed in, every screen shares one top bar on `surface`: a back arrow on detail pages, the logo, then the three sections, Workflows, Inbox and Settings. The current section is filled with `accent-bg`, its icon in `secondary` and its label in `text`; the others are `muted` and get `subtle` on hover. Inbox carries a count badge (`accent` fill, `on-accent` text, "99+" above 99) of the open items from `GET /api/inbox`, refreshed on each page change.

Under 700 px the top bar keeps only the back arrow and the logo, and the sections move to a bottom tab bar: three equal tabs, icon above label, at least 60 px high, the current one with an `accent-bg` pill behind its icon. Both bars are a `navigation` landmark whose links set `aria-current="page"`, and the Inbox link says its count in words ("Inbox, 3 waiting"), never as a bare number.

The sign-in, sign-up and server screens show the logo only.

The back arrow goes back in history when there is one, and otherwise to the parent page: the list for a workflow or a run, the workflow for its editor.

### Pages

`Screen` centers the content at 960 px wide, or 1200 px with `wide` for the builder, with 24 px side padding and 32 px on top (16 and 20 under 700 px). Every page opens with a `PageHeader`: the title (the only `h1`), an optional subtitle in `muted` that sums up the page ("3 active of 4"), and the actions on the right, wrapping under the title on narrow screens. Sections inside a page start with an `h2`.

## Services

Each service has an icon and a tint, in `app/src/lib/services.ts`. `ServiceIcon` draws the icon in the tint on a tile of the same tint at 12% opacity, with continuous corners. Every place that shows a service, an Action or a REAction shows its icon: `ServiceIcon service={serviceOf(typeId)}`. An unknown service falls back to a gray plug.

| Service  | Icon           | Light     | Dark      |
| -------- | -------------- | --------- | --------- |
| Gmail    | mail           | `#C5221F` | `#FF8A80` |
| Calendar | calendar-event | `#1A67D2` | `#8AB4F8` |
| GitHub   | github         | `#24292F` | `#E6EDF3` |
| Discord  | discord        | `#4752C4` | `#A5ACFF` |
| Timer    | timer          | `#9A5B00` | `#F5B54A` |
| iCal     | rss            | `#7A3EC8` | `#C9A4FF` |
| Weather  | sun-cloudy     | `#0B7285` | `#66D9E8` |
| Inbox    | inbox-2        | `#038013` | `#67DC66` |

## Workflow screens

- **Workflow card** (list): the name, the trigger in plain words ("Every day at 15:30"), the switch with "Active" or "Paused" next to it, then the flow as service icons joined by arrows (a branch icon marks the condition, consecutive steps of the same service count once, five icons at most) and the last run: its status badge and relative time, or "Never run". The whole card is one link to the workflow; the switch sits beside the link, never inside it. Two columns from 700 px.
- **Flow diagram** (workflow page): the trigger card, then each step, joined by a short vertical line. A node card shows the service icon, "When" or "Step 2" with the service name, the Action or REAction name, and its settings as label and value. The condition reads as a sentence ("If Temperature contains "-"") and its two branches, "If yes" and "Otherwise", sit side by side, stacked under 700 px. An empty branch says that nothing happens.
- **Run list**: one row per run with its status badge, the relative time (the full date on hover), the branch taken and the duration, and the failure message under it in `error-fg`. Each row links to the run. Ten rows, then "Show more".
- **Empty states**: an icon in a `subtle` tile, a title, one or two sentences, and at most one primary action.

## No raw internals

Users never see how a workflow is stored:

- No node ids (`trigger`, `task`, `node_1`), no UUIDs: name a step by its place ("Step 2") and its type, from the catalog labels (`catalogLabels`, `useBuilderText`) translated through i18n.
- No `{{ node.key }}` on its own: a reference is shown as a chip with the key's label ("Temperature"), tinted with the color of the service that produces it.
- No ISO timestamps: use `formatRelative` for recent events with the full date from `formatDateTime` on hover, `formatTime` for times of day and `formatDuration` for lengths.
- No server type ids or English fallbacks when a translation exists; an unknown type reads "Unknown step".

## Accessibility

Every text pair passes WCAG AA (4.5:1) in both modes. The lowest ratios are in light mode:

| Pair                         | Light  | Dark   |
| ---------------------------- | ------ | ------ |
| `text` on `page`             | 16.9:1 | 17.3:1 |
| `muted` on `page`            | 4.9:1  | 7.2:1  |
| `muted` on `subtle`          | 4.6:1  | 6.1:1  |
| `on-accent` on `accent`      | 5.1:1  | 10.6:1 |
| `secondary` on `surface`     | 5.2:1  | 10.4:1 |
| `error-fg` on `error-bg`     | 4.6:1  | 6.6:1  |
| `warning-fg` on `warning-bg` | 4.7:1  | 6.8:1  |
| `success-fg` on `success-bg` | 4.8:1  | 7.3:1  |
| `info-fg` on `info-bg`       | 4.8:1  | 7.0:1  |

The flat style has one cost: the fill of a field is only 1.14:1 against a card, below the 3:1 that WCAG 1.4.11 asks for the boundary of a control. We make up for it with what the rule also accepts: every field has a visible label, the focus ring is `secondary` (4.5:1 or more on every fill), and an invalid field gets a red ring and a written message, never the color alone.

Status is never shown by color only: badges and alerts always carry a word ("Failed", "Active"), and a switch has a word next to it.
