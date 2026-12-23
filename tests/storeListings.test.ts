// The translated store listings in store/localized/<lang>.md stay inside what the stores accept (Play: short
// description 80, full description 4000; App Store: subtitle 30, promotional text 170, keywords 100, description 4000).

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = 'store/localized';
const files = readdirSync(DIR).filter((f) => f.endsWith('.md'));

function field(text: string, label: string): string {
  const m = new RegExp(`^${label}: (.+)$`, 'm').exec(text);
  if (!m) throw new Error(`${label} is missing`);
  return m[1]!.trim();
}

function block(text: string, name: string): string {
  const m = new RegExp(`${name}_START\\n([\\s\\S]*?)\\n${name}_END`).exec(text);
  if (!m) throw new Error(`${name} is missing`);
  return m[1]!;
}

describe.each(files)('%s', (file) => {
  const text = readFileSync(`${DIR}/${file}`, 'utf8');
  it('fits the Play limits', () => {
    expect([...field(text, 'SHORT')].length).toBeLessThanOrEqual(80);
    expect([...block(text, 'PLAY_DESCRIPTION')].length).toBeLessThanOrEqual(4000);
  });
  it('fits the App Store limits', () => {
    expect([...field(text, 'SUBTITLE')].length).toBeLessThanOrEqual(30);
    expect([...field(text, 'PROMO')].length).toBeLessThanOrEqual(170);
    expect([...field(text, 'KEYWORDS')].length).toBeLessThanOrEqual(100);
    expect([...block(text, 'APPSTORE_DESCRIPTION')].length).toBeLessThanOrEqual(4000);
  });
});

it('covers every language the game has', () => {
  expect(files.map((f) => f.replace('.md', '')).sort()).toEqual(['de', 'es', 'fr', 'it', 'ja', 'pt', 'tr']);
});
