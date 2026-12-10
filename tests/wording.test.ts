/**
 * Fails when a banned word turns up in text a user can see: any string in the
 * source, the page, or the README. The list is in banned-words.json.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { parseAst, transformWithOxc } from 'vite';
import { describe, expect, it } from 'vitest';
import config from './banned-words.json';

const WORDS = Object.values(config.words).flat();
const pattern = new RegExp(`(?<![a-z])(${WORDS.join('|')})(?![a-z])`, 'gi');

export function banned(text: string): string[] {
  const cleaned = config.allowedText.reduce((rest, allowed) => rest.split(allowed).join(' '), text);
  return [...cleaned.matchAll(pattern)].map((m) => m[0]);
}

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));

/** Every string and template text in a TypeScript file; comments and names in the code do not count. */
async function strings(file: string): Promise<string[]> {
  const { code } = await transformWithOxc(readFileSync(file, 'utf8'), file);
  const found: string[] = [];
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(visit);
    const n = node as Record<string, any>;
    if (n.type === 'Literal' && typeof n.value === 'string') found.push(n.value);
    if (n.type === 'TemplateElement') found.push(n.value.cooked ?? '');
    Object.values(n).forEach(visit);
  };
  visit(parseAst(code));
  return found;
}

describe('wording', () => {
  it('catches a banned word and lets the disclaimer through', () => {
    expect(banned('Ride Watopia on Zwift')).toEqual(['Watopia', 'Zwift']);
    expect(banned(config.allowedText[0])).toEqual([]);
    expect(banned('Connect Spotify')).toEqual(['Spotify']);
    expect(banned('parish, flagship')).toEqual([]);
  });

  it('has no banned words in the app', async () => {
    const hits: string[] = [];
    const sources = ['src', 'electron', 'server'].flatMap(files).filter((f) => f.endsWith('.ts') && !config.skippedFiles.includes(f));
    expect(sources.length).toBeGreaterThan(50);
    for (const file of sources) {
      for (const text of await strings(file)) {
        for (const word of banned(text)) hits.push(`${file}: "${word}" in "${text.slice(0, 80)}"`);
      }
    }
    for (const file of ['index.html', 'README.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'SECURITY.md', 'docs/pairing-problems.md', 'docs/training-science.md', 'docs/ride-analysis.md', 'electron-builder.yml', 'package.json']) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        // The test tool that reads our exports is a development package, not something shown.
        if (file === 'package.json' && line.includes('@garmin/fitsdk')) return;
        for (const word of banned(line)) hits.push(`${file}:${i + 1}: "${word}"`);
      });
    }
    expect(hits).toEqual([]);
  });
});
