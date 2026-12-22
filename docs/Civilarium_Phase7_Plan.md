# Civilarium: Phase 7 build plan (Laboratory)

**Approved, with every recommended decision, including deferring Archives' effect to Phase 9. Later decision (option B): Tasks 5 and 6, the monthly cohort model and its calibration, are deferred; the 1,000 and 10,000-path presets stay disabled, the calibration item leaves this checklist, and the Phase 8 plan is written.** Plan for TDD section 12, Phase 7 only. Write the Phase 8 plan when every item in the exit checklist below passes.

**Phase 7 goal:** from any save, you can ask "what usually happens from here?" and get an honest answer:
- The game runs many futures with varied weather and events, under a named plan of play, and reports the spread with its sample size and uncertainty.
- Two plans are compared path by path, on the same weather.
- The GDD's "Compare two futures" gains its step 5.
- The Laboratory shows the recorded history, compares two periods and exports what you pick.
- Maps tint to match the open panel.
- Fast approximate batches are enabled only once they agree with exact runs.

**Exit evidence (from the TDD):** A08 passes, and the calibration thresholds pass before large batches are enabled.

**What the TDD lists for Phase 7:** M11, the reference runner, aggregate calibration, overlays and export.

---

## Before writing code

The documents do not settle these. Each recommendation below is approved.

1. **What a trial varies, and what it never reads.**
   - **The documents:**
     - The TDD: "A paired comparison uses the same trial index and exogenous random keys for every policy … Never inspect the live future random stream."
     - Today every draw comes from the world's seed. That covers the monthly event, the yearly drought (0.15, a cut of 20–50%), citizens' choices and illness.
   - *Recommended:* a trial's draws come from a trial key, made from the forecast seed and the trial index, used in place of the world's seed from the save onward.
     - Two plans with the same trial index get the same key, so they see the same weather and the same events (common random numbers).
     - The forecast seed comes from the save's hash and the forecast's number in that save, never from the live game.
   - A test proves the point: running a forecast leaves the live game's hash, and its next draws, exactly as they were.

2. **The plans of play ("named policy scripts").** The TDD: "Future decisions follow a named policy script."
   - *Recommended:* five scripts, each hashed into the forecast.
     - **Hold course:** no new commands; the current policies stay.
     - **Farm first, dock first and school first:** the balance sweep's scripts, which already exist.
     - **As this branch did:** replays the branch's own commands after the save, then holds course.
   - You pick one plan for a forecast, or two for a paired comparison. Writing your own script is out of scope.

3. **Exact runs, approximate runs and their limits.**
   - **The documents:**
     - The TDD runs "exact ticks for reference jobs or monthly cohort updates for large batches". It offers 100, 1,000 or 10,000 paths over 10 to 500 years.
     - Approximate runs must pass calibration first: on ten held-out worlds, median population error ≤ 5% and an extinction gap ≤ 5 points.
   - **Measured today:** one exact run of a passive village over ten years (3,600 days) takes 0.8 s headless on this Mac. 100 paths would take about 80 s on one worker. The cost per day grows with the ledger: the last five years took twice the first five.
   - *Recommended:*
     - Exact runs serve 100 paths at 10 and 25 years. That is the default, and the reference for calibration.
     - Larger batches and longer horizons use the monthly cohort model. Each preset stays disabled until it passes calibration.
     - Anything longer than ten years is labeled "exploratory" until it has been checked separately, as the TDD asks.
     - If exact runs prove too slow on a busy island, folding old ledger days for forecast paths only comes back to you as its own decision.

4. **Where forecasts run.**
   - **The documents:** the TDD's module table has a **lab** module ("batch forecasts, branch differences and calibration") that depends on the headless engine and the snapshot reader.
   - *Recommended:*
     - A new `packages/lab`, with no new dependencies.
     - It runs in its own worker, so play continues at full speed.
     - Trials run in chunks of ten. After each chunk the worker reports Progress and can be canceled, and incomplete pairs are discarded.
     - Results merge by trial index, so the answer never depends on timing.
     - One lab worker to start. More only if measured need justifies it.

5. **What a forecast reports.** The TDD's steps 4 to 6, plus the GDD's step 5 ("sample size, horizon, uncertainty and the share of paths that missed meals").
   - *Recommended:*
     - The percentiles (p10, p50, p90) of population, food coverage, timber and knowledge at the horizon.
     - The share of paths with missed meals and the extinction share, each with a Wilson interval and its denominator.
     - Paired differences, when two plans are compared.
     - Seed, method (exact or cohort), rules version, progress, canceled trials and elapsed time.
     - Per-capita results exclude extinct paths, and are labeled "survivors only".

6. **Saving and exporting forecasts.**
   - *Recommended:*
     - Forecast results are never written into a save, so saves stay immutable.
     - Re-running with the same forecast seed gives the same answer.
     - "Export" writes the result, its settings and its seed to a local JSON file, the same way saves are exported.

7. **The Laboratory panel.** GDD section 06: "Recorded population, economy, wealth, ecology, networks, stability and mobility … Compare periods and export selected series locally."
   - *Recommended:*
     - One panel with those seven groups. Each group lists series already recorded in the world: no new history is stored.
     - You pick two periods to see them side by side.
     - You can export the series you pick as CSV, with stored units in the header.
     - Forecasts open from the same panel.

