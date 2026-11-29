import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { usuarioActual } from "@/lib/auth";
import { obtenerDatos } from "@/lib/datos";
import { relativo } from "@/lib/formato";
import { aTiempo, porResponder, rachaCheckin, resumen, venceEnMenosDe, yaRespondidos } from "@/lib/metricas";
import type { Pendiente } from "@/lib/tipos";
import { Dato } from "./_componentes/Dato";
import { EsqueletoTablero } from "./_componentes/Esqueleto";
import { Nav } from "./_componentes/Nav";
import { marcarHecho } from "./temas/acciones";

export default function PaginaPendientes() {
  return (
    <>
      <Nav />
      <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-semibold">Pendientes</h1>
        <Suspense fallback={<EsqueletoTablero />}>
          <Tablero />
        </Suspense>
      </main>
    </>
  );
}

const DIAS_30 = 30 * 86_400_000;

async function Tablero() {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/login");
  const { pendientes, checkins, temas, foros } = await obtenerDatos();
  const porClasificar = temas.filter((t) => t.estado === "activo" && !t.clasificado).length;
  const ahora = new Date();
  const r = resumen(pendientes, ahora);
  const mes = aTiempo(pendientes, new Date(ahora.getTime() - DIAS_30));
  const racha = rachaCheckin(checkins, ahora);
  const lista = porResponder(pendientes);
  const respondidos = yaRespondidos(pendientes, new Set(temas.filter((t) => t.estado === "activo").map((t) => t.id)));
  const revisados = foros.filter((f) => f.revisadoEn);

  return (
    <div className="space-y-8">
      {revisados.length > 0 && (
        <p className="text-sm text-text-muted">
          {revisados.map((f, i) => (
            <span key={f.id}>
              {i > 0 && " · "}
              {f.nombre} revisado <span className="lcd text-text">{relativo(f.revisadoEn as string, ahora)}</span>
            </span>
          ))}
          . Lo que publiques aparece en la siguiente revisión, cada 30 min con la PC encendida.
        </p>
      )}
      {porClasificar > 0 && (
        <p className="nota nota--aviso flex flex-wrap items-center justify-between gap-2">
          <span>
            <span className="lcd">{porClasificar}</span> {porClasificar === 1 ? "tema nuevo espera" : "temas nuevos esperan"} que confirmes tipo y plazo.
          </span>
          <Link href="/clasificar" className="enlace">
            Clasificar
          </Link>
        </p>
      )}
      {/* Cabecera: una cifra principal y el resto como datos de apoyo */}
      <dl data-testid="kpis" className="cabecera-metricas">
        <div>
          <dt className="text-sm text-text-muted">Por responder</dt>
          <dd data-testid="por-responder" className="lcd text-3xl sm:text-4xl">
            {r.porResponder}
          </dd>
          <dd className="mt-1 text-sm text-text-muted">
            {r.vencenPronto > 0 ? (
              <>
                <span className="lcd text-warning">{r.vencenPronto}</span> {r.vencenPronto === 1 ? "vence" : "vencen"} en las próximas 24 h
              </>
            ) : (
              "Nada vence en las próximas 24 h"
            )}
          </dd>
        </div>
        <div className="space-y-3">
          <div>
            <dt className="text-sm text-text-muted">A tiempo · últimos 30 días</dt>
            <dd className="flex items-center gap-3">
              <span className="lcd text-2xl">{mes.porcentaje === null ? "—" : `${mes.porcentaje} %`}</span>
              <span className="pista w-40" aria-hidden="true">
                <span className="block h-full bg-ok" style={{ width: `${mes.porcentaje ?? 0}%` }} />
              </span>
            </dd>
            {mes.total > 0 && (
              <dd className="text-xs text-text-muted">
                {mes.aTiempo} de {mes.total} duelos y dinámicas
              </dd>
            )}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <Dato titulo="Atrasados" valor={r.atrasados} tono={r.atrasados ? "text-danger" : ""} />
            <Dato titulo="Dormidos" valor={r.dormidos} />
            <Dato titulo="Racha check-in" valor={`${racha} d`} />
          </div>
        </div>
      </dl>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Por responder</h2>
        {lista.length === 0 ? (
          <p className="text-sm text-text-muted">No tienes temas por responder.</p>
        ) : (
          <div className="well overflow-x-auto">
            <table className="tabla tabla--compacta">
              <thead>
                <tr>
                  <th className="text-left">Tema</th>
                  <th className="hidden text-left sm:table-cell">Personaje</th>
                  <th className="hidden text-left md:table-cell">Tipo</th>
                  <th className="text-right">Vence</th>
                  <th className="text-left">Estado</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id}>
                    <td className="max-w-80">
                      {p.url ? (
                        <a href={p.url} target="_blank" rel="noreferrer" className="block truncate text-text hover:underline">
                          {p.titulo}
                        </a>
                      ) : (
                        <span className="block truncate text-text">{p.titulo}</span>
                      )}
                      <span className="block text-xs">{p.foro}</span>
                    </td>
                    <td className="hidden whitespace-nowrap sm:table-cell">{p.personaje ?? "—"}</td>
                    <td className="hidden whitespace-nowrap md:table-cell">
                      {p.sinClasificar ? (
                        <Link href="/clasificar" className="tag tag--aviso">
                          Sin clasificar
                        </Link>
                      ) : (
                        (p.tipo ?? "—")
                      )}
                    </td>
                    <td className="lcd whitespace-nowrap text-right">{p.venceEn ? relativo(p.venceEn, ahora) : "—"}</td>
                    <td>
                      <span className="flex items-center gap-2">
                        <Estado p={p} ahora={ahora} />
                        <form action={marcarHecho.bind(null, p.id)}>
                          <button aria-label={`${p.manual ? "Ya lo hice" : "Ya respondí"}: ${p.titulo}`} className="enlace whitespace-nowrap text-xs">
                            {p.manual ? "Ya lo hice" : "Ya respondí"}
                          </button>
                        </form>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {respondidos.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Ya respondiste</h2>
          <div className="well overflow-x-auto">
            <table className="tabla tabla--compacta">
              <thead>
                <tr>
                  <th className="text-left">Tema</th>
                  <th className="hidden text-left sm:table-cell">Personaje</th>
                  <th className="text-right">Respondiste</th>
                  <th className="text-left">Estado</th>
                </tr>
              </thead>
              <tbody>
                {respondidos.map((p) => (
                  <tr key={p.id}>
                    <td className="max-w-80">
                      {p.url ? (
                        <a href={p.url} target="_blank" rel="noreferrer" className="block truncate text-text hover:underline">
                          {p.titulo}
                        </a>
                      ) : (
                        <span className="block truncate text-text">{p.titulo}</span>
                      )}
                    </td>
                    <td className="hidden whitespace-nowrap sm:table-cell">{p.personaje ?? "—"}</td>
                    <td className="lcd whitespace-nowrap text-right">{relativo(p.cerradoEn as string, ahora)}</td>
                    <td>{p.estado === "cerrado_tarde" ? <span className="tag tag--aviso">Respondido tarde</span> : <span className="tag tag--ok">Respondido</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Estado({ p, ahora }: { p: Pendiente; ahora: Date }) {
  if (p.estado === "atrasado") return <span className="tag tag--error">Atrasado</span>;
  if (p.estado === "dormido") return <span className="tag">Dormido</span>;
  if (venceEnMenosDe(p, ahora.getTime(), 24)) return <span className="tag tag--aviso">Vence pronto</span>;
  return <span className="tag tag--ok">Abierto</span>;
}
