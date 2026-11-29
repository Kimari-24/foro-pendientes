/** Esqueleto de carga: la forma real de la página mientras llegan los datos. */

function Bloque({ className = "" }: { className?: string }) {
  return <div className={`esqueleto ${className}`} />;
}

export function EsqueletoTablero({ filas = 5 }: { filas?: number }) {
  return (
    <div className="space-y-8" role="status" aria-busy="true" aria-label="Cargando…">
      <div className="cabecera-metricas">
        <div className="space-y-3">
          <Bloque className="h-3 w-28" />
          <Bloque className="h-10 w-24" />
          <Bloque className="h-3 w-48" />
        </div>
        <div className="space-y-3">
          <Bloque className="h-3 w-28" />
          <Bloque className="h-6 w-40" />
          <Bloque className="h-3 w-full" />
        </div>
      </div>
      <div className="space-y-3">
        <Bloque className="h-5 w-40" />
        <div className="well">
          {Array.from({ length: filas + 1 }, (_, j) => (
            <div key={j} className="flex h-10 items-center border-t border-surface-strong px-4 first:border-t-0">
              <Bloque className="h-3 w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
