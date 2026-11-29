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
  Sparkles,
  CheckCircle2,
  Info,
  TrendingUp,
  FileText,
  Lightbulb,
  Scale,
  Award,
  Download,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";

function RelatorioPrintContent() {
  const searchParams = useSearchParams();
  const tipo = searchParams.get("tipo") || "executivo_plenaria";
  const modulo = searchParams.get("modulo") || "geral";
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    const loadRelatorio = async () => {
      try {
        const [resDash, resRel, resIA] = await Promise.all([
          fetch("/api/admin/dashboards"),
          fetch(`/api/admin/relatorios?tipo=${tipo}`),
          fetch(`/api/admin/ia?modulo=${modulo}`),
        ]);

        let dashData = {};
        let relData = {};
        let iaData = {};

        if (resDash.ok) dashData = await resDash.json();
        if (resRel.ok) relData = await resRel.json();
        if (resIA.ok) {
          const jsonIA = await resIA.json();
          iaData = { analise_ia_especifica: jsonIA.analise };
        }

        setData({ ...dashData, ...relData, ...iaData });
      } catch (err) {
        console.error("Erro ao carregar dados do relatório:", err);
      } finally {
        setLoading(false);
      }
    };

    loadRelatorio();
  }, [tipo, modulo]);

  // Função para download direto do PDF real gerado pelo servidor sem abrir caixa de impressão
  const handleDownloadRealPdf = async () => {
    setDownloadingPdf(true);
    try {
      const url = `/api/admin/relatorios/pdf?tipo=${tipo}&modulo=${modulo}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Falha ao gerar arquivo PDF.");

      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      const defaultName = tipo === "inteligencia_ia" 
        ? "Relatorio_Inteligencia_Institucional_COMIEADEPA_AGO2026.pdf" 
        : `Relatorio_${tipo}_COMIEADEPA_AGO2026.pdf`;
      a.download = defaultName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error("Erro no download direto de PDF:", err);
      alert("Não foi possível gerar o arquivo PDF. Tente novamente.");
    } finally {
      setDownloadingPdf(false);
    }
  };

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
    inteligencia_ia: "Relatório de Inteligência Institucional",
  };

  const docTitle = tituloMap[tipo] || "Relatório Institucional COMIEADEPA";

  // Prioriza análise específica do módulo de IA ou a consolidada
  const analiseIA = data?.analise_ia_especifica || data?.analise_ia || null;
  const totalPlenaria = data?.resumo_geral?.total_plenaria || data?.totais?.plenaria || 0;
  const totalPublica = data?.resumo_geral?.total_publica || data?.totais?.publica || 0;
  const totalGeral = data?.resumo_geral?.total_geral || data?.totais?.geral || (totalPlenaria + totalPublica);
  const mediaPlenaria = data?.resumo_geral?.media_plenaria || data?.totais?.media_plenaria || "0.0";
  const totalRelatos = analiseIA?.quantidade_respostas || analiseIA?.total_analisado || (totalPlenaria + totalPublica);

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

        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold shadow-xs hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#800020]" />
            <span>Imprimir</span>
          </button>

          <button
            onClick={handleDownloadRealPdf}
            disabled={downloadingPdf}
            className="px-5 py-2.5 rounded-xl bg-[#800020] text-white text-xs font-bold shadow-md hover:bg-[#600018] flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {downloadingPdf ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#FFD666]" />
                <span>Gerando PDF Real...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 text-[#FFD666]" />
                <span>Baixar PDF Direto</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* FOLHA FORMATO A4 (210mm x 297mm) */}
      <main className="max-w-[210mm] mx-auto bg-white p-8 sm:p-12 border border-slate-200 shadow-xl print:shadow-none print:border-none print:p-0 space-y-6">
        
        {/* 1. CABEÇALHO INSTITUCIONAL OFICIAL COM BRASÃO */}
        <header className="border-b-2 border-[#800020] pb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative w-14 h-16 shrink-0">
              <Image
                src="/img/brasao_oficial_comieadepa.png"
                alt="Brasão Oficial COMIEADEPA"
                fill
                className="object-contain"
                priority
              />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-[#800020] block">
                COMIEADEPA • CONVENÇÃO DE MINISTROS
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 font-serif leading-tight">
                {docTitle}
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                126ª Assembleia Geral Ordinária — AGO 2026
              </p>
            </div>
          </div>

          <div className="text-right text-xs">
            <span className="font-bold text-slate-700 block">Data de Emissão:</span>
            <span className="text-slate-500 font-mono text-[11px]">
              {data?.emissao_data || new Date().toLocaleString("pt-BR")}
            </span>
            {isParcial ? (
              <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                RELATÓRIO PARCIAL (COLETA EM ANDAMENTO)
              </span>
            ) : (
              <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                DOCUMENTO OFICIAL CONSOLIDADO
              </span>
            )}
          </div>
        </header>

        {/* 2. METADADOS E SUMÁRIO QUANTITATIVO */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Respostas da Plenária</span>
            <span className="text-xl font-black text-[#800020]">{totalPlenaria}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Pesquisa Pública</span>
            <span className="text-xl font-black text-blue-800">{totalPublica}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Total de Participantes</span>
            <span className="text-xl font-black text-slate-900">{totalGeral}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              {tipo === "inteligencia_ia" ? "Relatos Analisados" : "Média Gestão (0-10)"}
            </span>
            <span className="text-xl font-black text-emerald-700">
              {tipo === "inteligencia_ia" ? `${totalRelatos} relatos` : `${mediaPlenaria} / 10`}
            </span>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* RELATÓRIO EXECUTIVO DE INTELIGÊNCIA INSTITUCIONAL (15 TÓPICOS OFICIAIS) */}
        {/* ========================================================================= */}
        {tipo === "inteligencia_ia" && (
          <div className="space-y-6">
            
            {/* 3. MÉTODO E IDENTIFICAÇÃO DO PROCESSAMENTO */}
            <div className="flex items-center justify-between bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-lg text-xs">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#800020]" />
                <span className="font-bold text-slate-800">
                  Escopo da Análise: {modulo === "plenaria" ? "Plenária Oficial (Ministros Votantes)" : modulo === "publica" ? "Pesquisa Pública de Campo" : "Consolidado Geral (Plenária + Campo)"}
                </span>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#800020]/10 text-[#800020]">
                {analiseIA?.modelo_utilizado === "gpt-4o-mini" ? "OpenAI GPT-4o-mini" : "Síntese Estruturada Local"}
              </span>
            </div>

            {/* 4. SÍNTESE EXECUTIVA INSTITUCIONAL */}
            <section className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-2">
              <span className="text-[11px] font-black uppercase text-[#800020] tracking-wider block">
                1. Síntese Executiva Institucional
              </span>
              <p className="text-xs text-slate-800 leading-relaxed font-sans text-justify">
                {analiseIA?.sintese_executiva || "Síntese analítica em consolidação pela equipe de auditoria institucional."}
              </p>
            </section>

            {/* 5. SEPARAÇÃO ESTRITA: PLENÁRIA VS PESQUISA PÚBLICA */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                <span className="font-bold text-[#800020] block text-xs uppercase border-b border-slate-100 pb-1">
                  Indicadores Objetivos da Plenária (Ministros)
                </span>
                <div className="space-y-1 text-[11px]">
                  <p><strong className="text-slate-700">Total de Ministros Votantes:</strong> {totalPlenaria}</p>
                  <p><strong className="text-slate-700">Avaliação Média da Gestão:</strong> {mediaPlenaria} / 10</p>
                  <p className="text-[10px] text-slate-500 pt-1">
                    Avaliação formal realizada em cabine fechada via QRCode de uso único e token criptográfico inviolável.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                <span className="font-bold text-blue-900 block text-xs uppercase border-b border-slate-100 pb-1">
                  Indicadores da Pesquisa Pública de Campo
                </span>
                <div className="space-y-1 text-[11px]">
                  <p><strong className="text-slate-700">Total de Entrevistas Realizadas:</strong> {totalPublica}</p>
                  <p><strong className="text-slate-700">Natureza da Amostra:</strong> Obreiros, membros e lideranças de campo</p>
                  <p className="text-[10px] text-slate-500 pt-1">
                    Entrevistas aplicadas por entrevistadores credenciados com código individual e auditoria de integridade.
                  </p>
                </div>
              </div>
            </section>

            {/* 6. TEMAS RECORRENTES E FREQUÊNCIAS VERIFICÁVEIS */}
            <section className="space-y-3">
              <span className="text-[11px] font-black uppercase text-slate-900 tracking-wider block border-b border-slate-200 pb-1">
                2. Temas Recorrentes e Frequências Verificáveis
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {analiseIA?.temas_recorrentes?.map((t: any, idx: number) => (
                  <div key={idx} className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-1">
                    <div className="flex justify-between items-center font-bold">
                      <span className="text-slate-900 text-[11px]">{t.tema}</span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-[#800020]/10 text-[#800020]">
                        {t.frequencia_estimada}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-600 leading-snug">{t.descricao}</p>
                  </div>
                )) || <p className="text-xs text-slate-400">Nenhum tema mapeado.</p>}
              </div>
            </section>

            {/* 7. DEMANDAS IDENTIFICADAS, ELOGIOS E CRÍTICAS */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 block text-xs uppercase border-b border-slate-100 pb-1">
                  3. Principais Demandas e Sugestões
                </span>
                <div className="space-y-2 text-[11px]">
                  {analiseIA?.demandas_sugestoes?.map((d: any, idx: number) => (
                    <div key={idx} className="p-2 rounded bg-slate-50">
                      <strong className="text-slate-800 block text-[10px]">• {d.demanda}</strong>
                      <p className="text-[10px] text-slate-500 mt-0.5">{d.contexto}</p>
                    </div>
                  )) || <p className="text-slate-400 text-[10px]">Sem demandas registradas.</p>}
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 block text-xs uppercase border-b border-slate-100 pb-1">
                  4. Elogios, Críticas e Observações
                </span>
                <div className="space-y-2 text-[11px]">
                  {analiseIA?.elogios_criticas?.map((ec: any, idx: number) => (
                    <div key={idx} className="p-2 rounded bg-slate-50 flex items-start gap-1.5">
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 uppercase ${
                        ec.tipo === "elogio" ? "bg-emerald-100 text-emerald-800" : ec.tipo === "critica" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"
                      }`}>
                        {ec.tipo}
                      </span>
                      <p className="text-[10px] text-slate-700 leading-snug">{ec.relato_resumido}</p>
                    </div>
                  )) || <p className="text-slate-400 text-[10px]">Sem registros.</p>}
                </div>
              </div>
            </section>

            {/* 8. PONTOS DE CONVERGÊNCIA E DIVERGÊNCIA */}
            <section className="space-y-3">
              <span className="text-[11px] font-black uppercase text-slate-900 tracking-wider block border-b border-slate-200 pb-1">
                5. Pontos de Convergência e Divergência Institucional
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {analiseIA?.convergencias_divergencias?.map((cd: any, idx: number) => (
                  <div key={idx} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                    <span className="font-bold text-slate-900 block text-[11px]">{cd.topico}</span>
                    <div className="text-[10px] space-y-1">
                      <p><strong className="text-emerald-700">Convergência:</strong> {cd.convergencia}</p>
                      <p><strong className="text-rose-700">Divergência:</strong> {cd.divergencia}</p>
                    </div>
                  </div>
                )) || <p className="text-xs text-slate-400">Nenhum ponto registrado.</p>}
              </div>
            </section>

            {/* 9. OPORTUNIDADES DE MELHORIA ADMINISTRATIVA */}
            <section className="space-y-3">
              <span className="text-[11px] font-black uppercase text-slate-900 tracking-wider block border-b border-slate-200 pb-1">
                6. Oportunidades de Melhoria Administrativa
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {analiseIA?.oportunidades_melhoria?.map((op: any, idx: number) => (
                  <div key={idx} className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/40 space-y-1">
                    <span className="font-bold text-emerald-900 block text-[11px]">{op.area}</span>
                    <p className="text-[10px] text-emerald-800 leading-snug">{op.oportunidade}</p>
                  </div>
                )) || <p className="text-xs text-slate-400">Nenhuma oportunidade registrada.</p>}
              </div>
            </section>

            {/* 10. RECOMENDAÇÕES INSTITUCIONAIS */}
            <section className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <span className="text-[11px] font-black uppercase text-[#800020] tracking-wider block">
                7. Recomendações Institucionais para a Governança
              </span>
              <ul className="text-xs text-slate-800 space-y-1.5 text-[11px] list-disc list-inside">
                {analiseIA?.recomendacoes_institucionais?.map((rec: string, idx: number) => (
                  <li key={idx} className="leading-snug">{rec}</li>
                )) || (
                  <>
                    <li>Preservar a neutralidade e integridade dos púlpitos e das assembleias convencionais.</li>
                    <li>Dar publicidade antecipada às propostas orçamentárias e aos relatórios de despesas com demonstrativos claros.</li>
                    <li>Instituir canal permanente e sigiloso de acolhimento e suporte ao obreiro do interior.</li>
                  </>
                )}
              </ul>
            </section>

            {/* 11. CONSIDERAÇÕES FINAIS */}
            <section className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
              <span className="text-[11px] font-black uppercase text-slate-900 tracking-wider block">
                8. Considerações Finais
              </span>
              <p className="text-xs text-slate-800 leading-relaxed font-sans text-justify">
                {analiseIA?.consideracoes_finais || "Os dados coletados atestam a vitalidade espiritual, a maturidade democrática e o compromisso ético dos ministros e membros com o progresso harmonioso da COMIEADEPA."}
              </p>
            </section>

            {/* 12. NOTA METODOLÓGICA E LIMITAÇÕES DA AMOSTRA */}
            <section className="text-[10px] text-slate-500 leading-relaxed bg-amber-50/60 p-3.5 rounded-lg border border-amber-200 space-y-1">
              <strong className="text-amber-900 block uppercase font-bold text-[10px]">
                Nota Metodológica, Anonimização e Limitações da Amostra:
              </strong>
              <p>
                {analiseIA?.nota_metodologica || "Este documento foi gerado a partir do processamento estrito dos relatos registrados no banco de dados da AGO 2026. Todos os nomes próprios, lideranças ministeriais e menções a documentos foram higienizados antes da análise para assegurar sigilo e neutralidade absoluta. As interpretações qualitativas não substituem a soberania estatística dos votos objetivos e devem ser lidas como subsídios consultivos de governança."}
              </p>
            </section>

          </div>
        )}

        {/* ========================================================================= */}
        {/* DEMAIS RELATÓRIOS DA CENTRAL DE GESTÃO (PRESERVADOS E CONSOLIDADOS)       */}
        {/* ========================================================================= */}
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

        {/* 13. RODAPÉ INSTITUCIONAL E NUMERAÇÃO DE PÁGINAS */}
        <footer className="pt-6 border-t border-slate-200 text-center text-[10px] text-slate-400 flex items-center justify-between">
          <span>COMIEADEPA — Convenção de Ministros das Assembleias de Deus no Estado do Pará • 126ª AGO 2026</span>
          <span>Documento Executivo de Inteligência • Confidencial e Reservado</span>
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
