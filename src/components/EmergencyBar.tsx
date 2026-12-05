import { useEffect, useState } from "react";

const SALIDA_RAPIDA_URL = "https://www.aemet.es/";

function salirRapido() {
  window.location.replace(SALIDA_RAPIDA_URL);
}

const LINEAS = [
  { tel: "112", texto: "112 · Emergencias" },
  { tel: "024", texto: "024 · Conducta suicida (24 h)" },
  { tel: "016", texto: "016 · Violencia de género (24 h)" },
  { tel: "017", texto: "017 · INCIBE (8:00 a 23:00)" },
  { tel: "900202010", texto: "900 20 20 10 · ANAR menores" },
];

export function EmergencyBar() {
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") salirRapido();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={salirRapido}
        aria-label="Salir rápido de esta web"
        className="fixed left-1/2 top-3 z-50 -translate-x-1/2 rounded-full border border-border bg-background/95 px-3 py-2 text-xs font-semibold text-foreground shadow-sm md:left-auto md:right-3 md:translate-x-0"
      >
        Salir rápido
      </button>

      <div className="fixed bottom-3 left-3 z-40">
        {abierto && (
          <ul
            aria-label="Teléfonos de ayuda urgente"
            className="mb-2 w-72 max-w-[85vw] space-y-2 rounded-xl border border-border bg-background p-3 text-sm shadow-lg"
          >
            {LINEAS.map((l) => (
              <li key={l.tel}>
                <a href={`tel:${l.tel}`} className="font-semibold text-primary underline">
                  {l.texto}
                </a>
              </li>
            ))}
            <li className="text-[11px] text-muted-foreground">
              Si hay peligro inmediato, llama al 112. Esta web no sustituye a la ayuda profesional.
            </li>
            <li className="border-t border-border pt-2 text-[11px] text-muted-foreground">
              <strong>Salir rápido</strong> te lleva a otra web; también puedes pulsar <strong>Esc</strong>.
              No borra el historial del navegador. Para más privacidad, usa una ventana de incógnito.
            </li>
          </ul>
        )}
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          aria-expanded={abierto}
          className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-md"
        >
          {abierto ? "Cerrar ayuda urgente" : "Ayuda urgente"}
        </button>
      </div>
    </>
  );
}
