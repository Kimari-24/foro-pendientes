-- Cuándo leyó el recolector cada foro por última vez. El dashboard lo muestra
-- para que se note si una respuesta tuya aún no se ha revisado.
alter table foro add column revisado_en timestamptz;
