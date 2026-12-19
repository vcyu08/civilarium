# 01 The living island

Twenty settlers share a small island. Give them the means to grow, then decide what to protect when their success puts the next harvest at risk.

## The opening decision

Elara wants to teach. She is also one of the island’s most productive farmers. Once Writing is discovered, a school lets her train the island’s children as the next generation of growers, but the island has few spare hands and the village needs food before the dry season. Research Writing toward the school, research Pottery toward a granary, or open a fishing dock to cover the gap. Elara decides whether to take the job.

The player should be able to follow her from the field to the classroom, see the lost harvest in the food ledger and later recognize her students in the chronicle. Her skill is real: whoever replaces her starts at 60% effectiveness, so the cost shows for months. The simulation records what actually happens, including her decision to keep farming.

## Design contract

| **Pillar**            | **What the player can do**                                 | **How we judge it**                                                               |
|-----------------------|------------------------------------------------------------|-----------------------------------------------------------------------------------|
| **Miniature world**   | Read terrain, place a building and watch workers arrive.   | A newcomer can identify an idle farm without opening a chart.                     |
| **Consequences**      | Inspect a shortage and trace its two largest contributors. | A player can describe one remedy and its cost.                                    |
| **Independent lives** | Follow a founder and compare their choices across saves.   | The same policy produces different choices for two citizens with different needs. |

## Scope and reading guide

The first browser scenario targets 20–30 minutes on desktop and touch devices. Sections 02–05 define play, content and progression. Sections 06–08 cover the interface, experiments and playtests. Section 09 sets the market position. Civilarium_TDD specifies the engine and build sequence.

All numerical settings are proposals for testing. The game models a fictional society. Its outcomes depend on the chosen assumptions.

# 02 First harvest

## A guided opening on the Aurel seed

Use a radius-five hex island with 91 land cells and a surrounding ocean. Place the hall, four houses, one well, one farm and a lumber camp along connected paths. Guarantee an empty fertile tile, a reachable stone deposit and a free coast. Start paused.

| **Elapsed target** | **Player action**                                   | **Feedback and escape route**                                                                    |
|--------------------|-----------------------------------------------------|--------------------------------------------------------------------------------------------------|
| **0–2 min**        | Select the farm, then follow Elara.                 | Show four filled jobs and the route to the hall. A pin keeps her visible.                        |
| **2–5 min**        | Choose a second farm or a dock.                     | Preview staffed yield, labor cost and walking time. Cancel before work starts for a full refund. |
| **5–10 min**       | Choose a research project and set a reserve policy. | Show expected days of food and the households that cannot afford it.                             |
| **10–16 min**      | Respond to the dry season warning.                  | Store food, diversify supply or reduce consumption. Allow several viable responses.              |
| **16–25 min**      | Reach the third era and hold a victory condition.   | Show a timeline of decisions, outcomes and missed opportunities. Offer replay and free play.     |

## Clock and starting stock

One simulated year contains twelve 30-day months. At 1×, one real second advances one day. At 5×, one year takes 72 seconds. Offer pause, 1×, 5× and 20×. Pause on first crisis, tab hiding and load.

The timeline assumes about half of the first ten minutes is spent paused or at 1×, which puts the dry-season warning near minute 11. After the drought most players run at 5×. A typical win lands near day 1,100, about three simulated years.

Start with 500 food, 160 water, 80 wood, 40 stone, 0 knowledge and 200 public coins. The 20 founders are 14 adults and 6 children; each adult holds 10 private coins. A person needs one food and one water daily. Initial capacity is 24 beds. The farm makes 24 food and the well supplies 32 water daily at full staffing.

Labor is scarce from the start. The farm, well, lumber camp and the four-person construction crew employ 11 of the 14 adults, leaving three job seekers. At the start a dock can be fully staffed; a second farm cannot without pulling someone from other work. With open immigration, one household of an adult and a child arrives at month end when at least two beds are free and stores hold 30 days of food. A passive village reaches 24 residents by day 60 but only five job seekers: enough for a dock or a second farm, not both.

## What the player controls

Place facilities and paths, fund jobs, set priorities and enact policies. Citizens choose jobs and homes. An unstaffed facility explains its missing requirement and links to the job board. Moving a marker never forces a citizen to accept a job.

# 03 Building and terrain rules

Each land cell supports one facility. Paths run along edges. The hall distributes public stock and stores 1,200 food, 480 water and 300 each of wood and stone. Knowledge and coins have separate ledgers. W/S denotes wood and stone. Rates assume full staffing, one day and neutral terrain.

