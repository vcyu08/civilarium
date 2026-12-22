# Civilarium: Phase 8 build plan (Rivals)

**Approved, with every recommended decision. M06 (decision 9) was left unanswered, so it takes the smaller reading: rival games only.** This plan covers TDD section 12, Phase 8 only. I write the Phase 9 plan once every item in the exit checklist below passes.

**Phase 8 goal:** a second community shares the island's water with you.
- Once a year you and the rival each choose to conserve or extract. Each side remembers how the other behaved.
- The rival improves its own strategy over time, using public information only.
- Separately, empty land you zone can propose its own development, which you confirm and pay for.

**Exit evidence (from the TDD):** "Reproduce payoff table and prove no rival reads private future state."

**What the TDD lists for Phase 8:** "M07, M12 and M06 development, shared water, reputation and held-out evaluation."

---

## Before writing code

The documents leave these open. Each one has a recommendation. Where they disagree, I say so.

1. **Where the rival lives, and in which games.**
   - **The documents:**
     - The GDD says only that "rival societies follow once a replay can reproduce every recorded shortage".
     - The TDD says "two communities" share "one shared stock" of water.
     - Neither says where the rival is or how you meet it.
   - *Recommended:*
     - The rival is a village upriver, off the 91-cell map. It is shown in its own panel and as a marker on the island's edge where the river enters.
     - It appears only in a new-game option, "With a rival upriver".
     - The island scenario, all eleven fixtures, the balance sweeps and every save made so far stay exactly as they are (the TDD: "rival features can be released independently").

2. **The shared water.**
   - **The documents:** "Debit physical water separately from one shared stock, capping withdrawals proportionally." No stock, size or regrowth rule is given.
   - *Recommended (DRAFT numbers):*
     - In a rival game, wells draw from a shared aquifer: a third M10 stock beside fish and forest. It opens at 6,000 of 8,000 units and regrows by a = 0.05.
     - Each day the two communities' requests are added together. When they exceed what is available, each gets the same proportion of its request.
     - Every withdrawal is a ledger entry from the aquifer to the community, with its cause.

3. **What conserving and extracting do.**
   - **The documents:** the TDD treats the payoffs (4,4), (1,6), (6,1) and (2,2) as "strategy scores", with the physical water debited separately. What each choice does to the water is not given.
   - *Recommended (DRAFT):*
     - **Conserve:** a community draws only its need.
     - **Extract:** it draws 150% of its need. The surplus feeds the irrigation bonus that Irrigation already defines, for that year.
   - The payoff table is reported as each side's score. It never changes the stocks.

4. **The annual water review.**
   - *Recommended:*
     - The review happens at each year's close. The game pauses, and a panel shows both histories, the aquifer and each side's trust.
     - Your choice is a command, so a replay repeats it. If you don't choose, last year's choice stands; the first year's default is conserve.
     - The rival chooses at the same tick boundary, from public information only (decision 7).

5. **What the rival is, as a simulation.**
   - **The problem:**
     - M12 tests 16 variants on 8 seeds over 10 years every five years, "in the aggregate runner". That runner is the cohort model you just deferred.
     - Run exactly, one review would take about 5 minutes (128 ten-year runs at the measured 2.2 s each). Every forecast path in a rival game would then need its own reviews.
   - *Recommended:* the rival is a small model of its own, not a full village.
     - It is a state vector advanced monthly: people, food, water, wealth, happiness, environment, knowledge and trust, the TDD's M10 list.
     - Its rules are driven by its eight genes. It uses integer arithmetic and is keyed by the rival's seed.
     - It is cheap enough for M12 and for forecasts. Its rules and numbers are DRAFT and need your approval in Task 4.
     - Your own village stays exact. The deferred cohort model stays deferred.
   - *Alternative:* the rival is a second exact village with a fixed strategy and no M12. That is more faithful but drops M12, the core of Phase 8.

6. **M12 in detail.**
   - **The documents give:**
     - 8 genes; 16 variants; 2 elites; tournaments of 3; uniform crossover; 10% mutation by ±0.05.
     - Weights .40/.25/.20/.15 for survival, welfare, ecology and output.
     - 8 held-out seeds; adopt only on a mean gain above .02 without worse survival; ties keep the incumbent.
   - **Not given:** what "normalized" means, and where the seeds come from.
   - *Recommended:*
     - **Survival:** the share of the 10 years with people alive.
     - **Welfare:** mean happiness.
     - **Ecology:** mean aquifer level over its capacity.
     - **Output:** goods produced over the best variant's.
     - Every score is in thousandths.
     - Training and held-out seeds come from the rival's seed and the review number, kept apart by label.
     - The gene for spending is projected onto the rival's budget, as the TDD says.

7. **Public information, and the proof.**
   - *Recommended:* the rival may read only:
     - the review histories
     - the aquifer's level
     - your population
     - your published food and water coverage
   - It never reads seeds, draw keys, your queued or future commands, wallets, or any forecast.
   - **The proof:** the rival's decisions are computed from one `PublicView` type, built at the tick boundary. A fixture changes everything private (the future draw keys, the command log after the boundary, wallets) and shows the rival's choices and genes don't change.

8. **Reputation.**
   - **The documents:** the word appears only in the Phase 8 line.
   - *Recommended:* reputation is M07's perceived trust, held each way. It starts at 0.5 and moves to 0.8 × prior + 0.2 × whether the other side conserved last review.
   - It is shown in the treaty details beside both histories. It is separate from your village's own trust (TDD section 08), and neither changes the other.

