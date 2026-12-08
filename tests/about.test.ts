// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { aboutLinks } from '../src/ui/screens/about';

const labels = (repo: string, support: string) => aboutLinks(repo, support).map((a) => a.textContent);

describe('ABOUT links', () => {
  it('shows no button for an address that is not set', () => {
    expect(labels('', '')).toEqual([]);
    expect(labels('', 'https://example.org/give')).toEqual(['SUPPORT / DONATE']);
  });

  it('points at the repository and its issue tracker', () => {
    const [source, issues] = aboutLinks('https://example.org/me/app/', '');
    expect(source.getAttribute('href')).toBe('https://example.org/me/app');
    expect(issues.getAttribute('href')).toBe('https://example.org/me/app/issues');
  });
});
