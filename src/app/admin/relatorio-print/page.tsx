"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Printer,
  ArrowLeft,
  ShieldCheck,
  Building2,
  Calendar,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import Link from "next/link";

function RelatorioPrintContent() {
  const searchParams = useSearchParams();
  const tipo = searchParams.get("tipo") || "executivo_plenaria";
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadRelatorio = async () => {
      try {
        const [resDash, resRel] = await Promise.all([
          fetch("/api/admin/dashboards"),
          fetch(`/api/admin/relatorios?tipo=${tipo}`),
        ]);

        if (resDash.ok && resRel.ok) {
          const dash = await resDash.json();
          const rel = await resRel.json();
          setData({ ...dash, ...rel });
        }
      } catch (err) {
        console.error("Erro ao carregar dados do relatório:", err);
      } finally {
        setLoading(false);
      }
    };

    loadRelatorio();
  }, [tipo]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
        <div className="flex flex-col items-center gap-2 text-slate-600">
          <Loader2 className="w-8 h-8 animate-spin text-[#800020]" />
          <span className="text-xs font-bold uppercase tracking-wider">Preparando documento A4...</span>
        </div>
      </div>
    );
  }

  const isParcial = data?.is_parcial;
  const tituloMap: Record<string, string> = {
    executivo_plenaria: "Relatório Executivo da Plenária",
    analitico_plenaria: "Relatório Analítico Completo da Plenária",
    executivo_publica: "Relatório Executivo da Pesquisa Pública de Campo",
    analitico_publica: "Relatório Analítico da Pesquisa Pública",
    consolidado_institucional: "Relatório Institucional Consolidado — AGO 2026",
    produtividade_entrevistadores: "Relatório de Produtividade dos Entrevistadores",
    regiao: "Relatório de Participação por Região Eclesiástica",
  };

  const docTitle = tituloMap[tipo] || "Relatório Institucional COMIEADEPA";

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-8 print:p-0 print:bg-white text-slate-800">
      {/* Barra superior de ações (não impressa) */}
      <div className="max-w-[210mm] mx-auto mb-6 flex items-center justify-between print:hidden">
        <Link
          href="/admin"
          className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-sm flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar ao Painel
        </Link>

        <button
          onClick={() => window.print()}
          className="px-5 py-2.5 rounded-xl bg-[#800020] text-white text-xs font-bold shadow-md hover:bg-[#600018] flex items-center gap-2 cursor-pointer"
        >
          <Printer className="w-4 h-4 text-[#FFD666]" />
          <span>Imprimir / Salvar em PDF (A4)</span>
        </button>
      </div>

      {/* FOLHA FORMATO A4 (210mm x 297mm) */}
      <main className="max-w-[210mm] mx-auto bg-white p-8 sm:p-12 border border-slate-200 shadow-xl print:shadow-none print:border-none print:p-0 space-y-6">
        
        {/* CABEÇALHO INSTITUCIONAL OFICIAL */}
        <header className="border-b-2 border-[#800020] pb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-[#800020] text-[#FFD666] border-2 border-[#D8BC86] flex items-center justify-center font-serif font-black text-xl shadow-sm">
              C
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-[#800020] block">
                COMIEADEPA • CONVENÇÃO DE MINISTROS
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 font-serif leading-tight">
                {docTitle}
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                Assembleia Geral Ordinária — AGO 2026
              </p>
            </div>
          </div>

          <div className="text-right text-xs">
            <span className="font-bold text-slate-700 block">Data de Emissão:</span>
            <span className="text-slate-500 font-mono text-[11px]">{data?.emissao_data}</span>
            {isParcial ? (
              <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                RELATÓRIO PARCIAL (COLETA EM ANDAMENTO)
              </span>
            ) : (
              <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                RELATÓRIO CONSOLIDADO FINAL
              </span>
            )}
          </div>
        </header>

        {/* METADADOS E SUMÁRIO QUANTITATIVO */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Respostas da Plenária</span>
            <span className="text-xl font-black text-[#800020]">{data?.resumo_geral?.total_plenaria || 0}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Pesquisa Pública</span>
            <span className="text-xl font-black text-blue-800">{data?.resumo_geral?.total_publica || 0}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Total de Participações</span>
            <span className="text-xl font-black text-slate-900">{data?.resumo_geral?.total_geral || 0}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Média Gestão (0-10)</span>
            <span className="text-xl font-black text-emerald-700">
              {data?.resumo_geral?.media_plenaria || "0.0"} / 10
            </span>
          </div>
        </section>

        {/* NOTA METODOLÓGICA */}
        <section className="text-[11px] text-slate-500 leading-relaxed bg-amber-50/50 p-3 rounded-lg border border-amber-200">
          <strong>Nota Metodológica e Resguardo Estatístico:</strong> Os dados deste relatório refletem estritamente as respostas voluntárias computadas pelo sistema oficial durante a AGO 2026. Em consonância com as boas práticas estatísticas, os dados não devem ser extrapolados como censo universal representativo de todos os ministros ausentes sem a devida ponderação amostral.
        </section>

        {/* CORPO DO DOCUMENTO CONFORME O TIPO SELECIONADO */}
        {(tipo === "executivo_plenaria" || tipo === "analitico_plenaria" || tipo === "consolidado_institucional") && (
          <section className="space-y-4">
            <h2 className="text-sm font-black uppercase text-[#800020] border-b border-slate-200 pb-1">
              Avaliação da Gestão Administrativa da Plenária (Q1 a Q7)
            </h2>

            {data?.plenaria_analytics?.perguntas && (
              <div className="grid grid-cols-2 gap-4 text-xs">
                {Object.entries(data.plenaria_analytics.perguntas).map(([chave, itens]: any) => (
                  <div key={chave} className="p-3 rounded-lg border border-slate-200 space-y-2">
                    <span className="font-bold text-slate-800 capitalize block text-[11px]">
                      {chave.replace(/_/g, " ").toUpperCase()}
                    </span>
                    <div className="space-y-1">
                      {itens.map((it: any) => (
                        <div key={it.rotulo} className="flex justify-between text-[10px]">
                          <span className="text-slate-600 capitalize">{it.rotulo.replace(/_/g, " ")}</span>
                          <span className="font-bold text-slate-900">{it.quantidade} ({it.percentual}%)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {(tipo === "executivo_publica" || tipo === "analitico_publica" || tipo === "consolidado_institucional") && (
          <section className="space-y-4 pt-2">
            <h2 className="text-sm font-black uppercase text-blue-900 border-b border-slate-200 pb-1">
              Indicadores da Pesquisa Pública de Campo
            </h2>

            {data?.publica_analytics?.perguntas_objetivas && (
              <div className="grid grid-cols-2 gap-4 text-xs">
                {Object.entries(data.publica_analytics.perguntas_objetivas).map(([chave, itens]: any) => (
                  <div key={chave} className="p-3 rounded-lg border border-slate-200 space-y-2">
                    <span className="font-bold text-slate-800 capitalize block text-[11px]">
                      {chave.replace(/_/g, " ").toUpperCase()}
                    </span>
                    <div className="space-y-1">
                      {itens.map((it: any) => (
                        <div key={it.rotulo} className="flex justify-between text-[10px]">
                          <span className="text-slate-600 capitalize">{it.rotulo.replace(/_/g, " ")}</span>
                          <span className="font-bold text-slate-900">{it.quantidade} ({it.percentual}%)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tipo === "produtividade_entrevistadores" && (
          <section className="space-y-4">
            <h2 className="text-sm font-black uppercase text-slate-900 border-b border-slate-200 pb-1">
              Produtividade Geral da Equipe de Entrevistadores
            </h2>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-300 font-bold text-slate-700">
                  <th className="py-2">Entrevistador</th>
                  <th className="py-2">Código</th>
                  <th className="py-2 text-center">Status</th>
                  <th className="py-2 text-right">Entrevistas Concluídas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data?.entrevistadores_produtividade?.map((e: any) => (
                  <tr key={e.codigo}>
                    <td className="py-2 font-bold">{e.nome}</td>
                    <td className="py-2 font-mono text-[#800020]">{e.codigo}</td>
                    <td className="py-2 text-center">{e.ativo ? "Ativo" : "Inativo"}</td>
                    <td className="py-2 text-right font-black">{e.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* RELATÓRIO DE INTELIGÊNCIA QUALITATIVA POR IA */}
        {tipo === "inteligencia_ia" && (
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#800020] pb-1">
              <h2 className="text-sm font-black uppercase text-[#800020]">
                Análise Qualitativa Assistida por Inteligência Artificial
              </h2>
              <span className="text-[10px] bg-[#800020]/10 text-[#800020] font-bold px-2 py-0.5 rounded">
                OpenAI GPT-4o-mini
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <span className="text-[11px] font-bold text-slate-700 uppercase block">Síntese Executiva Institucional:</span>
              <p className="text-xs text-slate-800 leading-relaxed font-serif">
                {data?.analise_ia?.sintese_executiva || "Análise sintética em processamento pela coordenação institucional."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 block text-xs uppercase">Temas Recorrentes Identificados:</span>
                <div className="space-y-1.5 text-[11px]">
                  {data?.analise_ia?.temas_recorrentes?.map((t: any, idx: number) => (
                    <div key={idx} className="p-2 rounded bg-slate-50">
                      <div className="flex justify-between font-bold text-slate-800">
                        <span>{t.tema}</span>
                        <span className="text-[10px] text-[#800020]">{t.frequencia_estimada}</span>
                      </div>
                      <p className="text-slate-600 mt-0.5 text-[10px]">{t.descricao}</p>
                    </div>
                  )) || <p className="text-slate-400">Nenhum tema mapeado.</p>}
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 block text-xs uppercase">Oportunidades de Melhoria Administrativa:</span>
                <div className="space-y-1.5 text-[11px]">
                  {data?.analise_ia?.oportunidades_melhoria?.map((op: any, idx: number) => (
                    <div key={idx} className="p-2 rounded bg-slate-50">
                      <span className="font-bold text-[#800020] block">{op.area}</span>
                      <p className="text-slate-600 mt-0.5 text-[10px]">{op.oportunidade}</p>
                    </div>
                  )) || <p className="text-slate-400">Nenhuma oportunidade registrada.</p>}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* RELATÓRIO ESPECÍFICO POR REGIÃO */}
        {tipo === "regiao" && (
          <section className="space-y-4">
            <h2 className="text-sm font-black uppercase text-[#800020] border-b border-slate-200 pb-1">
              Participação Detalhada por Região Eclesiástica
            </h2>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-300 font-bold text-slate-700">
                  <th className="py-2">Região Pastoral / Polo</th>
                  <th className="py-2 text-center">Plenária</th>
                  <th className="py-2 text-center">Pesquisa Pública</th>
                  <th className="py-2 text-right">Total Consolidado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data?.resumo_geral?.regioes_alcancadas?.map((r: any) => (
                  <tr key={r.regiao}>
                    <td className="py-2 font-bold text-slate-800">{r.regiao}</td>
                    <td className="py-2 text-center">{r.plenaria}</td>
                    <td className="py-2 text-center">{r.publica}</td>
                    <td className="py-2 text-right font-black text-[#800020]">{r.total}</td>
                  </tr>
                )) || (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-slate-400">Nenhum dado por região disponível.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        )}

        {/* RODAPÉ OFICIAL A4 */}
        <footer className="pt-6 border-t border-slate-200 text-center text-[10px] text-slate-400 flex items-center justify-between">
          <span>COMIEADEPA — Convenção de Ministros das Assembleias de Deus no Estado do Pará</span>
          <span>Documento Executivo de Uso Interno e Confidencial</span>
        </footer>
      </main>
    </div>
  );
}

export default function RelatorioPrintPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs">Carregando relatório...</div>}>
      <RelatorioPrintContent />
    </Suspense>
  );
}
