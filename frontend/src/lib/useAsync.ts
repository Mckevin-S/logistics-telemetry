import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../api/client';

export interface AsyncState<T> {
  data: T | undefined;
  errors: string[] | undefined;
  loading: boolean;
  reload: () => void;
}

/**
 * Charge une donnée et ignore les réponses arrivées après un changement de dépendance :
 * une réponse lente ne peut pas écraser une réponse plus récente.
 */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [errors, setErrors] = useState<string[]>();
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setErrors(undefined);
    load()
      .then((value) => current && setData(value))
      .catch((e: unknown) => current && setErrors(e instanceof ApiError ? e.errors : ['Erreur inattendue.']))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, errors, loading, reload };
}
