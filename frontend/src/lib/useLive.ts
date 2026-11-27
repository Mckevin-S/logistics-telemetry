import { useEffect, useRef, useState } from 'react';
import type { Alert, Measurement } from '../api/types';

export type LiveStatus = 'connecting' | 'open' | 'closed';

export interface LiveHandlers {
  onMeasurements?: (measurements: Measurement[]) => void;
  onAlert?: (alert: Alert) => void;
}

/**
 * S'abonne au flux temps réel de l'API (Server-Sent Events). Le navigateur se reconnecte seul
 * après une coupure ; l'état de la connexion est exposé pour l'afficher.
 */
export function useLive(handlers: LiveHandlers): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const source = new EventSource('/api/stream');
    source.onopen = () => setStatus('open');
    source.onerror = () => setStatus(source.readyState === EventSource.CLOSED ? 'closed' : 'connecting');
    source.addEventListener('measurements', (e) => ref.current.onMeasurements?.(JSON.parse((e as MessageEvent).data)));
    source.addEventListener('alert', (e) => ref.current.onAlert?.(JSON.parse((e as MessageEvent).data)));
    return () => source.close();
  }, []);

  return status;
}
