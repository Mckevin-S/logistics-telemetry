-- Entrepôt de démonstration : les mêmes données que src/catalog.ts.
insert into zone (id, name) values
    ('RECEPTION', 'Réception'),
    ('STOCKAGE', 'Stockage'),
    ('FROID', 'Chambre froide'),
    ('PREPARATION', 'Préparation'),
    ('EXPEDITION', 'Expédition');

insert into sensor (id, name, kind, zone_id) values
    ('DOOR-Q1', 'Porte du quai 1', 'DOCK_DOOR', 'RECEPTION'),
    ('DOOR-Q2', 'Porte du quai 2', 'DOCK_DOOR', 'RECEPTION'),
    ('DOOR-Q3', 'Porte du quai 3', 'DOCK_DOOR', 'RECEPTION'),
    ('CONV-R1', 'Convoyeur réception → stock', 'CONVEYOR_COUNTER', 'RECEPTION'),
    ('TEMP-S1', 'Température du stockage', 'TEMPERATURE', 'STOCKAGE'),
    ('TEMP-F1', 'Chambre froide 1', 'TEMPERATURE', 'FROID'),
    ('TEMP-F2', 'Chambre froide 2', 'TEMPERATURE', 'FROID'),
    ('CONV-P1', 'Convoyeur préparation 1', 'CONVEYOR_COUNTER', 'PREPARATION'),
    ('CONV-P2', 'Convoyeur préparation 2', 'CONVEYOR_COUNTER', 'PREPARATION'),
    ('CONV-E1', 'Convoyeur expédition', 'CONVEYOR_COUNTER', 'EXPEDITION'),
    ('DOOR-E1', 'Porte d''expédition 1', 'DOCK_DOOR', 'EXPEDITION'),
    ('DOOR-E2', 'Porte d''expédition 2', 'DOCK_DOOR', 'EXPEDITION');

insert into alert_rule (id, label, kind, zone_id, comparator, threshold, for_seconds, severity, enabled) values
    ('COLD-TOO-WARM', 'Chambre froide trop chaude', 'TEMPERATURE', 'FROID', 'ABOVE', 8, 300, 'CRITICAL', true),
    ('CONVEYOR-STOPPED', 'Convoyeur à l''arrêt', 'CONVEYOR_COUNTER', null, 'EQUALS', 0, 120, 'WARNING', true),
    ('DOOR-LEFT-OPEN', 'Porte de quai ouverte trop longtemps', 'DOCK_DOOR', null, 'EQUALS', 1, 900, 'WARNING', true);
