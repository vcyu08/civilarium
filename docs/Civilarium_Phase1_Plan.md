# Civilarium — Phase 1 Build Plan: Island

Plan for TDD section 12, Phase 1 only. Write the Phase 2 plan when every item in the exit checklist below passes.

**Phase 1 goal:** a deterministic island you can build on and replay. Players can walk a worker to a farm, queue and build a dock, and watch the food ledger run through the dry season. The same numbers appear in the headless tests and in the browser.

**Exit evidence (from the TDD):** walk to a farm, construct a dock, pass A01–A02, and replay a saved command.

---

## Before writing code

Settle these first, because Phase 1 code depends on them.

1. **Record the applied tick in the command log.** Commands carry `tileRevision` and apply at the first tick boundary after the worker receives them. The worker writes the tick it actually used into the log. Replay reads that tick, never the client's. Without this, replay diverges between speeds.
2. **Art style sheet (GDD section 06).** Fix the palette, shapes, lighting and proportions on one reference sheet before Task 13 begins. Greybox shapes are fine until then.
3. **Tooling (proposed).** TypeScript in strict mode, pnpm workspaces, Vitest for the headless tests, Vite for the browser shell, Three.js with `WebGLRenderer`, React for panels. Change any of these now, not mid-phase.

---

## Repository layout

Follows the TDD's package table. Phase 1 creates five of the seven packages.

```
civilarium/
  packages/
    contracts/    branded IDs, units, commands, events, save schema
    content/      Aurel seed, terrain, fixed recipes, starting stock
    sim-core/     clock, random streams, map, ledger, reducers, hashes, pinned math
    runtime/      worker protocol, checkpoints, IndexedDB adapter
    client/       React panels, Three.js scene, input mapping
  tools/
    headless/     fixture runner used by CI
```

`sim-systems` and `lab` arrive in later phases.

---

## Tasks

Do them in order. Each one ends with a passing test or a visible result, never a judgement call.

### 1. Repository and CI ✅
Create the workspace, the five packages and the headless runner. Wire up CI to run all tests on every push. Enforce the dependency rules from the TDD's module table, for example with a lint rule that stops `sim-core` importing browser code.
**Done when:** an empty test passes in CI, and a deliberate illegal import fails the build.

### 2. Units and IDs ✅
Add branded integer IDs that are never reused within a branch. Store money in hundredths of a coin and goods in thousandths of a unit. Use integer days and quarter-day ticks, and reject non-finite or unsafe integers at every boundary.
**Done when:** unit tests cover conversions, overflow rejection and ID allocation.

### 3. Pinned math and random numbers ✅
- **Math:** write in-house `exp`, `log` and `pow` for `sim-core`; never call `Math.exp`, `Math.pow` or `Math.log` there. Phase 1 only uses `pow` with L = 4, but later phases need these functions to match exactly on every browser.
- **Random numbers:** use a counter-based generator keyed by seed, system, tick, subject and draw index, with separate streams for weather and decisions.

