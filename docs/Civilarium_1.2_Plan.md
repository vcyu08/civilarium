# Civilarium 1.2 plan: interface and map cues

*Approved: the polish plan as written, with the three recommended decisions: version 1.2, a dusk tint drawn only in the client, and ambient motion limited to chimney smoke and water ripples (2026-12-24). Start Task 1 and the rest of the tasks (2026-12-24).*

**Goal:** a newcomer can read the village's health from the screen and the map without hunting through panels.

**Spec:** GDD section 06: the interface table, the art style sheet, "State you can see", "Explaining cause and effect", and "Access and feedback".

**Out of scope:**
- new content, balance changes, and sim rules;
- music and ambience;
- explanation cards that open inside one another, and highlighting a named place or person on the map (these could be a later plan).

## Decisions for you
1. **Version.** *Recommended:* call it 1.2, after 1.1 closes.
2. **Night.** A cold chimney and no lamp need a night. *Recommended:* a dusk tint drawn only in the client, so the sim and the hashes stay unchanged. The alternative is to show the cue by day only (a cold chimney).
3. **Ambient motion.** *Recommended:* chimney smoke and water ripples only, both off under reduced motion, staying within the 100 draw-call limit on touch devices.

## Tasks
1. **Research panel.** ✅
   - Group the discoveries by era and mark the cheapest one that is available.
   - Use a lighter button style for "Study", and show that the list scrolls.
   - *Done when:* it passes the audit at 320 px, and a browser test finds the era headings.
2. **Start screen.** ✅
   - Add a still picture of the island to each game card.
   - Show "Saved on day N" on any game that has a save.
   - *Done when:* a browser test sees the day on a saved game, and the screen is unchanged by keyboard.
3. **Phone build tray.** ✅
   - Keep the cost text whole, show an edge fade where the tray scrolls, and keep the map buttons clear of the island.
   - *Done when:* nothing is clipped at 320 and 390 px (a browser test checks the text boxes).
4. **Map buttons.** ✅
   - Give each icon a visible tooltip and an accessible name ("Turn left", "Turn right", "Zoom out", "Zoom in", "List of cells"), and draw larger rotate arrows.
   - *Done when:* the audit passes, and the tooltips show on hover and on keyboard focus.
5. **Job counts in the build tray.** ✅
   - Each tile shows how many jobs the building offers ("2 jobs"), as the GDD's table asks.
   - *Done when:* a unit test checks the counts against the content tables.
6. **Map legend.** ✅
   - Add a small hexagonal legend for grass, fertile land, hills, forest, stone and water, with its dry-season colours.
   - Make dry grass and hills easier to tell apart, checked with a contrast test.
   - *Done when:* the legend opens from the map buttons, and each colour has a label.
7. **Map cues from "State you can see".** ✅ *The lamp at dusk is dropped (decision, 2026-12-26): a game day is one second at 1×, so a night would flash. The cold chimney by day is the cue.*
   - An unstaffed farm has tools leaning on its fence.
   - The hall and granary sacks shrink with the stores, and empty crates appear when they run low.
   - A household short of staples has a cold chimney (and, under decision 2, no lamp at dusk).
   - *Done when:* a scene unit test finds each cue in each state, the inspector says the same thing in words, and the draw calls stay under 100.
8. **Ambient motion** (decision 3). ✅ *Profiles at 20× and 1×, 15 minutes each on the test Mac: 60 fps, p99 frame 16.8 ms both; worker lag peak 53 ticks at 20×; peak page memory 138 MB.*
   - *Done when:* the motion stops under reduced motion, and a frame-rate profile is recorded.
9. **Close.** ✅ *Unit 818, fixtures 19, browser 2,019, touch 673, offline in three engines; CI green on 55fc1b9, 5fc874c and 98be8cb (runs 51718363174, 51722164989, 51723960013).*
   - The full suite passes in three browsers and in the touch tests, and CI passes three times running.
   - Screenshots before and after go in the report.
