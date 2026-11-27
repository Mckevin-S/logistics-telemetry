import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="panel">
      <h1>Page introuvable</h1>
      <p style={{ margin: '0.75rem 0 1rem' }}>Cette adresse ne correspond à aucune page de Vigie.</p>
      <Link className="button" to="/">
        Revenir à la supervision
      </Link>
    </div>
  );
}