| **Facility**     | **W/S · jobs · build days** | **Effect and placement**                                                                                  |
|------------------|-----------------------------|-----------------------------------------------------------------------------------------------------------|
| **Town hall**    | Starting only · 0           | Public stores, basic paths and policy controls. Protected from demolition.                                |
| **House**        | 10/2 · 0 · 3                | Six beds on dry grass or hills.                                                                           |
| **Farm**         | 12/2 · 4 · 5                | 24 food on grass. River frontage adds 25%.                                                                |
| **Well**         | 4/6 · 1 · 3                 | 32 water on inland grass or hills.                                                                        |
| **Lumber camp**  | 6/0 · 2 · 3                 | Up to 4 wood from adjacent forest. Stops at reserve.                                                      |
| **Quarry**       | 8/0 · 2 · 4                 | Up to 3 stone from adjacent rock. Finite seams.                                                           |
| **Fishing dock** | 16/4 · 3 · 6                | 15 food on coast, limited by fish stock. Unaffected by the dry season.                                    |
| **Granary**      | 18/6 · 0 · 6                | Adds 1,800 food storage. Requires Pottery.                                                                |
| **Market**       | 20/8 · 2 · 7                | Matches private orders. Requires Currency.                                                                |
| **School**       | 20/10 · 2 · 8               | 2 knowledge and four student places. A 180-day course adds trade skill. Requires Writing.                 |
| **Workshop**     | 24/12 · 2 · 8               | Uses 1 wood and 1 stone daily to raise each adjacent farm’s yield 15%, up to three farms. Requires Tools. |
| **Clinic**       | 22/14 · 2 · 9               | Covers 24 residents. Halves excess illness risk. Requires Sanitation.                                     |

## When plans change

One public construction crew of four workers handles a FIFO queue. Build days assume a full crew; a short-handed crew takes proportionally longer. Reserve materials at approval, consume at start and allow reordering before start. Cancel active work for half materials rounded down. Demolition returns one quarter and previews displacement. When the hall holds under 20 wood, idle adults gather 0.25 wood each daily from fallen branches and driftwood, so construction can always restart.

Paths cost 1 wood per edge and take the crew one day. A bridge crosses a river edge for 6 wood and 2 stone in three days. Walking costs 10 minutes per edge, or 5 on a paved edge, and any round trip beyond an hour cuts into the eight-hour workday.

# 04 Research and public choices

The hall generates 0.25 knowledge daily. Research spends knowledge once on completion. Queue one project, change it without losing points and unlock each era after three discoveries in the preceding era. Cross-era dependencies still apply.

| **Project**             | **Prerequisite · cost** | **Unlock or modifier**                                    |
|-------------------------|-------------------------|-----------------------------------------------------------|
| **Dawn • Tools**        | None · 12               | Workshop and 10% faster quarry output                     |
| **Pottery**             | None · 15               | Granary                                                   |
| **Nets**                | None · 15               | Dock yield +20%                                           |
| **Cisterns**            | None · 20               | Water storage +240                                        |
| **Writing**             | Tools · 25              | School                                                    |
| **Settlement • Roads**  | Tools · 35              | Paved edges halve travel cost                             |
| **Irrigation**          | Cisterns · 40           | Optional +25% base farm yield for 4 water daily           |
| **Currency**            | Writing · 40            | Market, wages and household budgets                       |
| **Forestry**            | Pottery · 35            | Regrowth rate +20%                                        |
| **Sanitation**          | Cisterns · 45           | Clinic                                                    |
| **Antiquity • Ledgers** | Currency · 70           | Show district budgets and allow a 20% income tax band     |
| **Academy**             | Writing · 80            | School knowledge +50%                                     |
| **Crop rotation**       | Irrigation · 80         | Dry-season farm penalty falls from 40% to 20%             |
| **Guilds**              | Roads + Currency · 85   | Workshops reach farms two cells away at double inputs     |
| **Archives**            | Academy · 90            | Preserve learned projects after collapse in campaign mode |

## Eight policy controls

Start with food reserve at 15 days (0/15/30), ration at 100% (80/100), forest floor at 20% (0/20/40) and open immigration (open/closed). Rationing creates unmet need. A reserve prevents sale but always allows emergency meals.

Unlock tuition grants with Currency (0/5 coins per student per month), market fee with Currency (0/5%), income tax with Currency (0/10%, adding a 20% band with Ledgers) and extraction permits with Forestry (one or two active camps). Apply changes next dawn. Show the budget effect before confirmation.

