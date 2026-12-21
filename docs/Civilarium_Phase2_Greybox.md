# Civilarium Phase 2 greybox test

GDD section 08: four newcomers, shown the real interface style, observed without coaching after the opening prompt. **Check only two things: does each player notice Elara's move, and do they notice that the passive village misses meals in the dry season.**

## Setup (for the facilitator)

- **Build.** From the repository, run `pnpm build`, then `pnpm exec vite preview packages/client --host` and open the address it prints with `?greybox` at the end. For example: `http://127.0.0.1:4173/?greybox`. On a tablet, use the computer's network address with the same ending.
- **A fresh island for each tester.** The greybox build keeps its own saves. Open a new private window for each person, so that everyone starts on day 1.
- **Devices.** Two players on touch (iPad Safari) and two on mouse.
- **What the build does by itself.** It queues one path and a school at the start, as a player might, and does nothing else. Everything else is the passive village:
  - The school stands by about day 12.
  - Elara leaves the farm for the school at the first month close, on day 30.
  - The top strip warns about the dry season from day 331.
  - The dry season runs from day 361 to day 450.
  - About 190 meals are missed. The island pauses itself at the first shortage, with a message.
- **Timing.**
  - At 1×, day 30 comes after 30 seconds and day 361 after 6 minutes.
  - At 5×, day 361 comes after 72 seconds.
  - A 20-minute session reaches the dry season unless the player stays paused.
- **Ask consent** before taking notes. Keep the notes local.

## Opening prompt (read aloud, word for word)

> This is a small island village. The people here choose their own work. Play for about twenty minutes, however you like. Please think aloud as you go. I won't answer questions or give hints until the end. There are no wrong moves: we are testing the game, not you.

After this, say nothing until the time is up. Then ask the two closing questions on the sheet.

---

## Note sheet (one per tester)

**Tester:** ______  **Device:** touch / mouse  **Date:** ______  **Consent given:** yes / no

**1. Elara's move (day 30, farm to school)**

- Noticed it during play? &nbsp; yes &nbsp;/&nbsp; no &nbsp;/&nbsp; unclear
- How? &nbsp; her figure walking to the school &nbsp;/&nbsp; the farm's or school's panel &nbsp;/&nbsp; her card &nbsp;/&nbsp; the job board &nbsp;/&nbsp; other: ______
- Day noticed: ______ &nbsp; Found out why (opened her card or read her reasons)? &nbsp; yes / no
- Their words: ____________________________________________

**2. Missed meals in the dry season (days 361 to 450)**

- Saw the day-331 warning? &nbsp; yes / no / did not reach day 331
- Noticed the missed meals? &nbsp; yes &nbsp;/&nbsp; no &nbsp;/&nbsp; unclear &nbsp;/&nbsp; did not reach day 361
- How? &nbsp; the pause message &nbsp;/&nbsp; Food in the top strip &nbsp;/&nbsp; the food panel &nbsp;/&nbsp; fewer figures or bare crop rows &nbsp;/&nbsp; other: ______
- Linked it to the dry season? &nbsp; yes / no &nbsp; Did anything about it (dock, farm, places)? ______
- Their words: ____________________________________________

**3. Anything else, briefly**

- Misread or stuck on: ____________________________________________
- About the look (hexagons for the interface, circles for people): ____________________

**Closing questions (only after the session)**

- "What happened to Elara?" → ____________________________________________
- "Did the village ever run short of anything? Why do you think so?" → ____________________________________________

**Result for the plan:** Noticed Elara's move: **yes / no**. Noticed the missed meals: **yes / no**.
