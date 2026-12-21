# Civilarium — Phase 3 Build Plan: Economy

**Approved, with every recommended decision.** Plan for TDD section 12, Phase 3 only. Write the Phase 4 plan when every item in the exit checklist below passes.

**Phase 3 goal:** the island earns its choices. Output follows M02 instead of fixed recipes. Research turns 0.25 knowledge a day into the fifteen discoveries. Currency brings wages, a market for staples and household budgets. The opening decision of GDD section 01 is real: research Writing toward the school, research Pottery toward a granary, or open a dock.

**Exit evidence (from the TDD):** M02 replaces the fixed recipes. Pass A02–05 and A11. Every stored good has a source and a sink.

---

## Before writing code

The documents do not settle these. Each has a recommendation, and none is built until it is approved.

1. **Exponents for the other recipes (M02).** The TDD gives α/β/γ/δ only for the farm (.10/.55/.35/0) and the quarry (.30/.30/.40/0), and a reference case for industry. The well, lumber camp, dock, school and workshop have none.
   *Recommended:* labor only, β = 1, for the well, lumber camp, dock and workshop. A worker at full ramp and skill 1.0 then makes exactly today's output, and a newcomer makes less. I draft the table in `content`, and you approve it as you did the benefit table.
2. **Capital and energy (C and E).** No document says what serviceable capital is before industry, and nothing yet makes energy.
   *Recommended:* C/C₀ = 1 and E/E₀ = 1 for every Phase 3 building, so only L and R move output. Mark it `PHASE-5`, where wear and repair belong with the performance pass.
3. **Resource quality (R).** The quarry's seams are finite (GDD section 03). Fish and forest stocks are M10, in Phase 5.
   *Recommended:* build quarry seams now. R is the share of a seam left, and each rock cell starts with a seam the content table sets. Fish and forest R stay at 1 until Phase 5. "Stops at reserve" for the lumber camp and the forest floor policy wait with them.
4. **What the market trades.** M03 prices staples, and the hall offers only the residents' daily need. A04 needs one 20-coin private sale with a 5% fee, but no document says what a household could sell.
   *Recommended:* in Phase 3 the market trades food and water only. The hall sells, and households buy. A04 is tested with a scripted sale between two households through the same matching and fee code. Private production waits for Phase 4's household budgets.
5. **Which policies arrive now.** The TDD puts "reserve controls" in Phase 3 and "eight policies" in Phase 4. A04 needs the 5% market fee.
   *Recommended:* Phase 3 builds the food reserve (0/15/30 days) and the ration (80/100%) controls, with their command. This changes the public command format, so it needs your approval. The market fee is a fixed 5% constant until the fee policy arrives in Phase 4. There is no income tax, so A11 runs at a tax of 0.
6. **Income in job choice (M09).** Phase 2 scores income the same for every job until wages exist (decision 3).
   *Recommended:* after Currency, the income benefit of a job is its expected daily wage after the hire, as the job board shows it, divided by twice the median wage and capped at 1. Before Currency it stays at 0.5 everywhere.
7. **How mobility works with job choice (M08).** M08 draws a training or job opportunity yearly, and "utility determines acceptance", which is M09.
   *Recommended:* once a year, at each adult's birth month close, M08 draws one opportunity from their class row. M09 then scores it against staying, with the usual switching cost. Observed transitions are reported apart from proposed ones. A05 tests the proposals alone.
8. **Paving (Roads).** Roads halves travel cost on paved edges, but the GDD gives no cost or command for paving.
   *Recommended:* Roads paves every path at once, the existing ones and every later one, at no cost. A paving project can come later if playtests ask for it.
9. **Effects that belong to later phases.** Forestry (regrowth), Ledgers (budgets and the 20% tax band) and Archives (campaign collapse) act on systems not yet built.
   *Recommended:* all fifteen can be researched, so the eras unlock as the GDD says, but these three do nothing yet. They are marked `PHASE-4` or `PHASE-5`, and their research card says so.
10. **The school from day 1.** Phase 2 opened the school before Writing (decision 1).
    *Recommended:* the school needs Writing again. A Phase 2 save that already has a school keeps it, and its RULES_VERSION changes as usual.
11. **Commands for research.** The player queues one project and may change it without losing points.
    *Recommended:* one command, `SetResearch`, naming the project or none. Points stay with each project. This adds to the public command format.
12. **Demolition.** GDD section 03 describes it, with a quarter of the materials back, but no phase owns it.
    *Recommended:* leave it out of Phase 3 and give it to Phase 4, with displacement previews, since it moves households.

