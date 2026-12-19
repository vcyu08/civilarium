# 01 Engine boundaries

Build a deterministic TypeScript simulation that runs headlessly in tests and inside a browser worker during play. The same command log must drive the visible game, historical replay and the reference forecast. Civilarium_GDD defines the content and player experience.

## Module ownership

| **Package**     | **Owns**                                                                 | **Permitted dependencies**               |
|-----------------|--------------------------------------------------------------------------|------------------------------------------|
| **contracts**   | Branded IDs, commands, events, units and save schemas                    | No browser or engine dependencies        |
| **content**     | Validated terrain, recipes, technologies, policies and test seeds        | Contracts only                           |
| **sim-core**    | Clock, random streams, entity stores, ledgers, reducers and state hashes | Contracts and immutable content          |
| **sim-systems** | Population, jobs, production, exchange, ecology and institutions         | Core read views and transaction builders |
| **runtime**     | Worker protocol, checkpoints, IndexedDB adapter and migrations           | Core, systems and contracts              |
| **client**      | React controls, Three.js scene, overlays and input mapping               | Contracts and runtime messages           |
| **lab**         | Batch forecasts, branch differences and calibration                      | Headless engine and snapshot reader      |

## One path for changing the world

The React build tray sends PlaceBuilding with a tile and recipe. The worker validates technology, placement, resources and route against its current state. A successful transaction reserves materials and returns a queue ID. The map draws a translucent foundation until completion. A rejected command returns a reason and current revision without spending anything.

## Delivery sequence

Use Vite for the browser shell and a separate headless runner for fixtures. Keep rendering independent of the clock. Plan Capacitor and Tauri packaging only after browser performance and save portability pass. No server, paid inference or network connection is required for the core loop.

Sections 02–03 define storage and execution. Sections 04–09 specify models and forecasting. Sections 10–12 cover persistence, validation and delivery.

Model index: M01 logistic growth, M08 Markov mobility, M09 agent decisions, M13 migration, M14 skill and education and M15 illness (section 04); M02 production and M03 market response (section 05); M04 distribution and M07 cooperation (section 06); M05 graphs and M06 cellular automata (section 07); M10 coupled stocks and M12 strategy search (section 08); M11 paired Monte Carlo (section 09).

# 02 Data contracts and units

Use integer entity IDs that never recycle within a branch. Store money in hundredths of a coin and commodities in thousandths of a unit. Keep births, deaths and jobs integral. Use integer days and quarter-day ticks. Rate fields declare their time basis. Reject nonfinite or unsafe integers at boundaries.

| **Record**       | **Required fields and types**                                                                                                                                                                  |
|------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **World**        | schemaVersion, rulesHash, seed and branchId as strings. tick, nextId, revision and lastSequence as integers. Entity stores, scheduled effects and ledgers.                                     |
| **Tile**         | id, axial q and r, terrain enum, height, soil, moisture, forest, fish, ore, buildingId or null, revision and six neighbor IDs or null.                                                         |
| **Citizen**      | id, birthDay, householdId, parentIds, homeId, workplaceId, skill per trade, education level, ramp, illnessUntil, preference weights, need deficits, walletId, status, path and lastChoiceTick. |
| **Household**    | id, memberIds, dwellingId, budget, inventoryId and monthly consumption totals. Citizen wallets remain separate.                                                                                |
| **Building**     | id, type, tileId, revision, state, assignedIds, remainingDays, recipeId, inputStore, outputStore, linkIds and condition.                                                                       |
| **Edge**         | id, endpoints, mode, costMinutes, capacityByGood, occupiedSlots and disabledUntil. Graph has a version per layer.                                                                              |
| **Ledger entry** | tick, transactionId, source, destination, commodity, positive quantity, causeId and optional recipeId.                                                                                         |
| **Event**        | id, tick, kind, subjectIds, parentEventIds, measurements, location and templateVersion. A choice event stores its two largest utility terms. Store facts independently of localized text.      |
| **Branch**       | id, parentId, forkTick, snapshotHash, rulesHash, commandCursor and scenario flags.                                                                                                             |

## Example command

**PlaceBuilding { seq: 41, tick: 1320, tileId: 42, tileRevision: 3, recipe: "dock" }**

