import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { beats, SCRIPT_NAMES, TIES } from './sweep.ts';
import type { ScriptName, SweepRun } from './sweep.ts';

// Phase 5 Task 11: reads reports/sweep/*.json and writes reports/sweep.md.

const files = readdirSync('reports/sweep').filter((f) => f.endsWith('.json')).sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10));
const variants = files.map((f) => JSON.parse(readFileSync(`reports/sweep/${f}`, 'utf8')) as { variant: string; runs: SweepRun[] });

const mean = (xs: readonly number[]) => (xs.length === 0 ? 0 : xs.reduce((s, x) => s + x, 0) / xs.length);
const median = (xs: readonly number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length === 0 ? null : s[Math.floor(s.length / 2)] ?? null; };
const lines: string[] = ['# Phase 5 balance sweep', '', `${variants[0]?.runs.length ?? 0} runs per variant: 3 scripts × 100 seeds, 720 days each. Paired comparisons count coverage within ${TIES.coverage}‰, residents within ${TIES.residents} and Antiquity within ${TIES.antiquityDays} days as ties.`, ''];
const verdicts: string[] = [];

for (const { variant, runs } of variants) {
  lines.push(`## ${variant}`, '', '| Script | Survived | Residents (mean) | Antiquity (median day; reached) | Food cov. (mean ‰) | Water cov. (mean ‰) | Seeds missing dry-season meals | Choices per adult-year | Idle ‰ | Busiest edge (max units/day) |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const script of SCRIPT_NAMES) {
    const rs = runs.filter((r) => r.script === script);
    const reached = rs.flatMap((r) => (r.antiquityDay === null ? [] : [r.antiquityDay]));
    const edge = rs.reduce((m, r) => (r.busiestEdge.quantity > m.busiestEdge.quantity ? r : m), rs[0] as SweepRun);
    lines.push(`| ${script} first | ${rs.filter((r) => r.survived).length}/${rs.length} | ${mean(rs.map((r) => r.residents)).toFixed(1)} | ${median(reached) ?? '—'}; ${reached.length} | ${mean(rs.map((r) => r.food)).toFixed(0)} | ${mean(rs.map((r) => r.water)).toFixed(0)} | ${rs.filter((r) => r.dryMissed > 0).length} | ${mean(rs.map((r) => r.choicesPerAdultYear)).toFixed(2)} | ${mean(rs.map((r) => r.idle)).toFixed(0)} | ${(edge.busiestEdge.quantity / 1000).toFixed(1)} (${edge.seed}, day ${edge.busiestEdge.day}, edge ${edge.busiestEdge.edge}) |`);
  }
  // Aurel's own check (TDD section 11): at least two of the three scripts keep the dry season fed.
  const aurel = runs.filter((r) => r.seed === 'aurel');
  lines.push('', `Aurel dry season, meals missed: ${aurel.map((r) => `${r.script} ${(r.dryMissed / 1000).toFixed(1)}`).join(', ')}.`, '');
  // Paired comparisons on the same seed.
  lines.push('| Pair | First wins | Second wins | Ties |', '|---|---|---|---|');
  const wins = new Map<ScriptName, { won: number; played: number }>(SCRIPT_NAMES.map((s) => [s, { won: 0, played: 0 }]));
  for (let i = 0; i < SCRIPT_NAMES.length; i += 1) {
    for (let j = i + 1; j < SCRIPT_NAMES.length; j += 1) {
      const [a, b] = [SCRIPT_NAMES[i] as ScriptName, SCRIPT_NAMES[j] as ScriptName];
      let [x, y, t] = [0, 0, 0];
      for (const ra of runs.filter((r) => r.script === a)) {
        const rb = runs.find((r) => r.script === b && r.seed === ra.seed);
        if (!rb) continue;
        const v = beats(ra, rb);
        if (v > 0) x += 1; else if (v < 0) y += 1; else t += 1;
      }
      lines.push(`| ${a} vs ${b} | ${x} | ${y} | ${t} |`);
      const wa = wins.get(a); const wb = wins.get(b);
      if (wa) { wa.won += x; wa.played += x + y + t; }
      if (wb) { wb.won += y; wb.played += x + y + t; }
    }
  }
  const shares = [...wins].map(([s, w]) => `${s} ${w.played === 0 ? 0 : ((100 * w.won) / w.played).toFixed(1)}%`);
  lines.push('', `Share of all its paired comparisons each script wins: ${shares.join(', ')}.`, '');
  for (const [s, w] of wins) if (w.played > 0 && w.won / w.played > 0.8) verdicts.push(`${s} first wins ${((100 * w.won) / w.played).toFixed(1)}% under ${variant}`);
  const over60 = runs.filter((r) => r.busiestEdge.quantity > 60_000).length;
  lines.push(`Runs where one edge carried over 60 units in a day: ${over60}.`, '');
}
lines.push('## Over 80% of paired comparisons', '', verdicts.length === 0 ? 'No script wins over 80% under any variant.' : verdicts.map((v) => `- ${v}`).join('\n'), '');
writeFileSync('reports/sweep.md', lines.join('\n'));
console.log(lines.join('\n'));
