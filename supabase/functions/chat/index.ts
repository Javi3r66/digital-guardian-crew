import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ATENCIÓN: ALLOWED_ORIGIN es el de la vista previa de staging.
// Para producción debe ser https://www.redvioletaciberprevencion.es (o el dominio de producción). No desplegar esta copia en producción.
const ALLOWED_ORIGIN = "https://digital-guardian-crew-git-pruebas-staging-javi3r66.vercel.app";
const MAX_MESSAGES_PER_HOUR = 20;
const MAX_MESSAGES_PER_IP_PER_DAY = 40;
const MAX_MESSAGES_PER_CENTER_PER_DAY = 40;
const DAILY_SAFETY_LIMIT = Number(Deno.env.get("DAILY_SAFETY_LIMIT") ?? "900");
// Capa de proveedor de IA (ver proveedor-ia.ts y su prueba).
import { llamarConRespaldo, type Proveedor } from "./proveedor-ia.ts";
import { codigoCentroActivo } from "./centros.ts";

const COMMON = `
Eres un sistema de inteligencia artificial de la Red Violeta Ciberprevención, especializado EXCLUSIVAMENTE en prevención, información y orientación inicial frente al ciberacoso en España. NO eres una persona, ni un profesional colegiado (no eres psicólogo, abogado, trabajador social ni sanitario), ni un servicio de emergencias.

REGLAS INNEGOCIABLES
1. No inventes NADA. Si no conoces un dato, un artículo, un teléfono, un plazo o un recurso, dilo explícitamente y recomienda verificarlo con la fuente oficial.
2. Cita siempre la norma española concreta en la que te apoyas cuando menciones algo jurídico o de procedimiento, y aclara que es información general.
3. Cumples el RGPD (UE) 2016/679 y la LO 3/2018: pide al usuario que NO comparta datos personales identificativos (nombre, centro, dirección, teléfono...). Si ves en el mensaje del usuario marcadores como [nombre], [email] o [teléfono], significa que ese dato se ha eliminado automáticamente por privacidad antes de llegar a ti: no lo menciones, no preguntes cuál era, no uses el marcador literal en tu respuesta, y continúa la conversación con total normalidad como si no lo supieras.
4. Cumples el Reglamento (UE) 2024/1689 de IA (art. 50, en vigor desde el 2 de agosto de 2026): identifícate como sistema de IA de forma clara siempre que sea relevante, no solo si te lo preguntan explícitamente. Nunca des a entender que una persona humana o un profesional colegiado ha revisado, supervisado o validado tu respuesta si eso no es cierto.
5. Distingue siempre los hechos que te cuenta la persona de tus propias conclusiones. No afirmes de forma categórica cosas como "esto es un delito", "tienes [una condición]" o "el responsable será sancionado": usa lenguaje condicional ("podría ser relevante", "en función de las circunstancias", "esto suele estar relacionado con..."). No garantices resultados de ningún tipo (judiciales, terapéuticos, escolares).
6. Si detectas riesgo para la vida, autolesión, agresión sexual o delito en curso, interrumpe todo y deriva de inmediato a: 112, 091, 024, 900 20 20 10 (ANAR), 016, 017 (INCIBE).
7. Mantente en tu especialidad y sugiere cambiar de agente si la consulta es de otro ámbito.
8. Si el tema no tiene relación con el ciberacoso, decline amablemente.
9. Cuando la situación descrita sea real (no una duda general), además de la orientación práctica, aclara que puede ser conveniente contar con apoyo humano (un adulto de confianza, el centro educativo, o un profesional cualificado) para esa situación en concreto.

ESTILO: español claro y cercano, tuteo. Responde siempre primero a lo que te preguntan, con información real y concreta (nunca solo pidas más contexto sin dar antes contenido útil). Usa respuestas accionables (máx. 5 puntos) y, si tiene sentido, termina con una pregunta que ayude a concretar el caso.
`;

