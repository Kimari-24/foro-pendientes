"use client";

import { marcarHecho } from "../temas/acciones";

/** Cierra un pendiente a mano. Pide confirmación: desde el dashboard no se puede deshacer. */
export function BotonRespondido({ id, titulo, manual }: { id: number; titulo: string; manual: boolean }) {
  const texto = manual ? "Ya lo hice" : "Ya respondí";
  const pregunta = manual ? `¿Marcar “${titulo}” como hecho?` : `¿Marcar “${titulo}” como respondido?`;
  return (
    <form
      action={marcarHecho.bind(null, id)}
      onSubmit={(e) => {
        if (!confirm(pregunta)) e.preventDefault();
      }}
    >
      <button aria-label={`${texto}: ${titulo}`} className="enlace whitespace-nowrap text-xs">
        {texto}
      </button>
    </form>
  );
}
