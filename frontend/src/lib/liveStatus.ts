import { createContext, useContext } from 'react';
import type { LiveStatus } from './useLive';

/** Les pages déclarent l'état de leur connexion temps réel ; le bandeau l'affiche. */
export const LiveStatusContext = createContext<(status: LiveStatus | undefined) => void>(() => undefined);
export const useReportLiveStatus = () => useContext(LiveStatusContext);