After Currency, households buy food from the hall at the market price, starting at 0.6 coin. At each day close the hall pays that day’s food receipts back out as wages, shared by effective labor, so a typical worker earns about 1 coin a day and wages can never outrun the hall’s income. Income tax and market fees fund a separate treasury, which pays tuition grants and other transfers only from uncommitted funds. Coins circulate; only logged sources and sinks change the total.

# 05 Crises, victory and recovery

## The dry season benchmark

On Aurel, warn on day 331 and reduce farm yield by 40% on days 361–450 inclusive. Open immigration fills the spare beds by day 60, so 24 residents eat 24 food a day while one neutral farm falls from 24 to 14.4. The 90-day gap is 864 food. A village that took no action enters the dry season with about 680 food and misses about 184 meals. Show the gap alongside current stores. A dock closes the gap while drawing three scarce workers away from other work.

In free play, use the following conditional event pool. Check monthly, allow one new event per month and give each event a 12-month cooldown. Suppress competing random shocks during the benchmark.

| **Trigger group**     | **Event and proposed effect**                                                                                                                                                               |
|-----------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **Water and land**    | Drought: checked each year on day 331 with probability .15; cuts farm yield 20–50% for 90 days. Flood closes one river edge for 10 days. Rich soil raises one farm’s yield 15% for 30 days. |
| **Resource pressure** | Low fish halves dock cap for 30 days. Bare hillside reduces local farm yield 10% for 60 days. Forest renewal restores 10% of missing trees.                                                 |
| **People**            | Full beds prompt a housing petition. A skilled family asks to settle, bringing two adults with a trained trade. Unmet water needs double illness risk for 30 days.                          |
| **Discovery**         | A gifted student finishes a course 30 days early. A busy workshop saves one wood next cycle. A trading visitor offers 10 food for 5 coins.                                                  |
| **Institutions**      | Low trust prompts a hearing. A surplus funds an optional 20-food feast. A teacher offers one extra student place for 30 days.                                                               |

## Three ways to finish

In Antiquity, hold any one target for 360 consecutive days. Prosperity requires 35 residents, 30 days of food and 80% employment among job seekers and workers. Stewardship requires 80% of initial forest stock, 25 residents and 98% food coverage. Learning requires 12 discoveries, eight graduates of school courses and 90% water coverage. Use rolling 30-day coverage. Show streak resets and the exact failed condition.

## Failure leaves evidence

At zero residents, pause and show the last year of stock changes and departures. Offer a prior save or the same seed. Later campaigns retain ruins, founding records and archived knowledge. At 300 people the prototype stops arrivals and births with a visible scope notice.

# 06 Interface and interaction

## A map the player can read at a glance

Use an orthographic, rotatable low-poly diorama. Warm roofs identify homes, blue channels indicate water and striped fields mark farms. Use motion sparingly. At distant zoom, replace individual walkers with route density. At close zoom, show carried goods and working tools.

| **Surface**    | **Displayed information**                                                                                            | **Primary interaction**                                                    |
|----------------|----------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------|
| **Top strip**  | Day, population, food days, water days, treasury, clock                                                              | Open ledger or change speed. Show critical needs first on narrow displays. |
| **Map**        | Selection outline, build preview, workers and routes                                                                 | Tap to inspect, drag to pan, pinch or wheel to zoom. Rotate in 60° steps.  |
| **Build tray** | Affordable projects, locked requirements and job counts                                                              | Select, preview on a cell, confirm. Escape or back cancels.                |
| **Inspector**  | Citizen motives, facility inputs or district flows                                                                   | Pin subject, follow route or open a linked cause.                          |
| **Chronicle**  | Dated changes with subjects, evidence and bookmarks                                                                  | Filter by family or system. Jump to the location or a saved branch.        |
| **Laboratory** | Recorded population, economy, wealth, ecology, networks, stability and mobility. Forecasts arrive in a later update. | Compare periods and export selected series locally.                        |

## A shortage warning in context

“Food will run out in 12 days at this rate. The dry season cut the east farm’s harvest by 9.6 per day. The dock has three vacancies.” Offer View jobs, Inspect harvest and Remind tomorrow. Show “stores growing” when net usage is zero or negative. Distinguish time to empty from days of gross consumption.

## Art style sheet

