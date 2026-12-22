# Civilarium: Phase 6 accessibility audit

**Standard (decision 8):** WCAG 2.2 level A and AA for everything outside the 3D view. The view itself has keyboard and text equivalents: the list of cells, the cell panels and the turn buttons.

**House rules, stricter than AA:**
- Text contrast is at least 7:1 (AA asks for 4.5:1).
- Every control is at least 44 pixels (AA asks for 24).

**Status:** written and checked by me. The VoiceOver passes and two manual checks are yours. Waiting for your review.

## How it was checked

- **Automated, in Chromium, Firefox and WebKit, on every commit:**
  - `packages/client/test/audit.ts` checks whatever is on screen:
    - 7:1 contrast for all visible text
    - a 44-pixel minimum for every button, option and field
    - an accessible name for every control and chart
  - `keyboard.browser.ts` runs it on the start screen and the first four panels.
  - `audit.browser.ts` runs it on what Phase 6 added: the saves panel with a bookmark, the delete question, a comparison (wide and at 320 pixels), the chronicle with a bookmark, and the read-only banner.
  - Keyboard-only paths are tested in `keyboard.browser.ts`, `save-tree.browser.ts`, `comparison.browser.ts`, `chronicle-bookmarks.browser.ts` and `export.browser.ts`.
- **Calculated:** non-text contrast (1.4.11), from the stylesheet's colours.
- **Yours:** VoiceOver on macOS (Safari) and iOS (Safari), with the script at the end, plus the 200% zoom and text-spacing checks.

## Checklist

"Pass (test)" names the test that checks the criterion. "Pass (design)" means nothing in the game can fail it, with the reason. "Open" means not yet shown to pass, with what is needed.

### Perceivable

| Criterion | Result | How |
|---|---|---|
| 1.1.1 Non-text content | Pass (test) | Every control and every chart has a name (`audit.ts`). Each comparison chart is described in words, with both branches' start and end values. The map canvas has the list of cells as its text equivalent (`keyboard.browser.ts`, "the list inspects cells too"). |
| 1.2.1–1.2.5 Time-based media | Not applicable | No audio or video. |
| 1.3.1 Info and relationships | Pass (design); VoiceOver to confirm | Each panel has an `h2` and the saves tree has an `h3` per branch. Lists are lists, and the delta table has a caption and `th` scopes. Fields have `label`s, and toggles carry `aria-pressed`. |
| 1.3.2 Meaningful sequence | Pass (design); VoiceOver to confirm | The DOM order is the visual order. Branches are nested under their parents. |
| 1.3.3 Sensory characteristics | Pass (design) | Nothing is identified by shape, colour or position alone. The comparison names A and B, and B's line is dashed as well as a different colour. |
| 1.3.4 Orientation | Pass (design) | No orientation lock. Below 40rem the panel becomes a bottom sheet. |
| 1.3.5 Identify input purpose | Not applicable | No field asks for personal data. |
| 1.4.1 Use of colour | Pass (design) | Low stocks add "(low)". Pressed toggles invert fill and text, a contrast change of 12.6:1 rather than a hue change. Chart B is dashed. |
| 1.4.2 Audio control | Not applicable | No audio. |
| 1.4.3 Contrast (minimum) | Pass (test) | 7:1 for all visible text, in every state listed above. Text heard only by a screen reader (`.spoken`) is exempt. |
| 1.4.4 Resize text | Open | Sizes are in rem and the layout wraps. A 200% browser zoom pass is not automated yet. Yours, or I can add a test. |
| 1.4.5 Images of text | Pass (design) | None. |
| 1.4.10 Reflow | Pass (test) for Phase 6 panels; Open for earlier panels | At 320 pixels the saves panel and the comparison do not scroll sideways (`audit.browser.ts`). The delta table may scroll inside its own named, focusable region, which the criterion exempts. Earlier panels have not been measured at 320. |
| 1.4.11 Non-text contrast | Pass (calculated) | Field borders 13.5:1 on white and 12.6:1 on cream. Focus rings 12.6:1. Chart line A 8.9:1 and line B 3.9:1 on the chart background. The delete button's fill 7.7:1 on cream. |
| 1.4.12 Text spacing | Open | Not tested. Text is not clipped by fixed heights, but nothing proves it under the criterion's spacing. |
| 1.4.13 Content on hover or focus | Not applicable | No hover or focus pop-ups. |

### Operable

