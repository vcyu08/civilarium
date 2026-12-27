# Civilarium 1.1 plan: a goal a newcomer can see, and reasons for loss

**Goal:** a newcomer knows what winning means and can read why people died or left.

**Spec:** GDD section 02 ("A guided opening") and section 05 ("Three ways to finish", "Failure leaves evidence").

**Out of scope:** new content, balance changes, the 300-person stop.

*Approved: all five decisions as recommended (2026-12-23).*

*Approved: Task 6 added from the UI review, with all recommended decisions; start all tasks (2026-12-24).*

## Decisions
1. **Name.** Call it 1.1. The known limits and the release report each get a 1.1 note. *Recommended.*
2. **Recording the reasons.** The game records part of the reason today:
   - A departure stores its count of months but not whether food or trust caused them.
   - A death stores only whether illness caused it.
   - Storing the full cause changes the saved world, so fixture state hashes move. The rules hash and the numbers stay the same. *Recommended:* store it, and re-pin the hashes with your approval, showing that only the event record changed.
   - *Approved: store the full cause of each death and departure; fixture state hashes are re-pinned, with proof that only the event record changed.*
3. **The zero-residents screen.** Show it in all three games. In the campaign, it also offers "Found the next settlement" next to "Load a prior save" and "Start the same island again". *Recommended.*
4. **The goal line.** It stays in the top strip, for example "Goals: Prosperity 40 of 360 days", and links to Research. Before Antiquity it reads "Goals open with Antiquity". After a victory it reads "Free play". *Recommended.*
5. **The guided opening.** Five prompts follow the GDD's timeline (farm and Elara, second farm or dock, research and reserve, dry season, third era):
   - One prompt shows at a time, and each can be dismissed.
   - "Hide guidance" in Settings turns them off.
   - I write the wording and mark it DRAFT for your approval.

## Tasks
1. **Your save.** ✅ If you export it, I trace the decline from its events and ledger and report the cause. No code changes. *Traced 2026-12-26 from the day-8791 save: one farm and one well for 32 residents, then the last adults all took the hall crew's seats.*
2. **Reasons in words.** ✅ Each death and departure message, and each chronicle entry, says why:
   - months short of food or water;
   - low trust;
   - illness;
   - more people than food, water or beds can support.
   - *Done when:* a unit test covers each reason, and the messages and the chronicle use the same words.
3. **Zero-residents screen.** ✅ At zero residents the game pauses and shows the last year's food and water stocks, plus the deaths and departures with their reasons. It offers a prior save or the same island again.
   - *Done when:* browser tests pass on the island and in the rival game, by keyboard, through the audit, at 320 px.
4. **Goal line.** ✅
   - *Done when:* a browser test sees the streak count grow, and sees a reset name the condition that failed.
5. **Guided opening.** ✅ *Wording approved as it stood (2026-12-26).*
   - *Done when:* on a new island the prompts appear in order and are reachable by keyboard and screen reader, and Hide is remembered across sessions.
6. **Warnings and the top strip.** ✅ *Added 2026-12-24 from the UI review.*
   - **Panels leave the strip clear.** An open panel sits below the top strip and never covers Day, People, Food or Water.
   - **The bell says why, and what to do.** A shortage warning names its cause from the ledger (for example the dry season's cut to the farm harvest, or a vacant farm job). It offers two buttons that open the matching panel: the food or water panel, and the Job board. A victory rings the bell once and names the win.
   - **A tidier strip.**
     - On a 1440 px screen it fits on one row, speed buttons included.
     - "People" lines up with the other readings.
     - The readings look like buttons rather than links, with plain labels.
     - Narrow screens keep the GDD's portrait set: day, food days and water days.
   - *Done when:* browser tests show that:
     - no open panel overlaps a strip reading at 1440 px and at 390 px;
     - a food shortage in the dry season names the dry season and opens the food panel;
     - a win is announced once;
     - the strip is one row at 1440 px;
     - all of this passes the audit, by keyboard.
7. **Close.** ✅ *The newcomer test is still yours.*
   - The full suite passes, and CI passes three times running. ✅
   - The known limits and the release report are updated. ✅
   - You run the newcomer test again.
