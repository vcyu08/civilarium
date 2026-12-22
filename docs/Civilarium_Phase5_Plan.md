# Civilarium — Phase 5 Build Plan: Ecology

**Approved, with every recommended decision.** Plan for TDD section 12, Phase 5 only. Write the Phase 6 plan when every item in the exit checklist below passes.

**Phase 5 goal:** the island's fish and forest are living stocks that docks and camps draw down and that grow back (M10). A second dock can fail, and the island shows why before you build it. The forest floor, extraction permits, Forestry and Stewardship, which Phase 4 kept inert, now act. All 15 events fire. The island reports when it recovers from a crisis. The game holds its frame rate, and the balance sweeps name any dominant strategy.

**Exit evidence (from the TDD):** A06 and A09 pass. Revise dominant strategies from the balance sweeps.

---

## Before writing code

The documents do not settle these. Each recommendation below is approved.

1. **Where the stocks live.** M10 gives one number per stock ("fish at 800 of 1,000, forest at 400 of 500"). A09 says "reversing cell order changes nothing", and the tick order updates renewables "from the opening ecology buffer". The GDD's lumber camp takes wood "from adjacent forest".
   *Recommended:* one island-wide stock each for fish and forest, held as ledger accounts (`stock:fish`, `stock:forest`). Every day's harvest is computed against the stock as it stood at the opening of settlement, so the order of cells or buildings cannot change the result. Regrowth posts from `external:regrowth`, and a harvest moves goods from the stock to the building's store, so every change keeps a source and a sink. "Adjacent forest" stays a placement rule: a camp needs a forest cell next to it, as now.
2. **When requests exceed the stock.** Two docks may ask for more fish than is left above the floor.
   *Recommended:* the TDD's conflict rule. The available stock is shared in proportion to each building's request, the leftover milliunits go by largest remainder and then by ID, and the unmet part is recorded as a shortfall at that building.
3. **Rounding regrowth.** aR(1 − R/B) is not a whole number of milliunits.
   *Recommended:* integer arithmetic on milliunits, floored, as M02 does. A09 still comes out exact: 500 + 20 − 30 = 490.
4. **The protected floor and the recovery threshold.** M10 limits harvest "to available stock above the protected floor". The forest floor policy is 0, 20 or 40%. Fish has no floor policy. M10 also names a "recovery threshold" for fish without giving a number.
   *Recommended:* the forest floor is that share of the forest's habitat capacity B, so 20% protects 100 of 500. Fish has a floor of 0. The recovery threshold is not a new rule. It is the stock below which regrowth can no longer meet a dock's request (the lower root of aR(1 − R/B) = request), and the dock preview shows it. Extinction stays permanent unless an event reseeds the stock. Forest renewal does that for trees; nothing does it for fish this phase.
5. **What "recovery" means.** The TDD gives Phase 5 "recovery" but no definition. A10 (save recovery) is a Phase 6 exit item. The GDD's section 05 is titled "Crises, victory and recovery", and its greybox test asks for a "recovery date".
   *Recommended:* crisis recovery. The island records when a staple's rolling coverage, or a stock, returns to where it stood before the crisis began. The chronicle shows that date, linked to its record. A10 stays in Phase 6.
6. **Extraction permits.** Phase 4 kept a DRAFT default of two camps, with one or two allowed.
   *Recommended:* keep two as the default. Camps beyond the permit count stay idle, the highest IDs first, and the tile panel says why.
7. **Happiness.** M10 defines happiness as "the mean share of food, water, bed and work-or-study needs met over 30 days". No rule reads it.
   *Recommended:* compute it as a read-only indicator in the wealth panel, beside trust. No rule uses it until a document says how.
8. **The eight remaining events.** The GDD gives their effects, but not every number.
   *Recommended:*
   - The drought draws once a year on day 331 with chance 0.15, never in Aurel's benchmark year. Its cut is drawn in whole percents from 20 to 50.
   - The flood closes one river edge for 10 days, through the bridge machinery A06 tests.
   - Rich soil and bare hillside act on the lowest-ID eligible farm.
   - Low fish halves every dock's cap for 30 days, and now reads the fish stock: it is eligible below half of B.
   - Unmet water doubles illness risk for 30 days.
   - The busy workshop saves one wood at its next cycle.
   - The monthly rule stays as Phase 4 built it: one eligible event a month at most (DRAFT).
9. **Edge capacity (Phase 4 decision 14).** "60 units an edge a day" is still in no phase's tasks.
   *Recommended:* the balance sweep logs the busiest edge in every run. Capacity is built only if some seed passes 60 units on an edge.
10. **Revising dominant strategies.** The TDD asks to "investigate any strategy winning over 80% of paired comparisons" and to revise those strategies, but the standing rule is report, not tune.
    *Recommended:* the sweep names any strategy over 80%, and I propose each revision as a number change with its arithmetic. Nothing in content changes until you approve it.

