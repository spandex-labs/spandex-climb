/** The desktop app's Bluetooth chooser, in the game's own style. */
import type { Desktop, FoundDevice } from '../desktop';
import { button, el } from './dom';

let kind = 'device';
/** Set just before asking for a device, so the chooser can say what it is looking for. */
export const pickerKind = (what: 'trainer' | 'heart rate strap') => (kind = what);

export function startDevicePicker(desktop: Desktop): void {
  let open: { root: HTMLElement; add(devices: FoundDevice[]): void } | null = null;

  const close = (id: string) => {
    removeEventListener('keydown', keys, true);
    open?.root.remove();
    open = null;
    desktop.chooseDevice(id);
  };

  /** The chooser has the keyboard to itself while it is up. */
  const keys = (e: KeyboardEvent) => {
    e.stopImmediatePropagation();
    if (e.code === 'Escape') {
      e.preventDefault();
      return close('');
    }
    if (!e.code.startsWith('Arrow') || !open) return;
    e.preventDefault();
    const all = Array.from(open.root.querySelectorAll('button'));
    const step = e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1;
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(at + step + all.length) % all.length].focus({ focusVisible: true } as FocusOptions);
  };

  const build = () => {
    const seen = new Set<string>();
    const list = el('div', { class: 'picker-list' });
    const waiting = el('p', { class: 'status' }, 'Searching... pedal a few strokes to wake the trainer, or put the strap on.');
    const cancel = button('CANCEL', () => close(''));
    const root = el(
      'div',
      { class: 'picker', role: 'dialog', 'aria-label': `Choose your ${kind}` },
      el('div', { class: 'picker-box' }, el('h2', {}, `Choose your ${kind}`), list, waiting, cancel),
    );
    document.body.append(root);
    addEventListener('keydown', keys, true);
    cancel.focus();
    // The list grows while scanning; buttons already there keep their place and the focus.
    const add = (devices: FoundDevice[]) => {
      for (const d of devices) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        const item = button(d.name || `Unnamed (${d.id.slice(-5)})`, () => close(d.id));
        list.append(item);
        if (seen.size === 1) item.focus();
      }
      if (seen.size) waiting.textContent = 'Still looking. Pick yours by the name and number printed on it.';
    };
    return { root, add };
  };

  desktop.onDevices((devices) => {
    open ??= build();
    open.add(devices);
  });
}
