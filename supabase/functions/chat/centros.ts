// Comprueba que el código de centro existe y está activo en la tabla `centros`.
// Si no existe, si está inactivo o si la consulta falla, devuelve null:
// el chat sigue funcionando, pero ese mensaje no cuenta para ningún centro ni genera avisos.
// Se usa la clave de servicio de la función (la lectura pública de `centros` no es necesaria).

export async function codigoCentroActivo(supabase: any, centro: unknown): Promise<string | null> {
  if (!centro) return null;

  const codigo = String(centro).trim().toUpperCase();
  if (!codigo || codigo.length > 50) return null;

  const { data, error } = await supabase
    .from("centros")
    .select("codigo")
    .eq("codigo", codigo)
    .eq("activo", true)
    .maybeSingle();

  if (error) {
    console.error("CENTRO_CONSULTA_FALLO", String(error?.message ?? error));
    return null;
  }

  return data?.codigo ?? null;
}
