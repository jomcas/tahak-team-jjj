// Pure ordering and search filter for Hike mode's Guides sheet (Emergency Guides first).
// No React Native runtime imports so plain Node tests can verify it directly.

import type { Language } from '../../i18n/types.ts';
import type { Guide } from './types.ts';

/**
 * Splits Guides into Emergency Guides (always first on the trail) and ordinary Guides,
 * filtered by a case-insensitive substring match over title, summary, and keywords.
 */
export function splitAndFilterGuides(
  guides: readonly Guide[],
  language: Language,
  query: string,
): { emergency: Guide[]; ordinary: Guide[] } {
  const needle = query.trim().toLowerCase();
  const matches = (guide: Guide) => {
    if (!needle) return true;
    if (guide.title[language].toLowerCase().includes(needle)) return true;
    if (guide.summary[language].toLowerCase().includes(needle)) return true;
    if (guide.title.en.toLowerCase().includes(needle)) return true;
    const words = [...guide.keywords.en, ...guide.keywords.fil];
    return words.some((keyword) => keyword.toLowerCase().includes(needle));
  };

  const emergency: Guide[] = [];
  const ordinary: Guide[] = [];
  for (const guide of guides) {
    if (!matches(guide)) continue;
    if (guide.kind === 'emergency') emergency.push(guide);
    else ordinary.push(guide);
  }
  return { emergency, ordinary };
}
