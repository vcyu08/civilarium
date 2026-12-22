import { useLayoutEffect, useRef, useState } from 'react';
import type { WorldView } from '@civilarium/contracts';
import type { SettlementRead } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { currentSettlement, endingOf, endingText, settlementText } from './campaign.ts';
import type { CampaignRecord, Settlement } from './campaign.ts';
import { ChroniclePanel } from './chronicle-panel.tsx';

// Phase 9 Task 2 (decision 1): the campaign's settlements, each earlier one's chronicle read from its own saves, and
// founding the next settlement once the one being played has died out or won.

interface Props {
  readonly record: CampaignRecord;
  /** The settlement being played. */
  readonly world: WorldView;
  readonly onFound: () => void;
  readonly read: (settlement: Settlement) => Promise<SettlementRead>;
}

type Reading = { readonly settlement: Settlement; readonly result: SettlementRead | null };

export function CampaignPanel({ record, world, onFound, read }: Props) {
  const [reading, setReading] = useState<Reading | null>(null);
  const [confirming, setConfirming] = useState(false);
  /** The settlement whose chronicle was just closed: its button gets the focus back. */
  const [returnTo, setReturnTo] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    if (reading !== null || returnTo === null) return;
    list.current?.querySelector<HTMLElement>(`[data-settlement="${returnTo}"]`)?.focus();
    setReturnTo(null);
  }, [reading, returnTo]);
  const current = currentSettlement(record);
  const ending = endingOf(world);
  const next = current.number + 1;

  if (reading) {
    const { settlement, result } = reading;
    return (
      <>
        <Button ref={(button) => { button?.focus(); }} onClick={() => { setReturnTo(settlement.number); setReading(null); }}>Back to the campaign</Button>
        {result === null && <p role="status">Reading settlement {settlement.number}&apos;s saves…</p>}
        {result && !result.ok && <p className="refusal" role="alert">Settlement {settlement.number}&apos;s chronicle could not be read: {result.problem}.</p>}
        {result?.ok && (
          <section aria-label={`Chronicle of settlement ${settlement.number}`}>
            <ChroniclePanel world={result.world} bookmarks={[]} title={`Chronicle of settlement ${settlement.number}`} />
            <p>This settlement is closed: its chronicle can be read here, but not changed.</p>
          </section>
        )}
      </>
    );
  }

  const open = (settlement: Settlement): void => {
    setReading({ settlement, result: null });
    void read(settlement).then((result) => {
      setReading((now) => (now?.settlement.number === settlement.number ? { settlement, result } : now));
    });
  };
  return (
    <>
      <h2>Campaign</h2>
      <p>Each settlement lands on the same island after the one before it ends. Each keeps its own saves.</p>
      <ol ref={list} className="settlements" aria-label="Settlements">
        {record.settlements.map((s) => (
          <li key={s.number}>
            <p>{settlementText(s)}</p>
            {s.ended && <Button data-settlement={s.number} onClick={() => { open(s); }}>{`Read the chronicle of settlement ${s.number}`}</Button>}
          </li>
        ))}
      </ol>
      {ending === null ? (
        <p>Settlement {next} can be founded once this one has died out or won a victory.</p>
      ) : (
        <>
          <p>This settlement has {endingText(ending)}. You can play on, or found settlement {next}.</p>
          {confirming ? (
            <div className="confirm" role="group" aria-label={`Found settlement ${next}?`}>
              <p>Settlement {current.number} will be closed. Its saves are kept and its chronicle can be read here, but it will not be played again.</p>
              <Button onClick={() => { setConfirming(false); onFound(); }}>{`Found settlement ${next}`}</Button>
              <Button ref={(button) => { button?.focus(); }} onClick={() => { setConfirming(false); }}>Not yet</Button>
            </div>
          ) : (
            <Button onClick={() => { setConfirming(true); }}>{`Found settlement ${next}…`}</Button>
          )}
        </>
      )}
    </>
  );
}
