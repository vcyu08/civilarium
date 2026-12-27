# Civilarium 1.0 and 1.1 — Release report

*Phase 9, the TDD's last phase, is done. Every item on its exit checklist passes. This report takes the place of a Phase 10 plan.*

## 1.2: the interface and map cues

Tasks 1 to 8 of `docs/Civilarium_1.2_Plan.md` are in commit 55fc1b9. The engine, rules and hashes are unchanged; everything is in the client.

- Research marks the cheapest open discovery; the start screen shows an island picture and the day each game was saved; the phone tray keeps costs whole and shows where it scrolls; the map buttons have names, tooltips and a band of their own on a phone; tray tiles show their jobs; a map legend gives both seasons.
- The map shows tools at short-handed farms, sacks and empty crates at the stores, and smoke from fed houses; the inspector says each in words. With every cue at once the scene draws in 47 calls (limit 100).
- Smoke rises and ripples spread, both still under reduced motion. Profiles of 15 minutes at 20× and 1× on the test Mac: 60 frames a second and p99 frame time 16.8 ms, worker lag peaking at 53 ticks at 20×, peak page memory 138 MB — the same as 1.0.
- Dry hills are darker than the style sheet's #c4b579 (now #a8915e), 1.3:1 or more from dry grass. The style sheet itself is unchanged.
- The lamp at dusk is dropped by the designer's decision: a game day lasts one second at 1×, so a dusk tint would flash. A cold chimney shows a short household.
- Screenshots before and after: `docs/screenshots-1.2/`.
- After a review with the Three.js skills: smoke thins as it rises and casts no shadow, one draw call instead of two. A 15-minute run at 20× had no frame over 50 ms after the first; the 581 ms frame in the profile did not recur, and new kinds of building cause no shader stall (every piece shares four materials).
- Tests: 818 unit, 19 fixtures, 2,019 browser, 673 touch, offline in Chromium, Firefox and WebKit. CI green three times running: 51718363174, 51722164989, 51723960013.

## 1.1: a goal a newcomer can see, and reasons for loss

The designer's playtest after 1.0 found two problems: the objective was not clear, and the village shrank with no reason given. 1.1 answers both (`docs/Civilarium_1.1_Plan.md`):

- **Reasons in words.** Each death and departure, in the message line and the chronicle, says why: months short of food or water, low trust, illness, or more people than the food, water or beds could support.
- **The zero-residents screen.** In all three games, when no one is left, the island pauses. The screen shows the hall's food and water over the last year and that year's deaths and departures with their reasons. It offers a prior save or the same island again, and in a campaign the next settlement.
- **The goal line.** "Goals" in the top strip reads "open with Antiquity", then the longest streak ("Learning 40 of 360 days"), then "Free play" after a win. It opens the victories in Research. A streak that ends is announced with the condition that failed.
- **The guided opening.** Five prompts follow the GDD's opening timeline, one at a time. Each can be put aside, and "Hide guidance" in Settings turns them off. The designer approved the wording as it stood.
- **Warnings and the strip.** The first shortage's bell names its cause from the ledger and opens Food or Water and the Job board. A victory rings the bell once. Panels stand below the strip, however many rows it takes, and the strip fits one row at 1440 pixels.

The rules and their numbers are unchanged, and so is the rules hash. Recording full causes changed the saved event record, so the lab's pinned state hash was re-pinned, with proof that nothing else changed. 1.0 saves open and play in 1.1. Their earlier deaths and departures show no reason.

**Tests:** 807 unit tests, 19 fixtures, 1,995 browser tests in Chromium, Firefox and WebKit, 665 touch tests, and the offline check in three engines. CI passed three runs in a row (51646925153, 51649067503, 51650920784).

**Still the designer's:** running the newcomer test again. The guided opening's wording is approved (2026-12-26).

## What is released

Civilarium 1.0 is a browser game. It runs offline once loaded, and its rules are frozen at `phase-6.1`. The start screen offers three games:

- **Aurel island:** twenty settlers, one island, three eras.
- **With a rival upriver:** the island, sharing an aquifer with a village that learns.
- **A campaign:** settlements in a chain on one island. Each new one lands among the last one's ruins, and keeps every discovery if the last one had Archives.

There is content for one island and three eras, a scenario of 20 to 30 minutes. The 10 to 50 hours of a campaign come from replaying, settlement after settlement, not from new content.

The start screen also shows the known limits. The same page is in `docs/Civilarium_Known_Limits.md`.

To build it: `pnpm install`, then `pnpm build`. The game is in `packages/client/dist` and can be served from any static host. `pnpm exec vite preview` serves it locally.

## The exit checklist

