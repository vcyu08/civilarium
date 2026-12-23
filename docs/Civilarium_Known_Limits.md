# Civilarium — Known limits

*Started in Phase 9 Task 9; completed, and shown in the game, in Phase 9 Task 12.*

## Saves grow with history

A save holds the whole history of its game, so it grows the longer the game runs. No document sets a limit on save size.

Measured on the test Mac (Phase 9 Task 9, 15-minute sessions on the built game):

| Session | Day reached | Save size | Peak page memory |
|---|---|---|---|
| Island, 1× | 897 | 1.3 MB | 40 MB |
| Island, 20× | 17,940 (about 49 years) | 26.9 MB | 136 MB |
| Rival, 1× | 894 | 1.5 MB | 41 MB |
| Rival, 20× | 16,175 (about 45 years) | 27.6 MB | 122 MB |

The page's memory rises with the save. The worker's memory is not included, because the browser reports only the page's.

## Numbers approved as they stood

No document gave these numbers. They were drafted during development and approved unchanged for 1.0 (Phase 9 Task 10):

- **The rival model** (Phase 8 Task 4): its numbers as they stood, plus an aquifer floor at 25% of capacity and spoilage of the rival's food beyond 12 months of need. A village loses at most one person a month to leaving.
- **Clearing a ruin** pays back half its building's materials, rounded down.
- **Stone seams** hold 600 stone per rock cell.
- **Benefits** of the market, workshop, clinic and study are the rows drafted in Phase 3.
- **Staffing:** a building works fully when at least one of its people works there that day. Partial staffing has no partial effect.
- **Clinics** cover 24 residents each, by lowest citizen number, not by distance from home.
- **Events:** one eligible event is proposed each month, chosen by seed. No document gives a monthly chance.
- **A skilled family's** "trained trade" is farming: +0.3 skill and one level of education.
- **Mobility:** a free school place counts as moving up one class.
- **Extraction permits** start at 2, which restricts nothing.
- **Water** is free.
- **Zoning in a rival game** (TDD M06, prototype form): permission is zoning, pollution is 0, and "funded" means the hall can pay.

## What the simulation does not model

- **Edge capacity.** The TDD's limit of 60 units an edge a day (M05) is not modelled. Any amount of goods can move along a path in a day.
- **Deaths from age, unmet need or shortage.** Everyone has the same baseline death rate, 1.5% a year (M01). When the island can support no one, births stop but deaths do not rise.

## Look and sound

- **Five research buildings and the fish-stock cues** are drawn in the style sheet's manner but are not on the style sheet.
- **The music** is a stand-in: one quiet drone of two low tones. There is no real music or recorded sound.