### A risk to know about

A02 must still pass when M02 replaces the fixed farm. Aurel's founding farm has no river frontage, so its 24 food at L = 4 is unchanged. However, the dry season enters through A as a weather factor, not as `dryYield`, so that change needs its own check against 14.4 food. Crop rotation then moves the dry-season penalty from 40% to 20%, which changes the drought benchmark for any player who researches it.

---

## Tasks

### 1. M02 replaces the fixed recipes ✅
The Cobb–Douglas form with hard limits: Y = min(Y*, free storage, available inputs). The exponent table is approved under decision 1. Terrain, weather and discoveries enter through A.
**Done when:** A02 and A03 pass, a farm with river frontage makes 30, and the founding farm with three average workers makes about 20.49 before modifiers.

### 2. Quarry seams ✅
Each rock cell holds a finite seam. Quarry output falls with what is left, and a worked-out quarry says so.
**Done when:** a seam runs out on the day the arithmetic says, and every stone taken is in the ledger.

### 3. Knowledge and research ✅
The hall makes 0.25 knowledge a day, the school 2, and a graduation 5, all on a knowledge ledger. Add `SetResearch` (decision 11) and the three eras.
**Done when:** Writing completes on the day the knowledge ledger predicts. Changing projects keeps the points. Settlement opens after three Dawn discoveries.

### 4. The fifteen discoveries ✅
Each has its effect: Tools, Pottery, Nets, Cisterns, Writing, Roads, Irrigation, Currency, Forestry, Sanitation, Ledgers, Academy, Crop rotation, Guilds and Archives. Three wait for later phases (decision 9).
**Done when:** each effect has a test that changes one number by the amount the GDD states.

### 5. The new buildings ✅
Build the granary, market, workshop and clinic, which makes twelve buildings in all. The workshop uses 1 wood and 1 stone a day for up to three adjacent farms. The clinic halves excess illness for 24 residents.
**Done when:** every building can be placed only after its discovery, and its inputs and outputs balance in the ledger.

### 6. Currency, wages and the treasury ✅
Wallets, the wage pool and the treasury follow TDD section 06. Households pool their wallets.
**Done when:** A11 passes. Total coins stay constant to the hundredth for 360 days, each day's wages equal that day's staple receipts, and no balance goes negative.

### 7. The staple market and the reserve ✅
M03 sets the price of food and water. The hall offers the daily need above the reserve, and emergency staples are granted from the reserve at day close. Add the reserve and ration controls (decision 5).
**Done when:** A04 passes, and the food price stays at 0.6 while every household can afford its need.

### 8. Wages in job choice ✅
The income term uses the expected wage (decision 6), and the job board shows it.
**Done when:** a job that pays more draws a worker who would otherwise stay, and the card names income as the reason.

### 9. M08 mobility ✅
Yearly opportunity draws by class, from trailing income, with acceptance by M09 (decision 7).
**Done when:** A05 passes, and observed transitions are reported next to proposed ones.

### 10. Research, budget and market in the interface ✅
Add a research panel, a budget panel with wages, treasury and prices, the price in the food panel, and the reserve controls. Overlays follow panels (GDD section 06).
**Done when:** the opening decision of GDD section 01 can be made, and its cost read, from the keyboard alone.

### 11. Balance check ✅
Run 100 seeds for each of the three openings: Writing first, Pottery first and the dock first. Report meals missed in the dry season, residents on day 450 and the day Elara first teaches.
**Done when:** the spread is reported, not tuned, and the three openings differ in at least one reported number.

### 12. Phase 3 exit run
**Done when:** every item in the exit checklist passes.

---

## Out of scope for Phase 3

Income tax and the other Phase 4 policies, demolition, private production, M04 and the Gini panel, the chronicle, events and victories, M10 and the stocks of fish and forest, capital wear and energy, branches, the Laboratory, rivals, sound and packaging. If a task seems to need one of these, hard-code it and add a note for the phase that owns it.

---

## Exit checklist

- [x] A01–A07 and A11 pass in CI (A05 and A11 for the first time)
- [x] M02 has replaced every fixed recipe; no `PHASE-3` mark remains
- [x] Every stored good, knowledge and coin has a logged source and sink
- [x] Replays with money give identical hashes at 1×, 5× and 20×
- [x] The three openings of GDD section 01 each reach the dry season with a different result
- [ ] Under 100 draw calls; 60 fps on the test Mac
- [x] Phase 4 plan written (draft, `Civilarium_Phase4_Plan.md`, awaiting approval)
