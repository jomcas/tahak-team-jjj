// Pure ordering and search/filter logic for Guides (Guides tab and Hike mode's Guides sheet).
// No React Native runtime imports so plain Node tests can verify it directly.

import type { Language } from '../../i18n/types.ts';
import type { Guide, GuideCategory, GuideSection } from './types.ts';

export type GuideFilter = 'all' | 'emergency' | GuideCategory;

function matchesQuery(guide: Guide, language: Language, needle: string): boolean {
  if (!needle) return true;
  if (guide.title[language].toLowerCase().includes(needle)) return true;
  if (guide.summary[language].toLowerCase().includes(needle)) return true;
  if (guide.title.en.toLowerCase().includes(needle)) return true;
  const words = [...guide.keywords.en, ...guide.keywords.fil];
  return words.some((keyword) => keyword.toLowerCase().includes(needle));
}

function matchesFilter(guide: Guide, filter: GuideFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'emergency') return guide.kind === 'emergency';
  return guide.category === filter;
}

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
  const emergency: Guide[] = [];
  const ordinary: Guide[] = [];
  for (const guide of guides) {
    if (!matchesQuery(guide, language, needle)) continue;
    if (guide.kind === 'emergency') emergency.push(guide);
    else ordinary.push(guide);
  }
  return { emergency, ordinary };
}

/**
 * Filters the Guide Library's category sections by search query and active chip filter,
 * dropping empty sections while preserving section and guide ordering.
 */
export function filterGuideSections(
  sections: readonly GuideSection[],
  language: Language,
  query: string,
  filter: GuideFilter,
): GuideSection[] {
  const needle = query.trim().toLowerCase();
  const out: GuideSection[] = [];
  for (const section of sections) {
    const guides = section.guides.filter(
      (guide) => matchesFilter(guide, filter) && matchesQuery(guide, language, needle),
    );
    if (guides.length > 0) out.push({ category: section.category, guides });
  }
  return out;
}
