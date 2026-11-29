"use client";

import { useActionState, useEffect, useState } from "react";
import { describirPlazoTipo, diaDeCierre } from "@/lib/plazos";
import type { PlazoModo, Tema, TipoActividad } from "@/lib/tipos";
import { clasificarTema, type Resultado } from "./acciones";

interface Props {
  tema: Tema;
  tipos: TipoActividad[];
  tipoSugerido: number | null;
  motivo: string;
  nombre: string;
  detectado: string;
  /** Tema ya clasificado: arranca con sus valores y no muestra sugerencia. */
  editando?: boolean;
  alGuardar?: () => void;
}

export function Formulario({ tema, tipos, tipoSugerido, motivo, nombre, detectado, editando = false, alGuardar }: Props) {
  const [estado, enviar, enviando] = useActionState<Resultado | null, FormData>(clasificarTema, null);
  const [tipoId, setTipoId] = useState<number | "">((editando ? tema.tipoId : tipoSugerido) ?? "");
  const [modo, setModo] = useState<PlazoModo>(editando ? tema.plazoModo : "tipo");
  useEffect(() => {
    if (estado?.ok) alGuardar?.();
  }, [estado, alGuardar]);
  const tipo = tipos.find((t) => t.id === tipoId) ?? null;
  const id = `t${tema.id}`;

  const MODOS: { valor: PlazoModo; texto: string }[] = [
    { valor: "tipo", texto: tipo ? `Del tipo (${describirPlazoTipo(tipo)})` : "Del tipo" },
    { valor: "horas", texto: "Horas" },
    { valor: "fecha", texto: "Fecha de cierre" },
    { valor: "fin_de_mes", texto: "Fin de mes" },
    { valor: "sin_plazo", texto: "Sin plazo" },
  ];

  return (
    <form action={enviar} className="card space-y-4" aria-labelledby={`${id}-titulo`}>
      <input type="hidden" name="tema_id" value={tema.id} />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <a id={`${id}-titulo`} href={tema.url} target="_blank" rel="noreferrer" className="font-semibold hover:underline">
          {tema.titulo}
        </a>
        <span className="text-xs text-text-muted">
          {tema.foro} · {tema.seccion ?? "sin sección"} · {tema.personaje ?? "—"}{detectado && ` · ${detectado}`}
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className="mb-1 flex justify-between text-xs text-text-muted">
            Tipo
            {!editando && tipoSugerido !== null && tipoId === tipoSugerido && <span className="text-accent">Sugerido {motivo}</span>}
          </span>
          <select name="tipo_id" required value={tipoId} onChange={(e) => setTipoId(e.target.value ? Number(e.target.value) : "")} className="input">
            <option value="" disabled>
              Elige un tipo…
            </option>
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-text-muted">Nombre de la dinámica</span>
          <input name="nombre" required autoComplete="off" defaultValue={nombre} maxLength={200} className="input" />
        </label>
        <label className="block md:col-span-2">
          <span className="mb-1 block text-xs text-text-muted">Enlace del tema (mejor el del primer mensaje que el de una respuesta)</span>
          <input name="enlace" type="url" required autoComplete="off" spellCheck={false} defaultValue={tema.url} className="input" />
        </label>
      </div>

      <fieldset>
        <legend className="mb-1 text-xs text-text-muted">Plazo para responder (se cuenta desde el último mensaje que te dejaron)</legend>
        <div className="flex flex-wrap gap-px">
          {MODOS.map((m) => (
            <label key={m.valor} className={`opcion ${modo === m.valor ? "opcion--activa" : ""}`}>
              <input type="radio" name="plazo_modo" value={m.valor} checked={modo === m.valor} onChange={() => setModo(m.valor)} className="sr-only" />
              {m.texto}
            </label>
          ))}
        </div>
        {modo === "horas" && (
          <label className="mt-3 flex items-center gap-2">
            <input name="plazo_horas" type="number" min={1} max={2880} required defaultValue={(editando ? tema.plazoHoras : null) ?? tipo?.plazoHoras ?? 48} className="input input--sm w-28" />
            <span className="text-sm text-text-muted">horas</span>
          </label>
        )}
        {modo === "fecha" && (
          <label className="mt-3 flex items-center gap-2">
            <input name="vence_el" type="date" required defaultValue={editando && tema.venceEl ? diaDeCierre(tema.venceEl) : undefined} className="input input--sm w-44" />
            <span className="text-sm text-text-muted">vence al terminar ese día (hora de CDMX)</span>
          </label>
        )}
        {modo === "fin_de_mes" && <p className="mt-3 text-sm text-text-muted">Vence al terminar el mes en que empezó el tema (hora de CDMX).</p>}
      </fieldset>

      <div className="flex flex-wrap items-center gap-4">
        <button disabled={enviando} className="btn btn--primary">
          {enviando ? "Guardando…" : editando ? "Guardar cambios" : "Confirmar"}
        </button>
        {estado && (
          <p role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-ok" : "text-danger"}`}>
            {estado.mensaje}
          </p>
        )}
      </div>
    </form>
  );
}
