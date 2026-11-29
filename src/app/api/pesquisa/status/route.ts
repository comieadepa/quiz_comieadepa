import { NextRequest, NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase";

/**
 * Endpoint público de status da pesquisa (plenária ou pública).
 * Consulta rápida para clientes acompanharem abertura, encerramento e cronômetro.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tipo = searchParams.get("tipo") === "publica" ? "publica" : "plenaria";
    const supabaseAdmin = getAdminSupabase();

    const { data, error } = await supabaseAdmin
      .from("configuracao_pesquisas")
      .select("id, status, aberta_em, encerrada_em, expira_em, duracao_minutos, tolerancia_minutos")
      .eq("id", tipo)
      .maybeSingle();

    const now = new Date();

    if (error || !data) {
      return NextResponse.json({
        id: tipo,
        status: "aguardando",
        server_time: now.toISOString(),
        aberta_em: null,
        encerrada_em: null,
        expira_em: null,
        duracao_minutos: tipo === "plenaria" ? 10 : 0,
        tolerancia_minutos: tipo === "plenaria" ? 2 : 5,
        tempo_restante_segundos: 0,
        expirou: false,
      });
    }

    let statusCalculado = data.status;
    let tempoRestanteSegundos = 0;
    let expirou = false;

    if (data.status === "aberta" && data.expira_em) {
      const expiraEmDate = new Date(data.expira_em);
      const diffMs = expiraEmDate.getTime() - now.getTime();
      tempoRestanteSegundos = Math.max(0, Math.floor(diffMs / 1000));

      const toleranciaMs = (data.tolerancia_minutos || (tipo === "plenaria" ? 2 : 5)) * 60 * 1000;
      if (now.getTime() > expiraEmDate.getTime() + toleranciaMs) {
        expirou = true;
        statusCalculado = "encerrada";
      }
    }

    return NextResponse.json({
      id: data.id,
      status: statusCalculado,
      server_time: now.toISOString(),
      aberta_em: data.aberta_em,
      encerrada_em: data.encerrada_em,
      expira_em: data.expira_em,
      duracao_minutos: data.duracao_minutos || 0,
      tolerancia_minutos: data.tolerancia_minutos || (tipo === "plenaria" ? 2 : 5),
      tempo_restante_segundos: tempoRestanteSegundos,
      expirou,
    });
  } catch (error: any) {
    return NextResponse.json({
      id: "plenaria",
      status: "aguardando",
      server_time: new Date().toISOString(),
      tempo_restante_segundos: 0,
    });
  }
}
