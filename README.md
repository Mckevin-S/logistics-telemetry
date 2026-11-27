# Logistics Telemetry

[![CI](https://github.com/Mckevin-S/logistics-telemetry/actions/workflows/ci.yml/badge.svg)](https://github.com/Mckevin-S/logistics-telemetry/actions/workflows/ci.yml)
![Node 20](https://img.shields.io/badge/Node-20-5fa04e)
![NestJS 10](https://img.shields.io/badge/NestJS-10-e0234e)
![InfluxDB 2](https://img.shields.io/badge/InfluxDB-2.7-22adf6)
![React 18](https://img.shields.io/badge/React-18-61dafb)

Télémétrie des flux d'un entrepôt logistique. Les capteurs de l'entrepôt envoient leurs mesures toutes les 5 secondes :
- les compteurs de palettes des convoyeurs ;
- l'état des portes de quai (ouverte ou fermée) ;
- les températures du stockage et de la chambre froide.

L'API reçoit ces mesures par lots, les vérifie et les range dans une base de séries temporelles. Elle en tire les débits et l'historique de chaque capteur. Elle surveille aussi des règles d'alerte, par exemple « chambre froide au-dessus de 8 °C pendant 5 minutes » ou « convoyeur à l'arrêt depuis 2 minutes ». Le tableau de bord affiche tout cela en direct, sans recharger la page ; un tableau Grafana provisionné donne la même vue côté exploitation.

Le projet est aussi un exercice d'ingénierie :
- une détection d'alertes écrite en TypeScript pur, déterministe, et vérifiée par des tests de propriétés (découper le flux en lots ne change pas les alertes) ;
- deux bases, chacune pour ce qu'elle fait bien : InfluxDB pour les mesures, PostgreSQL pour le référentiel, les règles et l'historique des alertes ;
- une architecture hexagonale : les mêmes tests de contrat passent sur les adaptateurs en mémoire, sur PostgreSQL et sur InfluxDB (Testcontainers) ;
- un simulateur de capteurs à graine qui rejoue la même journée, incidents de démonstration compris ;
- des décisions d'architecture tracées dans des ADR.

> Projet personnel de démonstration. Le tableau de bord s'appelle « Vigie » ; l'entrepôt et ses capteurs sont fictifs.

## Fonctionnalités

- **Ingestion** : `POST /api/measurements` reçoit jusqu'à 1 000 mesures par lot.
  - Chaque mesure est vérifiée : capteur connu, date ni trop ancienne (24 h) ni dans le futur (60 s), valeur plausible pour le type de capteur (température entre −40 et 60 °C, porte à 0 ou 1, comptage entier).
  - Les mesures valides sont enregistrées ; les autres sont refusées une par une, avec leur position et la raison en français.
  - Les lots sont traités l'un après l'autre, dans leur ordre d'arrivée.
- **Supervision en direct** : le plan des zones (réception, stockage, chambre froide, préparation, expédition) montre la dernière valeur de chaque capteur.
  - Les convoyeurs affichent leur débit en palettes par heure.
  - Un capteur sans nouvelles depuis plus d'une minute est signalé comme muet.
  - Les nouvelles mesures et les alertes arrivent par Server-Sent Events ; le bandeau indique l'état de la connexion.
- **Historique d'un capteur** sur 1 h, 6 h ou 24 h, agrégé par fenêtres de 1 min à 1 h : somme des palettes, moyenne des températures, maximum pour les portes. Le seuil de la règle qui surveille le capteur est tracé sur la courbe.
- **Alertes** :
  - une alerte se déclenche quand la condition tient sans interruption pendant la durée de la règle ;
  - elle se résout d'elle-même dès que la condition cesse ;
  - un opérateur peut l'acquitter : elle reste ouverte tant que le problème dure, mais ne réclame plus d'attention ;
  - une seule alerte ouverte par règle et par capteur, garantie jusque dans la base ;
  - au redémarrage de l'API, les alertes ouvertes sont reprises sans être déclenchées une seconde fois.
- **Règles** : seuil, durée, gravité et activation se règlent depuis l'interface ; la détection applique le nouveau réglage dès le lot suivant. Une règle peut viser un type de capteur dans une seule zone (la température de la chambre froide, pas celle du stockage).
- **Grafana** : un tableau « Vigie – flux de l'entrepôt » est provisionné avec ses deux sources de données (débits, températures avec seuil, chronologie des portes, dernières alertes).
- **Interface adaptée au mobile**, navigation au clavier.

## Stack

| Couche | Technologies |
|---|---|
| API | Node 20, TypeScript, NestJS 10, Server-Sent Events (RxJS), Swagger |
| Données | InfluxDB 2.7 (mesures, requêtes Flux), PostgreSQL 16 (référentiel, règles, alertes ; migrations SQL) |
| Tableau de bord | React 18, TypeScript, Vite, React Router, Recharts |
| Exploitation | Grafana 11 (sources de données et tableau provisionnés) |
| Qualité | Jest, fast-check (tests de propriétés), Supertest, Testcontainers, Vitest, Testing Library, ESLint, Playwright |
| Livraison | Docker, Docker Compose, nginx, GitHub Actions |

## Architecture

Architecture hexagonale (ports et adaptateurs).
- Le domaine (validation des mesures, règles, détection des alertes, agrégation) est du TypeScript pur : il n'importe ni NestJS ni aucune bibliothèque.
- Les services d'application ne dépendent que des ports (`MeasurementStore`, `AlertRepository`, `LivePublisher`, `Clock`…). NestJS n'apparaît que dans les adaptateurs HTTP et l'assemblage.
- Les adaptateurs en mémoire, PostgreSQL et InfluxDB passent les mêmes tests de contrat.
- `test/architecture.spec.ts` lit les imports du code et fait échouer les tests si une dépendance va dans le mauvais sens.

```
backend/src
├── domain/          Mesures et leur validation, règles, détecteur d'alertes, agrégation par fenêtres
├── application/     Ingestion, supervision, alertes ; ports
├── adapters/
│   ├── http/        Contrôleurs REST et flux SSE, erreurs RFC 7807
│   ├── influx/      Mesures dans InfluxDB (écriture par lots, requêtes Flux)
│   ├── postgres/    Référentiel, règles et alertes ; migrations
│   ├── realtime/    Diffusion des événements temps réel
│   └── memory/      Adaptateurs en mémoire (tests, démonstration sans base)
├── simulator/       Capteurs simulés à graine, incidents de démonstration
└── catalog.ts       L'entrepôt de démonstration : zones, capteurs, règles

frontend/src
├── pages/           Supervision, capteur, alertes, règles
├── components/      Plan des zones, barre des flux, fil d'alertes, courbe d'historique
├── api/             Client typé et types de l'API
└── lib/             Abonnement au direct, formats, mise à jour des alertes et des mesures
```

L'interface n'appelle que `/api` sur sa propre origine : nginx relaie ces appels vers l'API (sans mise en tampon, pour le flux SSE) ; en développement, c'est le serveur Vite.

Plus de détails : [docs/architecture.md](docs/architecture.md) et les décisions d'architecture dans [docs/adr](docs/adr).

### La détection des alertes

1. Pour chaque couple (règle, capteur), le détecteur retient depuis quand la condition tient.
2. Une mesure qui remplit la condition démarre ce compteur s'il ne tourne pas ; une mesure qui ne la remplit pas le remet à zéro.
3. L'alerte se déclenche à la première mesure où la condition tient depuis au moins la durée de la règle. Elle n'est déclenchée qu'une fois.
4. Elle se résout à la première mesure où la condition ne tient plus.
5. Les mesures d'un lot sont traitées dans l'ordre chronologique ; une mesure plus ancienne que la dernière vue pour ce capteur est enregistrée mais ne joue pas sur les alertes.

Le détecteur ne lit pas l'horloge : il ne dépend que des dates des mesures. Rejouer les mêmes mesures donne les mêmes alertes, quel que soit le découpage en lots.

## API

Documentation interactive : http://localhost:8080/api/docs

| Méthode | Route | Rôle |
|---|---|---|
| POST | `/api/measurements` | Recevoir un lot de mesures (liste, ou objet `{ "measurements": [...] }`) |
| GET | `/api/zones` | Zones et dernière valeur de chaque capteur |
| GET | `/api/flows` | Débits de la dernière heure, portes ouvertes, alertes ouvertes |
| GET | `/api/sensors/{id}` | Un capteur et son unité |
| GET | `/api/sensors/{id}/history?range=&window=` | Historique agrégé (`1h`, `6h`, `24h` ; fenêtres `1m`, `5m`, `15m`, `1h`) |
| GET | `/api/alerts?status=&limit=` | Alertes (`OPEN`, `ACTIVE`, `ACKNOWLEDGED`, `RESOLVED`), les plus récentes d'abord |
| POST | `/api/alerts/{id}/acknowledge` | Acquitter une alerte |
| GET | `/api/rules` | Règles d'alerte |
| PUT | `/api/rules/{id}` | Régler une règle |
| GET | `/api/stream` | Flux SSE : événements `measurements` et `alert` |
| GET | `/api/health` | État de l'API |

Exemple :

```bash
curl -s -X POST http://localhost:8080/api/measurements -H 'Content-Type: application/json' \
  -d '[{ "sensorId": "TEMP-F1", "timestamp": "'"$(date -u +%FT%TZ)"'", "value": 3.4 }]'
# {"accepted":1,"rejected":[],"alertsRaised":0,"alertsResolved":0}
```

Les erreurs suivent le format Problem Details (RFC 7807), avec la liste des problèmes dans `errors` :

| Code | Cas |
|---|---|
| 400 | Lot vide ou trop gros, corps illisible, période ou statut inconnu, règle incohérente |
| 404 | Capteur, alerte ou règle introuvable |
| 409 | Acquittement d'une alerte déjà résolue |

## Lancer le projet

### Avec Docker (le plus simple)

```bash
docker compose up --build
```

- Tableau de bord : http://localhost:3000
- API et Swagger : http://localhost:8080/api/docs
- Grafana : http://localhost:3001 (lecture anonyme)

Au démarrage, le simulateur reconstitue les 6 dernières heures, puis envoie un lot toutes les 5 secondes. Ses incidents de démonstration reviennent toutes les 2 heures : un convoyeur bloqué, une chambre froide qui se réchauffe, une porte de quai oubliée ouverte. Pour voir une alerte tout de suite, abaissez le seuil de « Chambre froide trop chaude » à 0 °C et sa durée à 0 dans la page Règles.

### Sans base de données

```bash
cd backend && npm install && npm run build
npm run start:memory           # API en mémoire sur le port 8080
npm run simulate               # dans un second terminal
cd frontend && npm install && npm run dev   # http://localhost:3000
```

Les données sont perdues à l'arrêt ; Grafana n'est pas disponible dans ce mode.

### Variables

| Variable | Rôle | Valeur par défaut |
|---|---|---|
| `STORAGE` | `memory` pour se passer des bases | stockage persistant |
| `DATABASE_URL` | Connexion PostgreSQL | `postgres://telemetry:telemetry@localhost:5432/telemetry` |
| `INFLUX_URL`, `INFLUX_TOKEN`, `INFLUX_ORG`, `INFLUX_BUCKET` | Connexion InfluxDB | `http://localhost:8086`, `telemetry-dev-token`, `entrepot`, `telemetry` |
| `PORT` | Port de l'API | `8080` |
| `API_URL`, `BACKFILL_HOURS`, `SEED` (simulateur) | API cible, heures reconstituées, graine | `http://localhost:8080`, `6`, `2027` |
| `BACKEND_URL` (front, serveur de développement) | Adresse de l'API pour le relais `/api` | `http://localhost:8080` |

Les identifiants de `docker-compose.yml` ne servent qu'en local.

## Tests

```bash
cd backend && npm run lint && npm run typecheck && npm test   # unitaires, propriétés, API
cd backend && npm run test:int                                # intégration PostgreSQL et InfluxDB (Docker requis)
cd frontend && npm run lint && npm run typecheck && npm run test:ci
cd frontend && npm run e2e                                    # bout en bout, pile lancée avec docker compose
```

- **Domaine** :
  - `alert-detector.spec.ts` : déclenchement après la durée, résolution, condition interrompue, mesures dans le désordre ou en retard, durée nulle, reprise au redémarrage ;
  - `measurement.spec.ts`, `alert-rule.spec.ts`, `aggregation.spec.ts` : chaque règle de validation et ses valeurs limites, portée des règles par zone, agrégats par fenêtre.
- **Propriétés (fast-check)** :
  - déclenchements et résolutions alternent, en commençant par un déclenchement ;
  - une condition jamais remplie ne déclenche rien ;
  - découper le flux en lots ne change pas les alertes ;
  - l'agrégation conserve le total des palettes, quelle que soit la fenêtre.
- **Application** : ingestion (refus détaillés, ordre des lots, diffusion temps réel, reprise des alertes ouvertes), supervision (capteurs muets, débits), alertes (acquittement idempotent, conflit sur une alerte résolue, règle appliquée aussitôt).
- **Simulateur** : une mesure valide par capteur toutes les 5 s, même journée avec la même graine, chaque incident déclenche puis résout son alerte, aucune alerte hors incident.
- **Architecture** : le domaine n'importe que lui-même, l'application que le domaine, et les adaptateurs ne se connaissent pas entre eux.
- **API (Supertest)** : `test/api.spec.ts` parcourt l'API avec les adaptateurs en mémoire, erreurs comprises.
- **Contrats** : `test/contracts.ts` décrit le comportement attendu d'un stockage de mesures et d'un dépôt d'alertes. Ils sont exécutés sur les adaptateurs en mémoire, puis sur PostgreSQL et InfluxDB démarrés par Testcontainers (`test/storage.int.spec.ts`), avec les migrations et la contrainte d'unicité des alertes ouvertes.
- **Tableau de bord (Vitest, Testing Library)** : mises à jour reçues en direct (EventSource simulé), acquittement, réglage d'une règle avec correction d'une erreur, API injoignable, formats.
- **Bout en bout (Playwright)** : mesures reçues en direct, historique d'un capteur avec son seuil, règle abaissée qui déclenche une alerte, acquittée puis résolue, refus d'une règle invalide.

La CI GitHub Actions exécute toutes ces suites à chaque push et sur chaque pull request. Le job de bout en bout démarre la pile complète et vérifie aussi que Grafana a bien provisionné son tableau et ses deux sources de données.

## Organisation du dépôt

Les messages de commit suivent Conventional Commits. Le détail figure dans [CONTRIBUTING.md](CONTRIBUTING.md), les versions dans [CHANGELOG.md](CHANGELOG.md).

## Pistes d'évolution

- Ingestion MQTT, le protocole habituel des capteurs industriels, en plus de HTTP
- Authentification des capteurs (jeton par passerelle) et des opérateurs
- Notifications des alertes critiques (email, messagerie d'équipe)
- Sous-échantillonnage automatique des mesures anciennes (tâches InfluxDB) pour garder un historique long
- Branchement sur le jumeau numérique [warehouse-digital-twin](https://github.com/Mckevin-S/warehouse-digital-twin) pour calibrer ses scénarios sur les débits mesurés
