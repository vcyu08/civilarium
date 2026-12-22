# Civilarium — Phase 6 Build Plan: Branches

**Approved, with every recommended decision.** Plan for TDD section 12, Phase 6 only. Write the Phase 7 plan when every item in the exit checklist below passes.

**Phase 6 goal:** the GDD's "Compare two futures" works end to end. You pause on day 330, name the save *Before the drought*, play one future, return and play another, and see both aligned at day 450 with the differences and their causes. Saves form an immutable lineage of branches. Old saves are migrated or kept untouched, never silently changed. A damaged save or a full disk never loses a game, and you can export one. The interface passes an accessibility audit, and the build is ready for the newcomer test.

**Exit evidence (from the TDD):** A07 and A10 pass. Run the GDD newcomer test on touch and desktop.

---

## Before writing code

The documents do not settle these. Each recommendation below is approved.

1. **When a branch begins.** The TDD's Branch record has id, parentId, forkTick, snapshotHash, rulesHash, commandCursor and scenario flags. It does not say when a fork happens.
   *Recommended:* opening an earlier save does not fork by itself, so looking back is free. The first command issued after it forks: a new branch with that save as its parent and its tick as forkTick. The parent's saves and log are never written again. Entity IDs continue from the save, so they never recycle within a branch (TDD section 02).
2. **Bookmarks and named saves.** The GDD's step 1 names a save; the chronicle can "jump to a saved branch". The TDD keeps "three rotating autosaves plus named saves".
   *Recommended:* a bookmark is a named save. It never rotates out and carries the GDD's evidence: seed, rule version, stocks and household count. Each branch keeps its own three autosaves, so returning to a bookmark never pushes out the other future's saves. Nothing is deleted except by your explicit choice, with a confirmation.
