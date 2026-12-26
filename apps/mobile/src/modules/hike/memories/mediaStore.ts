import { Directory, File, Paths } from 'expo-file-system';
import { getThumbnailAsync } from 'expo-video-thumbnails';

import type { MemoryKind } from './memory';

// Memory photos and videos live in the app's own document folder, one folder per Hike
// (memories/<hike key>/), never in the phone's Photos app. Works offline (ADR 0002).

function memoriesRoot(): Directory {
  return new Directory(Paths.document, 'memories');
}

function hikeFolder(key: string): Directory {
  const folder = new Directory(memoriesRoot(), key);
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  return folder;
}

/**
 * Moves a freshly taken photo or video (in the camera's cache) into the Hike's folder, and
 * for a video saves a still frame for its pin. Returns the stored file and its still.
 */
export async function storeMemoryMedia(
  key: string,
  id: string,
  kind: MemoryKind,
  sourceUri: string,
): Promise<{ uri: string; thumbnailUri: string }> {
  const folder = hikeFolder(key);
  const extension = kind === 'photo' ? 'jpg' : 'mp4';
  const target = new File(folder, `${id}.${extension}`);
  await new File(sourceUri).move(target);
  if (kind === 'photo') return { uri: target.uri, thumbnailUri: target.uri };

  try {
    const still = await getThumbnailAsync(target.uri, { time: 500, quality: 0.6 });
    const thumbnail = new File(folder, `${id}-still.jpg`);
    await new File(still.uri).move(thumbnail);
    return { uri: target.uri, thumbnailUri: thumbnail.uri };
  } catch {
    // A video without a still still plays; its pin shows a play icon instead.
    return { uri: target.uri, thumbnailUri: '' };
  }
}

/** Deletes one Memory's files. */
export function deleteMemoryMedia(uris: readonly string[]) {
  for (const uri of uris) {
    if (!uri) continue;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // Already gone.
    }
  }
}

/** Deletes a Hike's whole media folder. */
export function deleteHikeMedia(key: string) {
  try {
    const folder = new Directory(memoriesRoot(), key);
    if (folder.exists) folder.delete();
  } catch {
    // Already gone.
  }
}

export function memoryBytes() {
  try {
    return memoriesRoot().size ?? 0;
  } catch {
    return 0;
  }
}
