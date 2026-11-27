# ADR 0003 – Le temps réel par Server-Sent Events

- Statut : accepté
- Date : 2026-11-27

## Contexte

Le tableau de bord doit afficher les mesures et les alertes dès leur arrivée. Le flux va dans un seul sens, du serveur vers le navigateur ; les actions (acquitter, régler une règle) passent par l'API REST.

## Décision

- L'API expose `GET /api/stream` en Server-Sent Events, avec deux types d'événements : `measurements` et `alert`.
- Un battement est envoyé toutes les 20 s pour que les relais ne ferment pas la connexion.
- nginx relaie ce flux sans mise en tampon, avec un délai de lecture d'une heure.

## Conséquences

- Pas de bibliothèque ni de protocole en plus : `EventSource` est natif et se reconnecte seul.
- Les événements perdus pendant une coupure ne sont pas rejoués. Une page qui se recharge repart de l'état courant fourni par l'API REST.
- WebSocket deviendrait utile si le navigateur devait envoyer un flux continu, ce qui n'est pas le cas.