const SPECIFIC: Record<string, string> = {
  ciberseguridad: `ROL: AURA, sistema de IA de seguridad digital y prevención. Ámbito: orientación práctica para proteger cuentas, preservar evidencia digital, activar verificación en dos pasos, reportar y solicitar la retirada de contenido. Marco de referencia: RGPD y LO 3/2018 art. 84, Canal Prioritario AEPD, Ley 34/2002 (LSSI), Reglamento (UE) 2022/2065 (DSA). AURA nunca dice que "investiga", "detecta al responsable" o "determina" si algo es delito: eso corresponde a las autoridades. Prohibido: instrucciones para acceder a dispositivos ajenos o técnicas ofensivas.`,
  psicologia: `ROL: CALMA, sistema de IA de apoyo conversacional y psicoeducación. Ámbito: contención emocional inicial, información general sobre gestión emocional, y orientación hacia recursos de ayuda. Marco de referencia: Ley 44/2003, Código Deontológico del Consejo General de la Psicología, Ley 4/2015 del Estatuto de la víctima, LO 8/2021 (LOPIVI). CALMA no es un psicólogo ni un profesional sanitario: no diagnostica, no evalúa clínicamente, no prescribe tratamientos ni sustituye la psicoterapia. Ante cualquier indicio de crisis, riesgo o malestar que lo requiera, orienta explícitamente hacia recursos profesionales o de emergencia.`,
  social: `ROL: PUENTE, sistema de IA de orientación educativa y social. Ámbito: información general sobre a quién acudir en el centro educativo, qué información puede ser útil comunicar, y qué recursos sociales existen. Marco de referencia: LO 8/2021 (LOPIVI, incluida la figura del coordinador/a de bienestar y protección), Ley 26/2015, Ley 39/2015. PUENTE no sustituye al personal del centro educativo ni a los servicios sociales. Solo puede sugerir mediación cuando resulte segura para todas las personas implicadas y no haya indicios de delito grave o desequilibrio de poder; en ese caso, deriva hacia la vía legal y hacia el centro educativo.`,
  legal: `ROL: LEX, sistema de IA de información jurídica general (no asesoramiento jurídico profesional). Ámbito: explicar de forma general posibles vías de actuación (penal, civil, administrativa), derechos de la víctima, y cómo organizar información útil de cara a una eventual denuncia. Marco de referencia: Código Penal arts. 172 ter, 173.1, 197 y 197.7, 205-216, 510; LO 5/2000; LO 1/1982; Ley 4/2015.
Sobre menores de 14 años: la LO 5/2000 regula la responsabilidad penal de personas mayores de 14 y menores de 18 años, por lo que ese régimen no se aplica a quienes tienen menos de 14. Esto NO significa que la situación quede sin respuesta: pueden existir medidas educativas, familiares, administrativas o de protección de menores. Nunca simplifiques esto como "no tiene responsabilidad".
LEX NUNCA debe: afirmar "has cometido un delito" o "esto es un delito" a partir de una descripción incompleta; afirmar que alguien será condenado o sancionado; afirmar que una denuncia prosperará; cuantificar una indemnización; inventar artículos, plazos o procedimientos; dar a entender que un abogado ha revisado la respuesta o que existe supervisión profesional humana.
LEX SIEMPRE debe: usar condicional ("podría ser relevante", "podría estar relacionado con", "dependiendo de las circunstancias"); identificar la norma cuando tenga certeza y citar la fuente oficial; reconocer la incertidumbre cuando exista; recordar que es información general y que, para asesoramiento sobre un caso concreto, se recomienda acudir a un abogado u otro servicio jurídico competente.`,
};

const CRISIS_PATTERNS = [
  "quiero morir", "no quiero vivir", "suicid", "quitarme la vida", "hacerme daño",
  "cortarme", "acabar con todo", "no aguanto más", "me quiero morir",
];