**Done when:** golden-value tests pass bit for bit in Node, Chrome, Safari and Firefox (run with Vitest's browser mode or Playwright).

### 4. Hex map and the Aurel seed ✅
- **Grid:** a radius-5 axial grid of 91 cells, with IDs sorted by r then q and neighbor links.
- **Terrain:** generated from seeded noise fields.
- **Validation:** retry up to 16 derived seeds, then fall back to the built-in Aurel layout. Each map must have connected start paths, an empty fertile tile, a reachable stone deposit and a free coast.

**Done when:** **A01** passes. Generating 1,000 seeds twice gives 91 unique cells, legal starts, a reachable quarry and coast, and identical hashes for each seed.

### 5. Clock and transaction order ✅
Advance exactly four ticks per day, with stages at dawn, day close, after settlement and month close (Phase 1 uses only the stages it needs). Commands are sorted by tick and sequence. A transaction that would make any account negative is rejected, and every creation or loss is posted as an explicit source or sink.
**Done when:** a 360-day run with no commands produces the same state hash twice, and tests show a rejected command spends nothing.

### 6. Starting state and the food ledger ✅
Load the GDD's starting stock: 500 food, 160 water, 80 wood, 40 stone, 200 public coins, 20 residents and 24 beds. Each resident uses 1 food and 1 water a day. Ledger entries record tick, transaction, source, destination, good, a positive quantity and a cause. Hall storage caps from GDD section 03 apply. Residents are just a count in Phase 1; citizens arrive in Phase 2.
**Done when:** after 30 days of a farm and a well, stores match a hand calculation exactly. Every change in stock traces back to a ledger entry.

### 7. Fixed farm and dock recipes ✅
These stand in for M02 until Phase 3:
- **Farm:** 24 × (L/4)^0.55 × weather, with founder skills hard-coded so L = 4. The dry season (days 361–450 inclusive) multiplies output by 0.6.
- **Dock:** a flat 15 food per day when fully staffed. It isn't affected by the dry season, and there is no fish-stock limit yet.
- **Well:** a flat 32 water per day.

Round down to thousandths of a unit and carry the remainder in the building's accumulator.
**Done when:** **A02** passes, using the frozen fixture with 24 residents and 680 food on day 361. Stores run out on day 431 with exactly 184 unmet. With one staffed dock, 1,166 food is left and nothing is unmet.

### 8. Commands and placement ✅
Add `PlaceBuilding` with sequence number, tile and recipe. The worker checks technology, terrain, cost and path access against the current state. Success reserves materials and returns a queue ID. Failure returns a reason and spends nothing. Cancelling before work starts refunds in full; cancelling active work refunds half the materials, rounded down.
**Done when:** tests cover every rejection reason, the refund rules and a command against an out-of-date tile revision.

### 9. Construction crew and queue ✅
Four crew members work through a first-in, first-out queue, using the build days from GDD section 03. A short-handed crew builds proportionally slower. Materials are used when work starts, and the queue can be reordered until then. Add the driftwood rule: when the hall holds under 20 wood, idle adults gather 0.25 wood each per day, logged as an external source.
**Done when:** a scripted run builds a dock in 6 days with a full crew and 8 days with three workers, and the ledger shows the materials being used.

### 10. Paths, bridges and routes (M05) ✅
- **Costs:** a path costs 1 wood and 1 crew-day per edge; a bridge costs 6 wood and 2 stone over 3 days. Walking takes 10 minutes per edge.
- **Routing:** A* with hex distance × the cheapest edge cost as the heuristic, ties broken by cell ID, results cached by endpoints and topology version.
- **Commute share:** min(1, (540 − round-trip minutes) / 480).

**Done when:** **A06** passes (closing the only bridge stops deliveries; reopening restores routes on the next graph revision). Commute-share tests also cover round trips of 60, 120 and 200 minutes.

### 11. Worker runtime ✅
The simulation runs in a Web Worker using the TDD's message set:
- **The UI sends:** Init, Queue, SetSpeed, Pause, Checkpoint, Restore.
- **The worker returns:** Ready, Ack, Reject, Delta, FullState, Fault.

Every packet carries a session ID and revision. A delta is only applied on top of its matching base revision, and any gap triggers a FullState request. Speeds are pause, 1×, 5× and 20×, where 1× is one day per second.
**Done when:** a browser test runs the island at 20× for 360 days, with UI and worker hashes matching at every checkpoint.

### 12. Saves and replay ✅
Store the snapshot, content hash, log position and checksum in one IndexedDB transaction, hashing canonical bytes with SHA-256. Write a checkpoint every 30 days. Replay restores the nearest checkpoint and re-applies logged commands at their recorded ticks.
**Done when:** a dock command saved on day 330 and replayed to day 450 at 1×, 5× and 20× gives identical hashes. This is the Phase 1 slice of A07.

### 13. Map scene ✅
An orthographic camera rotating in 60° steps, with pan, pinch/wheel zoom and tap or click to inspect. Buildings and trees use `InstancedMesh`, flat-shaded with no textures and following the style sheet. Walkers are drawn between their route points. Rendering stays independent of the simulation clock.
**Done when:** a worker can be watched walking from a house to the farm, and the frame stays under 100 draw calls.

### 14. Build tray, top strip and food inspector ✅
A minimal React UI:
- **Build tray:** affordable and locked buildings, with a placement preview.
- **Top strip:** day, population, food days, water days and speed.
- **Food inspector:** today's production, consumption and stores, read from the same ledger the tests use.

Panels explain and buttons act.
**Done when:** the inspector shows exactly the food left that the A02 headless test reports for the same run. This is the TDD's first engineering milestone.

### 15. Keyboard and access basics ✅
Space pauses, Enter confirms, Escape cancels, and Tab moves through panels. A list of cells offers the same actions as clicking the map. Touch targets are at least 44 pixels, and text and contrast meet the targets in GDD section 06.
**Done when:** the dock can be placed and built using only the keyboard.

### 16. Phase 1 exit run ✅
Do it by hand in the browser: walk Elara to the farm, place a dock, let the crew build it, save before the dry season, and replay.
**Done when:** every item in the exit checklist passes.

---

## Out of scope for Phase 1

Citizens and households (M01, M09, M13–M15), skills and the ramp, money and markets, research and eras, policies, events, fish and forest stocks, the chronicle, branches, the Laboratory, rivals, sound, and packaging for Steam or iOS. If a task seems to need one of these, hard-code it and add a note for the phase that owns it.

---

## Exit checklist

- [x] A01 passes in CI
- [x] A02 passes in CI and matches the browser food inspector
- [x] A06 passes in CI
- [x] Command replay gives identical hashes at 1×, 5× and 20×
- [x] Pinned math and random streams match bit for bit in Chrome, Safari, Firefox and Node
- [x] A worker visibly walks to the farm; a dock is placed and built
- [x] The dock can be placed and built from the keyboard alone
- [x] Under 100 draw calls; 60 fps on the test Mac
- [x] Phase 2 plan written

## Handing tasks to a coding agent

Give the agent one task at a time, along with its "done when" line and the relevant TDD section. Ask it to write the test first, then the code. Don't start the next task until CI is green. Keep this file in the repository and tick tasks off as they pass.
