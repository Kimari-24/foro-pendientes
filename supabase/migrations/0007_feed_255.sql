-- Harrypotterhead: el feed acepta hasta 255 mensajes (~33 h de actividad, frente a ~10 h con 50).
-- Así un día con la PC apagada no deja mensajes sin leer. Las páginas de los temas piden
-- iniciar sesión, por eso no hay revisión de respaldo tema por tema.
update foro
set url_feed = 'https://harrypotterhead.com/foro/index.php?action=.xml;type=atom;limit=255'
where nombre = 'Harrypotterhead';
