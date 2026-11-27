import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AlertsPage } from './pages/AlertsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RulesPage } from './pages/RulesPage';
import { SensorPage } from './pages/SensorPage';
import { SupervisionPage } from './pages/SupervisionPage';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<SupervisionPage />} />
        <Route path="capteurs/:id" element={<SensorPage />} />
        <Route path="alertes" element={<AlertsPage />} />
        <Route path="regles" element={<RulesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
