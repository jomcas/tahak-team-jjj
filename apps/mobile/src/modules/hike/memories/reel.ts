import { cleanCaption, photoHoldMs, type Memory } from './memory.ts';

export type ReelClip = { uri: string; photoMs: number; caption: string; top: boolean };

// Deliberately omit the route, camera metadata, coordinates and automatic place stamps.
export function reelClips(memories: readonly Memory[]): ReelClip[] {
  return memories
    .filter((m) => m.uri.trim().length > 0)
    .sort((a, b) => a.distanceM - b.distanceM || a.capturedAtMs - b.capturedAtMs)
    .map((m) => {
      const caption = cleanCaption(m.caption) ?? '';
      return {
        uri: m.uri,
        photoMs: m.kind === 'photo' ? photoHoldMs(caption || undefined) : 0,
        caption,
        top: caption.length > 0 && m.captionAt === 'top',
      };
    });
}
