# Civilarium — Known limits

*Civilarium 1.1, rules phase-6.1. The game shows this page from its start screen.*

## Saves grow with history

A save holds the whole history of its game, so it grows the longer the game runs. No document sets a limit on save size. Measured on the test Mac (Phase 9 Task 9, 15-minute sessions on the built game):

| Session | Day reached | Save size | Peak page memory |
|---|---|---|---|
| Island, 1× | 897 | 1.3 MB | 40 MB |
| Island, 20× | 17,940 (about 49 years) | 26.9 MB | 136 MB |
| Rival, 1× | 894 | 1.5 MB | 41 MB |
| Rival, 20× | 16,175 (about 45 years) | 27.6 MB | 122 MB |

The page’s memory rises with the save. The worker’s memory is not included, because the browser reports only the page’s.

## Numbers approved as they stood

No document gave these numbers. They were drafted during development and approved unchanged for 1.0 (Phase 9 Task 10):

- **The rival model** (Phase 8 Task 4): its numbers as they stood, plus an aquifer floor at 25% of capacity and spoilage of the rival’s food beyond 12 months of need. A village loses at most one person a month to leaving.
- **Clearing a ruin** pays back half its building’s materials, rounded down.
- **Stone seams** hold 600 stone per rock cell.
- **Benefits** of the market, workshop, clinic and study are the rows drafted in Phase 3.
- **Staffing:** a building works fully when at least one of its people works there that day. Partial staffing has no partial effect.
- **Clinics** cover 24 residents each, by lowest citizen number, not by distance from home.
- **Events:** one eligible event is proposed each month, chosen by seed. No document gives a monthly chance.
- **A skilled family’s** “trained trade” is farming: +0.3 skill and one level of education.
- **Mobility:** a free school place counts as moving up one class.
- **Extraction permits** start at 2, which restricts nothing.
- **Water** is free.
- **Zoning in a rival game** (TDD M06, prototype form): permission is zoning, pollution is 0, and “funded” means the hall can pay.

## What the simulation does not model

- **Edge capacity.** The TDD’s limit of 60 units an edge a day (M05) is not modelled. Any amount of goods can move along a path in a day.
- **Deaths from age, unmet need or shortage.** Everyone has the same baseline death rate, 1.5% a year (M01). When the island can support no one, births stop but deaths do not rise.
- **Capital and energy.** Production uses labor and the resource. Capital and energy stay at their reference values (M02).
- **Newborns’ preferences.** A child takes the same even preferences as an arriving settler.
- **Trust’s history.** Trust is shown as it stands; its past is not recorded.
- **Later eras.** There is no Industrial era or beyond: no pollution, no auto-build within a voted budget and no spreading development (M06 diffusion).
- **One island.** Every game is played on Aurel. There are no generated islands or scenario modifiers.
- **One way to see.** There are no separate Casual, Strategist and Scientist views, and no sandbox branches with edited parameters.

## At most 300 people

The game is built and measured for 20 to 300 people. Aurel’s land and food hold far fewer: the 49-year profile ended with 24. The GDD’s stop at 300 people, with its notice, is not built, because no game has come near it.

There is content for one island and three eras, a scenario of 20 to 30 minutes. The 10 to 50 hours of a campaign come from replaying, settlement after settlement, not from new content.

## The rival is a small model

- **No citizens.** The village upriver is a handful of numbers updated each month: its people, food, knowledge and wealth. It has at most 40 people.
- **One choice a year.** Each year it chooses to conserve or extract the shared aquifer, and learns its way of choosing by strategy search (M12).
- **One rival.** There is only one, and it does not trade or fight.

## Forecasts

- **Exact only.** A forecast runs 100 paths over 10 years, or 25 years as an exploration. More paths and longer horizons need the approximate model, which is not calibrated, so they are listed but cannot be chosen.
- **Time.** A default forecast takes 7 to 8 minutes on the test Mac. It can be canceled after each chunk of ten paths.
- **“Farm first”** builds a farm even where one already stands.

## Browsers tested

- **Desktop:** the full suite passes in Chromium 161, Firefox 162 and WebKit 27.2 (Playwright 1.66), on macOS and on Linux in CI.
- **Touch:** the full suite passes in Chromium with touch emulation, and the built game was tapped through as a phone at 320 and 390 pixels. A run on a real touch device is still to come.
- **Offline:** the built game loads and plays offline in all three engines.
- **Performance** was measured on the test Mac only (Apple M6), at a steady 60 frames a second.

## Look and sound

- **Five research buildings and the fish-stock cues** are drawn in the style sheet’s manner but are not on the style sheet.
- **The music** is a stand-in: one quiet drone of two low tones. There is no real music or recorded sound.

## Since 1.1

1.1 adds a goal line in the top strip, a guided opening, a reason for each death and departure, a screen for when no one is left, and shortage warnings that say why. The rules and their numbers are unchanged, so every 1.0 save still opens and plays.

- **Deaths and departures from before 1.1** recorded only part of their cause, so they show no reason.
- **Only the first victory** is recorded. The other streaks go on counting in free play, but are not won.
- **The goal line** follows the longest streak. The other two, with their conditions, are in Research.
- **The bell names a cause** for the island’s first shortage only. Later shortages show in Food and in the chronicle.
- **The strip** fits one row at 1440 pixels on a new island. Longer readings, such as a long goal or proposals waiting, wrap to a second row, and panels move down below it.

## Since 1.2

1.2 adds a map legend, named map buttons with tooltips, job counts in the build tray, and cues on the map: tools at short-handed farms, food sacks and empty crates at the stores, and smoke from fed houses. The rules and their numbers are unchanged.

- **A household short of food or water** shows a cold chimney, but no lamp at night: a game day lasts a second at 1×, so a night would flash. The designer dropped the lamp.
- **Dry hills** are drawn darker than the style sheet gives, so they can be told from dry grass.
