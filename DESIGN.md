# Design: Rizzume

The locked system. Every UI task and every Hallmark run reads this first, and all screens share it. Change it on purpose; this file is the rule.

## System

- Genre: modern-minimal, app screen (a daily tool, not a landing page: no hero, no marketing sections)
- Theme: custom. Vibe: "news clippings on a paper desk, one orange highlighter, calm"
- The app shares the landing page's materials: torn newsprint clippings, Newsreader headlines, the orange highlighter, contact cards, rubber stamps, halftone. A first-time user should feel they walked from the landing page into the same room.
- Structure: hairlines divide rows; clippings are paper objects on the desk. No floating UI cards.

## The screen rule (every app screen)

- **One question as the title.** Pick startups: "Would you work here?" Startup page: "Write to {company}". Check emails: "Does this sound like you?" Track replies: "Any replies yet?"
- **One orange button**, the next step. Everything else is quieter: outline, quiet text, or a link.
- **Plain words.** Never show "research", "facts", "score", "finder" or "pipeline". Say "reading their website", "what we know", "match", "email search", "replies".
- **Empty screens** say what to do next in one sentence, with one button.
- **No side columns.** The page background runs to the screen edges. Content sits in a centred 1280px container with no vertical border lines and no grid dots.
- **Removed for good:** the scene panel (sky gradients, hills, landmarks), scene colour swatches, the "70 / 100" figure, "?" unknown rows, the split score row.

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

- **Orange:** the main action on a screen, and the highlighter (the current step in the nav, the round and amount in a clipping headline, words that came from a fact, the margin line beside the AI-written opening).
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

## Type

- UI family: Host Grotesk, self-hosted woff2 in `static/fonts`. Weights 400 and 500 only.
- Clipping family: Newsreader (`--font-news`), only inside newspaper clippings, in the app as on the landing page. Headline 600, body 400, dateline italic.
- Page heading: 44px (40 on mobile), weight 500, line-height 1, letter-spacing -0.02em.
- Panel heading: 28px, 500, line-height 1.1, -0.015em.
- Body: 16px (17px in the email editor), 400, line-height 1.5.
- Label: 13px, 500, uppercase, letter-spacing 0.04em, muted. Used for field names (Round, Amount, To, Subject) only. Redesigned screens use sentence-case side headings ("Next up", "Kept today") in 16px 500 instead; uppercase is kept only for rubber stamps.
- Question title (`.section-head`, shared with the landing page): 40px on phones, 56px at 1024+, 500, sentence case.
- Desk clipping headline: Newsreader 600, 31px on phones, 40px at 1024+ (names over 30 characters step down to 26 / 32px).
- Numbers: `font-variant-numeric: tabular-nums` wherever figures line up.
- Lists of words: active item in ink, the rest in muted.

## Grid

- Container: max 1280px, centred, no side borders. At wider screens the gutters grow, the grid does not, and the paper background runs edge to edge.
- Hairlines: 1px `--color-line`, horizontal only on redesigned screens (under the nav, between list rows). No vertical column rules and no grid dots in the app; they stay on the landing page.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64.
- Breakpoints: stacked under 1024px; mobile layout under 640px. No horizontal scroll at 375px.

- Left edge: every section on a screen starts its text at the same x: 16px on mobile, 32px on desktop, inside the container (nav wordmark included).

## Mark

Being redrawn: an envelope in 2-3 flat shapes, ink and sky only, that reads at 24px. Three options are on the table; the owner picks one and this section records it. Until then the nav shows option A (ink envelope, sky flap).
Empty states keep the old square, half-disc and dot at 64-96px until the new mark is chosen.

## Components

