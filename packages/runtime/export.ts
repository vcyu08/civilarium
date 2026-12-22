import type { Branch, Command, LoggedCommand } from '@civilarium/contracts';
import { canonicalText, rulesVersion } from '@civilarium/sim-core';
import { isLoggedCommand } from './parse.ts';
import type { Save } from './shelf.ts';

// Phase 6 Task 9 (decision 6, TDD section 10 "offer export", A10): one file holding a save's snapshot, its branch's
// command log up to the save, its branch record, the rules version and the checksum, as canonical JSON.

const FORMAT = 'civilarium-save';
const VERSION = 1;

export interface SaveExport {
  readonly save: Save;
  readonly commands: readonly LoggedCommand<Command>[];
  readonly branch: Branch | null;
}

export const exportText = ({ save, commands, branch }: SaveExport): string =>
  canonicalText({ format: FORMAT, version: VERSION, rulesVersion: save.rulesVersion ?? rulesVersion, save, commands, branch });

const foreign = (): Error => new Error('this file is not a Civilarium save');

/** The file's parts, checked for shape and log. The save itself is checked as a load checks it, by the caller. */
export function parseExport(text: string): SaveExport {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw foreign(); }
  if (typeof data !== 'object' || data === null) throw foreign();
  const file = data as Readonly<Record<string, unknown>>;
  if (file['format'] !== FORMAT) throw foreign();
  if (file['version'] !== VERSION) throw new Error('this save file was made by a newer version of the game');
  const save = file['save'] as Save | undefined;
  const commands = file['commands'];
  if (typeof save !== 'object' || save === null || typeof save.snapshot !== 'object' || save.snapshot === null) throw foreign();
  if (!Array.isArray(commands) || !commands.every(isLoggedCommand) || save.logCursor !== commands.length) {
    throw new Error('the command log of this save is damaged');
  }
  return { save, commands: commands as LoggedCommand<Command>[], branch: (file['branch'] as Branch | null | undefined) ?? null };
}
