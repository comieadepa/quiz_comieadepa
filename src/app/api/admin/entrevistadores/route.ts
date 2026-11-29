import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedAdmin } from "@/lib/admin-auth";
import { getAdminSupabase } from "@/lib/supabase";
import { hashCodigoAcesso } from "@/lib/entrevistador-auth";

/**
 * GET: Lista todos os entrevistadores cadastrados com métricas de produtividade
 */
export async function GET() {
  const isAuth = await isAuthenticatedAdmin();
  if (!isAuth) {
    return NextResponse.json({ error: "Acesso administrativo não autorizado." }, { status: 401 });
  }

  try {
    const supabaseAdmin = getAdminSupabase();
    const { data, error } = await supabaseAdmin
      .from("entrevistadores")
      .select("id, codigo_visivel, nome_completo, telefone, ativo, total_entrevistas, ultima_entrevista_em, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Erro ao listar entrevistadores:", error);
      return NextResponse.json({ error: "Erro ao buscar entrevistadores." }, { status: 500 });
    }

    return NextResponse.json({ entrevistadores: data || [] });
  } catch (err: any) {
    console.error("Exceção na listagem de entrevistadores:", err);
    return NextResponse.json({ error: "Erro interno do servidor." }, { status: 500 });
  }
}

/**
 * POST: Cadastra novo entrevistador gerando código individual ou aceitando código personalizado
 */
export async function POST(request: NextRequest) {
  const isAuth = await isAuthenticatedAdmin();
  if (!isAuth) {
    return NextResponse.json({ error: "Acesso administrativo não autorizado." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { nome_completo, telefone, codigo } = body;

    if (!nome_completo || !nome_completo.trim()) {
      return NextResponse.json({ error: "Nome completo é obrigatório." }, { status: 400 });
    }

    // Garante que o código, mesmo se enviado como número (ex: 00123 ou 07), seja tratado estritamente como texto preservando zeros à esquerda
    let codigoInformado = "";
    if (codigo !== undefined && codigo !== null) {
      codigoInformado = String(codigo).trim();
    }

    // Se não forneceu código, gera um código legível no formato 'ENT-XXXX'
    const codigoVisivel = codigoInformado.length > 0
      ? codigoInformado.toUpperCase() 
      : `ENT-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    const codigoHash = hashCodigoAcesso(codigoVisivel);
    const supabaseAdmin = getAdminSupabase();

    const novoEntrevistador = {
      nome_completo: nome_completo.trim(),
      telefone: telefone ? telefone.trim() : null,
      codigo_visivel: codigoVisivel,
      codigo_acesso_hash: codigoHash,
      ativo: true,
      total_entrevistas: 0,
    };

    const { data, error } = await supabaseAdmin
      .from("entrevistadores")
      .insert([novoEntrevistador])
      .select("id, codigo_visivel, nome_completo, telefone, ativo, total_entrevistas, created_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "Código de acesso já em uso por outro entrevistador." }, { status: 400 });
      }
      console.error("Erro ao inserir entrevistador:", error);
      return NextResponse.json({ error: "Falha ao registrar entrevistador." }, { status: 500 });
    }

    return NextResponse.json({ success: true, entrevistador: data });
  } catch (err: any) {
    console.error("Exceção no cadastro de entrevistador:", err);
    return NextResponse.json({ error: "Erro interno do servidor." }, { status: 500 });
  }
}

/**
 * PATCH: Atualiza dados, ativa ou revoga acesso do entrevistador imediatamente
 */
export async function PATCH(request: NextRequest) {
  const isAuth = await isAuthenticatedAdmin();
  if (!isAuth) {
    return NextResponse.json({ error: "Acesso administrativo não autorizado." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { id, nome_completo, telefone, ativo, novo_codigo } = body;

    if (!id) {
      return NextResponse.json({ error: "ID do entrevistador é obrigatório." }, { status: 400 });
    }

    const supabaseAdmin = getAdminSupabase();
    const updatePayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof ativo === "boolean") updatePayload.ativo = ativo;
    if (nome_completo) updatePayload.nome_completo = nome_completo.trim();
    if (telefone !== undefined) updatePayload.telefone = telefone ? telefone.trim() : null;

    if (novo_codigo !== undefined && novo_codigo !== null) {
      const codigoFormatado = String(novo_codigo).trim();
      if (codigoFormatado.length > 0) {
        const codigoVisivel = codigoFormatado.toUpperCase();
        updatePayload.codigo_visivel = codigoVisivel;
        updatePayload.codigo_acesso_hash = hashCodigoAcesso(codigoVisivel);
      }
    }

    const { data, error } = await supabaseAdmin
      .from("entrevistadores")
      .update(updatePayload)
      .eq("id", id)
      .select("id, codigo_visivel, nome_completo, telefone, ativo, total_entrevistas, ultima_entrevista_em")
      .single();

    if (error) {
      console.error("Erro ao atualizar entrevistador:", error);
      return NextResponse.json({ error: "Falha ao atualizar entrevistador." }, { status: 500 });
    }

    return NextResponse.json({ success: true, entrevistador: data });
  } catch (err: any) {
    console.error("Exceção na atualização de entrevistador:", err);
    return NextResponse.json({ error: "Erro interno do servidor." }, { status: 500 });
  }
}
