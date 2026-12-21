# Civilarium — Phase 4 Build Plan: Society

**Draft for approval.** Plan for TDD section 12, Phase 4 only. No Phase 4 code is written until you approve it and its decisions. Write the Phase 5 plan when every item in the exit checklist below passes.

**Phase 4 goal:** the island has a society to read and to steer. Wealth spreads unevenly and the Gini panel shows by how much (M04). All eight policies of GDD section 04 work, each applied at the next dawn with its budget effect shown first. Households keep budgets. The chronicle tells the island's story from records. Events become eligible by their triggers, and the three victories of GDD section 05 can be held and lost.

**Exit evidence (from the TDD):** audit the Gini examples, liability handling and exact victory streak resets.

---

## Before writing code

The documents do not settle these. Each has a recommendation, and none is built until it is approved.

1. **What "liability handling" means.** The TDD's exit evidence names it, but no section defines a liability. The island budget says the treasury pays grants and transfers "only from uncommitted funds".
   *Recommended:* a liability is a commitment the treasury has made but not yet paid: tuition grants due at the next month close, and reserved construction materials. The treasury shows uncommitted funds = balance − commitments. A policy that would commit more than the uncommitted funds is refused at the command, and a commitment that can no longer be met at payment is cut in ID order and logged, never paid into a negative balance. The audit is a fixture: four student grants of 5 coins (the TDD's account table), then the same with only 15 uncommitted coins.
2. **Income tax and the payroll.** The TDD's table gives a 10-coin payroll at 20%: the worker keeps 8 and the treasury receives 2. The wage pool still pays out exactly the day's staple receipts.
   *Recommended:* tax is taken from each wage share at payment in the same transaction, rounded down to the hundredth for the treasury, so the worker keeps any remainder. The 20% band needs Ledgers. A11's "wages equal receipts" then reads as gross wages, and the fixture gains a tax case.
3. **Household budgets.** The TDD lists `budget` on the household. Phase 3 pools wallets at purchase and leaves `budget` at 0.
   *Recommended:* the budget is the household's month plan: its expected staple spending at today's price for its members, shown next to its pooled wallets and its gross monthly income. It is a view and a target, not a separate account, so no coin is counted twice. Private production (Phase 3 decision 4) stays out: households still buy only from the hall.
4. **Inheritance.** A dead citizen's wallet stays where it is (a `PHASE-4` mark), and a departing household takes its coins away through `external:departures`.
   *Recommended:* at death, the wallet moves to the other adults of the household in equal shares, with the remainder going to the lowest ID. With no adult left, it goes to the youngest member, and with nobody left, to the treasury. Each move is logged with cause `inheritance:<citizen>`.
5. **Trust (TDD section 06).** Trust is defined beside M10, but migration needs it now (a `PHASE-4` mark), and the "hearing" event triggers on it.
   *Recommended:* build trust in this phase. It moves 10% a month toward 0.5 × staple coverage + 0.3 × service access + 0.2 × paid wage share. Before Currency, the wage term is left out and the rest reweighted. Service access is the share of residents within a clinic's cover or with a school place in reach. Migration then counts trust below 0.35 as the TDD says. Show the three-month warning.
6. **The forest floor, extraction permits and Stewardship.** Both policies act on forest stock, which is M10 in Phase 5. Stewardship needs "80% of initial forest stock".
   *Recommended:* the controls exist and are saved, but they have no effect until Phase 5, and the panel says so. Stewardship is listed with the condition "forest stock arrives in a later version" and cannot be held. Prosperity and Learning work fully.
7. **Which events this phase builds.** The TDD gives Phase 4 "event eligibility" and Phase 5 "15 events". The GDD's pool has 15 events in five groups.
   *Recommended:* Phase 4 builds the monthly check, the one-new-event-a-month limit, the 12-month cooldown and the benchmark suppression, plus every trigger as a tested condition. Only events that touch Phase 4 systems fire: the housing petition, the skilled family, the gifted student, the trading visitor, the hearing, the feast and the extra student place. The rest are eligible but marked `PHASE-5` and logged as "not yet". Each event fires as a proposal the player accepts or declines, as GDD section 05 says.
8. **Victory streaks.** "Hold any one target for 360 consecutive days" in Antiquity, using rolling 30-day coverage.
   *Recommended:* each victory keeps its own streak, checked at day close after settlement. A streak starts only once Antiquity is open, resets to 0 on the first day any condition fails, and records which condition failed and by how much. "Employment among job seekers and workers" counts working adults over adults who work or seek work, leaving students and the retired out. Holding 360 days ends the campaign with the GDD's timeline and offers free play.
9. **Demolition (Phase 3 decision 12).** A quarter of the materials comes back. The hall is protected.
   *Recommended:* add a `Demolish` command. It needs a displacement preview first: who loses a job, a home or a school place. Workers become seekers at the next month close, and a household that loses its home looks for beds at once or leaves. The command adds to the public command format.
10. **The chronicle.** "A chronicle entry must have a record behind it."
    *Recommended:* the chronicle is a view over events and the ledger, never stored text. It has a fixed set of entry kinds: births, deaths, arrivals, departures, job changes, graduations, discoveries, policies, events, victories and first and last staple shortages. Each kind has one sentence template and a link to its record. No quantity is attributed to a person unless a controlled calculation isolates it (decision 11).
11. **Attributed quantities.** "Food output fell the next day" may cite a staffing change only when a controlled calculation isolates the staffing effect.
    *Recommended:* the only attributed quantity in Phase 4 is M02's labor term: output with the person's labor against output without it, everything else that day held fixed. It is computed for job changes at farms, docks and wells. Every other entry gives its record, not a cause.
12. **Water's price.** No document gives it (a Phase 3 reading). Phase 4 policies tax and fee the staples.
    *Recommended:* water stays free until you name a starting price. A price would change A11's wages, so it needs your number before it changes any fixture.
13. **Effects of Ledgers and Archives.** Phase 3 left these doing nothing.
    *Recommended:* Ledgers opens the 20% tax band and district budgets, shown as the household budget table. Archives stays `PHASE-6` (campaign collapse), and its card says so.
14. **Edge capacity (TDD M05).** "60 units an edge a day" is in no phase's tasks.
    *Recommended:* leave it out unless you want it here. Nothing on Aurel comes near 60 units on any edge, and it belongs with Phase 5's performance pass.

### A risk to know about

Income tax lowers take-home pay, and M09 scores income from expected wages. Wages already drift from 0.95 to 0.60 coins a day over a passive year, as households with no worker run dry. A tax will widen that, and inheritance changes who holds coins. The balance check (Task 11) must report wages and coverage with tax at 0, 10% and 20%.

---

## Tasks

### 1. M04 distribution
Gini over nonnegative citizen wallets, excluding the treasury, with wide integer sums and an O(n log n) sort. The Lorenz curve and gross monthly income are tracked apart. With n = 0 or a zero total, show no data and the reason.
**Done when:** [0, 0, 0, 100] gives 0.75 and [10, 10, 10, 10] gives 0, and the panel shows food coverage and mobility beside G.

### 2. Inheritance and household budgets
Decisions 3 and 4.
**Done when:** a death moves the wallet by the rule, with a logged cause, and coins stay constant across it; each household shows its month budget against its funds and income.

### 3. Policies: immigration, tuition grants and the market fee
Open and closed immigration; grants of 0 or 5 coins per student a month from uncommitted funds; the market fee as a 0 or 5% policy in place of the constant. Each applies at next dawn and shows its budget effect before confirmation.
**Done when:** closed immigration stops arrivals from the next month close; four grants of 5 move 20 coins; a fee of 0 lets a 20-coin sale pay the seller 20.

### 4. Income tax and liabilities
Decisions 1 and 2. A11 gains a tax case and A04 a no-fee case.
**Done when:** a 10-coin payroll at 20% gives the worker 8 and the treasury 2; commitments never exceed uncommitted funds; a commitment that cannot be met is cut and logged, and no account goes negative.

### 5. Forest floor and extraction permits
Decision 6: the controls and their saved state, with no effect yet.
**Done when:** the eight controls of GDD section 04 can all be set and are all replayed from the log.

### 6. Trust
Decision 5, with migration's trust term.
**Done when:** trust follows the formula on a scripted month, its reweighting holds before Currency, and three months below 0.35 raise the warning.

### 7. Event eligibility
Decision 7.
**Done when:** each of the 15 triggers is tested true and false; no month starts two events; a fired event waits 12 months; nothing fires on days 331–450 on Aurel.

### 8. Victories
Decision 8.
**Done when:** a scripted island holds Prosperity for 360 days and wins; another fails one condition on day 359 and resets to 0, naming the condition and the shortfall.

### 9. Demolition
Decision 9.
**Done when:** demolishing a staffed farm returns a quarter of its materials, shows the preview first, and leaves no citizen assigned to a building that no longer exists.

### 10. The chronicle
Decisions 10 and 11.
**Done when:** every entry links to its record; Elara's move to the school reads as a job change with its labor effect; filtering by family or system works with the keyboard alone.

### 11. Balance check
Run 100 seeds for each of the three openings at tax 0, 10% and 20%. Report wages, Gini on day 450, staple coverage and the days each victory is held.
**Done when:** the spread is reported, not tuned.

### 12. Phase 4 exit run
**Done when:** every item in the exit checklist passes.

---

## Out of scope for Phase 4

M10 and the stocks of fish and forest, renewables, the effects of the forest floor and permits, the eight Phase 5 events, capital wear and energy, edge capacity, private production, branches and bookmarks, the Laboratory, rivals, sound and packaging. If a task seems to need one of these, hard-code it and add a note for the phase that owns it.

---

## Exit checklist

- [ ] The two Gini examples of TDD M04 pass exactly
- [ ] Liabilities never exceed uncommitted funds, and an unmeetable commitment is cut and logged, in a fixture
- [ ] Victory streaks reset exactly on the first failed day and name the failed condition
- [ ] All eight policies apply at the next dawn and replay identically at 1×, 5× and 20×
- [ ] A01–A07 and A11 still pass in CI, A11 with tax
- [ ] Every chronicle entry has a record behind it
- [ ] Phase 5 plan written
