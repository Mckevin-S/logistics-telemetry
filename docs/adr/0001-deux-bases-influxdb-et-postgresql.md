# ADR 0001 – Mesures dans InfluxDB, référentiel et alertes dans PostgreSQL

- Statut : accepté
- Date : 2026-11-27

## Contexte

L'entrepôt de démonstration compte 12 capteurs qui émettent toutes les 5 s, soit plus de 200 000 mesures par jour. Elles sont écrites en continu, lues par fenêtres de temps et agrégées ; elles ne sont jamais modifiées. À l'inverse, les zones, les capteurs, les règles et les alertes sont peu nombreux, modifiés, reliés entre eux et soumis à des contraintes (une seule alerte ouverte par règle et par capteur).

## Décision

- Les mesures vont dans InfluxDB 2 : écriture par lots, `aggregateWindow` pour les historiques, rétention de 30 jours.
- Le référentiel, les règles et les alertes vont dans PostgreSQL, avec des migrations SQL versionnées et des contraintes en base.
- Chaque stockage est derrière un port ; un même jeu de tests de contrat s'applique à l'adaptateur en mémoire et à l'adaptateur réel.

## Conséquences

- Les agrégations temporelles restent simples et rapides, sans table de mesures géante dans PostgreSQL.
- Il n'y a pas de transaction entre les deux bases. Une mesure écrite sans alerte enregistrée (panne entre les deux) n'est pas rejouée. C'est acceptable : la condition qui tient toujours déclenchera l'alerte au lot suivant.
- Grafana lit les deux bases directement.
- TimescaleDB aurait permis une seule base ; InfluxDB a été préféré pour son modèle dédié aux séries et pour l'exercice.