Build every model from simple, flat-shaded shapes with no textures; the faces carry the detail. Keep one palette across the island: warm roofs for homes, blue for water, gold stripes for farms, grey for stone and deep green for forest. Use soft, short shadows that never hide a neighboring cell. Keep proportions slightly toy-like, so a worker stays visible beside a farm at mid zoom. A building in an awkward spot should still look intentional. Record the palette, shapes, lighting and proportions on one reference sheet before Phase 1 art begins.

## State you can see

A newcomer should read the village’s health from the diorama before opening any panel. Every visual state below also appears as text in the inspector, so neither color nor animation carries it alone.

| **Condition**                  | **What the diorama shows**                                             |
|--------------------------------|------------------------------------------------------------------------|
| **Idle or short-staffed farm** | Unworked rows, fewer figures, tools leaning on the fence               |
| **Low food stores**            | Sacks at the hall and granary visibly shrink; empty crates by the door |
| **Household short of staples** | Cold chimney by day and no lamp at night                               |
| **Sick resident**              | The figure stays home; a cloth hangs on the door                       |
| **Dry season**                 | Paler fields, a lower river and cracked soil on farm tiles             |
| **Falling fish stock**         | Fewer fish shadows and gulls near the dock                             |

## Explaining cause and effect

Follow three rules. Show the right information at the moment it matters. Let every number answer why it changed. Keep actions apart from information: panels explain, buttons act.

**Explanation cards.** Highlighted terms open explanation cards that nest. “Food will run out in 12 days” leads to the dry season’s −9.6 a day, which leads to the east farm’s staffing. On desktop a card opens on hover and locks on click; on touch it opens on tap inside the bottom sheet, with a back control.

**Overlays follow panels.** Opening a panel switches the map to its overlay, so no overlay hides behind a hotkey: the food ledger tints farms by output, the job board outlines vacancies and the water panel shows coverage. Naming a place, building or citizen in any text highlights it on the map.

**Useful empty states.** Every empty panel says what is happening, why, and what to do next.

**Shape language.** Hexagons are the interface’s shape: build tray tiles, selection outlines, overlay cells and the map legend. Circles are reserved for citizens. Show the interface style to the greybox testers, not after Phase 6.

## Access and feedback

Use a bottom sheet on phones and a side panel on desktop. Support keyboard traversal, Enter to confirm, Space to pause and an equivalent list of cells. Target 44-pixel touch controls, scalable text, reduced motion and text alongside color. Body text has at least 4.5:1 contrast and large text 3:1; the high-contrast mode reaches 7:1. Overlays pair color with hatching or icons. Every keyboard and mouse action can be remapped. Announce major events once. Provide captions for warning bells and separate music and ambience sliders.

**Phones.** Phones play in portrait and landscape. In portrait the top strip shows only day, food days and water days, and the build tray scrolls under one thumb. A Find control points to a pinned citizen, idle workers or the cause of the current warning.

**Rendering budget.** Render buildings, trees and walkers with instancing and keep each frame under 100 draw calls on touch devices. Use the WebGL renderer until WebGPU matches it on midrange phones. Civilarium_TDD section 10 holds the frame-rate targets.

# 07 History as a playable experiment

## A founder’s story

A pinned citizen card shows age, home, household, occupation, needs, education and the last three choices. Display the strongest two influences on each choice. Family links persist after death. A death closes the biography and offers to follow a descendant or student.

A chronicle entry must have a record behind it. “Elara left East Farm for the school” comes from a job change. “Food output fell the next day” comes from the ledger. Attribute a quantity to her departure only when a controlled calculation isolates the staffing effect.

## Compare two futures

| **Step**         | **Player action**                                                            | **Evidence shown**                                                               |
|------------------|------------------------------------------------------------------------------|----------------------------------------------------------------------------------|
| **1 • Bookmark** | Pause on day 330 and name the save Before the drought.                       | Seed, rule version, stocks and household count.                                  |
| **2 • Branch A** | Continue with a single farm and no new construction.                         | Food trough, missed meals, migration and recovery date.                          |
| **3 • Branch B** | Return to day 330 and fund a dock.                                           | Construction cost, actual hires, fish depletion and food trough.                 |
| **4 • Compare**  | Align both runs at day 450.                                                  | Delta in coverage, timber, population and knowledge. Flag changed settings.      |
| **5 • Forecast** | After the Laboratory update, repeat with varied future weather in free play. | Show sample size, horizon, uncertainty and the share of paths that missed meals. |

## Three views of the same world

Casual shows warnings and actions. Strategist adds trends, budgets and route congestion. Scientist exposes equations, units, distributions and model version. Editing parameters creates a labeled sandbox branch. No view alters simulation difficulty.

