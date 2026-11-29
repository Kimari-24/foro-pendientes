"use client";

import { useCallback, useRef } from "react";
import type { Tema, TipoActividad } from "@/lib/tipos";
import { Formulario } from "../clasificar/Formulario";
import { archivarTema } from "./acciones";

/** Editar (tipo, nombre y plazo) y archivar o reactivar un tema. */
export function AccionesTema({ tema, tipos }: { tema: Tema; tipos: TipoActividad[] }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const cerrar = useCallback(() => dialogo.current?.close(), []);
  const archivado = tema.estado === "archivado";

  return (
    <span className="flex justify-end gap-1">
      {!archivado && tema.clasificado && (
        <button type="button" onClick={() => dialogo.current?.showModal()} aria-label={`Editar ${tema.nombre}`} className="btn btn--sm btn--ghost">
          Editar
        </button>
      )}
      <form
        action={archivarTema.bind(null, tema.id, !archivado)}
        onSubmit={(e) => {
          if (!archivado && !confirm(`¿Archivar “${tema.nombre}”? Si tiene un pendiente sin responder, se descarta.`)) e.preventDefault();
        }}
      >
        <button aria-label={`${archivado ? "Reactivar" : "Archivar"} ${tema.nombre}`} className="btn btn--sm btn--ghost">
          {archivado ? "Reactivar" : "Archivar"}
        </button>
      </form>

      {!archivado && tema.clasificado && (
        <dialog ref={dialogo} aria-labelledby={`editar-${tema.id}`} className="dialogo" onClick={(e) => e.target === dialogo.current && cerrar()}>
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 id={`editar-${tema.id}`} className="font-semibold">
              Editar tema
            </h2>
            <button type="button" onClick={cerrar} className="btn btn--sm btn--ghost" aria-label="Cerrar">
              ✕
            </button>
          </div>
          <Formulario tema={tema} tipos={tipos} tipoSugerido={null} motivo="" nombre={tema.nombre} detectado="" editando alGuardar={cerrar} />
        </dialog>
      )}
    </span>
  );
}
