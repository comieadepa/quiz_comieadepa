import crypto from "crypto";
import { cookies } from "next/headers";
import { getAdminSupabase } from "./supabase";

const COOKIE_NAME = "entrevistador_session_token";
// Compatibilidade retroativa total: aceita ADMIN_SESSION_SECRET ou ADMIN_JWT_SECRET
const SECRET_PEPPER = 
  process.env.ADMIN_SESSION_SECRET || 
  process.env.ADMIN_JWT_SECRET || 
  "comieadepa_entrevistadores_secret_pepper_2026";

/**
 * Gera hash seguro SHA-256 do código de acesso individual do entrevistador
 */
export function hashCodigoAcesso(codigo: string): string {
  const normalizado = codigo.trim().toUpperCase();
  return crypto
    .createHmac("sha256", SECRET_PEPPER)
    .update(normalizado)
    .digest("hex");
}

export interface EntrevistadorAuth {
  id: string;
  nome: string;
  codigo_visivel: string;
  ativo: boolean;
  total_entrevistas: number;
}

/**
 * Valida a sessão ativa do entrevistador pelo cookie seguro HttpOnly
 */
export async function getAuthenticatedEntrevistador(): Promise<EntrevistadorAuth | null> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(COOKIE_NAME)?.value;

  if (!sessionToken) return null;

  try {
    const supabase = getAdminSupabase();
    const { data, error } = await supabase
      .from("entrevistadores")
      .select("id, nome_completo, codigo_visivel, ativo, total_entrevistas")
      .eq("id", sessionToken)
      .maybeSingle();

    if (error || !data || !data.ativo) {
      return null;
    }

    return {
      id: data.id,
      nome: data.nome_completo,
      codigo_visivel: data.codigo_visivel,
      ativo: data.ativo,
      total_entrevistas: data.total_entrevistas,
    };
  } catch (err) {
    console.error("Erro na validação do entrevistador:", err);
    return null;
  }
}

export { COOKIE_NAME };
