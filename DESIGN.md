# Design: Rizzume

The locked system. Every UI task and every Hallmark run reads this first, and all screens share it. Change it on purpose; this file is the rule.

## System

- Genre: modern-minimal, app screen (a daily tool, not a landing page: no hero, no marketing sections)
- Theme: custom. Vibe: "ruled paper ledger, flat colour blocks, calm"
- Principle source: causaprima.com (principles only, nothing copied)
- Structure: visible 1px hairlines are the layout. No floating cards, no shadows.
- One exception to "flat": the **scene panel** on Today (see below). It is the only full-colour, illustrated surface in the app.

## Tokens

`src/routes/tokens.css` is the source of truth. Roles:

```css
:root {
	--color-paper: #fcfcfb; /* page */
	--color-ink: #242320; /* text, dots, strong rules */
	--color-muted: #6b6862; /* inactive words, secondary text: 5.2:1 on paper */
	--color-line: #d8d3c9; /* hairlines (decorative grid) */
	--color-line-strong: #8c887f; /* control borders: 3.4:1 on paper */
	--color-orange: #d96f35; /* the main action, and the highlighter */
	--color-sky: #abcefe; /* decoration only (landing hero, mark): never a state */
	--color-periwinkle: #c6d0e8; /* decoration only; still the outline-button hover (shared with landing) */
	--color-gold: #a98f4b; /* "not verified", caution. Never as text colour */
	--color-sand: #e5dfd3; /* selected: the chosen row in a list */
	--color-green: #186b4c; /* verified, done, replied */
	--color-navy: #314488; /* decoration only (landing) */
	--color-sheet: #ffffff; /* the email sheet on Review */
	--color-desk: ink 4% into paper; /* the surface the sheet lies on */
	--font-sans: 'Host Grotesk', ui-sans-serif, system-ui, sans-serif;
	--radius-panel: 8px; /* inner panels only */
	--radius-pill: 999px; /* buttons, tags */
	--rule: 1px;
}
```

### Colour meanings

Each colour means one thing, on every app screen (Today, Review and the rest):

- **Orange:** the main action on a screen, and the highlighter (the current step in the nav, words that came from a fact, the margin line beside the AI-written opening).
- **Green:** verified or done.
- **Sand:** selected. The chosen row in a list gets a sand fill and a 3px ink bar on its left edge. Hover is newsprint (sand mixed into paper).
- **Blue (sky, periwinkle, navy):** decoration only. It never marks a state: not selected, not active, not "practice", not a link.
- Links are ink and underlined.

### Contrast pairs (checked, WCAG AA)

| Pair                 | Ratio | Use                                             |
| -------------------- | ----- | ----------------------------------------------- |
| ink on paper         | 15:1  | all text                                        |
| muted on paper       | 5.2:1 | inactive list words, meta                       |
| ink on orange        | 4.7:1 | primary button text (never white on orange)     |
| ink on sky / sand    | 9:1+  | text inside blocks                              |
| paper on green       | 6:1+  | tags                                            |
| green on paper       | 6:1+  | status words                                    |
| muted on desk        | 4.9:1 | hints above the email                           |
| line-strong on sheet | 3.4:1 | hover and focus outline on editable email text  |
| orange, gold, sky    | <4.5  | never as text colour on paper; blocks/fill only |

### Scene palettes (Today's focused startup)

Five scenes, picked per startup by a stable hash of its id (`sceneFor` in `src/lib/today.ts`), so a startup keeps its scene everywhere (panel and Up next swatch). Tokens live in `tokens.css` as `--color-scene-<name>-<role>`.

