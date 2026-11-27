# Contribuer

## Branches et commits

- `main` contient les versions livrées et taguées.
- Les évolutions se font sur des branches `feature/...`, `fix/...` ou `chore/...`, fusionnées après une CI verte.
- Les messages suivent [Conventional Commits](https://www.conventionalcommits.org/fr/) : `feat(alertes): ...`, `fix(api): ...`, `test: ...`, `docs: ...`.

## Règles de code

- Le domaine (`backend/src/domain`) n'importe que lui-même ; l'application n'importe que le domaine. `test/architecture.spec.ts` le vérifie.
- Une nouvelle règle de détection commence par un test, de préférence une propriété fast-check.
- Un nouvel adaptateur de stockage doit passer les tests de contrat de `test/contracts.ts`.
- Toute modification du schéma passe par une nouvelle migration dans `backend/migrations` ; ne modifiez jamais une migration déjà livrée.
- Les messages d'erreur destinés à l'utilisateur sont en français et disent comment corriger.

## Avant de pousser

```bash
cd backend && npm run lint && npm run typecheck && npm test && npm run test:int
cd frontend && npm run lint && npm run typecheck && npm run test:ci && npm run build
```
