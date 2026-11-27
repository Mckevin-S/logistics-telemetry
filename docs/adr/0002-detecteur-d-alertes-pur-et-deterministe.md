# ADR 0002 – Un détecteur d'alertes pur, piloté par les dates des mesures

- Statut : accepté
- Date : 2026-11-27

## Contexte

Une alerte doit se déclencher quand une condition tient pendant une durée donnée. La solution la plus courante, une minuterie par règle et par capteur, rend le comportement dépendant de l'horloge du serveur et de la vitesse d'arrivée des lots. Elle est aussi difficile à tester.

## Décision

- `AlertDetector` est une classe du domaine sans dépendance. Il ne lit jamais l'horloge : il compare les dates des mesures.
- Les mesures d'un lot sont traitées dans l'ordre chronologique. Une mesure plus ancienne que la dernière vue pour son capteur est ignorée par le détecteur.
- Le détecteur garde, pour chaque couple (règle, capteur), la date où la condition a commencé à tenir et si une alerte est active.
- Les lots sont sérialisés par le service d'ingestion.

## Conséquences

- Rejouer les mêmes mesures donne les mêmes alertes ; fast-check vérifie que le découpage en lots ne change rien.
- La reconstitution de 6 heures par le simulateur produit les mêmes alertes qu'un fonctionnement en direct.
- Un capteur qui se tait ne fait ni déclencher ni résoudre d'alerte : le silence est signalé à part, dans la supervision.
