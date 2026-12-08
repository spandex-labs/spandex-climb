// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { SUPPORT_URL } from '../src/config';
import { aboutLinks, supportSection } from '../src/ui/screens/about';

describe('ABOUT links', () => {
  it('shows no button for an address that is not set', () => {
    expect(aboutLinks('')).toEqual([]);
    expect(supportSection('')).toEqual([]);
  });

  it('links to the Ko-fi page, as a plain external link', () => {
    expect(SUPPORT_URL).toBe('https://ko-fi.com/spandexlabs');
    const links = supportSection(SUPPORT_URL).flatMap((node) => [...node.querySelectorAll('a')]);
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe(SUPPORT_URL);
    expect(links[0].getAttribute('target')).toBe('_blank');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('points at the repository and its issue tracker', () => {
    const [source, issues] = aboutLinks('https://example.org/me/app/');
    expect(source.getAttribute('href')).toBe('https://example.org/me/app');
    expect(issues.getAttribute('href')).toBe('https://example.org/me/app/issues');
  });
});