Validate tagged payloads at load and at the worker boundary. Reject duplicate IDs, broken references, cyclic research dependencies and negative costs. Keep derived indexes out of saves and rebuild in sorted ID order.

A command carries the revision of the tile or building it targets, not the world revision, so commands stay valid at 20×. The worker applies it at the first tick boundary after receipt.

# 03 Clock and transaction order

## Deterministic stepping

Advance exactly four ticks per day. A frame contributes elapsed time to an accumulator. Consume complete ticks at the selected speed and retain the fractional remainder. Limit catch-up work per frame. Display lag rather than dropping simulation steps. Reset the wall-clock baseline after a pause.

| **Stage**            | **Read and decide**                                                                                            | **Commit**                                                                                       |
|----------------------|----------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------|
| **Every tick**       | Sort commands by target tick and sequence. Reject stale edits. Evaluate due agents against a frozen view.      | Apply commands at boundary, then resolve job conflicts by score and stable ID. Advance travel.   |
| **Dawn**             | Expire effects, apply queued laws, start scheduled weather and complete construction and research.             | Update topology, reroute affected trips and reserve recipe inputs.                               |
| **Day close**        | Compute output from staffed work, terrain and inputs. Route deliveries, match trade and distribute essentials. | Post production and transfers, then consumption and waste. Update prices from attempted demand.  |
| **After settlement** | Measure shortages and update renewable stocks from the opening ecology buffer.                                 | Swap land buffers, update streaks, append causes and send deltas.                                |
| **Month close**      | Calculate demographic, illness and migration risks and job transitions. Evaluate eligible events.              | Resolve deaths, departures, births and arrivals in that order. Close payroll and grant accounts. |
| **Quarter / year**   | Measure inequality quarterly. Review class transitions and research effects annually where configured.         | Publish read-only indicators and checkpoint hashes.                                              |

## Conflict and rounding rules

Process dawn before the first agent evaluation of the day. A worker’s contribution is scaled by commute share (M05). Floor each output to milliunits and carry the remainder in the building’s accumulator. Assign a scarce good proportionally, then distribute residual milliunits by largest fractional remainder and ID. Record unmet demand separately. Reject a transaction if any account would go negative. Record explicit external sources and sinks for every creation and loss.

## Randomness

Key a counter-based generator by seed, system, tick, subject and draw index. Use separate domains for weather and decisions. Omit branch ID for paired trials. Sort all reductions. Pin the generator and numeric implementation to the rules version. Sim-core never calls Math.exp, Math.pow or Math.log; it uses pinned in-house versions tested bit-for-bit on V8, JavaScriptCore and SpiderMonkey.

# 04 People and carrying capacity

## M01 Logistic growth

Let F and W be trailing 30-day average delivered food and water per day before consumption, including accessible production diverted by full storage. Let f and w be daily needs and H usable beds. Seed missing history from initial staffed capacity.

**K = min(F/f, W/w, H) • annual target ΔP = rP(1 − P/K)**

With r = 0.04 per year, P = 20 and K = 24, the unconstrained expectation is +0.133 people per year. Treat this as a target for natural change. Migration follows M13. At K = 0 suspend births, use shortage mortality and avoid division. At P = 0 stop the run.

Set baseline annual death hazard d = 0.015. For g = r(1 − P/K), set birth intensity max(0,d+g) and death hazard max(d,−g). Add age and unmet-need effects afterward. Convert each annual hazard h to monthly probability 1 − exp(−h/12). Allocate expected births across eligible adult households by available housing. Apply each event once. Caps, eligibility and random draws change realized growth.

## M09 Agent decisions

**Uᵢ(a) = Σⱼ wᵢⱼ bⱼ(a) − travel − switching cost + εᵢₐ**

Normalize benefits and nonnegative weights to \[0,1\] and weights to sum one. Score security, income, learning, relationships and creativity. Filter unreachable jobs, missing qualifications and full seats. Penalize travel by 0.02 per edge and job changes by 0.08. Use keyed noise in \[−0.01,0.01\]. Reconsider jobs monthly or after closure. Recheck food, rest and routes every six hours.

## M08 Markov mobility

