-- Dinámicas de Harrypotterhead que faltaban (Duelo, Poción y MT ya existen).
-- Sin plazo fijo: el plazo se elige al clasificar cada tema (horas, fecha de cierre o fin de mes).
-- Con plazo elegido se pueden atrasar; sin plazo, recuerdan a los 5 días sin responder.
insert into tipo_actividad
    (nombre, plazo_horas, plazo_fin_de_mes, avisos_antes_horas, aviso_inactividad_dias, puede_atrasarse)
values
    ('MOD', null, false, '{24,6,0}', 5, true),
    ('Item', null, false, '{24,6,0}', 5, true),
    ('Nimbus', null, false, '{24,6,0}', 5, true),
    ('Lucha', null, false, '{24,6,0}', 5, true),
    ('Situación', null, false, '{24,6,0}', 5, true),
    ('Misión', null, false, '{24,6,0}', 5, true),
    ('Ritual', null, false, '{24,6,0}', 5, true),
    ('Caos', null, false, '{24,6,0}', 5, true),
    ('Caza', null, false, '{24,6,0}', 5, true),
    ('M. Antigua', null, false, '{24,6,0}', 5, true)
on conflict (nombre) do nothing;