9. **M06 land development: the documents disagree.**
   - **The documents:**
     - The TDD puts "M06 development" in Phase 8, and says "During the prototype the player confirms it. Later, auto-build can approve within a voted budget."
     - The GDD says "Zoned auto-development and pollution arrive with Industrial".
   - *Recommended:* build the prototype form now; auto-build and pollution wait for Industrial.
     - You zone empty cells with a new command.
     - Each month a frozen copy of the land gives each zoned, vacant cell p = clamp(0.08n + 0.30h − 0.15, 0, 0.6). Here n is the number of developed neighbours and h is the share of residents without a bed, capped at 1.
     - Eligible cells need path access, water and zoning. Pollution counts as 0 until it exists.
     - A successful draw becomes a funded house proposal for you to confirm. Once confirmed, it goes into the ordinary construction queue and is paid as any house is.
     - The diffusion half of M06 waits for pollution, marked `// PHASE-INDUSTRIAL:`.
   - **The question:** this works in both scenarios. Should it, or only in the rival game?

10. **Forecasts in a rival game.**
    - *Recommended:* the rival's draws use the trial key, as everything else does, so a paired comparison meets the same rival behaviour.
    - The plans of play keep your own decisions. "Hold course" repeats your last review choice.

11. **Fixtures.** The TDD names none for Phase 8. *Recommended:* two new fixtures:
    - **RV1, payoff:**
      - Reproduce the table.
      - Show that in one round extraction wins against either action.
      - Show the discounted 20-round returns at δ = 0.9: repeated cooperation gives 4 × (1 − 0.9²⁰)/(1 − 0.9) ≈ 35.14 against 17.57 for repeated extraction, with tit-for-tat against a fixed extractor shown too. This is computed in thousandths without `Math.pow`.
    - **RV2, private state:** decision 7's proof, run over a 20-year rival game.

### Still open from earlier phases

- **Yours from Phase 6:**
  - steps 1–4 by hand, and Phase 7's step 5 by hand
  - the audit review and the VoiceOver passes
  - the newcomer test on touch and desktop
  - axe-core
- **Accessibility:** 200% zoom, text spacing, 320 px for earlier panels, and the narrow bottom sheet.
- **Earlier:** water's price, R3, edge capacity, the M01 numbers, and 60 fps.
- **From Phase 7:** a default forecast takes 7–8 minutes; folding the ledger for forecast paths is still its own decision. Two of 100 dock-first paths die out. "Farm first" builds a farm where one stands. Trust has no recorded history.

None of these block Phase 8.

---

## Tasks

### 1. The rival game and the shared aquifer ✅
**Done when:**
- A new game can start "With a rival upriver".
- Wells draw from the aquifer, with proportional caps when requests exceed what is available, each draw in the ledger.
- Every existing fixture and save hash is unchanged.

### 2. M07 payoffs, trust and returns (RV1) ✅
**Done when:** RV1 passes. The payoff table, the single-round result and the discounted 20-round returns are reproduced in integer arithmetic.

### 3. The annual water review ✅
**Done when:**
- At each year's close the game pauses on the review.
- Your choice is a replayed command, and a skipped review keeps last year's choice.
- Conserving and extracting move the water as decision 3 says.

### 4. The rival model ✅
**Done when:**
- The rival advances monthly from its genes and the public view.
- Its numbers are reviewed by you (DRAFT until then).
- *Approved after the Phase 9 rival sweep: the numbers as they stand, plus a 25% aquifer floor and spoilage of the rival's food beyond 12 months of need.*
- It lives at least 20 years under a fixed, neutral strategy on Aurel.

### 5. M12 strategy search ✅
**Done when:**
- Every five years 16 variants are scored on 8 training seeds over 10 years.
- The winner is tested on 8 held-out seeds and adopted only by the TDD's rule.
- The whole search replays to the same genes.

### 6. Public information only (RV2) ✅
**Done when:** RV2 passes. Changing every private input leaves the rival's choices and genes unchanged.

### 7. Reputation and treaty details ✅
**Done when:** the rival panel shows both review histories, both trusts, the aquifer and the scores, by keyboard, each with a text equivalent.

### 8. M06 development, the prototype form ✅
**Done when:**
- Zoned cells raise proposals by the TDD's formula from a frozen land array.
- Nothing is built until you confirm it and its cost is paid.
- Competing proposals resolve by score, then ID.
- Reversing the cell order changes nothing.

### 9. Forecasts and comparisons in a rival game ✅
**Done when:** a paired forecast in a rival game gives zero deltas for identical plans (A08 in the new scenario), and the rival's draws come from the trial key.

### 10. Speed ✅
**Done when:**
- A rival game stays within the Phase 5 tick budget at 20×.
- A review year's M12 search finishes in under a second.

### 11. Accessibility of the new screens ✅
**Done when:** the review panel, the rival panel and zoning pass the Phase 6 audit, wide and at 320 px.

### 12. Phase 8 exit run ✅
**Done when:** every item in the exit checklist passes.

---

## Out of scope for Phase 8

These belong to other phases:
- **Phase 9:** sound, packaging, the campaign and Archives' effect.
- **Industrial and beyond:** auto-build within a voted budget, pollution and M06 diffusion.

These stay out until you decide them:
- The monthly cohort model and calibration (deferred in Phase 7, option B).
- Writing your own plan of play.
- The three views and sandbox branches with edited parameters.
- Water's price.
- More than one rival, or rivals that trade or fight.

If a task seems to need any of these, I hard-code the smallest stand-in and add a note for the phase that owns it.

---

## Exit checklist

- [x] RV1 reproduces the payoff table, the single-round result and the 20-round returns
- [x] RV2: no rival reads private future state
- [x] M12 adopts only by the held-out rule, and its search replays to the same genes
- [x] The island scenario, its fixtures and old saves are unchanged
- [x] A08 passes in a rival game
- [x] M06 proposals are confirmed and paid before anything is built
- [x] New screens pass the accessibility checklist
- [x] Phase 9 plan written
