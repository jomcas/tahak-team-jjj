import { Directory, File, Paths } from 'expo-file-system';
import { InteractionManager } from 'react-native';
import { isOffline } from '../../shell/connectivity';
import { createPhotoDiskCache, type PhotoCacheFs } from './photoCacheCore';

const CACHE_DIR_NAME = 'mountain-photos';
const INDEX_FILE = 'index.json';

function createExpoPhotoFs(): PhotoCacheFs {
  const dir = new Directory(Paths.cache, CACHE_DIR_NAME);
  const fileOf = (name: string) => new File(dir, name);

  return {
    async ensureDir() {
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    },

    async listFiles() {
      if (!dir.exists) return [];
      return dir
        .listAsRecords()
        .filter((entry) => !entry.isDirectory)
        .map((entry) => Paths.basename(entry.uri));
    },

    async readIndex() {
      const file = fileOf(INDEX_FILE);
      return file.exists ? file.text() : null;
    },

    async writeIndex(content) {
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      const file = fileOf(INDEX_FILE);
      if (!file.exists) file.create({ intermediates: true });
      file.write(content);
    },

    async download(url, filename) {
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      const tmp = fileOf(`.tmp-${filename}`);
      const target = fileOf(filename);
      if (tmp.exists) tmp.delete();
      const result = await File.downloadFileAsync(url, tmp, { idempotent: true });
      const bytes = result.size ?? 0;
      if (bytes <= 0) {
        if (tmp.exists) tmp.delete();
        return 0;
      }
      if (target.exists) target.delete();
      tmp.move(target);
      return bytes;
    },

    async removeFile(filename) {
      const file = fileOf(filename);
      if (file.exists) file.delete();
    },

    fileUri: (filename) => fileOf(filename).uri,
  };
}

export const photoDiskCache = createPhotoDiskCache({
  fs: createExpoPhotoFs(),
  isOffline,
});

/** Schedules low-priority background prefetching after UI animations/transitions finish. */
export function schedulePhotoPrefetch(urls: readonly string[], priority: 'high' | 'low' = 'low') {
  if (urls.length === 0 || isOffline()) return;
  InteractionManager.runAfterInteractions(() => {
    photoDiskCache.prefetch(urls, { priority });
  });
}
