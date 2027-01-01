// First-hike planning and optional practice before the tabs. Replay from Explore.
// Dev only: tahak://setup/reset shows it again without uninstalling (see resetLink.ts).
import type { FeatureModule } from '../types';
import { listenForResetLinks } from './resetLink';
import { SetupScreen } from './SetupScreen';

listenForResetLinks();

export default {
  id: 'first-launch',
  launchGate: SetupScreen,
  hikeModes: ['solo', 'group'],
  offlineNeeds: [],
} satisfies FeatureModule;