| Criterion | Result | How |
|---|---|---|
| 2.1.1 Keyboard | Pass (test) | A dock placed and built, research chosen, every save reached and opened, a save deleted after the question, a comparison canceled, a bookmark opened from the chronicle and a save exported, all with the keyboard alone. |
| 2.1.2 No keyboard trap | Pass (test) | Escape closes a panel and returns focus to the button that opened it. Tab leaves every panel. |
| 2.1.4 Character key shortcuts | Not applicable | The only shortcuts are Space (pause and resume), Escape and Enter. No letter, number or punctuation keys. |
| 2.2.1 Timing adjustable | Pass (design) | The game starts paused and Space or Pause stops it at any time. Nothing advances while paused. |
| 2.2.2 Pause, stop, hide | Pass (test) | Pause, and Space with any button focused (`keyboard.browser.ts`). |
| 2.3.1 Three flashes | Pass (design) | Nothing flashes. |
| 2.4.1 Bypass blocks | Pass (design) | One view. The strip comes first, then the open panel. |
| 2.4.2 Page titled | Pass | "Civilarium". |
| 2.4.3 Focus order | Pass (test) | Tab follows the visual order, and focus returns to the opener. The delete question puts focus on Keep. |
| 2.4.4 Link purpose | Not applicable | No links. Every button names its target, for example "Delete Day 451" or "Open Before the drought". |
| 2.4.5 Multiple ways | Not applicable | A single view, not a set of pages. |
| 2.4.6 Headings and labels | Pass (design) | Every panel and branch is headed, and every field is labelled. |
| 2.4.7 Focus visible | Pass (design) | A 3-pixel ring on buttons, fields and the cell list. The table region keeps the browser's own ring. |
| 2.4.11 Focus not obscured (minimum) | Fixed; Open for narrow screens | The read-only banner was fixed to the bottom and could cover controls. It is now in the page flow (tested). Open: below 40rem the panel is a bottom sheet over the build tray, and whether Tab can reach a tray button under it needs checking. |
| 2.5.1 Pointer gestures | Pass (design) | Pinch and drag have the turn buttons, the list and the keyboard. |
| 2.5.2 Pointer cancellation | Pass (design) | Buttons act on release (native `click`). |
| 2.5.3 Label in name | Pass (design) | Every `aria-label` contains the visible word, for example "Delete Day 451" for "Delete". "×" is named "Close". |
| 2.5.4 Motion actuation | Not applicable | No motion input. |
| 2.5.7 Dragging movements | Pass (design) | The map's drag has button and keyboard equivalents. |
| 2.5.8 Target size (minimum) | Pass (test) | 44 pixels for every button, option and field. The name and file fields were 21 pixels and were fixed in this task. |

### Understandable

| Criterion | Result | How |
|---|---|---|
| 3.1.1 Language of page | Pass | `lang="en"`. |
| 3.1.2 Language of parts | Not applicable | One language. |
| 3.2.1 On focus | Pass (design) | Focus never opens or changes anything. |
| 3.2.2 On input | Fixed | Choosing an import file opens it at once. The field now says so beforehand: "Choosing a file opens it at once, as a branch of its own." |
| 3.2.3 Consistent navigation | Pass (design) | The strip and the panel positions never move. |
| 3.2.4 Consistent identification | Pass (design) | The same actions have the same names everywhere: Open, Compare, Export, Delete. |
| 3.2.6 Consistent help | Not applicable | No help mechanism yet. |
| 3.3.1 Error identification | Fixed (test) | Errors the worker reported while a game ran, such as a refused import, delete or comparison, were dropped. They now show in the panel as an alert (`app.browser.ts`, "a file that is not a save is refused on screen"). |
| 3.3.2 Labels or instructions | Pass (design) | Name and Save file are labelled. Each panel opens with what its actions do. |
| 3.3.3 Error suggestion | Pass (design) | Each refusal says what to do, for example "Build one from the village first". |
| 3.3.4 Error prevention | Pass (test) | Deleting a save, or starting over, asks first, with Keep focused (`save-tree.browser.ts`, `app.browser.ts`). Nothing else removes a save. |
| 3.3.7 Redundant entry | Not applicable | No multi-step forms. |
| 3.3.8 Accessible authentication | Not applicable | No sign-in. |

### Robust

| Criterion | Result | How |
|---|---|---|
| 4.1.2 Name, role, value | Pass (test); VoiceOver to confirm | Names are checked by `audit.ts`. Toggles use `aria-pressed`, the readings use `aria-expanded`, and the cell list is a listbox with `aria-selected`. |
| 4.1.3 Status messages | Pass (design); VoiceOver to confirm | Finished buildings and exports are spoken through a `role="status"` line. The comparison's progress and result use `aria-live="polite"`. Refusals and stopped saving use `role="alert"`. |

## What is open, and why

1. **1.4.4 Resize text** at 200% zoom. Needs a manual pass or a new test.
2. **1.4.10 Reflow** for the panels from Phases 1–5 at 320 pixels. Only the Phase 6 panels are measured.
3. **1.4.12 Text spacing.** Not tested.
4. **2.4.11 Focus not obscured** on narrow screens, where the bottom sheet may cover a focused tray button.
5. **VoiceOver passes on macOS and iOS.** Yours; the script is below.
6. **An automated checker (axe-core).** It would add a development dependency, so I am asking before adding it.

## VoiceOver script (macOS Safari, then iOS Safari)

For each step, note whether VoiceOver says what is in quotes.

1. Open the game. You hear "Civilarium", then the strip: Day, the stores, then the speed buttons with "Pause, pressed".
2. Open Day. You hear "Bookmark this moment", then "Name, text field", then "Go back" with the explanation.
3. Bookmark "Before the drought". The bookmark is read with its four facts.
4. Move through the tree. Each branch heading is read, for example "Branch 2, from Day 331", and each save's buttons read as "Open …", "Compare …", "Export …" and "Delete …".
5. Choose Delete. You hear "Delete Day 451? It cannot be got back." with focus on "Keep".
6. Choose two saves with Compare, then "Compare the two". You hear the progress, then the heading "First line against Branch 2, aligned at Day 450".
7. Read the table by rows, then read each chart. Each chart is announced with its description.
8. Open the Chronicle. You hear "Bookmarked Before the drought." and "Open Before the drought".
9. Choose a file that is not a save. You hear "That could not be done: this file is not a Civilarium save."
10. On iOS, step 4 again by swiping alone, then pause and resume with the Pause button.
