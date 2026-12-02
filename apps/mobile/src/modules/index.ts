import { indexByTab } from './indexByTab';
import * as registry from './registry';
import type { FeatureModule } from './types';

export type { TabModule } from './indexByTab';
export type {
  AssistantTool,
  FeatureModule,
  HikeMode,
  HikeTool,
  HikeToolProps,
  LaunchGateProps,
  SosAction,
  TabId,
  ToolParameter,
  ToolResult,
} from './types';

/** Every registered Feature Module, including those without a tab. */
export const featureModules: readonly FeatureModule[] = Object.values(registry);

/** The module that provides each tab's screen, if any. */
export const modulesByTab = indexByTab(featureModules);

/** The SOS control's action, from the one module that supplies it (the Flare), if any. */
export const sosAction = featureModules.find((module) => module.sos)?.sos;

/** Module-contributed tools for full-screen Hike mode, ordered left-to-right. */
export const hikeTools = featureModules
  .flatMap((module) => (module.hikeTool ? [module.hikeTool] : []))
  .sort((a, b) => a.order - b.order);
