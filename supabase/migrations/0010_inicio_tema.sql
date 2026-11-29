-- Fecha en que empezó cada tema (el primer mensaje que conozco de él).
-- "Fin de mes" (MT, dinámica mensual) vence al final del mes en que empezó el tema,
-- aunque te respondan ya en el mes siguiente.
alter table tema add column iniciado_en timestamptz not null default now();

update tema t
set iniciado_en = least(t.iniciado_en, (select min(m.publicado_en) from mensaje m where m.tema_id = t.id));