- **Primary button:** orange fill, ink text, pill, 40px tall (44px hit area), weight 500. One per screen, and it is always the next step.
- **Secondary button:** paper fill, 1px `--color-line-strong` border, ink text, pill, same height.
- **Quiet button:** text only, ink, underline on hover (Undo, Reject).
- **Tag:** pill, 24px, 13px text, sentence case. Fills: sand (neutral), green + paper text ("Email verified"), paper with gold 1px border and ink text ("Email not verified").
- **Ruled list:** rows separated by hairlines, no boxes. Selected row: sand fill and a 3px ink bar on the left edge. Hover is newsprint.
- **Inner panel:** 8px radius, sand fill, no border, no shadow.
- **Field:** no box by default; a label above, a hairline below. Focus: 2px ink outline.
- **Keyboard hint:** `kbd` in a 1px line-strong pill, 12px, shown on desktop only.
- **Desk clipping:** the startup in front of you. A torn newsprint clipping (`.clip`, `tornClip`) rotated -1.5deg with the one soft drop shadow, max 720px wide. Dateline (italic): source and funded date, linking to the article. Headline reads like news: "{company} raises {amount} {round}", the amount and round under the orange highlighter; a missing amount is left out ("raises a Series A"); a missing round says "raises new funding". Then "What they do:" and one sentence, beside a halftone block. Small sans notes inside the clipping: "No website yet. You add it after Keep." or "Might be example.com. You confirm it after Keep.", and "Sample, made up for practice".
- **Match stamp:** a rubber stamp on the clipping's top-right corner: GOOD MATCH (green), MAYBE (ink), NOT YOUR AREA (muted ink). It comes from known reasons only (`matchOf` in `src/lib/today.ts`): unknowns never raise it. The number score is kept only for sorting and never shown.
- **Why it could suit you / We don't know yet:** two short plain-text lines under the clipping. Up to 3 reasons that fit; the unknowns as a plain list ("team size, hiring or remote"). Misses, when any, as "Might not suit you:".
- **Small clipping:** a Next up item. A smaller torn clipping, name (Newsreader 600) and round only, alternating ±1.5deg, a full-width button.
- **Kept today list:** ruled rows, name plus its one next step as a link that opens that step (`/startups/{id}?step=…`): "Next: add website", "Next: choose a person", "Next: choose your role", "Next: get their email", "Next: add a fact", "Next: check email".
- **Dialog:** paper, 1px ink border, 8px radius, ink backdrop at 40%, no blur. Used only for "Approve and send".

## States

Every data region has four states: loading (hairline skeleton in the shape of the content), empty (mark shapes + one line + one action), error (what broke + Try again), full. Sample-data pages preview them with `?state=loading|empty|error`.

## Motion

- Character: brisk. 150-250ms, `cubic-bezier(0.2, 0, 0, 1)`, `transform`, `opacity` and `background-color` only.
- Only for feedback and state change: row focus, panel swap, toast, dialog.
- Pick startups: Skip draws a pencil line across the clipping and slides it away to the left (250ms); the next clipping fades in (150ms). Keep lands a green KEPT stamp on the clipping (250ms scale and fade), then opens the startup page. Picking from Next up or Undo only fades. Reduced motion: all of it is instant.
- `prefers-reduced-motion: reduce`: every transition ends at once.

## Focus and keyboard

- `:focus-visible`: 2px ink outline, 2px offset, instant (no transition). On sky or orange it stays ink.
- Shortcuts never fire while focus is in an input, textarea, select or contenteditable, or while a dialog is open.

## Do

- Let hairlines and flat blocks do the structure.
- Keep orange for the single main action.
- Say states in words ("Verified", "Not verified"), not only colour.

## Don't

- Cards with shadows (clippings are paper, not cards), gradients, cards inside cards, glassmorphism.
- Orange for anything but the main action. Gold or orange as text colour.
- Emojis, icons as decoration, status dots without words.
- Weights other than 400 and 500. A second font family.
- Invented stats, testimonials or logos.
- An "approve all" control, anywhere.

## App nav (every app screen)

The nav says where you are in one workflow. Someone new should know in 3 seconds where they are and what to press next.

- **Left:** the mark and "Rizzume", linking to `/`.
- **Centre:** the workflow as three steps joined by short hairlines: `1 Pick startups` (/today), `2 Check emails` (/review), `3 Track replies` (/pipeline). The number is plain text. A count shows in a small ink pill only when something is waiting.
- **Counts match the page.** The page that owns a count publishes it (`setNavCount` context from the layout), so the nav pill and the page's own count change on the same frame, before the server catches up. Pick startups publishes how many are left today.
- **Current step:** ink, weight 500, with a thick orange highlighter stroke under the words. Other steps are ink at 400 (never pale grey); hover underlines.
- **Right:** Stats and Settings as quieter muted links (in a Menu below 1280px), then "10 emails left today".
- **Under 1024px:** top bar has the mark and Menu (Stats, Settings, sends left on phones). The three steps sit in a fixed bottom bar (56px plus the safe area), each step's count as words below its label ("5 waiting"). `--app-bar` holds that height; page action bars sit on top of it, never over it.

## Page heading (every app screen)

Redesigned screens open with their question as the H1 (`.section-head`), a small count tag beside it ("3 left today") and quiet secondary actions on the right. Screens not yet redesigned still use `PageHead` (a 28px title and one line saying what to do).

## Pick startups (`/today`)

Title: "Would you work here?"

- **Top line:** "3 left today" tag (the same number as the nav pill), then "Find new startups" (outline) and "Add" (outline) on the right, with one small muted line about the feeds ("Last checked 23 Dec, 5:23 pm", "Reading their websites…").
- **Desk (8 of 12 columns at 1024+):** the desk clipping, then "Why it could suit you" and "We don't know yet", then Undo (quiet), Skip (outline) and Keep (primary) with their K, S, U keys. At 1024+ that bar sticks to the bottom edge, so Skip and Keep are on the first screen at 1024 x 768. Under 1024px the three buttons sit in a bar above the step bar.
- **Side (4 columns):** "Next up": the other startups left today as small clippings, best match first (↑ ↓ move through them). "Kept today": each kept startup with its next step. "Skipped today": names only, muted.
- **Website:** never a form on this screen. The clipping carries a small note; the website is asked for on the startup page after Keep, as its single next step.
- **Empty:** no startups: "No new startups yet. Find some in today's funding news." with Find new startups. All checked: "All checked for today." and one button for the next step (Check emails when drafts wait, else the first kept startup, else Find new startups).