| Scene   | Sky top | Sky bottom | Far hill | Near hill | Landmark | Shape           |
| ------- | ------- | ---------- | -------- | --------- | -------- | --------------- |
| morning | #a9cdfb | #f5e6d3    | #b5d0a0  | #7fae78   | #e07a3f  | arch            |
| dusk    | #f4b8a3 | #fbe3cf    | #e0a68f  | #c98a74   | #7f9be0  | stepped tower   |
| mint    | #b6e3d2 | #eef4df    | #93c9ae  | #6fb194   | #e9a23b  | needle and disc |
| lilac   | #cdc8f3 | #f4e8ef    | #b3abe4  | #968ed8   | #e07a6a  | dome on a drum  |
| lemon   | #f3dc86 | #fbf2d6    | #dcc06a  | #c4a44e   | #5fa8c8  | three masts     |

Rule: every scene colour is at least 5.2:1 against ink, so ink text passes AA wherever it lands, even over a hill or the landmark. All text on the panel is ink. A new scene must pass the same check.

## Type

- One family: Host Grotesk, self-hosted woff2 in `static/fonts`. Weights 400 and 500 only.
- Page heading: 44px (40 on mobile), weight 500, line-height 1, letter-spacing -0.02em.
- Panel heading: 28px, 500, line-height 1.1, -0.015em.
- Body: 16px (17px in the email editor), 400, line-height 1.5.
- Label: 13px, 500, uppercase, letter-spacing 0.04em, muted. Used for field names (Round, Amount, To, Subject) and column heads only. Never a heading above a heading.
- Scene name (Today panel): 72px desktop, 64px from 1024 to 1279px, 44px under 1024, weight 500, line-height 0.95, -0.03em. Names over 30 characters step down to 48px (36 on mobile) so they fit in three lines without pushing the score below the fold.
- Scene amount: 32px (24 on mobile), 500, line-height 1.1. The second biggest thing on Today.
- Score figure: 56px (44 on mobile), 500, line-height 1.
- Numbers: `font-variant-numeric: tabular-nums` wherever figures line up.
- Lists of words: active item in ink, the rest in muted.

## Grid

- Container: max 1280px, centred. At wider screens the gutters grow, the grid does not.
- Hairlines: 1px `--color-line`. Horizontal rules run the full viewport width; vertical rules divide the container's columns.
- Dots: 7px solid ink squares-rounded-to-circles placed on key intersections (the corners of the focused panel, the nav rule meeting a column rule). At most four per screen.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64.
- Breakpoints: stacked under 1024px; mobile layout under 640px. No horizontal scroll at 375px.

- Left edge: every section on a screen starts its text at the same x: 16px on mobile, 32px on desktop, inside the container (nav wordmark included).

## Mark

Being redrawn: an envelope in 2-3 flat shapes, ink and sky only, that reads at 24px. Three options are on the table; the owner picks one and this section records it. Until then the nav shows option A (ink envelope, sky flap).
Empty states keep the old square, half-disc and dot at 64-96px until the new mark is chosen.

## Components

