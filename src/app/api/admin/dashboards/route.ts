import { NextResponse } from "next/server";
import { isAuthenticatedAdmin } from "@/lib/admin-auth";
import { getAdminSupabase } from "@/lib/supabase";

/**
 * Endpoint de Analytics e Métricas Consolidadas para os Dashboards da Central de Gestão
 * Retorna dados analíticos segregados e calculados no servidor:
 * 1. Geral (Totais, Horários, Regiões, Entrevistadores)
 * 2. Plenária (Média geral, distribuição 0-10, perguntas 1-7, sugestões murais)
 * 3. Pesquisa Pública (Triagem, perguntas objetivas, perguntas abertas, recusas)
 */
export async function GET() {
  const isAuth = await isAuthenticatedAdmin();
  if (!isAuth) {
    return NextResponse.json({ error: "Acesso administrativo não autorizado." }, { status: 401 });
  }

  try {
    const supabaseAdmin = getAdminSupabase();

    // 1. Coleta dados em paralelo com tratamento resiliente
    const [
      { data: plenariaRespostas },
      { data: publicaRespostas },
      { data: entrevistadores },
      { data: configs },
    ] = await Promise.all([
      supabaseAdmin
        .from("respostas_pesquisa_oficial")
        .select("id, created_at, regiao, q1_gestao_nota, q2_dificuldade_igrejas, q3_demandas_regiao, q4_prestacao_contas, q5_amparo_ministerial, q6_frequencia_visitas, q7_formacao_teologica, q8_comentario_livre, respostas_completas")
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("respostas_pesquisa_publica")
        .select("id, created_at, t1_pastor_filiado, t2_regiao, q6_cobranca_candidato, q8_chapa2_espaco, q11_limite_mandatos, q12_apoia_continuidade, q1_momento_convencao, q2_falta_regiao, q3_espaco_ou_proximidade, q4_parentes_funcoes, q5_igreja_politica, q7_candidato_enfraquece_imagem, q9_chapa2_uniao_desconforto, q10_liberdade_discordar, q13_recado_presidente, entrevistador_id")
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("entrevistadores")
        .select("id, nome_completo, codigo_visivel, ativo, total_entrevistas, ultima_entrevista_em"),
      supabaseAdmin
        .from("configuracao_pesquisas")
        .select("id, status, expira_em, duracao_minutos"),
    ]);

    const plenariaList = plenariaRespostas || [];
    const publicaList = publicaRespostas || [];
    const entrevistadoresList = entrevistadores || [];
    const configList = configs || [];

    const totalPlenaria = plenariaList.length;
    const totalPublica = publicaList.length;
    const totalGeral = totalPlenaria + totalPublica;

    // -------------------------------------------------------------
    // DASHBOARD 1: GERAL
    // -------------------------------------------------------------
    // Participações por hora (últimas 24h)
    const participacoesPorHoraMap: Record<string, { plenaria: number; publica: number }> = {};
    const processHour = (dtStr: string, tipo: "plenaria" | "publica") => {
      const d = new Date(dtStr);
      const hora = `${String(d.getHours()).padStart(2, "0")}:00`;
      if (!participacoesPorHoraMap[hora]) {
        participacoesPorHoraMap[hora] = { plenaria: 0, publica: 0 };
      }
      participacoesPorHoraMap[hora][tipo] += 1;
    };

    plenariaList.forEach((r) => processHour(r.created_at, "plenaria"));
    publicaList.forEach((r) => processHour(r.created_at, "publica"));

    const participacoesPorHora = Object.entries(participacoesPorHoraMap)
      .map(([hora, counts]) => ({
        hora,
        plenaria: counts.plenaria,
        publica: counts.publica,
        total: counts.plenaria + counts.publica,
      }))
      .sort((a, b) => a.hora.localeCompare(b.hora));

    // Regiões alcançadas consolidadas
    const regioesMap: Record<string, { plenaria: number; publica: number }> = {};
    plenariaList.forEach((r) => {
      const reg = r.regiao || "Não Informada";
      if (!regioesMap[reg]) regioesMap[reg] = { plenaria: 0, publica: 0 };
      regioesMap[reg].plenaria += 1;
    });
    publicaList.forEach((r) => {
      const reg = r.t2_regiao || "Não Informada";
      if (!regioesMap[reg]) regioesMap[reg] = { plenaria: 0, publica: 0 };
      regioesMap[reg].publica += 1;
    });

    const regioesAlcancadas = Object.entries(regioesMap)
      .map(([regiao, counts]) => ({
        regiao,
        plenaria: counts.plenaria,
        publica: counts.publica,
        total: counts.plenaria + counts.publica,
      }))
      .sort((a, b) => b.total - a.total);

    // Produtividade dos entrevistadores (sem associar respostas específicas)
    const entrevistadoresProdutividade = entrevistadoresList.map((e) => ({
      id: e.id,
      nome: e.nome_completo,
      codigo: e.codigo_visivel,
      ativo: e.ativo,
      total_entrevistas: e.total_entrevistas,
      ultima_entrevista_em: e.ultima_entrevista_em,
    })).sort((a, b) => b.total_entrevistas - a.total_entrevistas);

    // -------------------------------------------------------------
    // DASHBOARD 2: PLENÁRIA
    // -------------------------------------------------------------
    let somaNotas = 0;
    const distribuicaoNotas: Record<number, number> = {
      0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0,
    };
    const q2Map: Record<string, number> = {};
    const q3Map: Record<string, number> = {};
    const q4Map: Record<string, number> = {};
    const q5Map: Record<string, number> = {};
    const q6Map: Record<string, number> = {};
    const q7Map: Record<string, number> = {};
    const muralComentarios: { id: string; regiao: string; comentario: string; nota: number; data: string }[] = [];
    const outrasDificuldadesEspecificadas: { id: string; regiao: string; texto: string; data: string }[] = [];

    plenariaList.forEach((r) => {
      const nota = r.q1_gestao_nota;
      somaNotas += nota;
      if (distribuicaoNotas[nota] !== undefined) distribuicaoNotas[nota] += 1;

      if (r.q2_dificuldade_igrejas) q2Map[r.q2_dificuldade_igrejas] = (q2Map[r.q2_dificuldade_igrejas] || 0) + 1;
      if (r.q3_demandas_regiao) q3Map[r.q3_demandas_regiao] = (q3Map[r.q3_demandas_regiao] || 0) + 1;
      if (r.q4_prestacao_contas) q4Map[r.q4_prestacao_contas] = (q4Map[r.q4_prestacao_contas] || 0) + 1;
      if (r.q5_amparo_ministerial) q5Map[r.q5_amparo_ministerial] = (q5Map[r.q5_amparo_ministerial] || 0) + 1;
      if (r.q6_frequencia_visitas) q6Map[r.q6_frequencia_visitas] = (q6Map[r.q6_frequencia_visitas] || 0) + 1;
      if (r.q7_formacao_teologica) q7Map[r.q7_formacao_teologica] = (q7Map[r.q7_formacao_teologica] || 0) + 1;

      const outraTexto = r.respostas_completas?.q2_dificuldade_outra_texto;
      if (outraTexto && String(outraTexto).trim().length > 0) {
        outrasDificuldadesEspecificadas.push({
          id: r.id,
          regiao: r.regiao,
          texto: String(outraTexto).trim(),
          data: r.created_at,
        });
      }

      if (r.q8_comentario_livre && r.q8_comentario_livre.trim()) {
        muralComentarios.push({
          id: r.id,
          regiao: r.regiao,
          comentario: r.q8_comentario_livre.trim(),
          nota: r.q1_gestao_nota,
          data: r.created_at,
        });
      }
    });

    const mediaPlenaria = totalPlenaria > 0 ? Number((somaNotas / totalPlenaria).toFixed(1)) : 0;

    // Converte maps em arrays com percentuais
    const toPercentArray = (map: Record<string, number>, total: number) =>
      Object.entries(map).map(([rotulo, qtd]) => ({
        rotulo,
        quantidade: qtd,
        percentual: total > 0 ? Number(((qtd / total) * 100).toFixed(1)) : 0,
      })).sort((a, b) => b.quantidade - a.quantidade);

    // -------------------------------------------------------------
    // DASHBOARD 3: PESQUISA PÚBLICA DE CAMPO
    // -------------------------------------------------------------
    const triagemFiliadoMap: Record<string, number> = {};
    const q6PublicaMap: Record<string, number> = {};
    const q8PublicaMap: Record<string, number> = {};
    const q11PublicaMap: Record<string, number> = {};
    const q12PublicaMap: Record<string, number> = {};

    let totalRecusasRegistradas = 0;

    // Respostas abertas agrupadas
    const respostasAbertasGrupos: Record<string, { regiao: string; texto: string; data: string }[]> = {
      q1: [],
      q2: [],
      q3: [],
      q4: [],
      q5: [],
      q7: [],
      q9: [],
      q10: [],
      q13: [],
    };

    publicaList.forEach((p) => {
      const filiado = p.t1_pastor_filiado || "não informado";
      triagemFiliadoMap[filiado] = (triagemFiliadoMap[filiado] || 0) + 1;

      if (p.q6_cobranca_candidato) q6PublicaMap[p.q6_cobranca_candidato] = (q6PublicaMap[p.q6_cobranca_candidato] || 0) + 1;
      if (p.q8_chapa2_espaco) q8PublicaMap[p.q8_chapa2_espaco] = (q8PublicaMap[p.q8_chapa2_espaco] || 0) + 1;
      if (p.q11_limite_mandatos) q11PublicaMap[p.q11_limite_mandatos] = (q11PublicaMap[p.q11_limite_mandatos] || 0) + 1;
      if (p.q12_apoia_continuidade) q12PublicaMap[p.q12_apoia_continuidade] = (q12PublicaMap[p.q12_apoia_continuidade] || 0) + 1;

      const checkAberta = (key: string, val?: string | null) => {
        if (!val) return;
        if (val.toUpperCase().includes("NÃO QUIS RESPONDER") || val.toUpperCase().includes("RECUSOU")) {
          totalRecusasRegistradas += 1;
        } else if (val.trim()) {
          respostasAbertasGrupos[key].push({
            regiao: p.t2_regiao,
            texto: val.trim(),
            data: p.created_at,
          });
        }
      };

      checkAberta("q1", p.q1_momento_convencao);
      checkAberta("q2", p.q2_falta_regiao);
      checkAberta("q3", p.q3_espaco_ou_proximidade);
      checkAberta("q4", p.q4_parentes_funcoes);
      checkAberta("q5", p.q5_igreja_politica);
      checkAberta("q7", p.q7_candidato_enfraquece_imagem);
      checkAberta("q9", p.q9_chapa2_uniao_desconforto);
      checkAberta("q10", p.q10_liberdade_discordar);
      checkAberta("q13", p.q13_recado_presidente);
    });

    return NextResponse.json({
      resumo_geral: {
        total_geral: totalGeral,
        total_plenaria: totalPlenaria,
        total_publica: totalPublica,
        media_plenaria: mediaPlenaria,
        entrevistadores_ativos: entrevistadoresList.filter((e) => e.ativo).length,
        entrevistadores_total: entrevistadoresList.length,
        status_plenaria: configList.find((c) => c.id === "plenaria")?.status || "aguardando",
        status_publica: configList.find((c) => c.id === "publica")?.status || "aguardando",
        participacoes_por_hora: participacoesPorHora,
        regioes_alcancadas: regioesAlcancadas,
        entrevistadores_produtividade: entrevistadoresProdutividade,
      },
      plenaria_analytics: {
        total: totalPlenaria,
        media_gestao: mediaPlenaria,
        distribuicao_notas: distribuicaoNotas,
        perguntas: {
          q2_dificuldade: toPercentArray(q2Map, totalPlenaria),
          q3_demandas: toPercentArray(q3Map, totalPlenaria),
          q4_prestacao: toPercentArray(q4Map, totalPlenaria),
          q5_amparo: toPercentArray(q5Map, totalPlenaria),
          q6_visitas: toPercentArray(q6Map, totalPlenaria),
          q7_teologica: toPercentArray(q7Map, totalPlenaria),
        },
        outras_dificuldades: outrasDificuldadesEspecificadas,
        mural_comentarios: muralComentarios,
      },
      publica_analytics: {
        total: totalPublica,
        total_recusas: totalRecusasRegistradas,
        triagem_filiado: toPercentArray(triagemFiliadoMap, totalPublica),
        perguntas_objetivas: {
          q6_cobranca: toPercentArray(q6PublicaMap, totalPublica),
          q8_chapa2: toPercentArray(q8PublicaMap, totalPublica),
          q11_mandatos: toPercentArray(q11PublicaMap, totalPublica),
          q12_continuidade: toPercentArray(q12PublicaMap, totalPublica),
        },
        respostas_abertas: respostasAbertasGrupos,
      },
      server_time: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("Exceção na geração dos dashboards:", err);
    return NextResponse.json({ error: "Erro interno ao gerar dashboards." }, { status: 500 });
  }
}
