# Nexora visual specification

## Phase 05 workspace shell

The selected workspace opens on Dashboard. At 1280px the inbox becomes a persistent 320px panel. Below that width the bell opens a drawer. The sidebar collapses from 216px to 64px and becomes a modal drawer below 768px. Escape dismisses the drawers and search. Ctrl/Cmd+K searches available workspace pages, permitted directory entries and active projects led by the user. Arrow keys, Home and End switch inbox tabs.

Sidebar width, desktop inbox visibility and tab preference use browser storage keyed by user and workspace. Theme follows the existing device-level next-themes preference. The task ring is neutral while task data is unavailable. Dashes indicate missing sources. Trends, sparklines and unread indicators require actual history or unread events. Preview panels and future pages display empty states.

## Phase 02 implementation

Public pages use the shared PublicShell and local next-themes preference (light, dark or system). The root data-theme attribute selects the approved tokens before hydration. Account preference synchronization belongs to authentication development. The shared UI directory contains buttons, inputs, cards, badges, dialogs, dropdowns, tables, tooltips and skeletons. Feedback components are under components/feedback. Dialog, dropdown and tooltip behavior uses Radix primitives with Tailwind styling.

DemoModal accepts an approved video src and optional captions URL. Without a recording it presents an explicit placeholder. Native controls provide playback and fullscreen capability when media is supplied. Closing resets playback. Login and signup currently present disabled layout fields.

The reference shows the same workspace in two themes. Preserve the information hierarchy, replace WorkSync with Nexora and use synthetic names. The external sun and moon labels explain the comparison and stay outside the product. Use one live theme at a time.

## Semantic CSS variables

|Token|Light|Dark|
|---|---|---|
|--background|#F6F8F7|#0F1412|
|--surface|#FFFFFF|#161D1A|
|--elevated|#F1F5F3|#1E2723|
|--border|#E2E8E4|#26312C|
|--foreground|#0F1714|#E8EFEA|
|--muted-foreground|#64746E|#94A39B|
|--accent|#059669|#10B981|
|--active|#ECFDF5|rgba(16,185,129,0.12)|
|--action|#047857|#10B981|
|--on-action|#FFFFFF|#0F1412|
|--danger|#B42318|#FDA29B|

Centralize in styles/tokens.css under root and data-theme. Map Tailwind and shadcn semantic utilities there. Extra action and danger pairs are proposed for contrast. Use foreground for small text wherever muted fails contrast. Persist system, light or dark preference on the account, render initial preference before paint and honor system changes in automatic mode.

## Layout proposal

- At 1280px and up use a 216px navigation rail collapsing to 64px, fluid center with 24px gutters and a 320px collapsible inbox. A 56px header spans center and inbox with search, Ctrl/Cmd+K, bell, help and profile.
- Keep workspace switcher above Dashboard, My Work, Projects, Tasks, Time Tracking, Team, Resources, Reports, Calendar, Starred and Recents. Pin Settings below. Show sign out in profile. Hide unauthorized controls.
- Lead with local greeting and authorized Create Project. Show active projects, open tasks, online team and worked hours. Place project progress table and labeled status donut below. Use [metric definitions](DATABASE_SCHEMA.md). Pair sparklines with text and show avatar overflow counts.
- Inbox tabs switch Notifications and Messages with unread counts, timestamped previews and full-list links. Keep selection and collapse state per workspace and device.
- At 768–1279px use compact rail, inbox drawer and two KPI columns. Below 768px use drawers for both sides, single-column panels, locally scrollable tables and full-screen chat. Test at 320px and 200% zoom.

Use Geist or Inter, 14–16px body, 12px minimum labels, 24px headings and tabular figures. Use Lucide React icons with text alternatives. Adopt 4px spacing increments, 10px card corners, 1px borders and minimal shadow. Limit transitions to 120–180ms and honor reduced motion. Avoid gradients, neon and glass effects.

Target WCAG 2.2 AA. Check 4.5:1 normal text, 3:1 large text and meaningful controls. Provide visible focus, skip navigation, named landmarks, arrow-key tabs, modal focus containment and return, Escape, captions and transcript, keyboard task moves, grid navigation and text equivalents for charts. Never convey status solely by color. Design skeleton, empty, denied, retry, stale edit and disconnected states with live status announcements.
