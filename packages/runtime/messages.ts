// The only part of the runtime the client may import (TDD section 01). The engine runs only in
// the worker. What comes from sim-core here are pure reads of the UI's copy of the world, which rebuild what TDD
// section 02 keeps out of saves, so the UI never needs rules of its own.
export { SimLink } from './link.ts';
export type { CommandContent } from './link.ts';
export { openLab, openSimulation } from './open.ts';
export type { LabLink } from './open.ts';
export type { ForecastRun, LabRequest, LabResponse } from './lab-protocol.ts';
export { forecastFile, parseForecastFile } from './forecast-export.ts';
export type { PairedSummary, PlanName, PlanSummary, Share, Spread, SurvivorSpread, TrialOutcome } from '@civilarium/lab';
// Phase 7 Task 7: the forecast report reads its numbers the way the lab aggregates them (TDD M11 steps 4-5).
export { compare as pairedSummary, summarize as planSummary } from '@civilarium/lab';
export { speeds } from './pacer.ts';
export type { Speed } from './pacer.ts';
export { AUTOSAVE_STOPPED, NO_SAVED_GAME } from './protocol.ts';
export type { Opening, Request, Response } from './protocol.ts';
export type { SaveCard, SaveEntry } from './shelf.ts';
export { ROOT } from './saves.ts';
// Phase 9 Task 2: an earlier settlement's chronicle, read from its saves.
export { readSettlement } from './settlement.ts';
export { foundingOf } from '@civilarium/sim-core';
export type { SettlementRead } from './settlement.ts';
export type { Comparison, Place } from './compare.ts';
export type { DayPoint } from '@civilarium/sim-core';
export { dailySeries, DRY_SEASON, LAB_GROUPS, laboratorySeries } from '@civilarium/sim-core';
// Phase 8 Task 7: the treaty details read the public view and score the reviews as M07 does.
export { discountedReturn, publicView, RULES as STOCK_RULES } from '@civilarium/sim-core';
export type { PublicView } from '@civilarium/sim-core';
export type { LabGroup, LabSeries } from '@civilarium/sim-core';
export {
  ageInYears, budgetView, canonicalText, distributionView, eraOpen, householdBudgets, buildOptions, commutes, dryOutlook, forecast, HALL, isCoastal, isDrySeason, isFertile, isSick, jobsAt, judge,
  knowledgePerDay, outings, population, researchView, seamLeft, sickHomes, stockReport, campsAllowed, stockLevel, STOCKS, fishOutlook, fishRequest, stockHistory, happinessView,
} from '@civilarium/sim-core';
export type { BudgetView, DistributionView, HouseholdBudget, BuildOption, Commute, DryOutlook, Judgement, Outing, ProjectView, StockReport, FishOutlook, HappinessView } from '@civilarium/sim-core';
export { chronicle, conditionsOf, demolitionPreview, trustWarning, vacancies } from '@civilarium/sim-systems';
export type { ChronicleEntry, ChronicleSystem } from '@civilarium/sim-systems';
export type { DemolitionPreview } from '@civilarium/sim-systems';
export type { Condition as VictoryCondition } from '@civilarium/sim-systems';
export type { Vacancy, VacancyReason } from '@civilarium/sim-systems';
