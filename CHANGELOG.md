# Journal des versions

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le projet respecte [SemVer](https://semver.org/lang/fr/).

## [Non publié]

### Ajouté

- Ingestion de mesures par lots, avec validation détaillée et stockage dans InfluxDB.
- Référentiel de l'entrepôt, règles et historique des alertes dans PostgreSQL, migrations SQL.
- Détection d'alertes avec durée minimale, résolution automatique, acquittement et reprise au redémarrage.
- Supervision, débits, historique agrégé et flux temps réel (Server-Sent Events) ; API documentée par Swagger.
- Simulateur de capteurs à graine avec incidents de démonstration ; mode de démonstration sans base.
- Tableau de bord « Vigie » : supervision en direct, historique d'un capteur, alertes, réglage des règles.
- Tableau Grafana provisionné.
- Tests unitaires, de propriétés, d'architecture, de contrat, d'intégration, de l'interface et de bout en bout ; CI GitHub Actions.
