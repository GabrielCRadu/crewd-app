import { useCallback, useEffect, useState } from 'react';

import { lookupUsername } from '../services/usernamesService';
import type { PublicCard } from '../services/usernamesService';

/**
 * Fișa publică a unui username (poza mică, numele), pentru linkurile din codul QR.
 * `error` = căutarea n-a mers (ex. fără internet), nu că fișa lipsește: atunci se poate reîncerca cu `retry`.
 */
export function usePublicCard(username: string): {
  card: PublicCard | null;
  loading: boolean;
  error: boolean;
  retry: () => void;
} {
  const [card, setCard] = useState<PublicCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    lookupUsername(username)
      .then((found) => {
        if (active) setCard(found);
      })
      .catch((e: unknown) => {
        console.warn('Nu am putut încărca fișa publică:', e);
        if (active) {
          setCard(null);
          setError(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [username, attempt]);

  return { card, loading, error, retry };
}
