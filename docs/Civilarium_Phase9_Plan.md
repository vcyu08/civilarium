# Civilarium: Phase 9 build plan (Release)

**Approved, with every recommended decision:** the campaign is a chain of settlements on one island (decision 1), and every mouse action has a keyboard equivalent (decision 4). This plan covers TDD section 12, Phase 9 only. Phase 9 is the TDD's last phase, so once its exit checklist passes I write a release report instead of another plan.

**Phase 9 goal:** a release you can hand to someone. It runs offline, it is measured, its rules are frozen, its limits are published, and you have what you need to decide how to package it.

**Exit evidence (from the TDD):** "Pass full suite on touch and desktop. Restore prior-version saves and publish known limits."

**What the TDD lists for Phase 9:** "Campaign release: offline build, profiling, content freeze and packaging decision."

**Earlier plans also put these in Phase 9:** sound, packaging, the campaign, and Archives' effect (Phase 7 decision 7 and Phase 8 "Out of scope").

---

## Before writing code

The documents leave these open. Each one has a recommendation. Where they disagree, I say so.

1. **What "the campaign" is.**
   - **The documents:**
     - The TDD calls Phase 9 a "campaign release" without defining a campaign.
     - The GDD says Archives "preserve learned projects after collapse in campaign mode", that "later campaigns retain ruins, founding records and archived knowledge", and (in its market table) "campaigns of 10–50 hours".
     - The TDD gives "later campaigns" 301–5,000 people, but the GDD's prototype stops at 300.
   - **The problem:** there is content for one island and three eras, a 20–30 minute scenario. Nothing in either document supplies 10–50 hours of new content, and adding eras is not in Phase 9.
   - *Recommended (the smallest reading):* a campaign is a chain of settlements of one island.
     - When a settlement dies out, or after it wins, a new founding party lands on the same island in a new game that carries forward:
       - **founding records:** the earlier settlements' chronicles, read-only;
       - **ruins:** the earlier buildings, standing empty;
       - **archived knowledge:** if Archives was discovered, the earlier discoveries.
     - Every settlement is an ordinary game with its own saves, branches and forecasts. The campaign is a record that links them.
     - The 300-person cap stays. The 10–50 hours come from replaying, not from new content, and the release notes say so.
   - *Alternative:* leave the campaign out of this release, ship the island and the rival game, and give Archives no effect until a campaign exists.

2. **Ruins and Archives in numbers (DRAFT).**
   - **The documents:** none are given.
   - *Recommended:*
     - A ruin occupies its cell. Clearing it is an ordinary demolition that returns half its materials (DRAFT), using the existing demolition rules.
     - Archives keeps every discovery and resets research in progress.
     - A settlement that dies out without Archives keeps only its records and its ruins.

3. **Sound.**
   - **The documents:** the GDD asks for "captions for warning bells and separate music and ambience sliders". There are no sound assets, and the TDD is silent.
   - *Recommended:*
     - The browser synthesizes every sound with Web Audio, with no asset files and no new dependency: a warning bell, and an ambience of wind, water and work that follows the speed and the season.
     - Each bell has a caption in the existing announcement region, once per event.
     - There are separate music and ambience sliders, and a master mute. Everything starts muted until you first press Play, as browsers require.
     - Music is a stand-in: one quiet generated drone, marked DRAFT, until there is real music.
   - **Determinism:** sound reads the world and never writes to it, so it is outside the simulation and its lint.

4. **The accessibility items still owed before release.**
   - **The documents:** the GDD asks that every keyboard and mouse action can be remapped, and that the high-contrast mode reaches 7:1. The TDD says accessibility is "audited before that release".
   - *Recommended:* a Settings panel with:
     - key remapping for every keyboard action, saved locally;
     - a high-contrast theme checked at 7:1 by the existing audit;
     - reduced motion, which follows the system setting by default;
     - the sound sliders.
   - The earlier gaps are fixed and audited too: 200% zoom, text spacing, 320 px for the panels from before Phase 6, and the narrow bottom sheet.
   - **Mouse remapping:** I read it as "every mouse action has a keyboard equivalent". Truly remapping mouse buttons does not fit browsers well. Please confirm.