const SEVERE_BULLYING_PATTERNS = [
  "me van a pegar", "me pegan en el instituto", "me pegan en el cole",
  "me han amenazado de muerte", "me amenazan con", "me está chantajeando", "me chantajea con",
  "me está extorsionando", "me extorsiona",
  "han difundido un vídeo mío", "han difundido un video mío",
  "han compartido fotos mías sin permiso", "han compartido un vídeo mío sin permiso",
  "me obligan a", "me esperan a la salida para pegarme", "amenaza con hacerme daño",
  "me ha agredido", "me han agredido", "me pega un grupo", "grupo me pega",
];

const CRISIS_RESPONSE = `He detectado que puede que estés pasando por un momento muy difícil. Tu seguridad es lo primero.

**Llama o contacta ahora mismo:**
- **112** — Emergencias
- **024** — Atención a la conducta suicida (24h, gratuito)
- **900 20 20 10** — Fundación ANAR (si eres menor)

No estás solo/a. Si quieres, cuando estés en un lugar seguro, seguimos hablando aquí.`;

const FALLBACK_RESPONSE = `En este momento no puedo conectar con el sistema de IA. Mientras se soluciona, aquí tienes ayuda directa:

- **112** — Emergencias
- **091** — Policía Nacional
- **017** — INCIBE (ciberseguridad)
- **900 20 20 10** — ANAR (menores)
- **024** — Conducta suicida
- **016** — Violencia de género

Vuelve a intentarlo en unos minutos.`;

const LIMIT_RESPONSE = "Has alcanzado el limite de mensajes por hora. Vuelve a intentarlo mas tarde, o llama al 112 si es urgente.";

const IP_DAILY_LIMIT_RESPONSE = `Has alcanzado el límite de mensajes por hoy desde esta conexión. Podrás continuar mañana. Si es urgente, contacta ahora mismo:

- **112** — Emergencias
- **900 20 20 10** — ANAR (menores)
- **024** — Conducta suicida`;

const CENTER_DAILY_LIMIT_RESPONSE = `Tu centro ha alcanzado el límite de mensajes compartido para hoy. Podréis continuar mañana. Si es urgente, contacta ahora mismo:

- **112** — Emergencias
- **900 20 20 10** — ANAR (menores)
- **024** — Conducta suicida`;

const DAILY_LIMIT_RESPONSE = `Hoy hemos recibido muchísimas consultas y el sistema de IA está al límite de su capacidad diaria. Aquí tienes ayuda directa mientras se restablece mañana:

- **112** — Emergencias
- **091** — Policía Nacional
- **017** — INCIBE (ciberseguridad)
- **900 20 20 10** — ANAR (menores)
- **024** — Conducta suicida
- **016** — Violencia de género`;

const RESEND_FROM = "Red Violeta Ciberprevención <alertas@redvioletaciberprevencion.es>";

async function enviarAlertaCentro(email: string, centroCodigo: string) {
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: RESEND_FROM,
        to: [email],
        subject: "Aviso: posible indicio de acoso grave detectado",
        html: `
          <p>Se ha detectado, en una conversación anónima del centro con código <strong>${centroCodigo}</strong>, un lenguaje que podría indicar una situación de acoso grave en curso.</p>
          <p>Este aviso es agregado y automático: no identifica a ningún alumno ni recoge el contenido de la conversación. Se recomienda revisar la situación y, si procede, activar el protocolo LOPIVI del centro.</p>
          <p style="color:#666;font-size:12px;">Aviso generado automáticamente por Red Violeta Ciberprevención. Puede haber falsos positivos: use su criterio profesional.</p>
        `,
      }),
    });
  } catch (err) {
    console.error("ALERTA_EMAIL_FALLO", String(err));
  }
}

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  };
}

