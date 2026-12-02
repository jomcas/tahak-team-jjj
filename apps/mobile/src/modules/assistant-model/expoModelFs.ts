import { fetch } from 'expo/fetch';
import { Directory, File, FileMode, Paths } from 'expo-file-system';

import diagnostics from '../../../modules/tahak-diagnostics';
import { createChunkedTransfer } from './chunkedTransfer';
import type { ModelFs } from './downloader';
import type { ModelManifest } from './manifest';

const fileUri = (path: string) => `file://${path}`;

/**
 * Creates a missing file or folder through its parent. Outside the app's internal folders,
 * expo-file-system grants WRITE only on paths that already exist and are writable, so a new
 * path must be made from its (existing) parent folder.
 */
function createChild(path: string, kind: 'file' | 'folder') {
  const parent = new Directory(fileUri(path.slice(0, path.lastIndexOf('/'))));
  const name = Paths.basename(path);
  if (kind === 'folder') parent.createDirectory(name);
  else parent.createFile(name, null);
}

/** One HTTP Range request. Hugging Face redirects to its CDN; the Range header follows. */
async function fetchRange(url: string, start: number, end: number, signal: AbortSignal): Promise<Uint8Array> {
  const response = await fetch(url, { headers: { Range: `bytes=${start}-${end}` }, signal });
  if (response.status !== 206) {
    // 200 means the server ignored the Range and would send the whole file.
    throw new Error(`range ${start}-${end}: HTTP ${response.status}, expected 206`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * The downloader's filesystem on the phone, with expo-file-system, under the app's external
 * files directory (/sdcard/Android/data/com.tahak.app/files), where llama.rn reads the model.
 */
export function createExpoModelFs(): ModelFs {
  return {
    folder(manifest: ModelManifest) {
      const root = diagnostics.externalFilesDir();
      if (!root) throw new Error('The external files directory is not available.');
      return `${root}/${manifest.folder}`;
    },

    size(path) {
      const file = new File(fileUri(path));
      return file.exists ? file.size : null;
    },

    makeFolder(path) {
      if (!new Directory(fileUri(path)).exists) createChild(path, 'folder');
    },

    rename(fromPath, toPath) {
      if (new File(fileUri(toPath)).exists) throw new Error(`${Paths.basename(toPath)} already exists`);
      new File(fileUri(fromPath)).rename(Paths.basename(toPath));
    },

    removePart(path) {
      if (!path.endsWith('.part')) throw new Error(`Refusing to delete ${path}: not a .part file`);
      const file = new File(fileUri(path));
      if (file.exists) file.delete();
    },

    download(url, path, fromByte, totalBytes, onProgress) {
      const destination = new File(fileUri(path));
      if (!destination.exists) createChild(path, 'file');
      // Several ranges in flight at once, appended in order (chunkedTransfer.ts): the .part
      // file stays a complete prefix, so its length is still where to resume.
      const handle = destination.open(FileMode.ReadWrite);
      handle.offset = fromByte;
      return createChunkedTransfer({
        url,
        fromByte,
        totalBytes,
        fetchRange,
        append: (bytes) => handle.writeBytes(bytes),
        close: () => handle.close(),
        onProgress,
      });
    },
  };
}

/** Deletes the test manifest's folder (dev only). Refuses any other folder. */
export function removeTestFolder(fs: ModelFs, manifest: ModelManifest): void {
  if (manifest.id !== 'test') throw new Error('Only the test download folder may be deleted.');
  const folder = new Directory(fileUri(fs.folder(manifest)));
  if (folder.exists) folder.delete();
}