Use annual lower/middle/upper proposal rows (0.75,0.23,0.02), (0.12,0.78,0.10), (0.03,0.17,0.80). Multiply upward proposals by 1 + education/3, mask unavailable opportunities and normalize. If no option remains, stay. Draw a training or job opportunity. Utility determines acceptance. Class is measured from trailing 12-month income: below 0.6 of the median is lower and above 1.6 is upper, so a draw cannot create wealth. Mobility starts with Currency. Report observed transitions separately.

## M13 Migration

With open immigration, one household of one adult and one child arrives at month close when at least two beds are free, stores hold 30 days of food at current population and trailing 30-day water coverage is at least 100%. Each household departs with monthly probability 0.05 per consecutive month of staple coverage below 90% or trust below 0.35, capped at 0.30. The arriving adult brings 10 coins, logged as an external source. Closed immigration stops arrivals only. On Aurel a passive village reaches 24 residents by day 60 with five job seekers, enough to staff a dock or a second farm but not both.

## M14 Skill and education

Each adult has a skill in \[0.5, 1.5\] per trade. Effective labor L sums skill × ramp × commute share over workers. Ramp starts at 0.6 for a worker new to a facility, or 0.8 for a graduate of that trade, and rises 0.1 per 30 days to 1.0. On Aurel, Elara farms at 1.3 and her three partners at 0.9, so the founding farm has L = 4 and yields exactly 24.

A school course takes 180 student-days with at least one teacher present. Graduation adds 0.3 to the chosen trade’s skill, capped at 1.5, raises education one level (0–3) and adds 5 knowledge. A quantity attributed to one worker’s move is Y(L) − Y(L without that worker).

## M15 Illness

Each resident falls ill with monthly probability 0.01, doubled while trailing 30-day water coverage is below 100% and raised by 0.02 while food need is unmet. Illness lasts 10 days without work or study and ends in death with probability 0.02. Clinic coverage halves the risk above 0.01.

# 05 Production and exchange

## M02 Cobb–Douglas with hard recipe limits

**Y\* = Y₀ A (C/C₀)ᵅ (L/L₀)ᵝ (R/R₀)ᵞ (E/E₀)ᵟ**

C is serviceable capital, L effective worker-days (M14), R accessible resource quality and E available energy. Divide each by the recipe’s positive reference value. Skip zero-exponent factors. Missing essential inputs give zero. A includes terrain, discoveries, weather and linked bonuses. Restrict output to storage, labor rules and feasible inputs.

**Y = min(Y\*, free storage, minⱼ availableⱼ / inputPerUnitⱼ)**

| **Recipe**          | **α / β / γ / δ**     | **Reference case**                                                          |
|---------------------|-----------------------|-----------------------------------------------------------------------------|
| **Farm**            | .10 / .55 / .35 / 0   | 24 food at L = 4. Three average workers yield about 20.49 before modifiers. |
| **Quarry**          | .30 / .30 / .40 / 0   | 3 stone at two workers, limited by remaining seam.                          |
| **Industry, later** | .35 / .35 / .15 / .15 | One machine requires 5 steel, 2 copper, 10 energy and 8 labor hours.        |

## Reference ledger for Aurel

Farm output = 24 × (L/4)^0.55 × (1 + river bonus + irrigation bonus) × weather × workshop. A neutral, unlinked farm with L = 4 yields 14.4 during drought. Passive play on Aurel reaches 24 residents and 680 food before the drought, so day 90 closes at 680 + 90 × (14.4 − 24) = −184: stores empty on day 431 and 184 food goes unmet. Freeze migration, births, deaths and alternate sources for this fixture. Only irrigate after reserving four surplus water units.

When the hall holds under 20 wood, each idle adult gathers 0.25 wood daily, logged as an external source.

## M03 Market response

**p′ = clamp(p exp\[λ(D − S)/(D + S + ε)\], 0.1p₀, 10p₀)**

Use λ = 0.12 daily, ε = 0.001 unit and p₀ = 0.6 coin for food. Measure affordable attempted orders D and offered stock S before matching. For staples the hall offers each day only the residents’ daily need, capped by stock above the reserve, so a full granary does not drive the price down. If both vanish, keep p. Match highest bids to lowest asks at the posted price, then by sequence. Transfer goods, cash and fees atomically. Before Currency, distribute from public stores. Afterward protect the emergency reserve and grant unmet staple needs from it at day close.

