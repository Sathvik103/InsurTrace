'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';
import { onServerWait, wakeServer } from '@/lib/wake';

const TOAST_ID = 'server-waking';
/** A normal check takes well under a second, so only a real wake-up gets a message. */
const SAY_SO_AFTER_MS = 2500;

/** Wakes the API when the site opens or is returned to, and explains the wait if someone is waiting. */
export function ServerWaker() {
  useEffect(() => {
    const wake = () => document.visibilityState === 'visible' && void wakeServer();
    wake();
    document.addEventListener('visibilitychange', wake);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onServerWait((waiting) => {
      clearTimeout(timer);
      if (waiting) {
        timer = setTimeout(
          () => toast.loading('Waking the server', { id: TOAST_ID, description: 'It rests when idle. This can take up to a minute, then carries on by itself.' }),
          SAY_SO_AFTER_MS,
        );
      } else {
        toast.dismiss(TOAST_ID);
      }
    });
    return () => {
      document.removeEventListener('visibilitychange', wake);
      clearTimeout(timer);
      off();
    };
  }, []);

  return null;
}
