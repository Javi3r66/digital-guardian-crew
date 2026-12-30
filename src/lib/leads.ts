import { z } from "zod";

const LEADS_API_URL =
  "https://rvprevencionapifh552g5o-leads-b2b.functions.fnc.fr-par.scw.cloud";

export const leadSchema = z.object({
  kind: z.enum(["auditoria", "charla"]),
  centro: z.string().trim().min(2, "Indica el nombre del centro").max(120),
  contacto: z.string().trim().min(2, "Indica el nombre de contacto").max(120),
  cargo: z.string().trim().max(60).optional(),
  telefono: z
    .string()
    .trim()
    .min(7, "Indica un teléfono válido")
    .max(20)
    .regex(/^[0-9+\s().-]+$/, "El teléfono solo admite números")
    .optional(),
  email: z.string().trim().email("Correo no válido").max(160),
  num_alumnos: z.string().trim().max(20).optional(),
  publico: z.string().trim().max(60).optional(),
  mensaje: z.string().trim().max(1000).optional(),
  riesgo: z.number().int().min(0).max(100).optional(),
  respuestas: z.record(z.string(), z.number()).optional(),
  consentimiento: z.literal(true, {
    message: "Debes aceptar la cláusula de tratamiento de datos",
  }),
});

export type LeadInput = z.infer<typeof leadSchema>;

export async function submitLead(input: LeadInput) {
  const data = leadSchema.parse(input);

  const detalles: string[] = [];
  if (data.cargo) detalles.push(`Cargo: ${data.cargo}`);
  if (data.num_alumnos) detalles.push(`Nº de alumnos: ${data.num_alumnos}`);
  if (data.publico) detalles.push(`Destinatarios: ${data.publico}`);
  if (data.riesgo !== undefined) detalles.push(`Puntuación orientativa: ${data.riesgo}%`);
  detalles.push("Consentimiento RGPD/LOPDGDD: aceptado");
  if (data.mensaje) detalles.push(`Mensaje: ${data.mensaje}`);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(LEADS_API_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organizacion: data.centro,
        contacto_nombre: data.contacto,
        contacto_email: data.email,
        telefono: data.telefono ?? "",
        origen: data.kind,
        mensaje: detalles.join("\n"),
      }),
    });

    if (!res.ok) {
      throw new Error("No se pudo enviar la solicitud. Inténtalo de nuevo en unos segundos.");
    }
  } finally {
    clearTimeout(timeoutId);
  }
}
