import { NativeModules, Share } from 'react-native';

/**
 * Copies plain text to the device clipboard using React Native's built-in native Clipboard
 * module, falling back to the system share sheet if Clipboard is unavailable.
 */
export async function copyToClipboard(text: string): Promise<'copied' | 'shared'> {
  const nativeClipboard = NativeModules.Clipboard as { setString?: (content: string) => void } | undefined;
  if (nativeClipboard && typeof nativeClipboard.setString === 'function') {
    nativeClipboard.setString(text);
    return 'copied';
  }
  await Share.share({ message: text });
  return 'shared';
}