- **Primary button:** orange fill, ink text, pill, 40px tall (44px hit area), weight 500. One per screen.
- **Secondary button:** paper fill, 1px `--color-line-strong` border, ink text, pill, same height.
- **Quiet button:** text only, ink, underline on hover (Undo, Reject).
- **Tag:** pill, 24px, 13px text, sentence case. Fills: sand (neutral), green + paper text ("Email verified"), paper with gold 1px border and ink text ("Email not verified").
- **Ruled list:** rows separated by hairlines, no boxes. Selected row: sand fill and a 3px ink bar on the left edge. Hover is newsprint.
- **Inner panel:** 8px radius, sand fill, no border, no shadow.
- **Field:** no box by default; a label above, a hairline below. Focus: 2px ink outline.
- **Keyboard hint:** `kbd` in a 1px line-strong pill, 12px, shown on desktop only.
- **Scene panel (Today only):** the focused startup. Full width of its column, no radius, no border. Sky is a vertical gradient (top to bottom), a fine grain over it (SVG noise, 7% opacity, multiply), two hills along the bottom and one landmark standing on the far hill, near the right edge (clear of the text). Height: `clamp(300px, 100dvh - 430px, 520px)` on desktop, content height on mobile. Holds only: name, one-line description, amount line ("$3.2M Seed, 12 days ago"; the age never wraps).
- **Score row:** ruled top and bottom, two columns. Left: score figure, "/ 100", a two-word verdict. Right: reasons as plain text, each led by a 14px tick (green, fits) or cross (muted, misses) with "Fits:" / "Misses:" for screen readers. No pills, no panel fill.
- **Meta line:** one 14px muted line under the score row: location, domain, source link, funded date. Dates never wrap.
- **Up next row:** 16px scene swatch (that startup's sky gradient with its near-hill colour along the bottom), name in ink, clamped to 2 lines, score on the right. Sorted by score, highest first.
- **Dialog:** paper, 1px ink border, 8px radius, ink backdrop at 40%, no blur. Used only for "Approve and send".

## States

Every data region has four states: loading (hairline skeleton in the shape of the content), empty (mark shapes + one line + one action), error (what broke + Try again), full. Sample-data pages preview them with `?state=loading|empty|error`.

## Motion

- Character: brisk. 150-250ms, `cubic-bezier(0.2, 0, 0, 1)`, `transform`, `opacity` and `background-color` only.
- Only for feedback and state change: row focus, panel swap, toast, dialog.
- Today decisions: Keep slides the scene panel out to the right, Skip to the left (250ms, translate + fade), then the next panel fades in (150ms). Picking from the list or Undo only fades.
- `prefers-reduced-motion: reduce`: every transition ends at once.

## Focus and keyboard

- `:focus-visible`: 2px ink outline, 2px offset, instant (no transition). On sky or orange it stays ink.
- Shortcuts never fire while focus is in an input, textarea, select or contenteditable, or while a dialog is open.

## Do

- Let hairlines and flat blocks do the structure.
- Keep orange for the single main action.
- Say states in words ("Verified", "Not verified"), not only colour.

## Don't

- Cards with shadows, gradients (outside the scene panel), cards inside cards, glassmorphism.
- Orange for anything but the main action. Gold or orange as text colour.
- Emojis, icons as decoration, status dots without words.
- Weights other than 400 and 500. A second font family.
- Invented stats, testimonials or logos.
- An "approve all" control, anywhere.

## App nav (every app screen)

The nav says where you are in one workflow. Someone new should know in 3 seconds where they are and what to press next.

- **Left:** the mark and "Rizzume", linking to `/`.
- **Centre:** the workflow as three steps joined by short hairlines: `1 Pick startups` (/today), `2 Check emails` (/review), `3 Track replies` (/pipeline). The number is plain text. A count shows in a small ink pill only when something is waiting.
- **Current step:** ink, weight 500, with a thick orange highlighter stroke under the words. Other steps are ink at 400 (never pale grey); hover underlines.
- **Right:** Stats and Settings as quieter muted links (in a Menu below 1280px), "7 sends left", then the **Practice mode** pill.
- **Practice mode** (shown while `DRY_RUN=true`): an outline pill. Hover, focus or tap shows "Nothing is really sent. Approved emails are only saved." in a small paper tooltip; Escape or a tap elsewhere hides it. Screen readers get it as the button's description.
- **Unbuilt pages** carry a small muted "Soon".
- **Under 1024px:** top bar has the mark, Practice mode and Menu (Stats, Settings, sends left on phones). The three steps sit in a fixed bottom bar (56px plus the safe area), each step's count as words below its label ("5 waiting", "Soon"). `--app-bar` holds that height; page action bars sit on top of it, never over it.

## Page heading (every app screen)

`PageHead`: a 28px title and one line saying what to do, ruled below. Counts or a status go on the right.

- Pick startups: "Keep the ones you’d want to work at." (then "All checked for today." when done)
- Check emails: "Read it, fix it, then approve it."
- Unbuilt pages say what they will be for, and "Not built yet" below.

## Review (`/review`)

A daily screen: calm and fast. One focus, the email. It borrows the newsprint clippings and the orange highlighter from the landing page, and the rubber stamp. No scroll animation.

- **Layout:** 1280px and up: drafts list (224px), the email, "Where this came from" (304px). From 1024px: the sources fold into a "Show sources" button so the email has room; pressing it brings the panel back as a third column. From 768px: drafts as a row of buttons on top. Under 768px: Previous, "Draft 1 of 3", Next.
- **Drafts list:** slim rows, startup name and person only. Selected: sand and the ink bar.
- **Above the email, once:** "Rhea Castellan, Co-founder and CTO at Brightfold" with "Email verified" or "Email not verified" beside it, then the hint "Click any text to edit. Changes stay in this email."
- **The email:** one white sheet (max 736px) on the desk colour, 1px hairline, 8px radius, 17px text at 1.6. To and Subject are two compact lines with muted prefixes. Then the opening, the body and the signature flow as one message, and the attachment ends it (checkbox, file name, "attached"). No boxes and no field labels inside the sheet.
- **Editing:** every piece of text is a borderless field. Hover shows a 1px line-strong outline, focus a 2px one.
- **AI-written opening:** a thin (2px) orange line in the sheet's left margin and the small note "Written by AI, check this part" above it. Words that rest on a saved fact keep the soft orange highlight (orange 45% into paper).
- **Where this came from:** only the facts the email uses, as small clippings with their source link. Unused facts sit behind "1 more fact". Pointing at a fact turns its words full orange in the email and dims the others; pointing at highlighted words in the email lights their fact. Clicking a fact selects its words. Last line: where the email address came from.
- **Bottom bar:** sticky, above the step bar on small screens. Reject as quiet text on the left, then "Draft 1 of 3"; Rewrite opening (outline) and Approve (primary) on the right. In practice mode Approve reads "Approve (practice)". The message line (rewrite confirmation, "Restore previous", "Rejected … Undo", "Saved, not sent.") sits above the buttons.
- **Approve:** disabled with the reason in words (daily limit, bad address, empty subject or opening). An unverified address, or one typed by hand, needs the tick "I know this address is not verified". The dialog shows recipient, subject and file. On confirm: the green APPROVED stamp lands over the opening (200ms scale and fade; none under reduced motion), then the next draft opens after 900ms.
- **Rewrite:** if the opening was edited by hand, it asks first; any rewrite can be restored once.
- **At 1440 x 900** the whole sample email, To to attachment, and the bottom bar are visible without scrolling.

## Landing page (`/`)

The one marketing page. Its idea: **a funding news clipping turns into a cold email.** Every animation serves that story. Same tokens, grid lines, dots and Host Grotesk as the app; its own layout (no app nav, no sends counter, no Practice mode pill).

### Clippings (the only new material)

- **Face:** Newsreader (self-hosted variable woff2, `--font-news`), used **only inside newspaper clippings**. Headline 600, body 400, dateline italic. Never in UI, headings or buttons.
- **Paper:** `--color-newsprint` (sand mixed into paper), fine noise grain, torn edges by `clip-path`, rotation within ±6deg, a soft drop shadow (the one shadow in the system, because clippings are physical paper on a desk).
- **Art:** halftone geometric shapes only (ink dots on a 5-6px grid, faded by a mask). No photographs, no drawn scenes.
- **Highlighter:** an orange SVG stroke behind ink text (ink on orange passes 4.7:1). The only orange that is not a button.
- **Stamp:** "READY FOR YOUR OK" (hero), "VERIFIED" and "APPROVED" (scenes), green double rule on paper, rotated. Uppercase is allowed here because it is a physical rubber stamp, not a label.

### Hero

- Solid `--color-sky` background, no gradient, no image. Grid lines are ink at 22% on sky (visible but quiet); black dots sit on line crossings, at most four.
- Left: H1 (80px at 1280+, 64 at 1024, 44 on mobile), one sentence, primary and outline buttons. Right: the desk scene (two back clippings, the Lumen Ledger front clipping, the email window overlapping them).
- The scene is drawn in a 560 x 480 design box and scales with its container (`--u` = 1/560 of the container width), so it never crops at 375, 1024 or 1440.
- Sequence (about 5s, once): headline lines rise, clippings drop one by one, the highlighter draws across "raises $3.2M", those words fly on a curve into the email, the rest of the email types around them, the stamp hits. Afterwards the clippings follow the pointer a few pixels. A small Replay button restarts it. The H1 and buttons are usable from the first frame.
- Reduced motion or no JavaScript: the finished scene, with the stamp on.

### The story below the hero

One flow, top to bottom: news > pick > founder > email > your OK > sent. Lumen Ledger (fictional) is the main character in every scene.

- **Orange trail:** one highlighter line (orange, 10px, round caps) starts under the hero and runs through every scene, drawn on scroll. Each section draws its own piece from fractional points (`data-trail`); every piece starts where the last one ends. It sits behind text and is routed through empty lanes. Below 640px there is no free lane, so it rides the right gutter. In the ending it becomes the paper plane's flight path and stops beside "Your turn".
- **Torn edges:** each section after the hero tucks 18px under the one above with a torn top edge (`tornTop`, seeded so server and browser agree).
- **Floating nav:** a compact centred pill (mark, How it works, FAQ, Open Rizzume) appears once the hero scrolls away. How it works goes to scene 1 (`#how`), FAQ to scene 5 (`#faq`). The two links hide below 640px.
- **Headings:** `.section-head`, 40px on phones and 56px at 1024+, sentence case, no full stop, on the hero's left edge and grid.

| Scene                | Ground        | What moves                                                                                                                                        |
| -------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 The pick (`#how`)  | paper, pinned | ~10 clippings; pencil crosses the 5 weak ones and they slide away; the rest settle into a ranked list with scores, Lumen on top at 86             |
| 2 The founder        | gold          | the clipping shifts left, Maya's contact card slides out, green VERIFIED stamp; three face-down cards stay face down                              |
| 3 The email          | paper, pinned | a huge generic email; the highlighter strikes each cliché and the words fall; the two facts slide in as torn clippings with source labels         |
| 4 Your OK            | sky           | the finished email and a 9.5rem round Approve button: press and hold fills it orange, APPROVED stamp, the email folds into a plane and flies down |
| 5 Questions (`#faq`) | paper         | a newspaper Q&A sheet, two columns at 1024+, `<details>` opening smoothly                                                                         |
| 6 Ending             | ink           | the line lands the plane beside "Your turn", orange Open Rizzume, footer in the same block                                                        |

- **Approve:** hold about 1.1s with mouse, touch, Space or Enter. A short tap does nothing; a click from assistive tech, or any press under reduced motion, approves at once. The result is announced in a live region. The sentence "Rizzume never sends anything you haven't read and approved." carries the meaning without pressing.

### Motion rules (landing)

- GSAP (SplitText, MotionPath, ScrollTrigger) on the landing page only. Animate only transform, opacity, clip-path and SVG strokes. Stroke tweens use `autoRound: false`.
- At 1024px and up: scenes 1 and 3 pin for 1.5 screens and scrub both ways; the other scenes scrub as they cross the screen. Below 1024px: nothing pins, each scene plays once as it enters.
- Never change scroll speed. No fade-up on every element. Each scene has one moving idea.
- Reduced motion or no JavaScript: every scene shows its finished state (no JavaScript also means no trail).
- **No** stats, logos, users or testimonials. Sample data only; the footer says so.

## Exports

`src/routes/tokens.css`, mapped into Tailwind v4 via `@theme` in `src/routes/layout.css`. shadcn-svelte components are restyled through the same tokens.
