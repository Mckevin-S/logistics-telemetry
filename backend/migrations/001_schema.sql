create table zone (
    id   text primary key,
    name text not null
);

create table sensor (
    id      text primary key,
    name    text not null,
    kind    text not null check (kind in ('CONVEYOR_COUNTER', 'DOCK_DOOR', 'TEMPERATURE')),
    zone_id text not null references zone (id)
);

create table alert_rule (
    id          text primary key,
    label       text             not null,
    kind        text             not null check (kind in ('CONVEYOR_COUNTER', 'DOCK_DOOR', 'TEMPERATURE')),
    zone_id     text references zone (id),
    comparator  text             not null check (comparator in ('ABOVE', 'BELOW', 'EQUALS')),
    threshold   double precision not null,
    for_seconds integer          not null check (for_seconds between 0 and 86400),
    severity    text             not null check (severity in ('WARNING', 'CRITICAL')),
    enabled     boolean          not null
);

create table alert (
    id              text primary key,
    rule_id         text             not null references alert_rule (id),
    rule_label      text             not null,
    severity        text             not null,
    sensor_id       text             not null references sensor (id),
    sensor_name     text             not null,
    zone_id         text             not null,
    condition_since timestamptz      not null,
    raised_at       timestamptz      not null,
    raised_value    double precision not null,
    acknowledged_at timestamptz,
    resolved_at     timestamptz
);

-- Au plus une alerte ouverte par couple (règle, capteur).
create unique index alert_one_open_per_rule_and_sensor on alert (rule_id, sensor_id) where resolved_at is null;
create index alert_by_raised_at on alert (raised_at desc);
