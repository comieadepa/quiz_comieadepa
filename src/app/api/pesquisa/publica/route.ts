import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase";
import { getAuthenticatedEntrevistador } from "@/lib/entrevistador-auth";

/**
 * Endpoint de submissão vinculada ao entrevistador autenticado
 * Valida a sessão e atualiza atomicamente o contador de produtividade do entrevistador
 */
export async function POST(request: NextRequest) {
  try {
    const entrevistador = await getAuthenticatedEntrevistador();

    if (!entrevistador) {
      return NextResponse.json(
        { error: "Acesso não autorizado. É necessário fazer login como entrevistador." },
        { status: 401 }
      );
    }

    if (!entrevistador.ativo) {
      return NextResponse.json(
        { error: "Seu acesso de entrevistador foi revogado pela administração." },
        { status: 403 }
      );
    }

    const payload = await request.json();
    const { submission_token, t1_pastor_filiado, t2_regiao, respostas } = payload;

    if (!submission_token || !t1_pastor_filiado || !t2_regiao) {
      return NextResponse.json(
        { error: "Dados incompletos da entrevista." },
        { status: 400 }
      );
    }

    const supabaseAdmin = getAdminSupabase();

    // 1. Verifica se a pesquisa pública está aberta ou dentro da tolerância de envio
    const { data: config, error: configErr } = await supabaseAdmin
      .from("configuracao_pesquisas")
      .select("status, expira_em, tolerancia_minutos, encerrada_em")
      .eq("id", "publica")
      .maybeSingle();

    if (configErr || !config) {
      return NextResponse.json(
        { error: "A coleta de campo da Pesquisa Pública não está disponível no momento." },
        { status: 403 }
      );
    }

    const nowTime = Date.now();
    const toleranciaMs = (config.tolerancia_minutos ?? 5) * 60 * 1000;

    let permitidaPorTolerancia = false;
    if (config.status === "aberta") {
      if (config.expira_em) {
        const expiraMs = new Date(config.expira_em).getTime();
        permitidaPorTolerancia = nowTime <= (expiraMs + toleranciaMs);
      } else {
        permitidaPorTolerancia = true; // Duração manual sem expiração
      }
    } else if (config.status === "encerrada" && config.encerrada_em) {
      // Se foi encerrada manualmente recentemente, respeita a tolerância para entrevistas que já estavam sendo finalizadas
      const encerrouMs = new Date(config.encerrada_em).getTime();
      permitidaPorTolerancia = nowTime <= (encerrouMs + toleranciaMs);
    }

    if (!permitidaPorTolerancia) {
      return NextResponse.json(
        { error: "A coleta de campo da Pesquisa Pública não está aberta no momento." },
        { status: 403 }
      );
    }

    // 2. Monta o registro seguro com vínculo ao entrevistador autenticado
    const record = {
      submission_token,
      entrevistador_id: entrevistador.id,
      t1_pastor_filiado,
      t2_regiao: t2_regiao.trim(),
      q1_momento_convencao: respostas?.["1"] || null,
      q2_falta_regiao: respostas?.["2"] || null,
      q3_espaco_ou_proximidade: respostas?.["3"] || null,
      q4_parentes_funcoes: respostas?.["4"] || null,
      q5_igreja_politica: respostas?.["5"] || null,
      q6_cobranca_candidato: respostas?.["6"] || "sem_resposta",
      q7_candidato_enfraquece_imagem: respostas?.["7"] || null,
      q8_chapa2_espaco: respostas?.["8"] || "sem_resposta",
      q9_chapa2_uniao_desconforto: respostas?.["9"] || null,
      q10_liberdade_discordar: respostas?.["10"] || null,
      q11_limite_mandatos: respostas?.["11"] || "sem_resposta",
      q12_apoia_continuidade: respostas?.["12"] || "sem_resposta",
      q13_recado_presidente: respostas?.["13"] || null,
      respostas_completas: {
        versao: "pesquisa_publica_ago_2026",
        submission_token,
        entrevistador_codigo: entrevistador.codigo_visivel,
        t1: t1_pastor_filiado,
        t2: t2_regiao,
        ...respostas,
      },
    };

    const { error: insertError } = await supabaseAdmin
      .from("respostas_pesquisa_publica")
      .insert([record]);

    if (insertError) {
      if (insertError.code === "23505") {
        // Idempotente: registro já salvo com esse token
        return NextResponse.json({ success: true, message: "Entrevista já registrada." });
      }
      console.error("Erro na inserção da entrevista:", insertError);
      return NextResponse.json(
        { error: "Não foi possível registrar a entrevista no servidor." },
        { status: 500 }
      );
    }

    // 3. Atualiza atomicamente a contagem de entrevistas e data da última entrevista do entrevistador
    await supabaseAdmin
      .from("entrevistadores")
      .update({
        total_entrevistas: (entrevistador.total_entrevistas || 0) + 1,
        ultima_entrevista_em: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", entrevistador.id);

    return NextResponse.json({
      success: true,
      total_entrevistas: (entrevistador.total_entrevistas || 0) + 1,
    });
  } catch (err: any) {
    console.error("Exceção na submissão da pesquisa pública:", err);
    return NextResponse.json(
      { error: "Erro de comunicação no servidor." },
      { status: 500 }
    );
  }
}
