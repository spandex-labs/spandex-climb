import type { App } from '../../app';
import { REPO_URL, SUPPORT_URL } from '../../config';
import { version } from '../../../package.json';
import { el } from '../dom';
import { frame } from './frame';

export const DISCLAIMER = 'Not affiliated with or endorsed by Zwift, Wahoo, Strava or TrainingPeaks. All names belong to their owners.';

const link = (label: string, url: string) => el('a', { class: 'button', href: url, target: '_blank', rel: 'noopener noreferrer' }, label);

/** The project links for the configured address; none when it is empty. */
export function aboutLinks(repo: string): HTMLElement[] {
  const base = repo.replace(/\/+$/, '');
  return base ? [link('SOURCE ON GITHUB', base), link('REPORT A PROBLEM', `${base}/issues`)] : [];
}

/** The one place the app mentions support; nothing when no address is set. */
export function supportSection(support: string): HTMLElement[] {
  if (!support) return [];
  return [
    el('h3', {}, 'Support the project'),
    el('p', {}, 'Free forever. If you enjoy it, you can buy me a coffee.'),
    el('div', { class: 'row' }, link('BUY ME A COFFEE', support)),
  ];
}

export function aboutScreen(app: App): HTMLElement {
  const links = aboutLinks(REPO_URL);
  return frame(
    app,
    'ABOUT',
    'title',
    el('p', {}, `Spandex Climb, version ${version}`),
    el('h3', {}, 'Credits'),
    el('p', {}, 'Made by the Spandex Climb contributors. The pixel art, the music and the climbs are made for this app.'),
    el('h3', {}, 'Licence'),
    el('p', {}, 'MIT. Free to use, change and share; it comes with no warranty.'),
    links.length ? el('div', { class: 'row' }, ...links) : null,
    ...supportSection(SUPPORT_URL),
    el('p', { class: 'status' }, DISCLAIMER),
  );
}
