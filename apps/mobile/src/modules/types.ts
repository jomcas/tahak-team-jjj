import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps, ComponentType } from 'react';

import type { Language } from '../i18n/types';

/** The five bottom tabs. The shell owns them; Feature Modules plug screens into them. */
export type TabId = 'explore' | 'hike' | 'ask' | 'guides' | 'profile';

export type HikeMode = 'solo' | 'group';

/** Props of a launch gate: it calls onDone once the hiker may continue, optionally naming the tab to open. */
export type LaunchGateProps = { onDone: (next?: { tab: TabId }) => void };

/** Where a module's screen goes. A module either fills one tab or has no screen at all. */
type TabSlot =
  | {
      /** The tab whose screen this module provides. One module per tab for now. */
      tab: TabId;
      /** Rendered under the shell's header (title and SOS control) and above the tab bar. */
      Screen: ComponentType;
    }
  | {
      // No tab, e.g. the Flare, which supplies the SOS control's action rather than a screen.
      tab?: undefined;
      Screen?: undefined;
    };

/**
 * What the shell's SOS control does (ADR 0001: the shell owns where it sits, the Flare module
 * what it does). One module supplies it.
 */
export type SosAction = {
  /** Opened by a tap on the SOS control, from any tab. Shows itself (a modal) while visible. */
  Screen: ComponentType<{ visible: boolean; onClose: () => void }>;
  /** A hook: true while the signal runs, which turns the SOS control fully red (ADR 0004). */
  useActive: () => boolean;
  /**
   * Lets the module open its Screen without a tap on SOS, e.g. the Assistant's Flare tool.
   * The shell subscribes the SOS control of the focused tab; returns the unsubscribe.
   */
  onOpenRequest?: (open: () => void) => () => void;
};

/** One parameter an Assistant tool takes, JSON-schema style. */
export type ToolParameter = {
  name: string;
  type: 'string' | 'number' | 'boolean';
  description: string;
  enum?: readonly string[];
  required?: boolean;
};

/**
 * What a tool returns: fixed, translated text written by the module (never by the model),
 * an optional title for its card, and structured data for logs and tests.
 */
export type ToolResult = {
  text: string;
  title?: string;
  data?: Record<string, unknown>;
};

/**
 * A tool the Assistant may call (ADR 0001). The owning module defines it and lists it in its
 * `tools`; adding one touches only that module. The Assistant picks a tool with `match`, a
 * cheap deterministic intent match (en, fil, Taglish), after emergency routing and before
 * the relevance gate, then shows `run`'s result as is.
 */
export type AssistantTool = {
  /** Unique across modules, e.g. 'hike.distance-to-next-waypoint'. */
  id: string;
  /** What the tool does, in each language. */
  description: Record<Language, string>;
  parameters: readonly ToolParameter[];
  /** The arguments when the question asks for this tool, or null when it does not. */
  match: (question: string) => Record<string, unknown> | null;
  run: (args: Record<string, unknown>, context: { language: Language }) => Promise<ToolResult>;
};

/** Context passed to a module's Hike-mode sheet when opened over the live map. */
export type HikeToolProps = {
  /** Active Destination Pack id for the running Hike. */
  destinationId: string;
  /** Name of the next Waypoint along the Trail, if any. */
  nextWaypointName: string | null;
  /** True while the hiker is off the Trail (Deviation). */
  inDeviation: boolean;
  /** Expand the host sheet to full height (e.g. when the hiker focuses an input). */
  onExpand: () => void;
  /** Close the sheet and return to the map. */
  onClose: () => void;
};

/**
 * A tool a Feature Module contributes to the full-screen Hike mode dock (ADR 0001).
 * Opens as a bottom sheet over the live map so the hiker never leaves the Trail.
 */
export type HikeTool = {
  /** Stable id, e.g. 'ask' or 'guides'. */
  id: string;
  /** Short label under the dock icon, in both languages. */
  label: Record<Language, string>;
  /** MaterialCommunityIcons icon name. */
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  /** Lower numbers sit further left in the dock. */
  order: number;
  /** Filled olive tile in the dock for the main tool (Ask). */
  primary?: boolean;
  /** Content rendered inside the Hike mode ToolSheet. */
  Sheet: ComponentType<HikeToolProps>;
};

/**
 * A self-contained feature (ADR 0001). Each lives in src/modules/<id>/, default-exports one
 * of these, and is listed with one line in src/modules/registry.ts. A module never edits the
 * shell or another module; it reaches other modules only through their public exports.
 */
export type FeatureModule = TabSlot & {
  /** Unique, matches the folder name. */
  id: string;
  /** Which Hike modes the feature applies to. */
  hikeModes: readonly HikeMode[];
  /** What must already be on the phone for it to work offline (ADR 0002). */
  offlineNeeds: readonly ('model' | 'destination-pack' | 'guide-library' | 'forecast')[];
  /**
   * Optional full screen the shell shows before the tabs at launch, such as first-launch
   * setup. It decides itself whether it is needed and calls onDone (at once, if not).
   */
  launchGate?: ComponentType<LaunchGateProps>;
  /** The SOS control's action. Only the Flare supplies one. */
  sos?: SosAction;
  /** Tools the Assistant may call (ADR 0001). */
  tools?: readonly AssistantTool[];
  /** Optional tool button + sheet this module contributes to full-screen Hike mode. */
  hikeTool?: HikeTool;
};
