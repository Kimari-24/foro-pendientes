"use client";

import { useActionState, useEffect, useRef } from "react";
import type { ForoBasico } from "@/lib/enlaces";
import type { PersonajeBasico } from "@/lib/tipos";
import { agregarTemaAMano, type Resultado } from "./acciones";

/** Para temas donde ya te tocaba responder antes de que el programa los siguiera. */
export function AgregarTema({ foros, personajes }: { foros: ForoBasico[]; personajes: PersonajeBasico[] }) {
  const [estado, enviar, enviando] = useActionState<Resultado | null, FormData>(agregarTemaAMano, null);
  const formulario = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) formulario.current?.reset();
  }, [estado]);

  return (
    <details className="card">
      <summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">Agregar un tema a mano</summary>
      <p className="mt-2 text-sm text-text-muted">
        Para un tema donde ya te toca responder y el programa todavía no sigue. Queda abajo con un pendiente abierto; en la siguiente revisión del foro se ajusta a la fecha del último mensaje que te dejaron.
      </p>
      <form ref={formulario} action={enviar} className="mt-4 grid gap-4 md:grid-cols-[1fr_14rem_auto] md:items-end">
        <label className="block">
          <span className="mb-1 block text-xs text-text-muted">Enlace del tema</span>
          <input name="enlace" type="url" required autoComplete="off" spellCheck={false} placeholder="https://harrypotterhead.com/foro/…" className="input" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-text-muted">Personaje</span>
          <select name="personaje_id" required defaultValue="" className="input">
            <option value="" disabled>
              Elige…
            </option>
            {foros.map((f) => {
              const suyos = personajes.filter((p) => p.foroId === f.id);
              return suyos.length ? (
                <optgroup key={f.id} label={f.nombre}>
                  {suyos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </select>
        </label>
        <button disabled={enviando} className="btn btn--primary">
          {enviando ? "Agregando…" : "Agregar"}
        </button>
      </form>
      {estado && (
        <p role={estado.ok ? "status" : "alert"} className={`mt-3 text-sm ${estado.ok ? "text-ok" : "text-danger"}`}>
          {estado.mensaje}
        </p>
      )}
    </details>
  );
}
