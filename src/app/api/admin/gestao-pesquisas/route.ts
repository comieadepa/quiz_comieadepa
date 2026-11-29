import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedAdmin } from "@/lib/admin-auth";
import { getAdminSupabase } from "@/lib/supabase";

export interface PesquisaStatusInfo {
  id: "plenaria" | "publica";
  titulo: string;
  descricao: string;
  status: "aguardando" | "aberta" | "encerrada";
  aberta_em?: string | null;
  encerrada_em?: string | null;
  expira_em?: string | null;
  duracao_minutos?: number;
  tolerancia_minutos?: number;
  prorrogada_em?: string | null;
  prorrogacoes_count?: number;
  total_respostas: number;
}

export async function GET(req: NextRequest) {
  const isAuth = await isAuthenticatedAdmin();
  if (!isAuth) {
    return NextResponse.json(
      { error: "Acesso não autorizado. Sessão administrativa requerida." },
      { status: 401 }
    );
  }

  try {
    const supabaseAdmin = getAdminSupabase();

    let pPlenariaData: any = {
      status: "aguardando",
      duracao_minutos: 10,
      tolerancia_minutos: 2,
    };
    let pPublicaData: any = {
      status: "aguardando",
      duracao_minutos: 0,
    };

    try {
      const { data: configData } = await supabaseAdmin
        .from("configuracao_pesquisas")
        .select("*");

      if (configData && configData.length > 0) {
        const foundPlenaria = configData.find((c: any) => c.id === "plenaria");
        if (foundPlenaria) pPlenariaData = foundPlenaria;

        const foundPublica = configData.find((c: any) => c.id === "publica");
        if (foundPublica) pPublicaData = foundPublica;
      }
    } catch {
      // Tabela ainda pendente de migração
    }

    // 2. Busca total e média de plenária
    let totalPlenaria = 0;
    let somaNotas = 0;
    const { data: plenariaRows } = await supabaseAdmin
      .from("respostas_pesquisa_oficial")
      .select("id, q1_gestao_nota");

    if (plenariaRows && plenariaRows.length > 0) {
      totalPlenaria = plenariaRows.length;
      somaNotas = plenariaRows.reduce((acc, curr) => acc + (Number(curr.q1_gestao_nota) || 0), 0);
    } else {
      const { data: legacyRows } = await supabaseAdmin
        .from("respostas_pesquisa")
        .select("id, respostas_completas");
      if (legacyRows && legacyRows.length > 0) {
        const filtradas = legacyRows.filter((r: any) => r.respostas_completas?.versao === "oficial_ago_2026");
        totalPlenaria = filtradas.length;
        somaNotas = filtradas.reduce((acc, curr: any) => acc + (parseInt(curr.respostas_completas?.[1] || "0", 10)), 0);
      }
    }

    // 3. Busca total pública
    let totalPublica = 0;
    try {
      const { data: publicaRows } = await supabaseAdmin
        .from("respostas_pesquisa_publica")
        .select("id");
      if (publicaRows) {
        totalPublica = publicaRows.length;
      }
    } catch {
      totalPublica = 0;
    }

    const mediaPlenaria = totalPlenaria > 0 ? Number((somaNotas / totalPlenaria).toFixed(1)) : 0;
    const totalGeral = totalPlenaria + totalPublica;

    // Cálculo do tempo restante da plenária em segundos
    let tempoRestanteSegundos = 0;
    const now = new Date();
    if (pPlenariaData.status === "aberta" && pPlenariaData.expira_em) {
      const expiraDate = new Date(pPlenariaData.expira_em);
      const diff = Math.floor((expiraDate.getTime() - now.getTime()) / 1000);
      tempoRestanteSegundos = Math.max(0, diff);
    }

    const pesquisas: PesquisaStatusInfo[] = [
      {
        id: "plenaria",
        titulo: "Pesquisa de Plenária — AGO 2026",
        descricao: "Avaliação Institucional dos Ministros na Plenária Oficial",
        status: pPlenariaData.status || "aguardando",
        aberta_em: pPlenariaData.aberta_em,
        encerrada_em: pPlenariaData.encerrada_em,
        expira_em: pPlenariaData.expira_em,
        duracao_minutos: pPlenariaData.duracao_minutos ?? 10,
        tolerancia_minutos: pPlenariaData.tolerancia_minutos ?? 2,
        prorrogada_em: pPlenariaData.prorrogada_em,
        prorrogacoes_count: pPlenariaData.prorrogacoes_count ?? 0,
        total_respostas: totalPlenaria,
      },
      {
        id: "publica",
        titulo: "Pesquisa Pública de Campo",
        descricao: "Entrevistas externas e opinião da comunidade eclesiástica",
        status: pPublicaData.status || "aguardando",
        aberta_em: pPublicaData.aberta_em,
        encerrada_em: pPublicaData.encerrada_em,
        duracao_minutos: pPublicaData.duracao_minutos ?? 0,
        total_respostas: totalPublica,
      },
    ];

    return NextResponse.json({
      resumo: {
        total_geral: totalGeral,
        total_plenaria: totalPlenaria,
        total_publica: totalPublica,
        media_plenaria: mediaPlenaria,
      },
      pesquisas,
      server_time: now.toISOString(),
      plenaria_tempo_restante_segundos: tempoRestanteSegundos,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Erro interno ao carregar central de gestão." },
      { status: 500 }
    );
  }
}

// POST: Ações operacionais (abrir, prorrogar, encerrar)
export async function POST(req: NextRequest) {
  const isAuth = await isAuthenticatedAdmin();
  if (!isAuth) {
    return NextResponse.json(
      { error: "Acesso não autorizado. Sessão administrativa requerida." },
      { status: 401 }
    );
  }

  try {
    const { acao, pesquisaId, duracaoMinutos, minutosProrrogacao, toleranciaMinutos } = await req.json();

    const targetPesquisa = pesquisaId || "plenaria";
    if (!["plenaria", "publica"].includes(targetPesquisa)) {
      return NextResponse.json({ error: "Pesquisa inválida." }, { status: 400 });
    }

    const supabaseAdmin = getAdminSupabase();
    const now = new Date();

    let updatePayload: any = {
      updated_at: now.toISOString(),
    };

    if (acao === "abrir") {
      // Duração: 0 = manual, >0 = minutos
      const duracao = typeof duracaoMinutos === "number" ? duracaoMinutos : 10;
      const tolerancia = typeof toleranciaMinutos === "number" ? toleranciaMinutos : 2;
      
      let expiraEm: string | null = null;
      if (duracao > 0) {
        const expDate = new Date(now.getTime() + duracao * 60 * 1000);
        expiraEm = expDate.toISOString();
      }

      updatePayload = {
        ...updatePayload,
        status: "aberta",
        aberta_em: now.toISOString(),
        encerrada_em: null,
        duracao_minutos: duracao,
        tolerancia_minutos: tolerancia,
        expira_em: expiraEm,
      };

      // Grava log operacional
      try {
        await supabaseAdmin.from("logs_operacionais_pesquisas").insert([{
          pesquisa_id: targetPesquisa,
          acao: "abertura",
          duracao_minutos: duracao,
          expira_em: expiraEm,
        }]);
      } catch {}

    } else if (acao === "prorrogar") {
      const minutos = Number(minutosProrrogacao) || 5;

      // Busca expiração atual
      const { data: currData } = await supabaseAdmin
        .from("configuracao_pesquisas")
        .select("expira_em, prorrogacoes_count")
        .eq("id", targetPesquisa)
        .maybeSingle();

      const baseTime = currData?.expira_em ? new Date(currData.expira_em).getTime() : now.getTime();
      const newExpira = new Date(Math.max(baseTime, now.getTime()) + minutos * 60 * 1000).toISOString();

      updatePayload = {
        ...updatePayload,
        status: "aberta",
        expira_em: newExpira,
        prorrogada_em: now.toISOString(),
        prorrogacoes_count: (currData?.prorrogacoes_count || 0) + 1,
      };

      try {
        await supabaseAdmin.from("logs_operacionais_pesquisas").insert([{
          pesquisa_id: targetPesquisa,
          acao: "prorrogacao",
          duracao_minutos: minutos,
          expira_em: newExpira,
        }]);
      } catch {}

    } else if (acao === "encerrar") {
      updatePayload = {
        ...updatePayload,
        status: "encerrada",
        encerrada_em: now.toISOString(),
      };

      try {
        await supabaseAdmin.from("logs_operacionais_pesquisas").insert([{
          pesquisa_id: targetPesquisa,
          acao: "encerramento_manual",
          expira_em: now.toISOString(),
        }]);
      } catch {}

    } else if (acao === "resetar_aguardando") {
      updatePayload = {
        ...updatePayload,
        status: "aguardando",
        aberta_em: null,
        encerrada_em: null,
        expira_em: null,
      };
    } else {
      return NextResponse.json({ error: "Ação operacional inválida." }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from("configuracao_pesquisas")
      .upsert({
        id: targetPesquisa,
        titulo: targetPesquisa === "plenaria" ? "Pesquisa de Plenária — AGO 2026" : "Pesquisa Pública de Campo",
        ...updatePayload,
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, targetPesquisa, acao, updatePayload });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Erro ao processar controle operacional da pesquisa." },
      { status: 500 }
    );
  }
}
