-- Clasificación por tema: cada tema nuevo queda "por clasificar" hasta que confirmo
-- su tipo, nombre y plazo en el dashboard. El plazo del tema manda sobre el del tipo.

alter table tema
    add column nombre       text,              -- nombre de la dinámica (por defecto, el título)
    add column plazo_modo   text not null default 'tipo'
        check (plazo_modo in ('tipo', 'horas', 'fecha', 'fin_de_mes', 'sin_plazo')),
    add column plazo_horas  integer check (plazo_horas > 0),
    add column vence_el     timestamptz,       -- fecha fija de cierre (plazo_modo = 'fecha')
    add column clasificado  boolean not null default false,
    add constraint plazo_completo check (
        (plazo_modo <> 'horas' or plazo_horas is not null)
        and (plazo_modo <> 'fecha' or vence_el is not null)
    );

create index tema_por_clasificar on tema (id) where not clasificado and estado = 'activo';
