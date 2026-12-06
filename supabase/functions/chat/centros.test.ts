import { test } from "node:test";
import assert from "node:assert/strict";
import { codigoCentroActivo } from "./centros.ts";

// Cliente falso que imita la cadena de consulta de Supabase.
function clienteFalso(filas: Array<{ codigo: string; activo: boolean }>, error: unknown = null) {
  const consulta: Record<string, unknown> = {};
  const builder: any = {
    select() { return builder; },
    eq(columna: string, valor: unknown) { consulta[columna] = valor; return builder; },
    maybeSingle() {
      if (error) return Promise.resolve({ data: null, error });
      const fila = filas.find(
        (f) => f.codigo === consulta["codigo"] && f.activo === consulta["activo"],
      );
      return Promise.resolve({ data: fila ? { codigo: fila.codigo } : null, error: null });
    },
  };
  return { from: () => builder };
}

const filas = [
  { codigo: "IES-ABDERA", activo: true },
  { codigo: "CEIP-OLD", activo: false },
];

test("código activo existente: devuelve el código en mayúsculas", async () => {
  const r = await codigoCentroActivo(clienteFalso(filas), " ies-abdera ");
  assert.equal(r, "IES-ABDERA");
});

test("código inexistente: devuelve null", async () => {
  const r = await codigoCentroActivo(clienteFalso(filas), "INVENTADO-999");
  assert.equal(r, null);
});

test("código inactivo: devuelve null", async () => {
  const r = await codigoCentroActivo(clienteFalso(filas), "CEIP-OLD");
  assert.equal(r, null);
});

test("sin código: devuelve null sin consultar", async () => {
  let consultado = false;
  const cliente = { from: () => { consultado = true; return {}; } };
  assert.equal(await codigoCentroActivo(cliente, null), null);
  assert.equal(await codigoCentroActivo(cliente, ""), null);
  assert.equal(consultado, false);
});

test("código demasiado largo: devuelve null sin consultar", async () => {
  let consultado = false;
  const cliente = { from: () => { consultado = true; return {}; } };
  assert.equal(await codigoCentroActivo(cliente, "A".repeat(51)), null);
  assert.equal(consultado, false);
});

test("error de base de datos: devuelve null y no rompe el chat", async () => {
  const r = await codigoCentroActivo(clienteFalso(filas, { message: "fallo" }), "IES-ABDERA");
  assert.equal(r, null);
});
