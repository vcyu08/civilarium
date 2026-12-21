# Civilarium — Phase 2 Build Plan: Citizens

**Draft for approval.** Plan for TDD section 12, Phase 2 only. Write the Phase 3 plan when every item in the exit checklist below passes.

**Phase 2 goal:** the twenty settlers become people. Each has a home, a household, a skill, needs and a job they chose. Players can follow Elara, see why she leaves the farm, and read what it cost in the food ledger.

**Exit evidence (from the TDD):** observe a voluntary career change and its ledger cost. Reconcile births, arrivals and beds. Run the GDD greybox test.

---

## Before writing code

The documents do not settle these. Each has a recommendation, and none is built until it is approved.

1. **What opens the school.** The school needs Writing, and research arrives in Phase 3. Without a school, Elara has nowhere to go.
   *Recommended:* the school can be built from day 1 in Phase 2, marked `PHASE-3`. Its 2 knowledge a day also waits for Phase 3.
2. **How benefits are scored (M09).** The TDD names five benefits (security, income, learning, relationships, creativity) but gives no values for any job.
   *Recommended:* a table in `content` with one value from 0 to 1 for each job and benefit. I draft it, and you approve it as you did the style sheet.
3. **Income before money.** Wages start with Currency, in Phase 3.
   *Recommended:* every job scores the same on income until then. Arrivals still bring their 10 coins, logged.
4. **The founders.** Only Elara (skill 1.3) and her three partners (0.9) are given. The other names, ages, skills, weights and households are missing.
   *Recommended:* I draft all twenty as content for you to edit. Everyone else starts at skill 1.0, and founders start with a full ramp, which is what makes the founding farm L = 4.
5. **Ages.** No document says when a child becomes an adult.
   *Recommended:* adulthood at 16. Some founding children start at 14 or 15, so a student can grow up and take a farm job within the three-year scenario.
6. **Who can study.** The GDD says children, and M14 does not say.
   *Recommended:* children aged 10 and over, and adults without a job. A child's new skill counts once they start work.
7. **Illness and short-handed buildings.** A dock or well with a worker missing makes nothing (decided in Phase 1). One sick well keeper would stop all water for 10 days.
   *Recommended:* an idle adult covers a sick worker's place until they return, at the 0.6 starting ramp, and covering counts as meeting the job requirement.
8. **Trust (M13).** Departures depend on trust, which arrives in Phase 4.
   *Recommended:* leave trust out. Only missed food and water make households leave.
9. **Player control of jobs.** The GDD lets players fund jobs and set priorities, but the TDD has no command for it.
   *Recommended:* add one command that sets how many places a building offers. It changes the public command format, so it needs your approval.
10. **The dry-season warning.** The GDD warns on day 331 and pauses on the first crisis. No phase owns either one.
    *Recommended:* build both here, because the greybox test asks whether players notice the missed meals.
11. **A new package.** The TDD's `sim-systems` holds population and jobs, and Phase 2 is the first to need it.
    *Recommended:* create it, and leave the Phase 1 rules where they are.

### A risk to know about

The passive village must reach 24 residents on day 60. On day 60 it holds 680 food and needs 660 for the second household to come, so it has 20 to spare. Ten sick days cost about 47 food if Elara is ill and about 31 if a partner is, so either one can stop that arrival. Over 60 days the chance that at least one farmer falls ill is about 8%.

Task 14 therefore measures this over 100 seeds. If the Aurel seed itself misses the target, I stop and show you the numbers. A02 stays frozen and is not affected.

---

## Tasks

Do them in order. Each one ends with a passing test or a visible result, never a judgement call.

### 1. Citizen and household records ✅
Create `sim-systems`. Add the Citizen and Household records from TDD section 02, with references checked on load. Raise the save format to version 2. Phase 1 saves are refused with a reason and left untouched, because save migration belongs to Phase 6.
**Done when:** tests reject a duplicate ID, a missing home and a worker listed in two buildings, and a save with citizens reloads to the same hash.

### 2. The twenty founders ✅
Add the approved founders to `content` and house them in the four starting houses. Replace the resident count.
**Done when:** the village opens with 14 adults and 6 children in 24 beds, 11 adults employed and 3 looking for work, and the Phase 1 food numbers are unchanged.

### 3. Homes and commutes ✅
Each worker walks from their own home (M05). Replace the nearest-house stand-in.
**Done when:** a worker moved to a farther house loses the commute share M05 predicts, and A06 still passes.