### Questions still open from earlier phases

Water's price (Phase 4 decision 12). The M01 numbers and newborn weights (Phase 2). 60 fps on the test Mac (Phase 3). The greybox test with four newcomers (Phase 2). These do not block Phase 5.

---

## Tasks

### 1. Renewable stocks (M10) ✅
Fish and forest stocks as ledger accounts, regrowth after settlement from the opening buffer, and A09 as a fixture.
**Done when:** A09 passes: fish starts at 500, two staffed docks take 30, and the stock is 490 after one day, with the same result when the buildings are processed in reverse order. B = 0 gives 0, and the peak increments are 20 fish and 5 wood.

### 2. Docks and camps draw on the stocks ✅
Harvest limited to the stock above the floor, shared by request when short, with the shortfall recorded per building.
**Done when:** a dock on a stock of 10 delivers 10, the shortfall is recorded, and no stock goes below its floor or below 0.

### 3. The forest controls act ✅
The forest floor, extraction permits and Forestry's +20% regrowth. Nets' +20% dock yield (Phase 3) stays, and a Nets dock's 18 now counts against the fish stock.
**Done when:**
- At a 40% floor, camps stop at 200 of 500.
- With one permit, the higher-ID camp is idle and says why.
- Forestry raises a from 0.04 to 0.048.
- The budget panel no longer calls the controls inert.

### 4. Why a second dock can fail ✅
The preview shows the fish stock's projected path before you place a dock or change its places, with the recovery threshold.
**Done when:** from 800, a second staffed dock's preview shows the stock falling at least 10 a day, and the path matches the simulation day for day.

### 5. The ecology panel ✅
Fish and forest stocks over time, happiness beside trust, and the island's visible cues: fewer fish shadows and gulls as fish fall, and trees by forest stock.
**Done when:** the panel's numbers match the ledger, the tree count follows the stock, and every control is reachable by keyboard.

### 6. The eight remaining events ✅
Drought, flood, rich soil, low fish, bare hillside, forest renewal, unmet water and the busy workshop now fire.
**Done when:** each fires under its trigger in a scripted island and its effect is measured. Benchmark suppression and the 12-month cooldown still hold.

### 7. Stewardship ✅
Stewardship needs 80% of the opening forest (320 of 400), 25 residents and 98% food coverage.
**Done when:** a scripted island holds Stewardship for 360 days and wins. Felling below 320 on day 359 resets the streak, naming the forest condition.

### 8. Recovery ✅
The chronicle records when a staple's coverage or a stock returns to where it stood before a crisis began.
**Done when:** in a scripted drought, the chronicle names the day food coverage recovers, and the entry links to its record.

### 9. Floods and A06 ✅
The flood closes a river edge through the same path as A06's bridge closure.
**Done when:** A06 passes as before. A flood closes a river edge for 10 days with no phantom deliveries, and routes return at the next graph revision.

### 10. Performance pass ✅
A headless tick-time budget test and a local profile log of frame times, worker lag, save size and peak memory, per TDD section 10. Particles, shadows and visible walkers are reduced first.
**Done when:** 15-minute profiles at 1× and 20× are logged on the development Mac within the TDD's targets. You confirm the test Mac and a touch device.

### 11. Balance sweeps ✅
The TDD's three scripts (farm first, dock first, school first) over 100 seeds each. Growth (.02/.04/.06), drought loss (.2/.4/.6) and price response (.04/.12/.24) are swept one at a time. Each run logs survival, time to Antiquity, staple coverage, choice frequency, idle labor and the busiest edge.
**Done when:** the sweep is reported, any strategy winning over 80% of paired comparisons is named, and each proposed revision is shown with its arithmetic for your approval.

### 12. Phase 5 exit run ✅
**Done when:** every item in the exit checklist passes.

---

## Out of scope for Phase 5

Branches and bookmarks, A07 and A10, the save-migration UI and the accessibility audit (Phase 6). Archives' effect (Phase 6). The Laboratory and M11 (Phase 7). Rivals, M06 land development, M07 and M12 (Phase 8). Sound and packaging (Phase 9). Water's price, until you give one. If a task seems to need one of these, hard-code it and add a note for the phase that owns it.

---

## Exit checklist

- [x] A09 passes: 500 becomes 490 after one day, and reversing the order changes nothing
- [x] A06 passes, and a flood closes and reopens a river edge the same way
- [x] Every change to a stock has a source and a sink in the ledger
- [x] All 15 events fire under their triggers in scripted islands
- [x] Stewardship is held and resets exactly on the forest condition
- [ ] Profiles logged at 1× and 20×; 60 fps on the test Mac confirmed by you
- [x] The balance sweep reported, dominant strategies named, and any revision approved (R2, the well's benefits; near-equal results count as ties)
- [x] Phase 6 plan written
