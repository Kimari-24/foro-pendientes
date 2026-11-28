-- Esquema inicial: siete tablas del MVP. Todas las fechas en timestamptz (se muestran en America/Bogota).

create table foro (
    id          smallint generated always as identity primary key,
    nombre      text not null unique,
    tipo        text not null check (tipo in ('smf', 'foroactivo')),
    url_feed    text not null
);

create table personaje (
    id          integer generated always as identity primary key,
    foro_id     smallint not null references foro (id),
    nombre      text not null,
    perfil_id   text,               -- número u= en SMF; null en Foroactivo
    unique (foro_id, nombre)
);

create table tipo_actividad (
    id                      smallint generated always as identity primary key,
    nombre                  text not null unique,
    plazo_horas             integer,                -- null = sin plazo
    plazo_fin_de_mes        boolean not null default false,
    avisos_antes_horas      integer[] not null default '{}',  -- horas antes de vencer; 0 = al vencer
    aviso_inactividad_dias  integer,                -- recordatorio para tipos sin plazo
    puede_atrasarse         boolean not null default true,
    secciones               text[] not null default '{}'      -- secciones del foro que mapean a este tipo
);

create table tema (
    id              integer generated always as identity primary key,
    foro_id         smallint not null references foro (id),
    clave           text not null,
    titulo          text not null,
    url             text not null,
    seccion         text,
    personaje_id    integer references personaje (id),
    tipo_id         smallint references tipo_actividad (id),
    estado          text not null default 'activo' check (estado in ('activo', 'archivado')),
    unique (foro_id, clave)
);

create table mensaje (
    foro_id         smallint not null references foro (id),
    guid            text not null,
    tema_id         integer not null references tema (id),
    autor           text not null,
    es_mio          boolean not null,
    publicado_en    timestamptz not null,
    primary key (foro_id, guid)
);

create table pendiente (
    id              integer generated always as identity primary key,
    tema_id         integer references tema (id),   -- null para pendientes manuales (post-MVP)
    tipo_id         smallint references tipo_actividad (id),
    titulo          text not null,
    creado_en       timestamptz not null,           -- fecha del mensaje ajeno, no de la detección
    vence_en        timestamptz,
    cerrado_en      timestamptz,
    estado          text not null default 'abierto'
        check (estado in ('abierto', 'cerrado_a_tiempo', 'atrasado', 'cerrado_tarde', 'dormido'))
);

-- Solo un pendiente abierto por tema.
create unique index pendiente_abierto_por_tema
    on pendiente (tema_id) where estado in ('abierto', 'atrasado', 'dormido');

create table checkin (
    id          integer generated always as identity primary key,
    fecha       date not null unique,
    respuesta   text not null check (respuesta in ('si', 'no', 'atrasado')),
    nota        text
);

-- Tipos iniciales (editables sin tocar el código).
insert into tipo_actividad
    (nombre, plazo_horas, plazo_fin_de_mes, avisos_antes_horas, aviso_inactividad_dias, puede_atrasarse)
values
    ('Duelo',                         48,   false, '{24,6,0}',  null, true),
    ('Dinámica corta',                72,   false, '{24,6,0}',  null, true),
    ('Dinámica mensual',              null, true,  '{168,48,0}', null, true),
    ('Ministerio (con intervención)', null, false, '{}',        5,    false),
    ('Clase',                         null, false, '{}',        5,    false),
    ('Pociones',                      null, false, '{}',        5,    false),
    ('Caminante',                     null, false, '{}',        5,    false),
    ('Narrada',                       null, false, '{}',        5,    false),
    ('Social',                        null, false, '{}',        5,    false);