# 06 Wealth and institutions

## M04 Distribution and solvency

Sort n nonnegative citizen wallet balances x in ascending order with i starting at one. Exclude the treasury. Report this measure as liquid wealth. Track gross monthly income separately. With n = 0 or a zero total, show no data and the reason.

**G = 2Σ(i xᵢ)/(n Σxᵢ) − (n + 1)/n**

For \[0, 0, 0, 100\], G = 0.75. For \[10, 10, 10, 10\], G = 0. Construct the Lorenz curve by plotting cumulative wealth share against i/n from the origin. Use wide integer sums and an O(n log n) sort. Report food coverage and mobility next to G so the user can interpret concentration.

## The island budget

After Currency the hall keeps two accounts. The wage pool receives each day’s staple sales and, at day close, pays all of it out to that day’s public workers in proportion to effective labor (M14), so it never holds a balance and can never go negative. At 24 residents, 14 workers and food at 0.6, a worker of average skill earns about 1 coin a day. A new vacancy reserves nothing; the job board shows the expected daily wage after the hire. The treasury starts with the 200 public coins and receives income tax, market fees and the hall’s surplus sales to traders. Grants, tuition and purchases from traders are paid only from its uncommitted funds.

Households pool their members’ wallets to buy staples at the market price, so wages return to the hall each day. A household that cannot afford its need draws emergency staples from the reserve (M03). The total changes only through logged sources and sinks.

| **Account event**          | **Debit source**        | **Credit destination**                  |
|----------------------------|-------------------------|-----------------------------------------|
| **10-coin payroll at 20%** | Wage pool pays 10 gross | Worker keeps 8, treasury receives 2     |
| **20-coin sale at 5% fee** | Buyer pays 20           | Seller receives 19, treasury receives 1 |
| **Four student grants**    | Treasury commits 20     | Four student wallets gain 5 each        |

## M07 Cooperation

Two communities choose conserve or extract at each annual water review. Payoffs for CC, CE, EC and EE are (4,4), (1,6), (6,1) and (2,2). Treat these as strategy scores. Debit physical water separately from one shared stock, capping withdrawals proportionally.

Update perceived trust as 0.8 × prior + 0.2 × last cooperation indicator, starting at 0.5. Compare discounted returns Σ δᵗuₜ for reciprocal and fixed strategies with δ = 0.9 over 20 rounds. In a single round extraction wins against either action. Repeated cooperation can outperform repeated extraction. Expose both histories in treaty details.

# 07 Routes and living terrain

## M05 Graphs

Use integer axial cells with max(abs(q),abs(r),abs(q+r)) ≤ 5. Count = 1 + 3r(r+1) = 91. Give cells stable IDs sorted by r then q. Paint terrain from seeded fields, connect the start and validate placement. Retry at most 16 derived seeds, then use the built-in Aurel layout and report the fallback.

**d(a,b) = (abs(Δq) + abs(Δr) + abs(Δq + Δr))/2**

Route walkers with A\* and a heuristic of hex distance times minimum edge cost. Walking costs 10 minutes per path edge and 5 on paved edges. Workers have a nine-hour day, so commute share = min(1, (540 − round-trip minutes)/480). Edges that cross a river need a bridge. Break ties by cell ID. If ports introduce shortcuts, use Dijkstra or a proven lower bound. Cache by endpoints, mode and topology version.

| **Transport**         | **Algorithm**                                                                   | **Failure behavior**                                                       |
|-----------------------|---------------------------------------------------------------------------------|----------------------------------------------------------------------------|
| **Staple delivery**   | Shortest feasible route, 60 units per edge daily. Reserve capacity by priority. | Carry forward undelivered orders. Goods remain at origin until dispatched. |
| **Later utilities**   | Maximum flow from supply nodes to service nodes.                                | Display unserved demand and saturated edges.                               |
| **Trade diagnostics** | Connected components after topology change. Sample betweenness on demand.       | Mark isolated homes and reroute only affected travelers.                   |

## M06 Cellular automata (later campaigns)

