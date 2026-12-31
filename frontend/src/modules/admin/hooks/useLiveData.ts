import { useCallback, useEffect, useRef, useState } from 'react';

const REFRESH_MS = 15_000;

/**
 * Loads something from the server and keeps it up to date while the page is open and visible.
 * `question` says what is being asked for, such as the page number and filters. A new question loads again,
 * and a late answer to an old one is thrown away. When a refresh fails, the last answer stays with `error` set.
 */
export function useLiveData<T>(load: () => Promise<T>, question: string, options: { everyMs?: number; enabled?: boolean } = {}) {
  const { everyMs = REFRESH_MS, enabled = true } = options;
  const [answer, setAnswer] = useState<{ question: string; data: T } | null>(null);
  const [failure, setFailure] = useState<{ question: string; message: string } | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const data = await loadRef.current();
      if (request !== latest.current) return;
      setAnswer({ question, data });
      setFailure(null);
    } catch (error: any) {
      if (request === latest.current) setFailure({ question, message: error?.message || 'The data could not be loaded' });
    }
  }, [question]);

  useEffect(() => {
    if (!enabled) return;
    reload();
    const refresh = () => {
      if (document.visibilityState === 'visible') reload();
    };
    const timer = setInterval(refresh, everyMs);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      latest.current++; // Whatever is still on its way belongs to the old question
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload, everyMs, enabled]);

  const data = answer?.question === question ? answer.data : null;
  const error = failure?.question === question ? failure.message : null;
  return { data, error, loading: enabled && !data && !error, reload };
}
