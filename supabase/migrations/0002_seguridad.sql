-- Nadie lee ni escribe con las llaves públicas: RLS activo sin políticas y permisos revocados.
-- El dashboard usa service_role (solo en el servidor) y los jobs de Python la conexión directa a Postgres.

do $$
declare
    t text;
begin
    foreach t in array array['foro', 'personaje', 'tipo_actividad', 'tema', 'mensaje', 'pendiente', 'checkin'] loop
        execute format('alter table %I enable row level security', t);
        execute format('revoke all on %I from anon, authenticated', t);
    end loop;
end $$;
