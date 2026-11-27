import { useEffect, useState } from 'react';

/** Heure courante, rafraîchie à intervalle régulier (durées « depuis » qui avancent). */
export function useNow(everyMs = 15_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(id);
  }, [everyMs]);
  return now;
}
