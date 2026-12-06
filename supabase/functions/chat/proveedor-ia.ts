// Capa de proveedor de IA para la función de chat.
// Principal: STACKIT (GPT OSS 20B). Apoyo: IONOS (gpt-oss-120b).
// Ambos exponen una API compatible con OpenAI (POST {baseUrl}/chat/completions, Bearer token).
// Nunca se registra el texto de los mensajes: solo el nombre del proveedor, el motivo del fallo y las cifras de tokens.

export type Proveedor = {
  nombre: string;
  baseUrl: string;
  apiKey: string;
  modelo: string;
  timeoutMs: number;
};

export type RespuestaIA =
  | {
      ok: true;
      proveedor: string;
      texto: string;
      tokensEntrada: number | null;
      tokensSalida: number | null;
    }
  | {
      ok: false;
      proveedor: string;
      motivo: string;
    };

export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export async function llamarProveedor(
  p: Proveedor,
  systemPrompt: string,
  mensaje: string,
  fetchFn: FetchFn = fetch,
): Promise<RespuestaIA> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), p.timeoutMs);
  try {
    const res = await fetchFn(`${p.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${p.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: p.modelo,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: mensaje },
        ],
        max_completion_tokens: 2048,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, proveedor: p.nombre, motivo: `HTTP ${res.status}` };
    }

    const data = await res.json();
    const texto = data?.choices?.[0]?.message?.content;
    if (typeof texto !== "string" || texto.length === 0) {
      return { ok: false, proveedor: p.nombre, motivo: "respuesta vacía" };
    }

    return {
      ok: true,
      proveedor: p.nombre,
      texto,
      tokensEntrada: data?.usage?.prompt_tokens ?? null,
      tokensSalida: data?.usage?.completion_tokens ?? null,
    };
  } catch (err) {
    const motivo = (err as { name?: string })?.name === "AbortError"
      ? "tiempo agotado"
      : "error de red";
    return { ok: false, proveedor: p.nombre, motivo };
  } finally {
    clearTimeout(timer);
  }
}

// Intenta primero con el principal. Si falla, usa el de apoyo.
// Devuelve la respuesta del de apoyo si el principal falla, aunque también falle el de apoyo (ok: false).
export async function llamarConRespaldo(
  principal: Proveedor,
  apoyo: Proveedor,
  systemPrompt: string,
  mensaje: string,
  fetchFn: FetchFn = fetch,
): Promise<RespuestaIA> {
  const primera = await llamarProveedor(principal, systemPrompt, mensaje, fetchFn);
  if (primera.ok) return primera;

  console.error("PROVEEDOR_FALLO", primera.proveedor, primera.motivo);
  const segunda = await llamarProveedor(apoyo, systemPrompt, mensaje, fetchFn);
  if (!segunda.ok) {
    console.error("PROVEEDOR_FALLO", segunda.proveedor, segunda.motivo);
  }
  return segunda;
}
