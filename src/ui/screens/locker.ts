/** The locker room's menu: one row per kind of thing, flip through what you own. */
import type { App } from '../../app';
import { UNLOCK_ALL } from '../../config';
import { BARE, ITEMS, owned, PRIZES, SLOT_NAMES, SLOTS, surprise, wornItem, type Item, type Slot } from '../../game/wardrobe';
import { button, el } from '../dom';
import { frame } from './frame';

/** The one or two colours an item is known by. */
function colours(item: Item): string[] {
  const look = item.look as unknown as Record<string, string>;
  const picked = [look.base ?? look.color ?? look.frame, look.accent ?? look.trim ?? look.ring ?? look.toe ?? look.lens ?? look.tape];
  return look.kind === 'none' ? [] : picked.filter(Boolean);
}

export function lockerScreen(app: App): HTMLElement {
  const wardrobe = app.rider.wardrobe;
  app.tryOn = {};
  const rows = SLOTS.map((slot) => row(slot));

  function row(slot: Slot) {
    const name = el('strong', {});
    const swatch = el('span', { class: 'swatch' });
    const show = () => {
      const tried = (ITEMS[slot] as Item[]).find((i) => i.id === app.tryOn[slot]);
      const item: Item = tried ?? wornItem(wardrobe, slot);
      name.textContent = tried ? `🔒 ${item.name}` : item.name;
      name.title = tried ? 'Only to look at: one finished ride wins one thing, drawn by lot.' : '';
      name.classList.toggle('to-win', !!tried);
      if (remove) remove.disabled = item.id === BARE[slot]!.id;
      swatch.replaceChildren(...colours(item).map((c) => {
        const chip = el('i', {});
        chip.style.background = c;
        return chip;
      }));
    };
    const step = (by: number) => {
      // The rider's own things first, then what there is to win, to look at.
      const mine = owned(wardrobe, slot);
      const choices = [...mine, ...(ITEMS[slot] as Item[]).filter((i) => !mine.includes(i))];
      let at = choices.findIndex((i) => i.id === (app.tryOn[slot] ?? wornItem(wardrobe, slot).id));
      // Coming from "taken off", which is not in the row: start at the matching end.
      if (at < 0) at = by > 0 ? -1 : 0;
      const item = choices[(at + by + choices.length) % choices.length];
      if (mine.includes(item)) {
        delete app.tryOn[slot];
        wardrobe.worn[slot] = item.id;
        app.persist();
      } else app.tryOn[slot] = item.id;
      show();
    };
    const previous = button('◀', () => step(-1), 'small');
    const next = button('▶', () => step(1), 'small');
    previous.setAttribute('aria-label', `Previous ${SLOT_NAMES[slot]}`);
    next.setAttribute('aria-label', `Next ${SLOT_NAMES[slot]}`);
    const remove = BARE[slot]
      ? button('✕', () => {
          delete app.tryOn[slot];
          wardrobe.worn[slot] = BARE[slot]!.id;
          app.persist();
          show();
        }, 'small off')
      : null;
    remove?.setAttribute('aria-label', `Take off ${SLOT_NAMES[slot]}`);
    if (remove) remove.title = 'Take off';
    show();
    const node = el(
      'div',
      { class: 'wear' },
      el('span', { class: 'status', title: `${owned(wardrobe, slot).length} of ${ITEMS[slot].length}` }, SLOT_NAMES[slot]),
      previous,
      el('div', { class: 'worn', 'aria-live': 'polite' }, swatch, name),
      next,
      remove ?? el('span', {}),
    );
    return { node, show };
  }

  const won = wardrobe.won.length;
  const latest = PRIZES.find((p) => p.id === wardrobe.won[won - 1]);
  const view = frame(
    app,
    'LOCKER ROOM',
    'title',
    el('p', { class: 'status' }, `${won} of ${PRIZES.length} won: one per finished ride and level. Flip on to see what else there is.`),
    latest ? el('p', {}, `Latest: ${latest.name}`) : null,
    UNLOCK_ALL ? el('p', { class: 'warning' }, 'Demo: everything is unlocked.') : null,
    ...rows.map((r) => r.node),
    button('SURPRISE ME', () => {
      app.tryOn = {};
      surprise(wardrobe);
      app.persist();
      rows.forEach((r) => r.show());
    }, 'primary'),
  );
  view.classList.add('locker');
  return view;
}