| Item | Evidence |
|---|---|
| The full suite passes on desktop and touch | Desktop: 1,944 browser tests pass in Chromium 161, Firefox 162 and WebKit 27.2. Touch: 648 pass under touch emulation. CI passed three times running (8873d1f, c787175, bf47286). |
| Prior-version saves restore (A12) | Fixture A12 restores an island save made under the current rules and plays it on to the same state. It also opens a rival save made under earlier rules read-only and continues it under these rules. |
| Known limits are published | On the start screen and in `docs/`, written from one source. A test keeps the two equal. |
| The game loads and plays offline | `pnpm test:offline` passes in three engines. A new build replaces the cached one. |
| Profiles of 15-minute sessions at 1× and 20× are logged | On the island and in the rival game, on the test Mac's GPU: 60 frames a second and p99 frame time 16.8 ms. Worker lag was 0 ticks at p95, peaking at 54 at 20×. Peak page memory was 136 MB and the largest save 27.6 MB. |
| The content is frozen at a pinned rules hash | Every DRAFT was approved as it stood. A test pins the island, rival and campaign rules hashes. |
| The packaging note is written and the decision is recorded | `docs/Civilarium_Packaging_Note.md`. Decided: browser only for 1.0, with packaging and iOS decided later. |
| New screens and the earlier gaps pass the accessibility checklist | The automated audits pass in every new screen. They also pass at 200% zoom, with text spacing, at 320 pixels and in the narrow bottom sheet. |

Also passing at release: 778 unit tests, all 19 headless fixtures (A01–A12, RV1–RV2 and C1 among them), the type check, the lint and the build.

## Phase 9 in brief

| Task | Commits |
|---|---|
| 1. The new-game screen | b500d54 |
| 2. The campaign record | 70b12d4 |
| 3. Ruins and Archives | 93ef33f |
| 4. Sound | 84b7712 |
| 5. Settings: remapping, high contrast and reduced motion | d410460 |
| 6. The earlier accessibility gaps | 0633f5e |
| 7. The offline build | 5432a39 |
| 8. Prior-version saves (A12) | 43c5cd2, ceb8ede |
| 9. Profiling | 44c2409 |
| 10. Content freeze | 17362ca, 5f0fdba |
| 11. The full suite, desktop and touch | 34b4f8a, 567b26c, 8ec00c3, 8873d1f, 1d130b6 |
| 12. Known limits, the packaging note and the exit run | bc3bca4 and this report |

Phase 8's rival model was approved during Phase 9, after a 96-run sweep (2a885a2, ecefe7d). It gained an aquifer floor at 25% and spoilage of the rival's food beyond 12 months of need.

## Decisions made in Phase 9

- **The campaign** is a chain of settlements on one island. Every mouse action has a keyboard equivalent.
- **The rival's numbers** are approved as they stood, with the aquifer floor and food spoilage. A village loses at most one person a month.
- **Save cards and the read-only banner** name the rules with the start of their hash, for example `phase-6.1 · 18f12767`.
- **Fifteen DRAFTs** are approved as they stood. Edge capacity, M01's missing death effects and the stand-in look and sound are known limits.
- **The rules version** stays `phase-6.1` for 1.0, so every earlier save stays playable.
- **The GDD's stop at 300 people** is not built and is listed as a known limit. Aurel's beds and food keep it far below that.
- **Packaging:** browser only for 1.0. Tauri, Capacitor and iOS are decided later.

## Still the designer's

These are not needed to release, and they are not done:

- **The real touch device run:** a 15-minute profile at 1× and 20× on a midrange touch device, following `docs/Civilarium_Touch_Profile_Sheet.md`. The 30 frames a second touch target is unconfirmed until then.
- **From Phases 6 and 7:**
  - steps 1–4 and step 5 by hand;
  - the audit review and the VoiceOver passes;
  - the newcomer test on touch and desktop;
  - whether to add axe-core.
- **The Phase 6 accessibility checklist rows** can be brought up to date with Phase 9's results, with your approval.

## What comes after 1.0

Nothing is planned, because the TDD ends at Phase 9. These are open for whenever you want them:

- packaging (Tauri for Steam, Capacitor for touch), and the free browser opening the GDD's pricing implies;
- the Phase 9 "Out of scope" list: later eras, more than 300 people, the monthly cohort model, writing your own plan of play, the three views and sandbox branches, more rivals, generated islands, and real music and sound.

## What I would watch

- **Save size in long games:** about 27 MB after about 49 years at 20×. It loads quickly on the Mac, but no phone has tried it yet.
- **CI's speed:** the desktop browser job takes 9–13 minutes of its 25.
- **Firefox on CI** needs the silent sound device in `ci.yml`. If a later runner image changes, the sound test is the first that would show it.
