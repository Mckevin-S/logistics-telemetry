# Architecture

## Vue d'ensemble

```
 capteurs (simulateur)                                  navigateur (Vigie)
        │  POST /api/measurements, lots ≤ 1 000              ▲  REST /api/…  +  SSE /api/stream
        ▼                                                    │
 ┌────────────────────────── API NestJS ─────────────────────┴────┐
 │ adaptateurs HTTP ──► IngestionService ──► AlertDetector (domaine)│
 │                      MonitoringService     AlertingService       │
 │        ports : MeasurementStore · SensorCatalog · RuleRepository │
 │                AlertRepository · LivePublisher · Clock           │
 └──────┬───────────────────────────┬───────────────────┬──────────┘
        ▼                           ▼                   ▼
   InfluxDB 2.7                PostgreSQL 16        diffusion RxJS
   mesures (Flux)              zones, capteurs,     vers les clients SSE
        ▲                      règles, alertes
        └──────── Grafana ─────────┘
```

nginx sert le tableau de bord et relaie `/api` vers l'API sans mise en tampon, ce qui laisse passer le flux SSE.

## Parcours d'un lot de mesures

1. Le contrôleur accepte une liste ou un objet `{ measurements }` et le passe à `IngestionService.ingest`.
2. Les lots passent dans une file : un lot n'est traité qu'une fois le précédent terminé. Le détecteur voit donc les mesures dans leur ordre d'arrivée, même si plusieurs requêtes arrivent en même temps.
3. `validateBatch` (domaine) sépare les mesures valides des refus, chacun avec sa position et sa raison.
4. Les mesures valides sont écrites dans InfluxDB : mesure `sensor_reading`, étiquettes `sensor_id`, `zone_id`, `kind`, champ `value`.
5. Le détecteur reçoit les mesures triées par date et renvoie des événements `raised` ou `resolved`. Le service les enregistre dans PostgreSQL. L'index unique partiel `alert_one_open_per_rule_and_sensor` interdit deux alertes ouvertes pour le même couple.
6. Le lot, puis chaque alerte, sont publiés sur la diffusion temps réel. Le flux SSE les envoie aux tableaux de bord, avec un battement toutes les 20 s pour garder la connexion ouverte.

## Démarrage

`IngestionService.init` charge les règles et les alertes ouvertes. Le détecteur reprend ces alertes : elles se résoudront à la première mesure normale, sans être déclenchées une seconde fois.

Modifier une règle recharge les règles du détecteur. Une règle désactivée ou retirée oublie son suivi en cours.

## Lectures

| Besoin | Source | Calcul |
|---|---|---|
| Dernière valeur par capteur | InfluxDB `last()` sur 24 h | capteur muet si plus d'une minute sans mesure |
| Débits de la dernière heure | InfluxDB `sum()` des convoyeurs | ramenés en palettes par heure |
| Historique | InfluxDB `aggregateWindow` | `sum` (convoyeurs), `mean` (températures), `max` (portes) ; fenêtres datées par leur fin |
| Alertes, règles | PostgreSQL | |

Les fonctions d'agrégation sont passées à Flux par `fluxExpression` depuis une table fermée ; les autres paramètres passent par les fonctions d'échappement de la bibliothèque cliente (`fluxString`, `fluxDateTime`, `fluxDuration`). Aucune valeur reçue n'est concaténée dans une requête.

## Simulateur

`WarehouseSimulator` produit une mesure par capteur toutes les 5 s, à partir d'un générateur à graine (mulberry32). Les incidents de démonstration sont planifiés à partir de l'heure de départ et reviennent toutes les 2 heures :
- convoyeur de préparation bloqué ;
- chambre froide qui se réchauffe au-dessus de 8 °C ;
- porte d'expédition restée ouverte.

Le script `simulator/run.ts` attend que l'API réponde, reconstitue les heures passées par lots, puis envoie en continu.

## Tableau de bord

- `useLive` ouvre un `EventSource` sur `/api/stream`. Le navigateur se reconnecte seul ; l'état de la connexion est affiché dans le bandeau.
- Les pages chargent d'abord l'état courant par REST, puis appliquent les événements reçus : `applyMeasurements` garde la mesure la plus récente par capteur, `upsertAlert` remplace une alerte connue sans la dupliquer.
