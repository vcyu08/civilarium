// Phase 9 Task 12 (decision 10): the known limits, one page in the game and in docs/. This is the source: the start
// screen shows it, and node tools/known-limits/write.ts writes docs/Civilarium_Known_Limits.md from it.

export interface LimitItem { readonly lead: string; readonly text: string }
export interface LimitTable { readonly caption?: string; readonly head: readonly string[]; readonly rows: readonly (readonly string[])[] }
export interface LimitSection {
  readonly heading: string;
  readonly lines?: readonly string[];
  readonly items?: readonly LimitItem[];
  readonly table?: LimitTable;
  readonly after?: readonly string[];
}

export const KNOWN_LIMITS_INTRO = 'Civilarium 1.1, rules phase-6.1. The game shows this page from its start screen.';

export const KNOWN_LIMITS: readonly LimitSection[] = [
  {
    heading: 'Saves grow with history',
    lines: ['A save holds the whole history of its game, so it grows the longer the game runs. No document sets a limit on save size. Measured on the test Mac (Phase 9 Task 9, 15-minute sessions on the built game):'],
    table: {
      caption: 'Saves measured on the test Mac',
      head: ['Session', 'Day reached', 'Save size', 'Peak page memory'],
      rows: [
        ['Island, 1×', '897', '1.3 MB', '40 MB'],
        ['Island, 20×', '17,940 (about 49 years)', '26.9 MB', '136 MB'],
        ['Rival, 1×', '894', '1.5 MB', '41 MB'],
        ['Rival, 20×', '16,175 (about 45 years)', '27.6 MB', '122 MB'],
      ],
    },
    after: ['The page’s memory rises with the save. The worker’s memory is not included, because the browser reports only the page’s.'],
  },
  {
    heading: 'Numbers approved as they stood',
    lines: ['No document gave these numbers. They were drafted during development and approved unchanged for 1.0 (Phase 9 Task 10):'],
    items: [
      { lead: 'The rival model', text: '(Phase 8 Task 4): its numbers as they stood, plus an aquifer floor at 25% of capacity and spoilage of the rival’s food beyond 12 months of need. A village loses at most one person a month to leaving.' },
      { lead: 'Clearing a ruin', text: 'pays back half its building’s materials, rounded down.' },
      { lead: 'Stone seams', text: 'hold 600 stone per rock cell.' },
      { lead: 'Benefits', text: 'of the market, workshop, clinic and study are the rows drafted in Phase 3.' },
      { lead: 'Staffing:', text: 'a building works fully when at least one of its people works there that day. Partial staffing has no partial effect.' },
      { lead: 'Clinics', text: 'cover 24 residents each, by lowest citizen number, not by distance from home.' },
      { lead: 'Events:', text: 'one eligible event is proposed each month, chosen by seed. No document gives a monthly chance.' },
      { lead: 'A skilled family’s', text: '“trained trade” is farming: +0.3 skill and one level of education.' },
      { lead: 'Mobility:', text: 'a free school place counts as moving up one class.' },
      { lead: 'Extraction permits', text: 'start at 2, which restricts nothing.' },
      { lead: 'Water', text: 'is free.' },
      { lead: 'Zoning in a rival game', text: '(TDD M06, prototype form): permission is zoning, pollution is 0, and “funded” means the hall can pay.' },
    ],
  },
  {
    heading: 'What the simulation does not model',
    items: [
      { lead: 'Edge capacity.', text: 'The TDD’s limit of 60 units an edge a day (M05) is not modelled. Any amount of goods can move along a path in a day.' },
      { lead: 'Deaths from age, unmet need or shortage.', text: 'Everyone has the same baseline death rate, 1.5% a year (M01). When the island can support no one, births stop but deaths do not rise.' },
      { lead: 'Capital and energy.', text: 'Production uses labor and the resource. Capital and energy stay at their reference values (M02).' },
      { lead: 'Newborns’ preferences.', text: 'A child takes the same even preferences as an arriving settler.' },
      { lead: 'Trust’s history.', text: 'Trust is shown as it stands; its past is not recorded.' },
      { lead: 'Later eras.', text: 'There is no Industrial era or beyond: no pollution, no auto-build within a voted budget and no spreading development (M06 diffusion).' },
      { lead: 'One island.', text: 'Every game is played on Aurel. There are no generated islands or scenario modifiers.' },
      { lead: 'One way to see.', text: 'There are no separate Casual, Strategist and Scientist views, and no sandbox branches with edited parameters.' },
    ],
  },
  {
    heading: 'At most 300 people',
    lines: ['The game is built and measured for 20 to 300 people. Aurel’s land and food hold far fewer: the 49-year profile ended with 24. The GDD’s stop at 300 people, with its notice, is not built, because no game has come near it.',
      'There is content for one island and three eras, a scenario of 20 to 30 minutes. The 10 to 50 hours of a campaign come from replaying, settlement after settlement, not from new content.'],
  },
  {
    heading: 'The rival is a small model',
    items: [
      { lead: 'No citizens.', text: 'The village upriver is a handful of numbers updated each month: its people, food, knowledge and wealth. It has at most 40 people.' },
      { lead: 'One choice a year.', text: 'Each year it chooses to conserve or extract the shared aquifer, and learns its way of choosing by strategy search (M12).' },
      { lead: 'One rival.', text: 'There is only one, and it does not trade or fight.' },
    ],
  },
  {
    heading: 'Forecasts',
    items: [
      { lead: 'Exact only.', text: 'A forecast runs 100 paths over 10 years, or 25 years as an exploration. More paths and longer horizons need the approximate model, which is not calibrated, so they are listed but cannot be chosen.' },
      { lead: 'Time.', text: 'A default forecast takes 7 to 8 minutes on the test Mac. It can be canceled after each chunk of ten paths.' },
      { lead: '“Farm first”', text: 'builds a farm even where one already stands.' },
    ],
  },
  {
    heading: 'Browsers tested',
    items: [
      { lead: 'Desktop:', text: 'the full suite passes in Chromium 161, Firefox 162 and WebKit 27.2 (Playwright 1.66), on macOS and on Linux in CI.' },
      { lead: 'Touch:', text: 'the full suite passes in Chromium with touch emulation, and the built game was tapped through as a phone at 320 and 390 pixels. A run on a real touch device is still to come.' },
      { lead: 'Offline:', text: 'the built game loads and plays offline in all three engines.' },
      { lead: 'Performance', text: 'was measured on the test Mac only (Apple M6), at a steady 60 frames a second.' },
    ],
  },
  {
    heading: 'Look and sound',
    items: [
      { lead: 'Five research buildings and the fish-stock cues', text: 'are drawn in the style sheet’s manner but are not on the style sheet.' },
      { lead: 'The music', text: 'is a stand-in: one quiet drone of two low tones. There is no real music or recorded sound.' },
    ],
  },
  {
    // Civilarium 1.1 decision 1.
    heading: 'Since 1.1',
    lines: ['1.1 adds a goal line in the top strip, a guided opening, a reason for each death and departure, a screen for when no one is left, and shortage warnings that say why. The rules and their numbers are unchanged, so every 1.0 save still opens and plays.'],
    items: [
      { lead: 'Deaths and departures from before 1.1', text: 'recorded only part of their cause, so they show no reason.' },
      { lead: 'Only the first victory', text: 'is recorded. The other streaks go on counting in free play, but are not won.' },
      { lead: 'The goal line', text: 'follows the longest streak. The other two, with their conditions, are in Research.' },
      { lead: 'The bell names a cause', text: 'for the island’s first shortage only. Later shortages show in Food and in the chronicle.' },
      { lead: 'The strip', text: 'fits one row at 1440 pixels on a new island. Longer readings, such as a long goal or proposals waiting, wrap to a second row, and panels move down below it.' },
    ],
  },
  {
    // 1.2: the interface and map cues (docs/Civilarium_1.2_Plan.md).
    heading: 'Since 1.2',
    lines: ['1.2 adds a map legend, named map buttons with tooltips, job counts in the build tray, and cues on the map: tools at short-handed farms, food sacks and empty crates at the stores, and smoke from fed houses. The rules and their numbers are unchanged.'],
    items: [
      { lead: 'A household short of food or water', text: 'shows a cold chimney, but no lamp at night: a game day lasts a second at 1×, so a night would flash. The designer dropped the lamp.' },
      { lead: 'Dry hills', text: 'are drawn darker than the style sheet gives, so they can be told from dry grass.' },
    ],
  },
];

/** The page as markdown, for docs/. */
export function limitsMarkdown(sections: readonly LimitSection[]): string {
  const parts = ['# Civilarium — Known limits', `*${KNOWN_LIMITS_INTRO}*`];
  for (const section of sections) {
    parts.push(`## ${section.heading}`);
    if (section.lines) parts.push(...section.lines);
    if (section.items) parts.push(section.items.map(({ lead, text }) => `- **${lead}** ${text}`).join('\n'));
    if (section.table) {
      const { head, rows } = section.table;
      parts.push([`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n'));
    }
    if (section.after) parts.push(...section.after);
  }
  return `${parts.join('\n\n')}\n`;
}
