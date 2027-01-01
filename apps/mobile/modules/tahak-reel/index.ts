import { requireOptionalNativeModule } from 'expo';
import type { ReelClip } from '../../src/modules/hike/memories/reel';

export default requireOptionalNativeModule<{
  findSaved(clips: ReelClip[]): Promise<string | null>;
  save(clips: ReelClip[]): Promise<string>;
  share(uri: string): Promise<void>;
}>('TahakReel');
