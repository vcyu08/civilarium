import { Button } from './button.tsx';
import { GUIDES } from './guidance.ts';
import type { GuideId } from './guidance.ts';

// Civilarium 1.1 Task 5 (decision 5): one prompt of the guided opening. It is drawn where a panel would be, and only
// while none is open, so it reflows and keeps clear of the controls as a panel does. In the page it comes just after
// the strip, so Tab reaches it early. A screen reader hears each new prompt.

export function Guide({ id, onDismiss, onHide }: { readonly id: GuideId; readonly onDismiss: () => void; readonly onHide: () => void }) {
  const step = GUIDES.findIndex((g) => g.id === id);
  return (
    <section className="guide" aria-label="Guide">
      {/* The padding is inside, so on a crowded narrow screen the guide can give up all its height and scroll. */}
      <div className="guide-body">
        <p aria-live="polite"><b>Guide, {step + 1} of {GUIDES.length}.</b> {GUIDES[step]?.text}</p>
        <div className="guide-actions">
          <Button onClick={onDismiss}>Got it</Button>
          <Button onClick={onHide}>Hide guidance</Button>
        </div>
      </div>
    </section>
  );
}