Read a frozen land array monthly and write a second array. For each vacant zoned cell let n be its developed neighbor count and h normalized unmet housing. Eligible cells require path access, water, pollution below 0.4 and permission.

**p(develop) = clamp(0.08n + 0.30h − 0.15, 0, 0.6)**

A successful draw produces a funded construction proposal. During the prototype the player confirms it. Later, auto-build can approve within a voted budget. Resolve competing proposals by score then ID. Never create buildings without paying.

For diffusion, compute every flow from the frozen array, then move 0.08 times the concentration difference across each undirected edge once per day. Subtract exactly what the neighbor receives. Use sealed coasts unless an explicit outflow is logged. Reverse the iteration order in tests.

# 08 Stability and adaptive rivals

## M10 Coupled stocks and feedback

Track people, available resources, wealth, happiness, environment, knowledge and trust. Happiness is the mean share of food, water, bed and work-or-study needs met over 30 days. The state evolves as xₜ₊₁ = F(xₜ,uₜ,ξₜ), where u is the player’s policy and ξ is a keyed shock. The state vector summarizes the underlying accounts. Never integrate population or wealth a second time.

**R′ = clamp(R + aR(1 − R/B) − harvest, 0, B)**

Use opening R, habitat capacity B and daily regeneration a. Start fish at 800 of 1,000 with a = 0.08 and forest at 400 of 500 with a = 0.04. Limit harvest to available stock above the protected floor. B = 0 gives zero. Extinction needs an explicit reseeding event. Maximum sustained logistic increment is aB/4, or 20 fish and 5 wood daily.

## Why a second dock can fail

Two staffed docks request 30 fish per day. Even at peak regeneration the stock loses at least 10. Display the projected decline before approval. A player can change staffing or turn a dock off. A first dock with Nets requests 18, still below peak regeneration, but can exhaust a depleted stock below its recovery threshold.

Monthly trust moves 10% toward 0.5 × staple coverage + 0.3 × service access + 0.2 × paid wage share. Normalize components to \[0,1\] and omit unavailable terms with reweighting. Warn after three months below 0.35. Only actual loss of the population ends the island scenario.

## M12 Evolutionary strategy search

Encode eight \[0,1\] genes for research, conservation, trade, cooperation, farming, automation, services and risk. Project spending genes onto the feasible budget. Every five simulated years, evaluate 16 variants on eight common training seeds over ten years in the aggregate runner.

Preserve two elites, use tournaments of three, uniform crossover and 10% per-gene mutation by ±0.05 with bounds. Score normalized survival, welfare, ecology and output at weights .40/.25/.20/.15. Test the winner on eight held-out seeds. Adopt only if mean gain exceeds .02 without worse survival. Keep the incumbent on ties. Opponents see public information only.

# 09 Forecasts and alternate histories

## M11 Paired Monte Carlo

Fork an immutable checkpoint and choose 100, 1,000 or 10,000 paths over 10, 25, 50, 100 or 500 years. Start at 100 paths over ten years. A paired comparison uses the same trial index and exogenous random keys for every policy. Future decisions follow a named policy script. Never inspect the live future random stream.

| **Step**          | **Algorithm**                                                                                                                                                                                                                                                |
|-------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **1 • Prepare**   | Validate rules and available eras. Copy starting stocks and cohort counts. Hash scenario settings and policy scripts.                                                                                                                                        |
| **2 • Generate**  | Derive trial key from forecast seed and index. In free play draw every event in the live pool with its own trigger, cooldown and severity rules, including the yearly drought (probability .15, severity .20–.50). Scheduled scenarios override those draws. |
| **3 • Advance**   | Run exact ticks for reference jobs or monthly cohort updates for large batches. Split monthly steps at event boundaries. Stop at extinction and carry zero population forward.                                                                               |
| **4 • Aggregate** | Merge by trial index. Sort end values. For percentile q interpolate at (N−1)q between adjacent zero-based observations. Keep p10, p50 and p90.                                                                                                               |
| **5 • Compare**   | Report paired differences, extinction share, food shortfall and denominators. Exclude undefined per-capita outcomes and label survivor-only results.                                                                                                         |
| **6 • Present**   | Show seed, method, version, progress, canceled trials and elapsed time. Allow cancellation after each chunk. Discard incomplete pairs.                                                                                                                       |

