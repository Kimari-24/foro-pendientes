import { redirect } from "next/navigation";
import { Suspense } from "react";
import { usuarioActual } from "@/lib/auth";
import { obtenerDatos } from "@/lib/datos";
import { mesLocal } from "@/lib/fechas";
import { diaLegible, duracion, mesLegible } from "@/lib/formato";
import { aTiempo, rachaCheckin, respuestaPorPersonaje, respuestaPromedio, ultimosDias, vencidosPorMes } from "@/lib/metricas";
import type { RespuestaCheckin } from "@/lib/tipos";
import { Barra, Dato } from "../_componentes/Dato";
import { EsqueletoTablero } from "../_componentes/Esqueleto";
import { Nav } from "../_componentes/Nav";

export default function PaginaMetricas() {
  return (
    <>
      <Nav />
      <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-semibold">Métricas</h1>
        <Suspense fallback={<EsqueletoTablero />}>
          <Tablero />
        </Suspense>
      </main>
    </>
  );
}

const RESPUESTA: Record<RespuestaCheckin, string> = { si: "Sí", no: "No", atrasado: "Atrasado" };

async function Tablero() {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/login");
  const { pendientes, checkins } = await obtenerDatos();
  const ahora = new Date();

  const total = aTiempo(pendientes);
  const promedio = respuestaPromedio(pendientes);
  const personajes = respuestaPorPersonaje(pendientes);
  const meses = vencidosPorMes(pendientes, ahora);
  const dias = ultimosDias(checkins, ahora, 14);
  const racha = rachaCheckin(checkins, ahora);
  const respondidos = personajes.reduce((s, p) => s + p.respondidos, 0);
  const maxPromedio = Math.max(0, ...personajes.map((p) => p.promedioHoras));
  const maxMes = Math.max(0, ...meses.map((m) => m.cantidad));
  const diasSi = dias.filter((d) => d.respuesta === "si").length;
  const vencidosMes = meses.find((m) => m.mes === mesLocal(ahora))?.cantidad ?? 0;

  return (
    <div className="space-y-8">
      <dl className="cabecera-metricas">
        <div>
          <dt className="text-sm text-text-muted">A tiempo en duelos y dinámicas</dt>
          <dd className="lcd text-3xl sm:text-4xl">{total.porcentaje === null ? "—" : `${total.porcentaje} %`}</dd>
          <dd className="mt-1 text-sm text-text-muted">
            {total.total ? (
              <>
                <span className="lcd text-text">{total.aTiempo}</span> de <span className="lcd text-text">{total.total}</span> con plazo, desde el inicio
              </>
            ) : (
              "Aún no hay pendientes con plazo resueltos"
            )}
          </dd>
        </div>
        <div className="space-y-3">
          <div>
            <dt className="text-sm text-text-muted">Tiempo promedio en responder</dt>
            <dd className="lcd text-2xl">{promedio === null ? "—" : duracion(promedio)}</dd>
            <dd className="text-xs text-text-muted">
              {respondidos === 0
                ? "Se mide desde que te escriben hasta que respondes."
                : `Desde que te escriben hasta que respondes, en ${respondidos === 1 ? "1 respuesta" : `${respondidos} respuestas`}.`}
            </dd>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <Dato titulo="Vencidos este mes" valor={vencidosMes} tono={vencidosMes ? "text-warning" : ""} />
            <Dato titulo="Racha check-in" valor={`${racha} d`} />
          </div>
        </div>
      </dl>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Tiempo de respuesta por personaje</h2>
        {personajes.length === 0 ? (
          <p className="text-sm text-text-muted">Aún no has respondido ningún pendiente.</p>
        ) : (
          <div className="well overflow-x-auto">
            <table className="tabla tabla--compacta">
              <thead>
                <tr>
                  <th className="text-left">Personaje</th>
                  <th className="hidden text-left sm:table-cell">Foro</th>
                  <th className="text-right">Respondidos</th>
                  <th className="text-right">Promedio</th>
                  <th className="hidden w-48 text-left sm:table-cell" aria-label="Comparación" />
                </tr>
              </thead>
              <tbody>
                {personajes.map((p) => (
                  <tr key={p.foro + p.personaje}>
                    <td className="text-text">{p.personaje}</td>
                    <td className="hidden sm:table-cell">{p.foro}</td>
                    <td className="lcd text-right">{p.respondidos}</td>
                    <td className="lcd whitespace-nowrap text-right">{duracion(p.promedioHoras)}</td>
                    <td className="hidden sm:table-cell">
                      <Barra valor={p.promedioHoras} maximo={maxPromedio} etiqueta={`${p.personaje}: ${duracion(p.promedioHoras)}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-8 md:grid-cols-2">
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Vencidos por mes</h2>
          {meses.length === 0 ? (
            <p className="text-sm text-text-muted">Ningún plazo vencido en los últimos 6 meses.</p>
          ) : (
          <div className="well overflow-x-auto">
            <table className="tabla tabla--compacta">
              <thead>
                <tr>
                  <th className="text-left">Mes</th>
                  <th className="text-right">Vencidos</th>
                  <th className="w-32" aria-label="Comparación" />
                </tr>
              </thead>
              <tbody>
                {meses.map((m) => (
                  <tr key={m.mes}>
                    <td className="whitespace-nowrap text-text">{mesLegible(m.mes)}</td>
                    <td className={`lcd text-right ${m.cantidad ? "text-warning" : ""}`}>{m.cantidad}</td>
                    <td>
                      <Barra valor={m.cantidad} maximo={maxMes} etiqueta={`${mesLegible(m.mes)}: ${m.cantidad}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold">Check-in · últimos 14 días</h2>
          <div className="card space-y-4">
            <ol className="dias" aria-label="Respuestas del check-in, de la más antigua a hoy">
              {dias.map((d) => {
                const texto = `${diaLegible(d.fecha)}: ${d.respuesta ? RESPUESTA[d.respuesta] : "sin respuesta"}`;
                return <li key={d.fecha} title={texto} aria-label={texto} className={`dia ${d.respuesta ? `dia--${d.respuesta}` : ""} ${d.hoy ? "dia--hoy" : ""}`} />;
              })}
            </ol>
            <p className="text-sm text-text-muted">
              <span className="lcd text-text">{diasSi}</span> de 14 días cumplidos
            </p>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
              {(
                [
                  ["dia--si", "Sí"],
                  ["dia--atrasado", "Atrasado"],
                  ["dia--no", "No"],
                  ["", "Sin respuesta"],
                ] as const
              ).map(([clase, texto]) => (
                <li key={texto} className="flex items-center gap-1.5">
                  <span className={`dia ${clase} !h-3 !w-3`} aria-hidden="true" />
                  {texto}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
