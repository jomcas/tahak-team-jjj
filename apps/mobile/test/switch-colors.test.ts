// The switch's thumb overlaps its track and the card behind it. By night it once had the card's
// own color and disappeared.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { palettes, switchColors } from '../src/theme/tokens.ts';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

for (const on of [true, false]) {
  test(`by night the thumb stands out from the card and the track when ${on ? 'on' : 'off'}`, () => {
    const { thumb, track } = switchColors('night', on);
    assert.ok(contrast(thumb, palettes.night.surface) >= 3);
    assert.ok(contrast(thumb, on ? track.true : track.false) >= 3);
  });
}
