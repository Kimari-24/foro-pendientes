-- Supabase ya no da permisos automáticos sobre tablas nuevas, ni siquiera a service_role
-- (la secret key). El dashboard solo lee, así que solo recibe SELECT.
-- Los jobs de Python escriben por la conexión directa a Postgres, no por esta llave.

grant usage on schema public to service_role;
grant select on foro, personaje, tipo_actividad, tema, mensaje, pendiente, checkin to service_role;
