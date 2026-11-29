import { redirect } from "next/navigation";
import { Suspense } from "react";
import { usuarioActual } from "@/lib/auth";
import { obtenerDatos } from "@/lib/datos";
import { relativo } from "@/lib/formato";
import { nombreSugerido, sugerirTipo } from "@/lib/plazos";
import { EsqueletoTablero } from "../_componentes/Esqueleto";
import { Nav } from "../_componentes/Nav";
import { AgregarTema } from "./AgregarTema";
import { Formulario } from "./Formulario";

export default function PaginaClasificar() {
  return (
    <>
      <Nav />
      <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-semibold">Por clasificar</h1>
        <Suspense fallback={<EsqueletoTablero filas={2} />}>
          <Bandeja />
        </Suspense>
      </main>
    </>
  );
}

async function Bandeja() {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/login");
  const { temas, tipos, foros, personajes } = await obtenerDatos();
  const ahora = new Date();
  const pendientes = temas.filter((t) => t.estado === "activo" && !t.clasificado).reverse(); // el más antiguo primero
  const historial = temas.filter((t) => t.clasificado);

  const agregar = <AgregarTema foros={foros} personajes={personajes} />;
  if (pendientes.length === 0) {
    return (
      <div className="space-y-4">
        {agregar}
        <p className="text-sm text-text-muted">Todo clasificado. Cuando uno de tus personajes publique en un tema nuevo, aparecerá aquí.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {agregar}
      <p className="text-sm text-text-muted">
        {pendientes.length === 1 ? (
          <>
            <span className="lcd text-text">1</span> tema nuevo. Mientras no lo confirmes, su pendiente no tiene vencimiento.
          </>
        ) : (
          <>
            <span className="lcd text-text">{pendientes.length}</span> temas nuevos. Mientras no los confirmes, sus pendientes no tienen vencimiento.
          </>
        )}
      </p>
      {pendientes.map((t) => {
        const s = sugerirTipo(t, tipos, historial);
        return (
          <Formulario
            key={t.id}
            tema={t}
            tipos={tipos}
            tipoSugerido={s.tipoId}
            motivo={s.motivo}
            nombre={nombreSugerido(t.nombre)}
            detectado={t.detectadoEn ? `seguido ${relativo(t.detectadoEn, ahora)}` : ""}
          />
        );
      })}
    </div>
  );
}