### 4. Skill and ramp (M14) ✅
L becomes the sum of skill × ramp × commute share. Newcomers start at 0.6, or 0.8 for graduates, and gain 0.1 every 30 days.
**Done when:** the founding farm yields exactly 24, and 19.334 without Elara. An average newcomer in her place gives 21.590 at first and 22.993 a day at full ramp (22.992 on the first day). A02 passes unchanged.

### 5. Illness (M15) ✅
Monthly risk, 10 days without work or study, and a small chance of death. Sick residents stay home. Cover follows decision 7.
**Done when:** risk matches a hand calculation in all four cases of good or short water and met or unmet food, and 10,000 keyed draws land within a stated tolerance.

### 6. Births, deaths and housing (M01) ✅
Carrying capacity from 30-day averages, births to households with a free bed, and deaths by hazard. Family links survive a death.
**Done when:** the TDD's example gives +0.133 people a year, zero capacity stops births without an error, and beds never go below zero.

### 7. Migration (M13) ✅
Month-close arrivals and departures replace the fixed arrivals on days 30 and 60. Deaths, departures, births and arrivals resolve in that order.
**Done when:** each arrival condition is tested on both sides of its limit, and every month the change in residents equals births + arrivals − deaths − departures.

### 8. Choosing a job (M09) ✅
Score each reachable open job and the current one, with travel, switching cost and keyed noise. Adults reconsider monthly or when a job closes. Conflicts go to the higher score, then the lower ID.
**Done when:** the same village and openings lead two citizens with different weights to different jobs, and reversing the order they are evaluated in changes nothing.

### 9. School and courses (M14) ✅
Two teaching jobs, four student places and a 180-day course that advances only while a teacher is present.
**Done when:** a student graduates on the expected day with +0.3 skill, capped at 1.5, and a 10-day gap without teachers delays it by 10 days.

### 10. Choice and life events ✅
Record job changes, graduations, births, deaths, arrivals and departures as facts with subjects. A job change stores its two strongest reasons and its cost, Y(L) − Y(L without that worker).
**Done when:** Elara's move in a scripted run is recorded with two reasons, and its cost matches the food ledger for the next day.

### 11. Citizen card and pins ✅
Age, home, household, job, needs, education and the last three choices with their two strongest reasons. A pin keeps one citizen in view, and a Find control leads back to them. After a death the card closes the biography and offers a descendant or student to follow.
**Done when:** a pinned Elara can be followed from the farm to the school, by pointer and by keyboard.

### 12. People on the map ✅
Show every resident who is out: children, students, idle adults and the crew as well as workers. Circles mark citizens. A sick resident's door shows a cloth.
**Done when:** every figure on the map matches a citizen's card, and the frame stays under 100 draw calls with 60 residents.

### 13. Job board and warnings ✅
List open jobs with what each one needs, and why nobody has taken it. Add the approved jobs command, the day 331 warning and the pause on a first crisis. Each event is announced once.
**Done when:** an unstaffed dock explains itself in the board and on the map, and a passive village is warned on day 331.

### 14. Balance check ✅
Run 100 seeds of the passive village. Report residents and job seekers on day 60, missed meals in the dry season and how often Elara moves once a school stands.
**Done when:** on the Aurel seed the passive village holds 24 residents and five job seekers on day 60 and misses meals in the dry season. The spread over the other seeds is reported, not tuned.

### 15. Greybox test
You run it with four newcomers, showing the real interface style. I prepare the build, the opening prompt and a one-page note sheet.
**Done when:** the notes say whether each person noticed Elara's move and the missed meals.

### 16. Phase 2 exit run
**Done when:** every item in the exit checklist passes.

---

## Out of scope for Phase 2

Research and eras, money, wages and markets, M02 for anything but the farm, M08 mobility, policies, trust, the event pool, fish and forest stocks, the clinic, the workshop, the chronicle's own panel, branches, the Laboratory, rivals, sound and packaging. If a task seems to need one of these, hard-code it and add a note for the phase that owns it.

---

## Exit checklist

- [ ] A01, A02, A06 and the Phase 1 slice of A07 still pass in CI
- [ ] Replays with citizens give identical hashes at 1×, 5× and 20×
- [ ] New random draws match bit for bit in Chrome, Safari, Firefox and Node
- [ ] A citizen changes jobs by choice, and the card shows why
- [ ] The cost of that move matches the food ledger
- [ ] Births, arrivals, deaths, departures and beds reconcile every month for three years
- [ ] On Aurel, 24 residents and five job seekers on day 60
- [ ] A citizen can be found, pinned and followed from the keyboard alone
- [ ] Under 100 draw calls; 60 fps on the test Mac
- [ ] Greybox test run with four newcomers
- [ ] Phase 3 plan written