## Beyond the island

Expand through Kingdoms, Industrial, Modern, Intelligence and Transcendence. Each era introduces a new constraint, respectively regional trade, fuel, service capacity, job displacement and off-world logistics. Require a playable response to each constraint before adding another era. Zoned auto-development and pollution arrive with Industrial.

# 08 Playtests and release decisions

## What must be fun before expanding

Run the first test with eight newcomers, divided evenly between touch and mouse. Observe without coaching after the opening prompt. Collect local session summaries only with consent. These small samples guide revisions and cannot establish population-wide preferences.

Before that, run a greybox test with four newcomers once citizens and the food ledger work. Check only that players notice Elara’s move and that a passive village misses meals in the dry season.

| **Question**                         | **Proposed acceptance target**                                                               | **If the target is missed**                                                |
|--------------------------------------|----------------------------------------------------------------------------------------------|----------------------------------------------------------------------------|
| **Can players start?**               | Six of eight place a valid building within three minutes.                                    | Inspect failed placements and simplify previews before revising costs.     |
| **Do they understand the shortage?** | Six explain a cause and a remedy after the first drought.                                    | Show the food ledger beside the warning and repeat with fresh players.     |
| **Does anyone remember Elara?**      | Five recall a citizen and one choice at session end.                                         | Keep the portrait pin visible and link job changes to outcomes.            |
| **Is there a real choice?**          | Two distinct openings each win on at least 6 of 10 fixed seeds with scripted competent play. | Compare labor bottlenecks and tune dock yield or grain storage separately. |
| **Is the pace right?**               | Median first successful run lasts 20–30 active minutes.                                      | Separate time spent waiting from time spent comparing options.             |
| **Is replay meaningful?**            | Four voluntarily try a second opening or branch.                                             | Move the bookmark suggestion to the first consequential decision.          |

## Build order

First prove walking, construction and the dry-season ledger. Then add autonomous work and a functioning economy. Society and ecology complete the island scenario. Bookmarks and two-branch comparison ship with the island. Forecasts and rival societies follow once a replay can reproduce every recorded shortage.

## Decisions to revisit after the first test

Keep the one-crew queue unless it leaves long idle periods. Try a second work crew before increasing clock speed. If every strong opening uses a dock, compare fish regeneration and staffing costs. If education always wins, measure how long its graduates take to repay the lost labor.

# 09 Market position

Civilarium is a society sim, not a 4X. Players watch twenty named settlers build a village, then rerun its history to see what another choice would have changed. Big-studio Civilization-style releases drew mixed reviews, while small-team simulations and sandboxes, its real peers, keep loyal audiences.

## Where it sits

| **Dimension**   | **Crowded ground**                                                 | **Civilarium**                                   |
|-----------------|--------------------------------------------------------------------|--------------------------------------------------|
| **Scale**       | Global empires: Civilization VII, Europa Universalis V, Victoria 3 | One island, 20–40 named people                   |
| **Session**     | Campaigns of 10–50 hours                                           | Scenarios of 20–30 minutes                       |
| **Player role** | Ruler or god                                                       | Planner whose citizens can refuse                |
| **Explanation** | Tooltips and dense panels                                          | A ledger that names the causes of every shortage |
| **Replay**      | New seed, same rules                                               | Bookmarked branches compared side by side        |
| **Platform**    | PC first                                                           | Browser and touch from the first build           |

**Audience.** Systems players from Victoria 3, Banished and Timberborn who want to know why a village prospers or starves, and observers from WorldBox and Dwarf Fortress who enjoy watching lives unfold and changing the world to see what happens.

## Lessons we adopt

**Escalate after the first crisis.** Timberborn players find later droughts routine, so free play varies drought severity and adds a second hazard before Kingdoms.

**Eras add rules.** Eras unlock content and never reset progress; Civilization VII’s age resets are a common refund reason.

**Keep Casual self-sufficient.** Dense interfaces draw the most complaints in Victoria 3 and Songs of Syx; Casual must work without the ledger.

**Vary every run.** As in Islanders and Against the Storm, procedural islands and scenario modifiers ship with the island.

## Commercial decisions

**Hook and tags.** Bookmark before the drought, play both futures, see why they differ. Trailers and store copy lead with it. Tag Colony Sim, City Builder, Economy, Sandbox and Replay Value; avoid 4X and Civilization comparisons.

**Price and platforms.** Proposed \$12–15 on Steam, with the Aurel opening free in the browser. Decide on iOS after phase 6, not phase 9.
