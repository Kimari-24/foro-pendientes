-- MT: categoría de dinámica con cierre a fin de mes (mismos avisos que la dinámica mensual).
insert into tipo_actividad
    (nombre, plazo_horas, plazo_fin_de_mes, avisos_antes_horas, aviso_inactividad_dias, puede_atrasarse)
values ('MT', null, true, '{168,48,0}', null, true)
on conflict (nombre) do nothing;
