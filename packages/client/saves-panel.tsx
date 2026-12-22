import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Branch, Tick } from '@civilarium/contracts';
import type { SaveEntry } from '@civilarium/runtime/messages';
import { cardLines } from './bookmarks.ts';
import { Button } from './button.tsx';
import { saveTree } from './save-tree.ts';
import type { BranchNode, SaveLeaf } from './save-tree.ts';

export { whenText } from './save-tree.ts';

export interface Place { readonly branchId: string; readonly slot: number }

interface Props {
  /** Every save, bookmarks among them; null while they are being read. */
  readonly entries: readonly SaveEntry[] | null;
  /** Every fork and the branch in play. */
  readonly lineage: { readonly branches: readonly Branch[]; readonly current: string } | null;
  /** Opens that exact save on its own branch (Phase 6 Task 3). */
  readonly onOpen: (tick: Tick, place: Place) => void;
  /** Names the moment the game is paused at (Phase 6 Task 2). */
  readonly onBookmark: (name: string) => void;
  /** Removes one save, after the player has said yes (Phase 6 Task 4). */
  readonly onDelete: (place: Place) => void;
  /** Up to two saves picked to compare, and the comparison (Phase 6 Task 5). */
  readonly picked: readonly Place[];
  readonly onPick: (place: Place) => void;
  readonly onCompare: () => void;
  /** Phase 6 Task 9: a save to a file, and a file back to a save. */
  readonly onExport: (place: Place) => void;
  /** Phase 7 Task 7: start a forecast from this save. */
  readonly onForecast: (place: Place, label: string) => void;
  readonly onImport: (text: string) => void;
  /** Phase 6 Task 12: only in a playtest the player agreed to record. */
  readonly onExportSummary?: () => void;
  readonly children?: ReactNode;
  /** Phase 9 Task 1: back to the new-game screen. Every save stays. */
  readonly onLeave?: () => void;
}

const keyOf = (entry: SaveEntry): string => `${entry.branchId}:${entry.slot}`;

/** Bookmarks and autosaves by lineage (Phase 6 Task 4): plain nested lists and headings, every action a button. */
export function SavesPanel({ entries, lineage, onOpen, onBookmark, onDelete, picked, onPick, onCompare, onExport, onForecast, onImport, onExportSummary, onLeave, children }: Props) {
  const [name, setName] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const submit = (): void => {
    if (name.trim() === '') return;
    onBookmark(name.trim());
    setName('');
  };
  const tree = entries && lineage ? saveTree(lineage.branches, entries, lineage.current) : null;

  const leaf = ({ entry, label }: SaveLeaf) => (
    <li key={keyOf(entry)}>
      {asking === keyOf(entry) ? (
        <div className="confirm" role="group" aria-label={`Delete ${label}?`}>
          <p>Delete {label}? It cannot be got back.</p>
          <Button className="danger" onClick={() => { setAsking(null); onDelete({ branchId: entry.branchId, slot: entry.slot }); }}>Delete</Button>
          <Button ref={(button) => { button?.focus(); }} onClick={() => { setAsking(null); }}>Keep</Button>
        </div>
      ) : (
        <>
          {entry.problem === null
            ? <Button className="open" onClick={() => { onOpen(entry.tick, { branchId: entry.branchId, slot: entry.slot }); }}>{label}</Button>
            : <p>{label}: cannot be opened ({entry.problem}).</p>}
          {entry.problem === null && (
            <Button
              className="pick" aria-label={`Compare ${label}`}
              aria-pressed={picked.some((p) => p.branchId === entry.branchId && p.slot === entry.slot)}
              onClick={() => { onPick({ branchId: entry.branchId, slot: entry.slot }); }}
            >Compare</Button>
          )}
          {entry.problem === null && entry.otherRules === null && (
            <Button className="forecast-from" aria-label={`Forecast from ${label}`} onClick={() => { onForecast({ branchId: entry.branchId, slot: entry.slot }, label); }}>Forecast</Button>
          )}
          <Button className="export" aria-label={`Export ${label}`} onClick={() => { onExport({ branchId: entry.branchId, slot: entry.slot }); }}>Export</Button>
          <Button className="delete" aria-label={`Delete ${label}`} onClick={() => { setAsking(keyOf(entry)); }}>Delete</Button>
          {entry.name !== null && <ul className="card">{cardLines(entry.card).map((line) => <li key={line}>{line}</li>)}</ul>}
        </>
      )}
    </li>
  );

  const branch = (node: BranchNode) => (
    <li key={node.id}>
      <h3>{node.label}{node.playing ? ' (playing)' : ''}</h3>
      {node.saves.length === 0 ? <p>No saves kept.</p> : <ul className="saves">{node.saves.map(leaf)}</ul>}
      {node.children.length > 0 && <ul className="save-tree">{node.children.map(branch)}</ul>}
    </li>
  );

  return (
    <>
      <h2>Bookmark this moment</h2>
      <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <label>Name <input value={name} maxLength={60} onChange={(event) => { setName(event.target.value); }} placeholder="Before the drought" /></label>
        <Button disabled={name.trim() === ''} onClick={submit}>Bookmark</Button>
      </form>
      <h2>Go back</h2>
      <p>Opening a save changes nothing. What you built after it is built again, each thing on its own day. Anything new you
        do from there starts a new branch, and the old one is kept.</p>
      {entries?.length === 0 && <p>No save could be opened.</p>}
      {tree && <ul className="save-tree">{branch(tree)}</ul>}
      <h2>Import a save</h2>
      <label>
        Save file{' '}
        <input
          type="file" accept="application/json,.json"
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            event.target.value = '';
            if (file) void file.text().then(onImport);
          }}
        />
      </label>
      <p>Choosing a file opens it at once, as a branch of its own. Nothing here is replaced.</p>
      {onExportSummary && <>
        <h2>Playtest session</h2>
        <p>The summary you agreed to keep. It stays on this device until you export it.</p>
        <Button onClick={onExportSummary}>Export the session summary</Button>
      </>}
      <h2>Compare two futures</h2>
      <p>Pick two saves with Compare. They are lined up at the last day both reached.</p>
      <Button disabled={picked.length !== 2} onClick={onCompare}>Compare the two</Button>
      {children}
      {onLeave && <>
        <h2>Another game</h2>
        <p>This game is saved. Choosing it again continues it.</p>
        <Button onClick={onLeave}>Choose another game</Button>
      </>}
    </>
  );
}
