# Civilarium: newcomer test, observer sheet

**Setup (GDD section 08):**
- Eight newcomers: four on touch, four with a mouse.
- Open the game with `?playtest`. Its saves are kept apart from any other game in that browser.
- The first screen asks for consent. Read nothing to the player beyond the opening prompt, and do not coach.

**Opening prompt (the only thing said):** "This is a village on an island. Play as you like. Think aloud if you can. I will not help."

**After the session:**
1. Ask the two questions below.
2. If the player agreed to recording, ask them to open Day and choose **Export the session summary**. They choose where the file goes.
3. Copy the numbers into the row. Nothing is sent anywhere.

| # | Touch or mouse | Consent (Y/N) | First building, seconds (summary `firstBuilding.seconds`) | Within 3 minutes? | After the first drought: cause named? Remedy named? | At the end: recalls a citizen? And a choice? | Branches tried / bookmarks (summary) | Active minutes (summary) | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | | |
| 2 | | | | | | | | | |
| 3 | | | | | | | | | |
| 4 | | | | | | | | | |
| 5 | | | | | | | | | |
| 6 | | | | | | | | | |
| 7 | | | | | | | | | |
| 8 | | | | | | | | | |

**Questions to ask:**
- **After the first dry season (day 450),** or at the end if the player never reached it: "What happened to the village's food, and what would you do about it?" Mark whether they name a cause and whether they name a remedy. The summary's `firstDrought` holds the missed food and water and the residents before and after, so you can compare their account with what happened.
- **At the end:** "Tell me about one person in the village, and one choice they made." Mark whether they recall a citizen, and whether they recall a choice.

## Acceptance targets (GDD section 08)

| Question | Target | Tally | Met? | If missed |
|---|---|---|---|---|
| Can players start? | 6 of 8 place a valid building within 3 minutes | __ / 8 | | Inspect failed placements and simplify previews before revising costs. |
| Do they understand the shortage? | 6 explain a cause and a remedy after the first drought | __ / 8 | | Show the food ledger beside the warning and repeat with fresh players. |
| Does anyone remember Elara? | 5 recall a citizen and one choice at session end | __ / 8 | | Keep the portrait pin visible and link job changes to outcomes. |
| Is the pace right? | Median first successful run lasts 20–30 active minutes | median __ | | Separate time spent waiting from time spent comparing options. |
| Is replay meaningful? | 4 voluntarily try a second opening or branch | __ / 8 | | Move the bookmark suggestion to the first consequential decision. |

"Is there a real choice?" is answered by the scripted sweep (`pnpm sweep`), not by this test.

**Reading the summary:**
- **`firstBuilding`:** the first building accepted into the queue. A path does not count. It gives seconds from consent and the game day.
- **`activeMinutes`:** minutes since consent with any tap, click or key.
- **`branchesTried`:** branches the player moved to beyond the first, counting each fork.
- **`device`:** how the player first gave input, a check on the touch-or-mouse column.

These eight sessions guide revisions; they cannot establish what players in general prefer (GDD section 08).
