import { useEffect, useState } from 'react';
import { isFestivalActive } from '../data/plans';

/** Recheck open pages at the cutoff, including when returning to a background tab. */
export function useFestivalActive(): boolean {
  const [active, setActive] = useState(() => isFestivalActive());
  useEffect(() => {
    const refresh = () => setActive(isFestivalActive());
    refresh();
    const timer = window.setInterval(refresh, 1000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return active;
}
