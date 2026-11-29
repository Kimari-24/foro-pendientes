-- Al archivar un tema terminado, su pendiente sin cerrar pasa a "descartado":
-- ya no hay que responder, y no cuenta ni como a tiempo ni como tarde en las métricas.

alter table pendiente drop constraint pendiente_estado_check;
alter table pendiente add constraint pendiente_estado_check check (
    estado in ('abierto', 'cerrado_a_tiempo', 'atrasado', 'cerrado_tarde', 'dormido', 'descartado')
);
