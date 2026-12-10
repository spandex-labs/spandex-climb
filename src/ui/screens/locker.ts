/** The locker room's menu: one row per kind of thing, flip through what you own. */
import type { App } from '../../app';
import { UNLOCK_ALL } from '../../config';
import { BARE, owned, PRIZES, SLOT_NAMES, SLOTS, surprise, wornItem, type Item, type Slot } from '../../game/wardrobe';
import { BADGES } from '../../storage/badges';
import { button, el } from '../dom';
import { levelDetails } from '../levelPanel';
import { frame } from './frame';

/** The one or two colours an item is known by. */
function colours(item: Item): string[] {
  const look = item.look as unknown as Record<string, string>;
  const picked = [look.base ?? look.color ?? look.frame, look.accent ?? look.trim ?? look.ring ?? look.toe ?? look.lens ?? look.tape];
  return look.kind === 'none' ? [] : picked.filter(Boolean);
}

export function lockerScreen(app: App): HTMLElement {
  const wardrobe = app.rider.wardrobe;
  const rows = SLOTS.map((slot) => row(slot));

  function row(slot: Slot) {
    const name = el('strong', {});
    const swatch = el('span', { class: 'swatch' });
    const show = () => {
      const item: Item = wornItem(wardrobe, slot);
      name.textContent = item.name;
      if (remove) remove.disabled = item.id === BARE[slot]!.id;
      swatch.replaceChildren(...colours(item).map((c) => {
        const chip = el('i', {});
        chip.style.background = c;
        return chip;
      }));
    };
    const step = (by: number) => {
      // Only the rider's own things: the rest stays a surprise.
      const choices = owned(wardrobe, slot);
      if (!choices.length) return;
      let at = choices.findIndex((i) => i.id === wornItem(wardrobe, slot).id);
      // Coming from "taken off", which is not in the row: start at the matching end.
      if (at < 0) at = by > 0 ? -1 : 0;
      wardrobe.worn[slot] = choices[(at + by + choices.length) % choices.length].id;
      app.persist();
      show();
    };
    const previous = button('◀', () => step(-1), 'small');
    const next = button('▶', () => step(1), 'small');
    previous.setAttribute('aria-label', `Previous ${SLOT_NAMES[slot]}`);
    next.setAttribute('aria-label', `Next ${SLOT_NAMES[slot]}`);
    const remove = BARE[slot]
      ? button('✕', () => {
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
      el('span', { class: 'status', title: `You have ${owned(wardrobe, slot).length}` }, SLOT_NAMES[slot]),
      previous,
      el('div', { class: 'worn', 'aria-live': 'polite' }, swatch, name),
      next,
      remove ?? el('span', {}),
    );
    return { node, show };
  }

  const won = wardrobe.won.length;
  const latest = PRIZES.find((p) => p.id === wardrobe.won[won - 1]);
  const wear = () => [
    el('p', { class: 'status' }, `${won} won so far. Every finished ride and every new level brings a surprise.`),
    latest ? el('p', {}, `Latest: ${latest.name}`) : null,
    UNLOCK_ALL ? el('p', { class: 'warning' }, 'Demo: everything is unlocked.') : null,
    ...rows.map((r) => r.node),
    button('SURPRISE ME', () => {
      surprise(wardrobe);
      app.persist();
      rows.forEach((r) => r.show());
    }, 'primary'),
  ];

  const { arcade } = app.settings;
  /** A switch that is off in the settings can be turned on right here. */
  const turnOn = (what: 'levels' | 'badges') => button(`TURN ${what.toUpperCase()} ON`, () => {
    arcade[what] = true;
    app.persist();
    draw();
  });
  const achievements = () => [
    ...(!arcade.levels ? [el('p', { class: 'status' }, 'Levels are switched off.'), turnOn('levels')] : levelDetails(app.rider.glitter ?? 0)),
    el('h3', {}, `Badges: ${BADGES.filter((b) => b.id in app.rider.badges).length} of ${BADGES.length}`),
    arcade.badges ? null : el('div', { class: 'row' }, el('span', { class: 'status' }, 'Badges are switched off.'), turnOn('badges')),
    el('div', { class: 'badges' }, ...BADGES.map((b) => {
      const earned = app.rider.badges[b.id];
      return el('div', { class: earned ? 'badge on' : 'badge' }, el('strong', {}, b.name), el('span', {}, earned ? `Earned ${new Date(earned).toLocaleDateString()}` : b.how));
    })),
  ];

  const tabs = el('div', { class: 'row tabs' });
  const page = el('div', { class: 'locker-page' });
  const draw = () => {
    tabs.replaceChildren(...([['wear', 'CLOTHES'], ['level', 'LEVEL AND BADGES']] as const).map(([id, label]) => {
      const b = button(label, () => {
        app.lockerTab = id;
        draw();
        tabs.querySelector<HTMLElement>('.on')?.focus();
      }, app.lockerTab === id ? 'on' : '');
      b.setAttribute('aria-pressed', String(app.lockerTab === id));
      return b;
    }));
    // Both lie on top of each other, so the window is the same size for either.
    page.replaceChildren(...([['wear', wear], ['level', achievements]] as const).map(([id, parts]) =>
      el('div', { class: app.lockerTab === id ? '' : 'away' }, ...parts())));
  };
  draw();
  const view = frame(app, 'LOCKER ROOM', 'title', tabs, page);
  view.classList.add('locker');
  return view;
}