## Sampling and approximation errors

For an estimated probability p, standard error ≈ √\[p(1−p)/N\]. At p = .5 and N = 10,000 this is .005, or half a percentage point. Use Wilson intervals at the boundaries. More trials cannot correct a biased model.

Group by age band, job, district and skill. Apply the same stock constraints and transition rates. Validate 100 paired reference paths on each of ten held-out worlds at ten years. Require median population error ≤5% relative to max(1, exact median) and absolute extinction gap ≤5 percentage points per world. Disable failed presets. Label longer horizons exploratory until separately checked.

# 10 Saves, rendering and scale

## Worker contract

UI sends Init, Queue, SetSpeed, Pause, Checkpoint, Restore and CancelJob. Worker returns Ready, Ack, Reject, Delta, FullState, Progress and Fault. Every packet carries session ID and revision. Apply deltas only to the matching base revision. Request FullState on a gap. Use transfer buffers with explicit ownership. A forecast uses a separate worker and a read-only copy.

## Durable state

Write a checkpoint every 30 days and before branching. Retain three rotating autosaves plus named saves. Store snapshot, content hash, log cursor and checksum in one IndexedDB transaction. Advance the active pointer only after validation. On quota failure keep the prior save, pause autosave and offer export.

Replay from the nearest valid checkpoint. Encode sorted IDs and explicit units in canonical bytes. Hash with SHA-256. Verify hash before migration, migrate one version at a time on a copy and validate again. Preserve unknown future versions untouched. Never silently substitute new balancing tables for historical ones.

## Scale targets

| **Population**   | **Representation**                                                             | **Verification**                                                                                                                                                  |
|------------------|--------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **20–300**       | Full island agents. Render instanced buildings and interpolate route segments. | Target 60 fps desktop and 30 fps touch. Keep input latency below 100 ms at p95.                                                                                   |
| **301–5,000**    | Later campaigns stagger individual work across ticks.                          | Keep p95 tick below 6 ms and every tick below 12.5 ms at 20×. Spread month-close work across the day’s four ticks. Reduce displayed speed if worker falls behind. |
| **5,001–50,000** | Group households and retain pinned people individually.                        | Subtract tracked citizens from cohorts before summing.                                                                                                            |
| **Above 50,000** | Regional cohorts, persistent biographies and sampled walkers.                  | Reconcile total money, goods and headcounts exactly at every conversion.                                                                                          |

## Client diagnostics

Profile 15-minute sessions at 1× and 20× on a recorded Mac and a midrange touch device. Log frame times, worker lag, save size and peak memory locally. Reduce particles, shadows and visible walkers first. Keep economic updates independent of camera position.

# 11 Verification and calibration

## Release fixtures

| **ID**             | **Setup**                                                | **Required result**                                                                                                                                                                                          |
|--------------------|----------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| **A01 • Island**   | Generate 1,000 seeds twice.                              | 91 unique cells, legal starting sites, reachable quarry and coast, identical hashes per seed.                                                                                                                |
| **A02 • Drought**  | Run days 361–450 with the frozen fixture in section 05.  | Stores empty on day 431 and exactly 184 food goes unmet. With one staffed dock, 1,166 food left and no unmet need.                                                                                           |
| **A03 • Labor**    | Remove one of four average workers for a day.            | Output falls to 24 × .75^.55 within .001. Ledger cites staffing change.                                                                                                                                      |
| **A04 • Trade**    | Repeat one 20-coin sale and resend its command.          | Only one exchange. Seller +19, buyer −20, treasury +1.                                                                                                                                                       |
| **A05 • Mobility** | Mask all destinations. Evaluate 10,000 seeded proposals. | All stay. Unmasked rows sum to one within 10⁻⁹.                                                                                                                                                              |
| **A06 • Terrain**  | Close the only bridge, then reopen.                      | No phantom deliveries. Routes restored on next graph revision.                                                                                                                                               |
| **A07 • Replay**   | Save at day 330, replay to 450 at all speeds.            | State hashes match. A canceled forecast leaves the parent unchanged.                                                                                                                                         |
| **A08 • Forecast** | Compare identical policies. Quantile sample \[0,10,20\]. | All paired deltas zero. Percentiles 2, 10 and 18.                                                                                                                                                            |
| **A09 • Ecology**  | Start fish at 500 with two docks.                        | After one day stock is 490. Reversing cell order changes nothing.                                                                                                                                            |
| **A10 • Recovery** | Corrupt newest save and exceed quota.                    | Prior checkpoint opens. Export available. No silent deletion.                                                                                                                                                |
| **A11 • Money**    | Run 360 days after Currency at default policies.         | Total coins constant to the hundredth. Each day’s wages equal that day’s staple receipts. Treasury and household balances never negative. Food price stays at 0.6 while every household can afford its need. |

