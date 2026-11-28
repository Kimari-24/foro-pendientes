import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { usuarioActual } from "@/lib/auth";
import { obtenerDatos } from "@/lib/datos";
import type { Tema } from "@/lib/tipos";
import { EsqueletoTablero } from "../_componentes/Esqueleto";
import { Nav } from "../_componentes/Nav";

export default function PaginaTemas() {
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-5xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-semibold">Temas</h1>
        <Suspense fallback={<EsqueletoTablero filas={8} />}>
          <Listado />
        </Suspense>
      </main>
    </>
  );
}

async function Listado() {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/login");
  const { temas } = await obtenerDatos();
  const activos = temas.filter((t) => t.estado === "activo");
  const archivados = temas.filter((t) => t.estado === "archivado");

  return (
    <div className="space-y-8">
      <p className="text-sm text-text-muted">
        Un tema se sigue solo en cuanto uno de tus personajes publica en él. <span className="lcd text-text">{activos.length}</span> activos ·{" "}
        <span className="lcd text-text">{archivados.length}</span> archivados.
      </p>
      <Tabla titulo="Activos" temas={activos} vacio="No sigues ningún tema todavía." />
      {archivados.length > 0 && <Tabla titulo="Archivados" temas={archivados} vacio="" />}
    </div>
  );
}

function Tabla({ titulo, temas, vacio }: { titulo: string; temas: Tema[]; vacio: string }) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{titulo}</h2>
      {temas.length === 0 ? (
        <p className="text-sm text-text-muted">{vacio}</p>
      ) : (
        <div className="well overflow-x-auto">
          <table className="tabla tabla--compacta">
            <thead>
              <tr>
                <th className="text-left">Tema</th>
                <th className="hidden text-left sm:table-cell">Personaje</th>
                <th className="hidden text-left md:table-cell">Sección</th>
                <th className="text-left">Tipo</th>
              </tr>
            </thead>
            <tbody>
              {temas.map((t) => (
                <tr key={t.id}>
                  <td className="max-w-80">
                    <a href={t.url} target="_blank" rel="noreferrer" className="block truncate text-text hover:underline">
                      {t.nombre}
                    </a>
                    <span className="block text-xs">{t.foro}</span>
                  </td>
                  <td className="hidden whitespace-nowrap sm:table-cell">{t.personaje ?? "—"}</td>
                  <td className="hidden whitespace-nowrap md:table-cell">{t.seccion ?? "—"}</td>
                  <td className="whitespace-nowrap">
                    {t.clasificado ? (t.tipo ?? "—") : (
                      <Link href="/clasificar" className="tag tag--aviso">
                        Sin clasificar
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
