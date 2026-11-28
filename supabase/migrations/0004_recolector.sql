-- El recolector (Python en GitHub Actions) usa la misma secret key por la API REST:
-- necesita escribir temas, mensajes y pendientes, y registrar personajes.

grant select, insert, update on foro, personaje, tipo_actividad, tema, mensaje, pendiente, checkin
    to service_role;
grant usage on all sequences in schema public to service_role;

insert into foro (nombre, tipo, url_feed) values
    ('Harrypotterhead', 'smf',
     'https://harrypotterhead.com/foro/index.php?action=.xml;type=atom;limit=50'),
    ('Eternal Spirit Gods', 'foroactivo',
     'https://eternalspiritgods.foroactivo.com/rss')
on conflict (nombre) do nothing;