## Balance experiments

Run 100 seeds across three scripts (farm first, dock first, school first). Sweep growth .02/.04/.06 yearly, drought loss .2/.4/.6 and price response .04/.12/.24 one variable at a time. Log survival, time to Antiquity, staple coverage, choice frequency and idle labor. Investigate any strategy winning over 80% of paired comparisons. A scripted passive player must miss meals in the Aurel dry season, and at least two of the three scripts must prevent it. On day 60 the passive village must hold 24 residents and five job seekers.

Run unit and replay tests per change, seeded sweeps nightly and device checks per release. Fail immediately on nonfinite state, orphan IDs, duplicate payments or unexplained stock changes. Archive failing seed, commands, rules hash and first divergent tick.

# 12 Phased implementation plan

Each phase ends in a playable build or a reproducible test artifact. Estimates should follow the first measured build. Ship the three-era island after phase 6 only if its playtests pass. Accessibility is built from phase 1 and audited before that release. Later laboratory and rival features can be released independently.

| **Phase**          | **Implementation and dependency**                                                                                                                                                                                 | **Exit evidence**                                                                                                     |
|--------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------|
| **1 • Island**     | Contracts, fixed ticks, seeded hex map, M05 routes, paths and bridges, placement, camera, food ledger and keyboard basics. Fixed farm and dock recipes stand in for M02, with founder skills hard-coded so L = 4. | Walk to a farm, construct a dock, pass A01–02 and replay a saved command.                                             |
| **2 • Citizens**   | M01, M09 and M13–15. Households, vacancies, skill, education, pins and founding biographies. M14 replaces hard-coded skills.                                                                                      | Observe a voluntary career change and its ledger cost. Reconcile births, arrivals and beds. Run the GDD greybox test. |
| **3 • Economy**    | M02–03 and M08, recipes, market, wages, reserve controls, 12 buildings and 15 discoveries.                                                                                                                        | M02 replaces the fixed recipes; pass A02–05 and A11. Every stored good has a source and sink.                         |
| **4 • Society**    | M04, eight policies, chronicle, event eligibility, household budgets and three victories.                                                                                                                         | Audit Gini examples, liability handling and exact victory streak resets.                                              |
| **5 • Ecology**    | M10, renewables, 15 events, recovery and performance pass.                                                                                                                                                        | A06 and A09 pass. Revise dominant strategies from the balance sweeps.                                                 |
| **6 • Branches**   | Immutable fork lineage, bookmarks, aligned two-branch charts, restore, save-migration UI and accessibility audit.                                                                                                 | A07 and A10 pass. Run the GDD newcomer test on touch and desktop.                                                     |
| **7 • Laboratory** | M11, reference runner, aggregate calibration, overlays and export.                                                                                                                                                | A08 and calibration thresholds pass before enabling large batches.                                                    |
| **8 • Rivals**     | M07, M12 and M06 development, shared water, reputation and held-out evaluation.                                                                                                                                   | Reproduce payoff table and prove no rival reads private future state.                                                 |
| **9 • Release**    | Campaign release: offline build, profiling, content freeze and packaging decision.                                                                                                                                | Pass full suite on touch and desktop. Restore prior-version saves and publish known limits.                           |

## First engineering milestone

Check in the Aurel seed, typed commands, the fixed farm recipe and a 90-day ledger test before creating the 3D map. Show the same remaining food in a browser inspector. This establishes one authoritative calculation shared by gameplay, tests and forecasts.
