import { test } from "node:test";
import assert from "node:assert/strict";
import { llamarProveedor, llamarConRespaldo, type Proveedor, type FetchFn } from "./proveedor-ia.ts";

const STACKIT: Proveedor = {
  nombre: "stackit",
  baseUrl: "https://api.openai-compat.model-serving.eu01.onstackit.cloud/v1/",
  apiKey: "clave-falsa-stackit",
  modelo: "modelo-stackit-prueba",
  timeoutMs: 1000,
};

const IONOS: Proveedor = {
  nombre: "ionos",
  baseUrl: "https://ionos.ejemplo.test/v1",
  apiKey: "clave-falsa-ionos",
  modelo: "modelo-ionos-prueba",
  timeoutMs: 1000,
};

function respuestaOk(texto = "respuesta de prueba") {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content: texto } }],
      usage: { prompt_tokens: 900, completion_tokens: 300 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

test("respuesta correcta: devuelve texto y tokens, con URL y cabeceras correctas", async () => {
  let urlUsada = "";
  let cabeceras: Record<string, string> = {};
  const fetchFalso: FetchFn = async (url, init) => {
    urlUsada = url;
    cabeceras = init.headers as Record<string, string>;
    return respuestaOk("hola");
  };

  const r = await llamarProveedor(STACKIT, "sistema", "mensaje", fetchFalso);

  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.proveedor, "stackit");
    assert.equal(r.texto, "hola");
    assert.equal(r.tokensEntrada, 900);
    assert.equal(r.tokensSalida, 300);
  }
  // La barra final de la URL base no debe duplicarse.
  assert.equal(urlUsada, "https://api.openai-compat.model-serving.eu01.onstackit.cloud/v1/chat/completions");
  assert.equal(cabeceras["Authorization"], "Bearer clave-falsa-stackit");
});

test("error HTTP: devuelve ok false con el código", async () => {
  const fetchFalso: FetchFn = async () => new Response("error", { status: 500 });
  const r = await llamarProveedor(STACKIT, "s", "m", fetchFalso);
  assert.deepEqual(r, { ok: false, proveedor: "stackit", motivo: "HTTP 500" });
});

test("respuesta sin contenido: devuelve ok false", async () => {
  const fetchFalso: FetchFn = async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), { status: 200 });
  const r = await llamarProveedor(STACKIT, "s", "m", fetchFalso);
  assert.deepEqual(r, { ok: false, proveedor: "stackit", motivo: "respuesta vacía" });
});

test("tiempo agotado: se aborta la petición y se devuelve ok false", async () => {
  const lento: Proveedor = { ...STACKIT, timeoutMs: 20 };
  const fetchFalso: FetchFn = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => {
        const e = new Error("aborted");
        e.name = "AbortError";
        reject(e);
      });
    });
  const r = await llamarProveedor(lento, "s", "m", fetchFalso);
  assert.deepEqual(r, { ok: false, proveedor: "stackit", motivo: "tiempo agotado" });
});

test("error de red: devuelve ok false sin exponer el detalle", async () => {
  const fetchFalso: FetchFn = async () => {
    throw new Error("conexión rechazada con detalle interno");
  };
  const r = await llamarProveedor(STACKIT, "s", "m", fetchFalso);
  assert.deepEqual(r, { ok: false, proveedor: "stackit", motivo: "error de red" });
});

test("principal correcto: no llama al de apoyo", async () => {
  let llamadas: string[] = [];
  const fetchFalso: FetchFn = async (url) => {
    llamadas.push(url);
    return respuestaOk("desde principal");
  };
  const r = await llamarConRespaldo(STACKIT, IONOS, "s", "m", fetchFalso);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.proveedor, "stackit");
  assert.equal(llamadas.length, 1);
});

test("principal falla: responde el de apoyo", async () => {
  const llamadas: string[] = [];
  const fetchFalso: FetchFn = async (url) => {
    llamadas.push(url);
    if (url.includes("onstackit")) return new Response("caído", { status: 503 });
    return respuestaOk("desde apoyo");
  };
  const r = await llamarConRespaldo(STACKIT, IONOS, "s", "m", fetchFalso);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.proveedor, "ionos");
    assert.equal(r.texto, "desde apoyo");
  }
  assert.equal(llamadas.length, 2);
});

test("ambos fallan: devuelve ok false del de apoyo", async () => {
  const fetchFalso: FetchFn = async () => new Response("caído", { status: 503 });
  const r = await llamarConRespaldo(STACKIT, IONOS, "s", "m", fetchFalso);
  assert.deepEqual(r, { ok: false, proveedor: "ionos", motivo: "HTTP 503" });
});
