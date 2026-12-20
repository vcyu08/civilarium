import type { ComponentProps } from 'react';

/** Every button in the game. Safari's Tab key passes over buttons unless they have a tab index of their own. */
export function Button(props: Omit<ComponentProps<'button'>, 'type' | 'tabIndex'>) {
  return <button {...props} type="button" tabIndex={0} />;
}