## Startup page (`/startups/[id]`)

Title: "Write to {company}". It guides one step at a time.

- **Layout:** at 1024+ the small clipping (4 columns) and the steps (8 columns); stacked below. Under the clipping: "Company LinkedIn" (the real link from their site or the article) or "Find on LinkedIn" (LinkedIn's company search) plus "Paste link". Then "More about {company}", closed: round, amount, source and what we know.
- **Steps:** a ruled list of 4: Find their website, Choose who to write to, Choose your role, Get their email. Only the open step shows its body and its ONE orange button. Finished steps are one line: green tick, name, the answer in muted text, and "Change". Later steps show only their name, muted.
- **1 Find their website:** skipped when known. "We couldn't find it. Search, then paste it here." Search Google (name plus what they do) is orange until a link is pasted, then "Use this website" is; then "Reading their site, about 30 seconds" and it moves on by itself. "Is this them?" with Yes / No for a name-only guess.
- **2 Choose who to write to:** contact cards as on the landing page (paper, 1px ink rule, 8px radius), founders first, 3 at most, then "Show everyone". One card carries the sand tag "Best person to write to" and a few words why; its "Write to {first name}" is orange, the others outline. "Add someone else" is a link that opens the form. Each card has LinkedIn or Find on LinkedIn plus Paste link.
- **3 Choose your role:** pill radios: AI Engineer Intern (first, selected), at most 2 suggestions from Backend Engineer Intern, Full-Stack Engineer Intern and AI Agents Intern, and "Type my own". Under it "One thing you could help with": one editable sentence, its source link, "Try another" and "Leave it out"; when nothing honest fits it says so and the line is left out. Orange: "Use this role".
- **4 Get their email:** "Reveal email", then the address on a paper slip with a VERIFIED (green) or NOT VERIFIED / CATCH-ALL (gold rule, ink) stamp and its source; the button becomes "Read your email" (opens Check emails). Nothing found: "Write a LinkedIn message" and "Add email myself". One quiet line only when free credits are over 80% used.
- **Weak match:** a sand band under the title, "This may not suit you: …", with "Skip it".
- **Never shown here:** the score, "?" rows, "Not researched yet", credit numbers.

## Review (`/review`)

A daily screen: calm and fast. One focus, the email. It borrows the newsprint clippings and the orange highlighter from the landing page, and the rubber stamp. No scroll animation.

- **Heading:** "Does this sound like you?" (`.section-head`) and one muted line, then a hairline. No side borders and no vertical rules: the desk colour of the email column separates the three parts.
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

## Track replies (`/pipeline`)

Title: "Any replies yet?" and one muted line. Five columns at 1024+ (two at 640+), separated by space, not rules. Each column head is 16px 500 over a 1px ink rule, the count muted on the right. Cards are ruled rows; "Any reply?" is a sand panel.

## Landing page (`/`)

The one marketing page. Its idea: **a funding news clipping turns into a cold email.** Every animation serves that story. Same tokens, grid lines, dots and Host Grotesk as the app; its own layout (no app nav, no sends counter, no Practice mode pill).

### Clippings (shared with the app)

- **Face:** Newsreader (self-hosted variable woff2, `--font-news`), used **only inside newspaper clippings**, here and in the app. Headline 600, body 400, dateline italic. Never in UI, headings or buttons.
- **Code:** `landing.css` (`.clip`, `.news-*`, `.halftone`, `.hl-words`, `.mottle`) and `torn.ts` are the one source; app screens import them and never restyle them.
- **Paper:** `--color-newsprint` (sand mixed into paper), fine noise grain, torn edges by `clip-path`, rotation within ±6deg, a soft drop shadow (the one shadow in the system, because clippings are physical paper on a desk).
- **Art:** halftone geometric shapes only (ink dots on a 5-6px grid, faded by a mask). No photographs, no drawn scenes.
- **Highlighter:** an orange SVG stroke behind ink text (ink on orange passes 4.7:1). The only orange that is not a button.
- **Stamp:** "READY FOR YOUR OK" (hero), "VERIFIED" and "APPROVED" (scenes), green double rule on paper, rotated. The app adds GOOD MATCH, MAYBE, NOT YOUR AREA and KEPT (Pick startups). Uppercase is allowed here because it is a physical rubber stamp, not a label.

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
