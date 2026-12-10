/** Window behaviour for the menu screens: move, resize, click outside to close, keyboard. */

interface Box {
  left: number;
  top: number;
  width?: string;
  height?: string;
}

const KEY = 'spandex-climb.window';
// Lists of songs are dragged around themselves, so they never take the window with them.
const INTERACTIVE = 'button, a, input, textarea, select, label, summary, .editor, .graph-holder, .song-list, .song-name, [draggable="true"]';

function boxes(): Record<string, Box> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}

function remember(name: string, box: Box | null): void {
  const all = boxes();
  if (box) all[name] = box;
  else delete all[name];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Not important enough to report.
  }
}

/** Keeps at least the title bar reachable, whatever the browser window does. */
function place(node: HTMLElement, left: number, top: number): void {
  const x = Math.max(80 - node.offsetWidth, Math.min(innerWidth - 80, left));
  const y = Math.max(0, Math.min(innerHeight - 40, top));
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;
  node.style.transform = 'none';
}

/**
 * Drag empty space to move, drag the corner to resize, double-click the title to reset.
 * A window with `data-drag="title"` moves by its title bar only, because its contents
 * are dragged around themselves.
 */
export function makeWindow(node: HTMLElement, name: string): void {
  const saved = boxes()[name];
  if (saved) {
    node.style.left = `${Math.max(0, Math.min(innerWidth - 200, saved.left))}px`;
    node.style.top = `${Math.max(0, Math.min(innerHeight - 100, saved.top))}px`;
    node.style.transform = 'none';
    node.style.width = saved.width ?? '';
    node.style.height = saved.height ?? '';
    // Once it is on screen and has a size: pull it back in if it would hang over the edge of the browser window.
    requestAnimationFrame(() => {
      if (!node.isConnected) return;
      const r = node.getBoundingClientRect();
      if (r.bottom > innerHeight) node.style.top = `${Math.max(0, innerHeight - r.height - 6)}px`;
      if (r.right > innerWidth) node.style.left = `${Math.max(0, innerWidth - r.width - 6)}px`;
    });
  }

  const store = () => {
    if (!node.isConnected) return;
    const r = node.getBoundingClientRect();
    remember(name, { left: r.left, top: r.top, width: node.style.width, height: node.style.height });
  };

  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const rect = node.getBoundingClientRect();
    const onCorner = e.clientX > rect.right - 20 && e.clientY > rect.bottom - 20;
    const target = e.target as Element;
    if (onCorner) {
      // Anchor the top left corner so the browser's resize handle behaves.
      place(node, rect.left, rect.top);
      node.style.width = `${rect.width}px`;
      addEventListener('pointerup', store, { once: true });
      return;
    }
    if (node.dataset.drag === 'title' && !target.closest('header')) return;
    // The scrollbar and anything clickable keep their usual job.
    if (target.closest(INTERACTIVE) || (target === node && e.clientX > rect.left + node.clientWidth)) return;
    const dx = e.clientX - rect.left;
    const dy = e.clientY - rect.top;
    let moved = false;
    const move = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 4) return;
      if (!moved) node.style.width = `${rect.width}px`;
      moved = true;
      place(node, m.clientX - dx, m.clientY - dy);
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      if (moved) store();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    e.preventDefault();
  });

  node.addEventListener('dblclick', (e) => {
    if (!(e.target as Element).closest('header') || (e.target as Element).closest('button')) return;
    node.removeAttribute('style');
    remember(name, null);
  });
}

const FOCUSABLE = 'button, a[href], input, textarea, select, [tabindex]';

function candidates(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (n) => !(n as HTMLButtonElement).disabled && n.offsetParent !== null && n.tabIndex >= 0 && getComputedStyle(n).visibility !== 'hidden',
  );
}

type Direction = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

/** True when the focused control needs the arrow key for itself. */
function keepsKey(node: Element, key: Direction): boolean {
  const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
  if (node instanceof HTMLTextAreaElement) return true;
  if (node instanceof HTMLSelectElement) return !horizontal;
  if (node instanceof HTMLInputElement) {
    if (node.type === 'range') return horizontal;
    if (node.type === 'number') return true;
    if (node.type === 'text') return horizontal;
  }
  return false;
}

/** Moves the focus to the nearest control in the direction of the arrow. */
export function arrowFocus(root: ParentNode, key: Direction): boolean {
  const all = candidates(root);
  if (!all.length) return false;
  const current = document.activeElement as HTMLElement | null;
  if (!current || !all.includes(current)) {
    (all.find((n) => n.matches('.primary, .on')) ?? all[0]).focus({ focusVisible: true } as FocusOptions);
    return true;
  }
  if (keepsKey(current, key)) return false;
  const from = current.getBoundingClientRect();
  const centre = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2] as const;
  const [x, y] = centre(from);
  let best: HTMLElement | null = null;
  let score = Infinity;
  for (const node of all) {
    if (node === current) continue;
    const r = node.getBoundingClientRect();
    const [nx, ny] = centre(r);
    const ahead =
      key === 'ArrowUp' ? from.top - ny : key === 'ArrowDown' ? ny - from.bottom : key === 'ArrowLeft' ? from.left - nx : nx - from.right;
    if (ahead <= 0) continue;
    // Distance along the arrow counts once, drifting sideways counts three times.
    const vertical = key === 'ArrowUp' || key === 'ArrowDown';
    const side = vertical
      ? Math.max(0, Math.max(r.left - from.right, from.left - r.right)) + Math.abs(nx - x) * 0.1
      : Math.max(0, Math.max(r.top - from.bottom, from.top - r.bottom)) + Math.abs(ny - y) * 0.1;
    const s = ahead + side * 3;
    if (s < score) {
      score = s;
      best = node;
    }
  }
  if (best) {
    best.focus({ focusVisible: true } as FocusOptions);
    best.scrollIntoView({ block: 'nearest' });
  }
  return true;
}
