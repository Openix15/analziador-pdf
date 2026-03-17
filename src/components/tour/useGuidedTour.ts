import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ACTIONS, EVENTS, STATUS, type CallBackProps } from 'react-joyride';

export function useGuidedTour({
  storageKey,
  autoStart = true,
  resetKey,
}: {
  storageKey: string;
  autoStart?: boolean;
  resetKey?: string | number;
}) {
  const [run, setRun] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const didAutoStartRef = useRef(false);
  const lastResetKeyRef = useRef<string | number | undefined>(resetKey);

  const hasSeen = useMemo(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  }, [storageKey]);

  useEffect(() => {
    if (!autoStart) return;
    if (hasSeen) return;
    if (didAutoStartRef.current) return;
    didAutoStartRef.current = true;
    const id = window.setTimeout(() => {
      setRun(true);
      setStepIndex(0);
    }, 250);
    return () => window.clearTimeout(id);
  }, [autoStart, hasSeen]);

  useEffect(() => {
    if (!run) return;
    if (lastResetKeyRef.current === resetKey) return;
    lastResetKeyRef.current = resetKey;
    setStepIndex(0);
  }, [resetKey, run]);

  const markSeen = useCallback(() => {
    try {
      localStorage.setItem(storageKey, '1');
    } catch {
      return;
    }
  }, [storageKey]);

  const start = useCallback(() => {
    setRun(true);
    setStepIndex(0);
  }, []);

  const stop = useCallback(() => {
    setRun(false);
    setStepIndex(0);
    markSeen();
  }, [markSeen]);

  const handleCallback = useCallback(
    (data: CallBackProps) => {
      const { action, index, status, type } = data;

      if (status === STATUS.FINISHED || status === STATUS.SKIPPED) {
        stop();
        return;
      }

      if (action === ACTIONS.CLOSE) {
        stop();
        return;
      }

      if (type === EVENTS.STEP_AFTER || type === EVENTS.TARGET_NOT_FOUND) {
        const delta = action === ACTIONS.PREV ? -1 : 1;
        setStepIndex(Math.max(0, index + delta));
      }
    },
    [stop],
  );

  return { run, stepIndex, start, stop, handleCallback, setRun, setStepIndex };
}

