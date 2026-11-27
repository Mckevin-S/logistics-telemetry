import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { LiveStatusContext } from '../lib/liveStatus';
import type { LiveStatus } from '../lib/useLive';

const STATUS_LABEL: Record<LiveStatus, string> = {
  connecting: 'Connexion au direct…',
  open: 'En direct',
  closed: 'Direct interrompu',
};


export function Layout() {
  const [status, setStatus] = useState<LiveStatus>();
  return (
    <LiveStatusContext.Provider value={setStatus}>
      <header className="masthead">
        <div className="masthead-inner">
          <NavLink to="/" className="brand">
            Vigie
          </NavLink>
          <nav aria-label="Navigation principale">
            <NavLink to="/" end>
              Supervision
            </NavLink>
            <NavLink to="/alertes">Alertes</NavLink>
            <NavLink to="/regles">Règles</NavLink>
          </nav>
          {status && (
            <span className={`connection ${status}`} role="status">
              {STATUS_LABEL[status]}
            </span>
          )}
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </LiveStatusContext.Provider>
  );
}
