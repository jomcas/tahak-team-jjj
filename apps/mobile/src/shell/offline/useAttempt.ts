import { useState } from 'react';

/**
 * Remembers that the hiker tapped "Try anyway" and how many bytes were there then, so a card can
 * tell "Trying…" from a download that really moves. Forgotten once the phone is online.
 */
export function useAttempt(offline: boolean): [attempt: number | null, setAttempt: (bytesDone: number) => void] {
  const [attempt, setAttempt] = useState<number | null>(null);
  if (!offline && attempt !== null) setAttempt(null);
  return [attempt, setAttempt];
}