3. **What "aligned two-branch charts" compare.** The GDD's step 4: "Align both runs at day 450. Delta in coverage, timber, population and knowledge. Flag changed settings."
   *Recommended:* you pick two saves and a day reached by both (default: the later save's day, capped at the earlier one's). Food and water coverage, timber (forest stock plus the hall's wood), population and knowledge are drawn day by day from the fork to that day, both branches on one axis, with the delta at the aligned day. "Changed settings" lists every policy and command that differs after the fork. The series are rebuilt from each save's ledger and events, as the Phase 5 stock history already is. No new history is stored, so saves do not grow.
4. **Saves made under other rules.** The TDD says "never silently substitute new balancing tables for historical ones". Every rules change refuses older saves today, and Phase 5 changed the rules eight times.
   *Recommended:* a save made under other rules is listed with its rules version and can be exported. It opens read-only: you can look at it and use it in a comparison, but not play it. "Continue under these rules" is a separate, labeled action that forks a new branch tagged with both rules versions. The old save stays as it was.
5. **Schema migration.** The TDD: "verify hash before migration, migrate one version at a time on a copy and validate again. Preserve unknown future versions untouched."
   *Recommended:* exactly that, with one migration function per schema step, each with a fixture save of the older version. Version 2 to 3 adds branch fields. A save from a newer version is listed, never opened or rewritten.
6. **Export and import (A10).** The TDD says "offer export" on quota failure and A10 says "export available". It gives no format.
   *Recommended:* one file holding the save's snapshot, command log, branch record, rules version and checksum, as canonical JSON. Import checks it exactly as a save is checked at load. Export without import would strand a player, so import comes too.
7. **The forecast half of A07.** A07 asks that "a canceled forecast leaves the parent unchanged". Forecasts are Phase 7 (M11).
   *Recommended:* Phase 6 proves the same guarantee for its own cancelable job, the branch comparison (CancelJob is in the worker contract). The forecast half of A07 is checked again in Phase 7.
8. **The accessibility audit.** The TDD says accessibility is "built from phase 1 and audited before that release". It names no standard.
   *Recommended:* WCAG 2.2 AA for everything outside the 3D view, which already has keyboard and text equivalents. The audit is a written checklist with keyboard-only and VoiceOver passes on macOS and iOS, recorded in the repo. An automated checker would need axe-core, a new development dependency. I ask before adding it.
9. **The newcomer test.** The GDD: eight newcomers, half touch and half mouse, no coaching, "collect local session summaries only with consent".
   *Recommended:* I build a playtest mode. It shows a consent screen first, then logs a local session summary: time to first valid placement, the first drought's outcome, branches tried and active minutes. The summary is exported only by the player. You run the sessions; I prepare the build and a one-page observer sheet from the GDD's acceptance table.
10. **Save size.** A 15-minute session at 20× reached day 17,940 with a 26.8 MB save, because the ledger keeps every entry. Branches multiply saves.
    *Recommended:* measure quota use with three branches of that length. Propose compaction (folding old ledger days into daily totals) only if a realistic session nears the browser's quota, as its own decision, because it changes what replay can rebuild.

### Questions still open from earlier phases

- **The Phase 5 balance revisions:** every island that emptied lost its one well-keeper and never replaced her. The proposals are in the Phase 5 report.
- **Water's price** (Phase 4 decision 12).
- **Edge capacity:** 62 units on one edge in 7 farm-first runs.
- **The M01 numbers and newborn weights** (Phase 2).
- **Confirmations only you can give:** 60 fps on the test Mac and on a touch device, and the greybox test with four newcomers.

None of these block Phase 6.

---

## Tasks

### 1. Branch lineage ✅
The world gains branchId, and a Branch store holds the TDD's record. Schema version 3.
**Done when:** forking at a save creates a branch whose parent, forkTick, snapshotHash, rulesHash and commandCursor match the save. The parent's saves and log are unchanged byte for byte. IDs continue without reuse.

### 2. Bookmarks ✅
Name a save. It is kept outside the rotation and shows seed, rule version, stocks and household count.
**Done when:** a bookmark survives 100 autosaves, and its card shows the GDD's four facts taken from its snapshot.

### 3. Returning and forking ✅
Open any save; the first command forks (decision 1). Each branch keeps three autosaves.
**Done when:** the GDD's steps 1–3 run as a script. Branch A's and Branch B's saves both survive, and replaying either from the bookmark matches its hashes.

### 4. The saves panel as a tree ✅
Branches, bookmarks and autosaves are shown by lineage, keyboard and screen-reader first.
**Done when:** every save is reachable and openable by keyboard alone. Deleting asks first and is the only way anything is removed.

### 5. Comparing two futures ✅
Aligned two-branch charts and the delta table (decision 3), as a cancelable worker job.
**Done when:** Before the drought, then a single farm against a dock, aligned at day 450, shows the deltas in coverage, timber, population and knowledge, each matching a headless computation. Changed settings lists the dock. Canceling the job leaves both saves unchanged.

### 6. The chronicle and branches ✅
Bookmark entries; "jump to a saved branch" from an entry.
**Done when:** a bookmark appears in the chronicle with its record, and jumping opens that save.

### 7. Schema migration ✅
One step at a time, on a copy, validated again; future versions untouched (decision 5).
**Done when:** a version-2 fixture save opens as version 3 with identical play from then on. A damaged or future-version save is refused and left byte-identical.

### 8. Saves from other rules ✅
Read-only opening and the labeled "continue under these rules" fork (decision 4).
**Done when:** a save from an earlier rules version opens read-only and can be compared. Continuing forks a labeled branch and leaves the original untouched.

### 9. Export, import and quota (A10) ✅
Decision 6. On quota failure, keep the prior save, pause autosave and offer export.
**Done when:** A10 passes: with the newest save corrupted and quota exceeded, the prior checkpoint opens, export is available and nothing is deleted silently. An exported save imports to the same hash.

### 10. A07 ✅
Save at day 330 and replay to 450 at 1×, 5× and 20×; the comparison job canceled midway (decision 7).
**Done when:** all hashes match, and the canceled job leaves the parent's hash unchanged.

### 11. Accessibility audit
Decision 8.
**Done when:** the checklist is written and passes, each failure is fixed or listed with its reason, and you have reviewed the result.

### 12. Newcomer-test build
Decision 9.
**Done when:** the playtest build runs on desktop and touch with consent first, its summaries export locally, and you have the observer sheet.

### 13. Phase 6 exit run
**Done when:** every item in the exit checklist passes.

---

## Out of scope for Phase 6

These belong to other phases:
- **Phase 7:** forecasts, M11, the Laboratory, the forecast step of "Compare two futures", and Archives' effect (Phase 5 left it for Phase 6; recommended to move here, as it records for the Laboratory).
- **Phase 8:** rivals, M06 land development, M07 and M12.
- **Phase 9:** sound and packaging.

Two more are left out until you decide:
- **The three views (Casual, Strategist, Scientist) and sandbox branches with edited parameters:** no phase assigns them. Recommended: decide them with the Laboratory.
- **Water's price:** until you give one.

If a task seems to need any of these, I hard-code the smallest stand-in and add a note for the phase that owns it.

---

## Exit checklist

- [ ] A07 passes at 1×, 5× and 20×, and a canceled comparison leaves its parent unchanged
- [ ] A10 passes: prior checkpoint opens, export available, no silent deletion
- [ ] Forking leaves every parent save byte-identical, and IDs never recycle within a branch
- [ ] The GDD's "Compare two futures" steps 1–4 run end to end, in a script and by hand
- [ ] Older-schema saves migrate one step at a time; other rules and future versions are never silently changed
- [ ] Accessibility audit written and passed, reviewed by you
- [ ] Newcomer test run by you on touch and desktop
- [ ] Phase 7 plan written