8. **Overlays.** GDD section 06: "Opening a panel switches the map to its overlay … the food ledger tints farms by output, the job board outlines vacancies and the water panel shows coverage." None exist yet.
   - *Recommended:*
     - Exactly those three, plus one for the Laboratory: it tints cells by the stock its open series shows, such as the forest or fish.
     - Each overlay has the panel's text as its equivalent, so the audit still holds.

9. **Archives.**
   - **The documents:** the GDD gives its effect as "Preserve learned projects after collapse in campaign mode". Phase 6 moved it here.
   - **The problem:** there is no campaign mode, so there is no collapse for it to survive.
   - *Recommended:* leave its effect out again, as a research-only stand-in marked `PHASE-9:`, until a campaign exists. I need your decision, because the Phase 6 plan approved moving it here.

10. **The forecast half of A07.**
    - *Recommended:* the A07 fixture also starts a forecast from the day-330 save and cancels it after the first chunk. The parent's hash and storage stay unchanged.

### Questions still open from earlier phases

- **Phase 6, needing you:**
  - your review of the accessibility audit, and the VoiceOver passes
  - the newcomer test on touch and desktop, including a touch run of the playtest build
  - "Compare two futures", steps 1–4, by hand
  - approval or refusal of axe-core
- **Accessibility items still open:** 200% zoom, text spacing, 320 px for earlier panels, and the narrow bottom sheet.
- **Earlier phases:** water's price, R3, edge capacity, the M01 numbers, and 60 fps on the test Mac and a touch device.
- **The three views (Casual, Strategist, Scientist) and sandbox branches with edited parameters:** recommended to decide together with this plan. Scientist's "equations, units, distributions and model version" overlap the forecast report. I suggest leaving them out of Phase 7.

None of these block Phase 7.

---

## Tasks

### 1. Trial keys and the lab package ✅
**Done when:** the same forecast seed and trial index give identical paths on every engine. Different indices differ. A forecast leaves the live game's hash and next draws unchanged.

### 2. Plans of play ✅
**Done when:** the five scripts are named and hashed, and each issues its commands only at tick boundaries. "As this branch did" reproduces the branch's own hash at its last save.

### 3. The reference runner (exact) ✅
**Done when:**
- 100 paths over ten years run in the lab worker while play continues.
- Progress arrives after each chunk.
- Canceling discards incomplete pairs and leaves the parent unchanged; this is A07's forecast half.

### 4. Aggregation and paired comparison (A08) ✅
**Done when:**
- A08 passes: identical plans give all-zero paired deltas, and the sample [0, 10, 20] gives the percentiles 2, 10 and 18.
- Wilson intervals match worked examples.
- Survivor-only results are labeled.

### 5. The monthly cohort model (deferred, option B)
**Done when:**
- It groups by age band, job, district and skill, with the exact run's stock limits and transition rates.
- Money, goods and headcount reconcile exactly at every conversion.
- Steps split at event boundaries, and extinction carries zero forward.

### 6. Aggregate calibration (deferred, option B)
**Done when:**
- The report compares 100 paired reference paths on each of ten held-out worlds at ten years, against the thresholds.
- Failed presets are disabled in the interface.
- Horizons beyond ten years are labeled "exploratory".

### 7. Forecasts in the interface, and "Compare two futures" step 5 ✅
**Done when:**
- From a save you choose plans, paths and horizon.
- You see the report from decision 5, with progress and cancel, by keyboard alone.
- Step 5 runs end to end from Before the drought.

### 8. The Laboratory panel ✅
**Done when:**
- The seven groups show the recorded series.
- Two periods compare side by side.
- Selected series export as CSV whose numbers match a headless computation.

### 9. Overlays follow panels ✅
**Done when:** each of the four overlays appears with its panel and leaves with it. Each has a text equivalent, and none is reachable only by a hotkey.

### 10. Forecast export ✅
**Done when:** an exported forecast re-run from its seed gives identical results.

### 11. Accessibility of the new screens ✅
**Done when:** the Phase 6 audit's checklist passes for every new panel, with the same browser audit tests.

### 12. Phase 7 exit run
**Done when:** every item in the exit checklist passes.

---

## Out of scope for Phase 7

These belong to other phases:
- **Phase 8:** rivals, M06 land development, M07 and M12.
- **Phase 9:** sound, packaging, the campaign and Archives' effect (decision 9).

These stay out until you decide them:
- Writing your own plan of play.
- The three views and sandbox branches with edited parameters.
- Water's price.

If a task seems to need any of these, I hard-code the smallest stand-in and add a note for the phase that owns it.

---

## Exit checklist

- [x] A08 passes
- [x] A07's forecast half passes: a canceled forecast leaves its parent unchanged
- [x] A forecast never reads the live future: the live hash and next draws are unchanged
- [ ] Calibration passes on ten held-out worlds before any large batch is enabled; failed presets are disabled. *Deferred (option B): no large batch is enabled.*
- [ ] "Compare two futures" step 5 runs end to end, in a script and by hand
- [x] The Laboratory exports series that match a headless computation
- [x] New screens pass the accessibility checklist
- [x] Phase 8 plan written
