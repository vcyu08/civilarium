# Civilarium 1.3 plan: the crew stands down in a shortage

*Approved: the plan as written, with the four recommended decisions (2026-12-26). Start Task 1 (2026-12-26). Re-pinning the rules values and the trial hash, and A12's new 1.3 island save with the phase-6 save checked as read-only, approved (2026-12-26).*

**Goal:** a starving village never keeps adults at the hall with nothing to build while its farm and well stand empty.

**Why:** 1.1 Task 1 traced the designer's day-8791 save. On day 8,609 the farmers and the well worker took the hall crew's seats with the build queue empty. Every remaining adult sat at the hall, so nothing was produced, and food and water stayed at 0. For anyone who weighs the five benefits equally, the job choice scores the hall at 2,700 and the farm at 2,200 (`packages/content/benefits.ts`). After Currency, the hall's expected wage also scores 500 against the farm's 333. Hunger plays no part in the choice. Approved option: (a2), 2026-12-26.

**Spec:**
- GDD section 02: the opening, with the farm, well, lumber camp and four-person crew employing 11 of the 14 adults. This stays unchanged.
- GDD section 03: one public crew working a FIFO queue.
- TDD section 02: M09 job choice.
- TDD section 10: a save made under other rules opens read-only.
- Phase 2 decision 9: the places a village offers.

**Out of scope:**
- any change to the benefit table, the wage, the switching cost or the crew's size;
- a second crew (GDD section 09's open question);
- the opening;
- new content, interface work beyond the words named in Task 3, and the Three.js items.

## Decisions for you
1. **What "short" means.** *Recommended:* the last day close recorded a food or water shortage (any person's need went unmet), read from `world.shortages`. The alternative is a store under 5 days of food or water, which is the map's crate cue.
2. **When seats close and reopen.** *Recommended:* checked at dawn, before job seeking. While the queue is empty and the last day close was short, the hall offers 0 places. Its workers leave the same way as when the player lowers the places (latest hired first), and they choose a job at the same dawn with no switching cost. The seats reopen at the next dawn after a day close with no shortage, or as soon as anything is in the queue. Nobody is sent back to the hall: they return only by choosing it.
   - *Amended with the designer's approval (2026-12-26), after the forecast trial showed a crew standing down with no food or water place to go to:* the hall still takes no one new while the crew stands down, but only as many of the crew leave as there are farm, dock and well places that the healthy job seekers cannot fill. They leave latest hired first, then by highest ID.
3. **No new saved state.** *Recommended:* the closure is worked out from the queue and the shortage record each dawn. It never writes over the player's own places setting, so the save format stays the same.
4. **Rules version and old saves.** *Recommended:* raise the rules version from `phase-6.1` to `1.3`. Under TDD section 10, every save made before 1.3 then opens read-only, with the existing "continue under these rules" button. This includes your day-8791 save. The release report and Known Limits say so.

## Tasks
1. **The rule.** ✅ *Also fixed: a save imported beside a game was relabelled with the current rules version (`runtime/saves.ts`).*
   - Write failing tests first, then the smallest code that passes.
   - *Done when:* unit tests show these four things:
     - with the queue empty and a shortage at the last day close, the crew leaves at the next dawn and an idle farm job is taken;
     - the seats reopen after a day with no shortage, and as soon as something is queued;
     - the player's places setting is kept;
     - the opening is unchanged: the passive village still has 4 crew and 3 job seekers on day 1, and 24 residents with 5 job seekers on day 60.
2. **Your save.**
   - Carry the day-8791 save on under the new rules for 60 days (a headless check; nothing is saved).
   - *Done when:* the 3 adults leave the hall, the farm and the well are staffed within 2 days, and food and water are produced again.
3. **The words.**
   - The hall's inspector and the Job board say "The crew has stood down: nothing to build while food or water is short".
   - The chronicle notes the crew standing down, once per shortage.
   - *Done when:* a browser test reads the line, and it passes the audit at 320 px.
4. **Fixtures and balance.**
   - Run the 19 fixtures and the 100-seed balance run, before and after.
   - The rules hash changes, so fixture state hashes may move. I list every one that moves with the reason, and stop for your approval before re-pinning any.
   - *Done when:* you approve the new hashes and the balance spread is unchanged or better (residents on day 60, job seekers, dry-season meals missed).
5. **Close.**
   - Add a Known Limits note (older saves open read-only) and a release report section for 1.3.
   - *Done when:* the full suite, browsers, touch and offline tests pass, and CI passes three times in a row.
