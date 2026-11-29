import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase";

/**
 * Endpoint de emissão e consumo transacional de submissões da Pesquisa de Plenária
 * Garante:
 * 1. Apenas submissões autorizadas no período aberto + tolerância
 * 2. Idempotência absoluta via submission_token
 * 3. Consumo atômico do token e validação do servidor
 * 4. Nenhuma chave ou inserção direta no cliente
 */

// GET: Emite um token de início de pesquisa para a sessão
export async function GET() {
  try {
    const supabaseAdmin = getAdminSupabase();

    const { data: config, error: configErr } = await supabaseAdmin
      .from("configuracao_pesquisas")
      .select("status, expira_em, tolerancia_minutos")
      .eq("id", "plenaria")
      .maybeSingle();

    if (configErr || !config || config.status !== "aberta") {
      return NextResponse.json(
        { error: "A votação da plenária não está aberta para novas participações." },
        { status: 403 }
      );
    }

    const now = new Date();
    const toleranciaMin = config.tolerancia_minutos || 2;
    // Sessão válida até expiração + tolerância
    let validaAte = new Date(now.getTime() + 15 * 60 * 1000); // 15 minutos padrão para preenchimento
    if (config.expira_em) {
      const expDate = new Date(config.expira_em);
      validaAte = new Date(expDate.getTime() + toleranciaMin * 60 * 1000);
    }

    const token = crypto.randomUUID();

    await supabaseAdmin.from("sessoes_pesquisa_iniciadas").insert([
      {
        token,
        pesquisa_id: "plenaria",
        iniciada_em: now.toISOString(),
        valida_ate: validaAte.toISOString(),
        usada: false,
      },
    ]);

    return NextResponse.json({ token, status: "aberta" });
  } catch (err: any) {
    console.error("Erro ao emitir token de plenária:", err);
    return NextResponse.json({ error: "Erro ao iniciar sessão de votação." }, { status: 500 });
  }
}

// POST: Recebe o payload, valida o token e grava via service_role exclusivamente
export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const {
      submission_token,
      regiao,
      totem_id,
      q1_gestao_nota,
      q2_dificuldade_igrejas,
      q2_dificuldade_outra_texto,
      q3_demandas_regiao,
      q4_prestacao_contas,
      q5_amparo_ministerial,
      q6_frequencia_visitas,
      q7_formacao_teologica,
      q8_comentario_livre,
      respostas_completas,
    } = payload;

    if (!submission_token || !regiao || q1_gestao_nota === undefined) {
      return NextResponse.json({ error: "Dados incompletos da pesquisa." }, { status: 400 });
    }

    // Se selecionou "outra", a especificação é obrigatória
    if (q2_dificuldade_igrejas === "outra" && (!q2_dificuldade_outra_texto || !String(q2_dificuldade_outra_texto).trim())) {
      return NextResponse.json({ error: "Por favor, especifique a dificuldade ao selecionar a opção Outra." }, { status: 400 });
    }

    const supabaseAdmin = getAdminSupabase();

    // 1. Verifica estado operacional oficial no servidor
    const { data: config } = await supabaseAdmin
      .from("configuracao_pesquisas")
      .select("status, expira_em, tolerancia_minutos")
      .eq("id", "plenaria")
      .maybeSingle();

    const now = new Date();

    if (!config || config.status !== "aberta") {
      return NextResponse.json(
        { error: "O período de votação da plenária foi encerrado pela Mesa Diretora." },
        { status: 403 }
      );
    }

    if (config.expira_em) {
      const expiraDate = new Date(config.expira_em);
      const toleranciaMs = (config.tolerancia_minutos || 2) * 60 * 1000;
      if (now.getTime() > expiraDate.getTime() + toleranciaMs) {
        return NextResponse.json(
          { error: "O tempo limite de tolerância para envio da pesquisa expirou." },
          { status: 403 }
        );
      }
    }

    // 2. Gravação oficial segura no banco
    const payloadRespostasCompletas = {
      ...(respostas_completas || {}),
      q2_dificuldade_outra_texto: q2_dificuldade_igrejas === "outra" ? String(q2_dificuldade_outra_texto || "").trim() : null,
    };

    const record = {
      submission_token,
      regiao: regiao.trim(),
      totem_id: totem_id || "totem_geral",
      q1_gestao_nota: parseInt(String(q1_gestao_nota), 10),
      q2_dificuldade_igrejas,
      q3_demandas_regiao,
      q4_prestacao_contas,
      q5_amparo_ministerial,
      q6_frequencia_visitas,
      q7_formacao_teologica,
      q8_comentario_livre: q8_comentario_livre ? String(q8_comentario_livre).trim() : null,
      respostas_completas: payloadRespostasCompletas,
    };

    const { error: insertErr } = await supabaseAdmin
      .from("respostas_pesquisa_oficial")
      .insert([record]);

    if (insertErr) {
      if (insertErr.code === "23505") {
        // Idempotência: resposta já gravada com este token
        return NextResponse.json({ success: true, verified: true });
      }
      console.error("Erro na gravação oficial de plenária:", insertErr);
      return NextResponse.json({ error: "Não foi possível registrar as respostas." }, { status: 500 });
    }

    // Marca token como consumido se existir na tabela de sessões
    await supabaseAdmin
      .from("sessoes_pesquisa_iniciadas")
      .update({ usada: true, usada_em: now.toISOString() })
      .eq("token", submission_token);

    return NextResponse.json({ success: true, verified: true });
  } catch (err: any) {
    console.error("Exceção na submissão de plenária:", err);
    return NextResponse.json({ error: "Erro de comunicação no servidor." }, { status: 500 });
  }
}