5. **The offline build.**
   - **The documents:** "No server, paid inference or network connection is required for the core loop." "Offline build" is not defined further.
   - *Recommended:*
     - A handwritten service worker caches the built files listed by a small Vite step, with no new dependency, so a second visit works with the network off.
     - It is tested in three engines by loading, going offline, reloading and playing.
     - Saves already live in IndexedDB, so nothing else changes.

6. **Profiling.**
   - **The documents:** "Profile 15-minute sessions at 1× and 20× on a recorded Mac and a midrange touch device. Log frame times, worker lag, save size and peak memory locally."
   - *Recommended:*
     - `pnpm perf:client` already does this on this Mac. I extend it to save size and worker lag, run it at 1× and 20× on the island and the rival game, and record the results in the release report.
     - The touch device run is yours, with the same tool through remote debugging, or by hand following a sheet I write.
     - The 60 fps target is still open. I report the measured frame times and what limits them, and fix only what the measurements show.

7. **The content freeze: decisions that are yours.**
   - **The documents:** "content freeze" only.
   - *Recommended:*
     - Freezing means the rules hash for 1.0 is pinned by a test. Any later change to the numbers must change the rules version, which makes old saves read-only, as Phase 6 decided.
     - **Before freezing, each DRAFT needs your answer: approve it as is, or give a number.**
       - The rival model (Phase 8 Task 4): the rival grows to 40 people and then stores food without limit, the aquifer never falls low enough to bind, and M12 adopted nothing in 20 years.
       - The aquifer (6,000 of 8,000, regrowth 0.05), extraction at 150%, and M12's scoring.
       - M06: permission is zoning, pollution is 0, and "funded" means the hall can pay.
       - Still open from earlier: water's price, R3, edge capacity and the M01 numbers.
     - I freeze only after your answers. Until then the freeze task waits, and everything else proceeds.

8. **Prior-version saves.**
   - **The documents:** "Restore prior-version saves".
   - *Recommended:*
     - Check in one real save from each earlier rules version, made by running the last commit of each of Phases 6, 7 and 8 headlessly, as A12.
     - A12 shows each save loads and can be looked at and compared. A save under the current rules can also be played on. A save under other rules says so, as Phase 6 decided.
     - The Phase 8 exit already shows an island save from before Phase 8 restoring under today's rules and continuing to the same state.

9. **The new-game screen.**
   - **The documents:** Phase 8 decision 1 asked for a new-game option "With a rival upriver". In Phase 8, `?rival` stands in for it.
   - *Recommended:* one screen offering the Aurel island, With a rival upriver, and A campaign (if decision 1 stands). It replaces the `?rival` and `?greybox` routes, and is reachable by keyboard at 320 px.

10. **Known limits.**
    - *Recommended:* one page, both in the game and in `docs/`, listing:
      - what the simulation does not model;
      - the DRAFT numbers that were approved as they stood;
      - the 300-person cap;
      - forecast times;
      - the rival as a small model;
      - browsers tested.

11. **The packaging decision.**
    - **The documents:**
      - The TDD: "Plan Capacitor and Tauri packaging only after browser performance and save portability pass."
      - The GDD: "Proposed $12–15 on Steam, with the Aurel opening free in the browser. Decide on iOS after phase 6, not phase 9."
    - *Recommended:*
      - I write the decision note: measured performance, save portability (export and import already exist), what Tauri for Steam and Capacitor for touch would each need, and the risks.
      - The decision is yours. Building either needs new dependencies and toolchains, so I don't add them without your approval.
      - The iOS question from Phase 6 is still yours too.

### Still open from earlier phases

- **Yours from Phase 6 and 7:**
  - steps 1–4 and step 5 by hand
  - the audit review and the VoiceOver passes
  - the newcomer test on touch and desktop
  - axe-core
- **From Phase 8:**
  - Task 4's DRAFT rival numbers (decision 7 above)
  - M06's reading (rival games only)
- **CI:** audit, futures and forecast browser tests sometimes fail on CI from short waits. Phase 9 Task 11 fixes them.
- **Earlier flags:**
  - a default forecast takes 7–8 minutes
  - 2 of 100 dock-first paths die out
  - "farm first" builds a farm where one stands
  - trust has no recorded history

