-- Sprint 3: avisos por Telegram.
-- aviso: qué recordatorio ya se envió por cada pendiente (para no repetirlo).
-- bot_estado: último update de Telegram procesado (respuestas a botones).

create table aviso (
    pendiente_id  integer not null references pendiente (id) on delete cascade,
    clave         text not null,              -- 'nuevo', 'antes_24', 'antes_0', 'inactivo_5'…
    enviado_en    timestamptz not null default now(),
    primary key (pendiente_id, clave)
);

create table bot_estado (
    id              smallint primary key default 1 check (id = 1),
    ultimo_update   bigint not null default 0
);
insert into bot_estado default values;

alter table aviso enable row level security;
alter table bot_estado enable row level security;
revoke all on aviso, bot_estado from anon, authenticated;
grant select, insert, update on aviso, bot_estado to service_role;