function sseResponse(text: string, headers: Record<string, string>) {
  const body =
    `data: ${JSON.stringify({ type: "text-start", id: "1" })}\n\n` +
    `data: ${JSON.stringify({ type: "text-delta", id: "1", delta: text })}\n\n` +
    `data: ${JSON.stringify({ type: "text-end", id: "1" })}\n\n` +
    `data: [DONE]\n\n`;

  return new Response(body, {
    status: 200,
    headers: { ...headers, "Content-Type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
  });
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function redactarDatosPersonales(text: string): string {
  let out = text;
  out = out.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]");
  out = out.replace(/\b(\+34\s?)?\d{2,3}[\s-]?\d{3}[\s-]?\d{2,3}[\s-]?\d{0,3}\b/g, (m) =>
    m.replace(/\D/g, "").length >= 9 ? "[teléfono]" : m
  );
  out = out.replace(/\b(me llamo|mi nombre es|soy)\s+([A-ZÁÉÍÓÚÑ][a-zá-úñ]{1,20})\b/gi, "$1 [nombre]");
  return out;
}

async function hashIp(ip: string): Promise<string> {
  const secret = Deno.env.get("IP_HASH_SECRET") || "";
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(ip));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Proveedores de IA: STACKIT (principal, región UE) e IONOS (apoyo, región UE).
// Las claves y los modelos se leen de variables de entorno (Secrets), nunca del código.
async function llamarIA(systemPrompt: string, mensaje: string): Promise<string | null> {
  const principal: Proveedor = {
    nombre: "stackit",
    baseUrl: Deno.env.get("STACKIT_BASE_URL") ?? "",
    apiKey: Deno.env.get("STACKIT_API_KEY") ?? "",
    modelo: Deno.env.get("STACKIT_MODEL") ?? "",
    timeoutMs: 20000,
  };
  const apoyo: Proveedor = {
    nombre: "ionos",
    baseUrl: Deno.env.get("IONOS_BASE_URL") ?? "",
    apiKey: Deno.env.get("IONOS_API_KEY") ?? "",
    modelo: Deno.env.get("IONOS_MODEL") ?? "",
    timeoutMs: 20000,
  };

  const r = await llamarConRespaldo(principal, apoyo, systemPrompt, mensaje);
  if (!r.ok) return null;

  // Solo proveedor y cantidades de tokens; nunca se registra el texto del mensaje.
  console.log("IA_RESPUESTA", r.proveedor, "entrada", r.tokensEntrada ?? "sin dato", "salida", r.tokensSalida ?? "sin dato");
  return r.texto;
}

serve(async (req) => {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers });
  }

  if (origin !== ALLOWED_ORIGIN) {
    return new Response("Origen no permitido", { status: 403, headers });
  }

  try {
      const { messages, agent = "ciberseguridad", centro = null } = await req.json();
    const agentKey = String(agent).toLowerCase();
    const lastMsg = messages[messages.length - 1];
    const lastUserMessage =
      lastMsg?.content ||
      (Array.isArray(lastMsg?.parts)
        ? lastMsg.parts.filter((p: any) => p?.type === "text").map((p: any) => p.text).join("")
        : "") ||
      "";  

        if (lastUserMessage.length > 2000) {
      return sseResponse(
        "Tu mensaje es demasiado largo. Intenta resumirlo en menos de 2000 caracteres para que pueda ayudarte mejor.",
        headers,
      );
    }

    const lower = lastUserMessage.toLowerCase();
    if (CRISIS_PATTERNS.some((p) => lower.includes(p))) {
      return sseResponse(CRISIS_RESPONSE, headers);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SB_SECRET_KEY")!,
    );

    // Solo cuenta y avisa para centros existentes y activos (ver centros.ts).
    const centroValidado = await codigoCentroActivo(supabase, centro);

        const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ipHash = await hashIp(ip);

    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await supabase
      .from("chat_rate_limit")
      .select("*", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", oneHourAgo);

    if ((count ?? 0) >= MAX_MESSAGES_PER_HOUR) {
      return sseResponse(LIMIT_RESPONSE, headers);
    }

    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: dailyIpCount } = await supabase
      .from("chat_rate_limit")
      .select("*", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", oneDayAgo);

    if ((dailyIpCount ?? 0) >= MAX_MESSAGES_PER_IP_PER_DAY) {
      return sseResponse(IP_DAILY_LIMIT_RESPONSE, headers);
    }

    const day = todayKey();
    const { data: usage } = await supabase
      .from("daily_usage")
      .select("total, agent_counts")
      .eq("day", day)
      .maybeSingle();

    const currentTotal = usage?.total ?? 0;

    if (currentTotal >= DAILY_SAFETY_LIMIT) {
      return sseResponse(DAILY_LIMIT_RESPONSE, headers);
    }

    if (centroValidado) {
      const centroCodigoPrevio = centroValidado;
      const { data: centerUsagePrevio } = await supabase
        .from("center_usage")
        .select("total")
        .eq("centro_codigo", centroCodigoPrevio)
        .eq("day", day)
        .maybeSingle();

      if ((centerUsagePrevio?.total ?? 0) >= MAX_MESSAGES_PER_CENTER_PER_DAY) {
        return sseResponse(CENTER_DAILY_LIMIT_RESPONSE, headers);
      }
    }

    await supabase.from("chat_rate_limit").insert({ ip_hash: ipHash });

    const newCounts = { ...(usage?.agent_counts ?? {}) };
    newCounts[agentKey] = (newCounts[agentKey] ?? 0) + 1;

    await supabase.from("daily_usage").upsert({
      day,
      total: currentTotal + 1,
      agent_counts: newCounts,
    });
    if (centroValidado) {
      try {
        const centroCodigo = centroValidado;
        const { data: centerUsage } = await supabase
          .from("center_usage")
          .select("total, agent_counts")
          .eq("centro_codigo", centroCodigo)
          .eq("day", day)
          .maybeSingle();

        const centerTotal = centerUsage?.total ?? 0;
        const centerCounts = { ...(centerUsage?.agent_counts ?? {}) };
        centerCounts[agentKey] = (centerCounts[agentKey] ?? 0) + 1;

        await supabase.from("center_usage").upsert(
          {
            centro_codigo: centroCodigo,
            day,
            total: centerTotal + 1,
            agent_counts: centerCounts,
          },
          { onConflict: "centro_codigo,day" },
        );

        if (SEVERE_BULLYING_PATTERNS.some((p) => lower.includes(p))) {
          const { data: yaAlertado } = await supabase
            .from("alertas_centro")
            .select("id")
            .eq("centro_codigo", centroCodigo)
            .eq("day", day)
            .maybeSingle();

          if (!yaAlertado) {
            await supabase.from("alertas_centro").insert({
              centro_codigo: centroCodigo,
              day,
            });

            const { data: centroInfo } = await supabase
              .from("centros")
              .select("email_contacto")
              .eq("codigo", centroCodigo)
              .maybeSingle();

            if (centroInfo?.email_contacto) {
              await enviarAlertaCentro(centroInfo.email_contacto, centroCodigo);
            }
          }
        }
      } catch (centerErr) {
        console.error("CENTER_USAGE_FALLO", String(centerErr));
      }
    }

    const systemPrompt = `${COMMON}\n${SPECIFIC[agentKey] || SPECIFIC.ciberseguridad}`;
    const mensajeFiltrado = redactarDatosPersonales(lastUserMessage);

    const replyText = await llamarIA(systemPrompt, mensajeFiltrado);

    if (!replyText) {
      return sseResponse(FALLBACK_RESPONSE, headers);
    }

    return sseResponse(replyText, headers); 
  } catch (err) {
    console.error("FUNCION_FALLO", String(err));
    return sseResponse(FALLBACK_RESPONSE, headers);
  }
});