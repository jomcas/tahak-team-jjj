import type shellStrings from '../i18n/shell.strings';
import type { TabId } from '../modules';
import type { TahakIconName } from '../theme/TahakIcon';

export type TabDefinition = {
  id: TabId;
  labelKey: keyof typeof shellStrings.en;
  icon: TahakIconName;
};

// The five bottom tabs, in order (docs/plan.md, U2). The shell owns these; modules only fill them.
export const TABS: readonly TabDefinition[] = [
  { id: 'explore', labelKey: 'tabExplore', icon: 'explore' },
  { id: 'hike', labelKey: 'tabHike', icon: 'hike' },
  { id: 'ask', labelKey: 'tabAsk', icon: 'ask' },
  { id: 'guides', labelKey: 'tabGuides', icon: 'guides' },
  { id: 'profile', labelKey: 'tabProfile', icon: 'profile' },
];

/** Route params for the tab navigator: one route per tab, named by its TabId. */
export type TabParamList = Record<Exclude<TabId, 'explore'>, undefined> & {
  explore: { firstHikes: number } | undefined;
};

export function tabDefinition(id: TabId): TabDefinition {
  const tab = TABS.find((candidate) => candidate.id === id);
  if (!tab) throw new Error(`TABS is missing the ${id} tab`);
  return tab;
}
