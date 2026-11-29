import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase";
import { hashCodigoAcesso, getAuthenticatedEntrevistador, COOKIE_NAME } from "@/lib/entrevistador-auth";

// Rate limiting simples em memória por IP para login de entrevistadores
const loginAttempts = new Map<string, { count: number; blockedUntil: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record) return true;

  if (record.blockedUntil > now) {
    return false; // Bloqueado temporariamente
  }

  if (record.blockedUntil !== 0 && record.blockedUntil <= now) {
    loginAttempts.delete(ip);
    return true;
  }

  return true;
}

function registerFailedAttempt(ip: string) {
  const now = Date.now();
  const record = loginAttempts.get(ip) || { count: 0, blockedUntil: 0 };
  record.count += 1;

  if (record.count >= 5) {
    record.blockedUntil = now + 5 * 60 * 1000; // 5 minutos de bloqueio
  }

  loginAttempts.set(ip, record);
}

function resetAttempts(ip: string) {
  loginAttempts.delete(ip);
}

/**
 * GET: Retorna dados do entrevistador autenticado ou 401
 */
export async function GET() {
  const entrevistador = await getAuthenticatedEntrevistador();
  if (!entrevistador) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  return NextResponse.json({
    authenticated: true,
    entrevistador,
  });
}

/**
 * POST: Autentica o entrevistador com código de acesso
 */
export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown-ip";

  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Muitas tentativas incorretas. Aguarde 5 minutos para tentar novamente." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const rawCodigo = body?.codigo;
    if (rawCodigo === undefined || rawCodigo === null || String(rawCodigo).trim().length === 0) {
      return NextResponse.json(
        { error: "Código de acesso é obrigatório." },
        { status: 400 }
      );
    }

    const codigo = String(rawCodigo).trim();
    const codigoHash = hashCodigoAcesso(codigo);
    const supabaseAdmin = getAdminSupabase();

    const { data, error } = await supabaseAdmin
      .from("entrevistadores")
      .select("id, nome_completo, codigo_visivel, ativo, total_entrevistas")
      .eq("codigo_acesso_hash", codigoHash)
      .maybeSingle();

    if (error || !data) {
      registerFailedAttempt(ip);
      return NextResponse.json(
        { error: "Código de acesso inválido ou não cadastrado." },
        { status: 401 }
      );
    }

    if (!data.ativo) {
      return NextResponse.json(
        { error: "Acesso revogado pela coordenação. Procure a mesa gestora." },
        { status: 403 }
      );
    }

    // Sucesso: limpa tentativas e define cookie seguro HttpOnly de 7 dias
    resetAttempts(ip);

    const response = NextResponse.json({
      success: true,
      entrevistador: {
        id: data.id,
        nome: data.nome_completo,
        codigo_visivel: data.codigo_visivel,
        total_entrevistas: data.total_entrevistas,
      },
    });

    response.cookies.set({
      name: COOKIE_NAME,
      value: data.id,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60, // 7 dias
      path: "/",
    });

    return response;
  } catch (err: any) {
    console.error("Erro no login do entrevistador:", err);
    return NextResponse.json(
      { error: "Erro interno no servidor de autenticação." },
      { status: 500 }
    );
  }
}

/**
 * DELETE: Encerra a sessão do entrevistador (logout)
 */
export async function DELETE() {
  const response = NextResponse.json({ success: true, message: "Sessão encerrada com sucesso." });
  response.cookies.set({
    name: COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return response;
}