None block starting Phase 9. Decision 7 blocks only the freeze.

---

## Tasks

### 1. The new-game screen ✅
**Done when:**
- A new game can be the island, the rival game or a campaign, chosen by keyboard and touch.
- The old routes are gone.
- Every fixture and save hash is unchanged.

### 2. The campaign record ✅
**Done when:**
- A settlement that dies out or wins can be followed by a new one on the same island.
- The campaign lists its settlements and opens each one's chronicle, read-only.
- Each settlement's saves are ordinary saves.

### 3. Ruins and Archives ✅
**Done when:**
- A new settlement starts among the previous one's ruins.
- Clearing a ruin pays back its DRAFT share through the ledger.
- With Archives, every discovery carries over. Without it, none do.
- A fixture replays a two-settlement campaign to the same hashes.

### 4. Sound ✅
**Done when:**
- The bell and the ambience play, with captions.
- The sliders and mute work and are saved.
- Sound never changes a state hash: a test plays with sound on and off and compares.

### 5. Settings: remapping, high contrast and reduced motion ✅
**Done when:**
- Every keyboard action can be remapped, and conflicts are refused with a reason.
- High contrast reaches 7:1 in the audit.
- Reduced motion follows the system.

### 6. The earlier accessibility gaps ✅
**Done when:** 200% zoom, text spacing, every panel at 320 px and the narrow bottom sheet pass the audit.

### 7. The offline build ✅
**Done when:** after one visit, the game loads and plays with the network off in three engines, and a new build replaces the cached one.

### 8. Prior-version saves (A12) ✅
**Done when:** A12 restores a real save from each earlier rules version as decision 8 describes.

### 9. Profiling ✅
**Done when:**
- 15-minute sessions at 1× and 20×, on the island and the rival game, are logged locally on this Mac with frame times, worker lag, save size and peak memory.
- The touch device sheet is ready for you.

### 10. Content freeze ✅
*Approved: all fifteen remaining DRAFTs as they stand, with edge capacity, M01's missing death effects and the stand-in look and sound listed as known limits; the 1.0 rules hash is pinned.*
**Done when:**
- Every DRAFT has your answer.
- The 1.0 rules hash is pinned by a test.
- Old saves under other rules say so.

### 11. The full suite, desktop and touch ✅
**Done when:**
- The full suite passes on desktop in three engines and under touch emulation.
- The CI waits are fixed so the suite passes on CI three times running.
- The real touch device run is yours.

### 12. Known limits, the packaging note and the exit run ✅
*Decided: 1.0 is released in the browser only, and packaging is decided later (option 1 of the packaging note); the iOS question waits with it. The GDD's stop at 300 people stays unbuilt, listed as a known limit.*
**Done when:**
- The known limits page is published, in the game and in `docs/`.
- The packaging note is written.
- Every item in the exit checklist passes. Then I write the release report.

---

## Out of scope for Phase 9

These belong to later work:
- **Industrial and beyond:** new eras, auto-build within a voted budget, pollution, M06 diffusion, and more than 300 people.
- **Actual packaging:** Tauri, Capacitor, a Steam build, or an iOS build, until you decide (decision 11).

These stay out until you decide them:
- The monthly cohort model and calibration (deferred in Phase 7, option B).
- Writing your own plan of play.
- The three views and sandbox branches with edited parameters.
- More than one rival, or rivals that trade or fight.
- Procedural islands and scenario modifiers (the GDD's "vary every run").
- Real music and recorded sound.

If a task seems to need any of these, I hard-code the smallest stand-in and add a note for the phase that owns it.

---

## Exit checklist

- [x] The full suite passes on desktop and touch
- [x] Prior-version saves restore (A12)
- [x] Known limits are published
- [x] The game loads and plays offline
- [x] Profiles of 15-minute sessions at 1× and 20× are logged
- [x] The content is frozen at a pinned rules hash
- [x] The packaging note is written and the decision is recorded
- [x] New screens and the earlier gaps pass the accessibility checklist
