/** Erreur métier : la liste décrit chaque problème, en français. */
export class DomainError extends Error {
  constructor(
    readonly code: 'INVALID' | 'NOT_FOUND' | 'CONFLICT',
    readonly errors: string[],
  ) {
    super(errors.join(' '));
  }
}
