import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedAdmin } from "@/lib/admin-auth";
import { getAdminSupabase } from "@/lib/supabase";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import fs from "fs";
import path from "path";

/**
 * Route Handler para geração e download direto de arquivos PDF reais (A4)
 * sem utilizar caixa de diálogo de impressão do navegador.
 * Suporta:
 * - inteligencia_ia (Relatório de Inteligência Institucional)
 * - executivo_plenaria
 * - analitico_plenaria
 * - executivo_publica
 * - analitico_publica
 * - consolidado_institucional
 * - produtividade_entrevistadores
 * - regiao
 */

export async function GET(request: NextRequest) {
  const isAuth = await isAuthenticatedAdmin();
  if (!isAuth) {
    return NextResponse.json({ error: "Acesso administrativo não autorizado." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get("tipo") || "inteligencia_ia";
  const modulo = searchParams.get("modulo") || "geral";
  const regiaoFiltro = searchParams.get("regiao");

  try {
    const supabaseAdmin = getAdminSupabase();

    // 1. Carrega dados consolidados
    const [
      { data: plenariaRows },
      { data: publicaRows },
      { data: configRows },
      { data: entrevistadoresRows },
      { data: analiseIARows },
    ] = await Promise.all([
      supabaseAdmin.from("respostas_pesquisa_oficial").select("*").order("created_at", { ascending: false }),
      supabaseAdmin.from("respostas_pesquisa_publica").select("*").order("created_at", { ascending: false }),
      supabaseAdmin.from("configuracao_pesquisas").select("*"),
      supabaseAdmin.from("entrevistadores").select("*").order("total_entrevistas", { ascending: false }),
      supabaseAdmin.from("analises_inteligencia_ia").select("*").order("created_at", { ascending: false }).limit(1),
    ]);

    let plenaria = plenariaRows || [];
    let publica = publicaRows || [];
    const configs = configRows || [];
    const entrevistadores = entrevistadoresRows || [];
    let analiseIA = analiseIARows?.[0] || null;

    if (regiaoFiltro && regiaoFiltro !== "todas") {
      plenaria = plenaria.filter((r) => r.regiao === regiaoFiltro);
      publica = publica.filter((p) => p.t2_regiao === regiaoFiltro);
    }

    const totalPlenaria = plenaria.length;
    const totalPublica = publica.length;
    const totalGeral = totalPlenaria + totalPublica;
    const somaNotas = plenaria.reduce((acc, curr) => acc + (curr.q1_gestao_nota || 0), 0);
    const mediaPlenaria = totalPlenaria > 0 ? (somaNotas / totalPlenaria).toFixed(1) : "0.0";

    const statusPlenaria = configs.find((c) => c.id === "plenaria")?.status || "aguardando";
    const statusPublica = configs.find((c) => c.id === "publica")?.status || "aguardando";
    const isParcial = statusPlenaria === "aberta" || statusPublica === "aberta";

    // 2. Carrega imagem do brasão em base64 se disponível
    let brasaoBase64 = "";
    try {
      const brasaoPath = path.join(process.cwd(), "public", "img", "brasao_oficial_comieadepa.png");
      if (fs.existsSync(brasaoPath)) {
        brasaoBase64 = `data:image/png;base64,${fs.readFileSync(brasaoPath).toString("base64")}`;
      }
    } catch (e) {
      console.warn("Brasão não carregado:", e);
    }

    // 3. Inicializa jsPDF no formato A4 (210 x 297 mm)
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;

    // Cores Institucionais
    const COLOR_VINHO = [128, 0, 32]; // #800020
    const COLOR_DOURADO = [216, 188, 134]; // #D8BC86
    const COLOR_SLATE = [30, 41, 59];
    const COLOR_MUTED = [100, 116, 139];
    const COLOR_BG = [248, 250, 252];

    let currentY = 14;

    // Helper: Adicionar Cabeçalho Institucional
    const addHeader = (titulo: string) => {
      // Brasão Oficial
      if (brasaoBase64) {
        doc.addImage(brasaoBase64, "PNG", margin, currentY - 2, 13, 16);
      }

      // Textos do Topo
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(COLOR_VINHO[0], COLOR_VINHO[1], COLOR_VINHO[2]);
      doc.text("COMIEADEPA • CONVENÇÃO DE MINISTROS DAS ASSEMBLEIAS DE DEUS NO ESTADO DO PARÁ", margin + 16, currentY + 2);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(COLOR_SLATE[0], COLOR_SLATE[1], COLOR_SLATE[2]);
      doc.text(titulo, margin + 16, currentY + 8);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(COLOR_MUTED[0], COLOR_MUTED[1], COLOR_MUTED[2]);
      doc.text("126ª Assembleia Geral Ordinária — AGO 2026", margin + 16, currentY + 12.5);

      // Metadados à direita
      doc.setFontSize(7.5);
      doc.text(`Emissão: ${new Date().toLocaleString("pt-BR")}`, pageWidth - margin, currentY + 3, { align: "right" });
      
      if (isParcial) {
        doc.setTextColor(180, 83, 9);
        doc.setFont("helvetica", "bold");
        doc.text("RELATÓRIO PARCIAL (COLETA ABERTA)", pageWidth - margin, currentY + 8, { align: "right" });
      } else {
        doc.setTextColor(4, 120, 87);
        doc.setFont("helvetica", "bold");
        doc.text("RELATÓRIO CONSOLIDADO FINAL", pageWidth - margin, currentY + 8, { align: "right" });
      }

      // Linha dourada institucional
      currentY += 17;
      doc.setDrawColor(COLOR_VINHO[0], COLOR_VINHO[1], COLOR_VINHO[2]);
      doc.setLineWidth(0.7);
      doc.line(margin, currentY, pageWidth - margin, currentY);

      doc.setDrawColor(COLOR_DOURADO[0], COLOR_DOURADO[1], COLOR_DOURADO[2]);
      doc.setLineWidth(0.3);
      doc.line(margin, currentY + 1, pageWidth - margin, currentY + 1);

      currentY += 5;
    };

    // Helper: Rodapé Oficial com numeração
    const addFooters = () => {
      const pageCount = (doc as any).internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(COLOR_MUTED[0], COLOR_MUTED[1], COLOR_MUTED[2]);

        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.3);
        doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

        doc.text("COMIEADEPA — Documento Executivo Oficial de Uso Interno e Confidencial", margin, pageHeight - 7);
        doc.text(`Página ${i} de ${pageCount}`, pageWidth - margin, pageHeight - 7, { align: "right" });
      }
    };

    // Helper: Bloco de Indicadores Quantitativos
    const addIndicadoresCard = () => {
      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [["PESQUISA DE PLENÁRIA", "PESQUISA PÚBLICA", "TOTAL PARTICIPANTES", "MÉDIA DA GESTÃO"]],
        body: [[
          `${totalPlenaria} ministros`,
          `${totalPublica} entrevistas`,
          `${totalGeral} participações`,
          `${mediaPlenaria} / 10.0`
        ]],
        theme: "grid",
        headStyles: {
          fillColor: [128, 0, 32],
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: "bold",
          halign: "center",
        },
        bodyStyles: {
          fillColor: [248, 250, 252],
          textColor: [15, 23, 42],
          fontSize: 10,
          fontStyle: "bold",
          halign: "center",
        },
      });
      currentY = (doc as any).lastAutoTable.finalY + 6;
    };

    // Nome padrão do arquivo para cada tipo
    let filename = `Relatorio_Oficial_COMIEADEPA_AGO2026.pdf`;

    // =========================================================================
    // 1. RELATÓRIO DE INTELIGÊNCIA INSTITUCIONAL (15 TÓPICOS)
    // =========================================================================
    if (tipo === "inteligencia_ia") {
      filename = `Relatorio_Inteligencia_Institucional_COMIEADEPA_AGO2026.pdf`;
      addHeader("Relatório de Inteligência Institucional");
      addIndicadoresCard();

      // Seção: Síntese Executiva
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(COLOR_VINHO[0], COLOR_VINHO[1], COLOR_VINHO[2]);
      doc.text("1. SÍNTESE EXECUTIVA INSTITUCIONAL", margin, currentY);
      currentY += 4;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      const sintese = analiseIA?.sintese_executiva || "Síntese institucional em processamento.";
      const splitSintese = doc.splitTextToSize(sintese, contentWidth);
      doc.text(splitSintese, margin, currentY);
      currentY += splitSintese.length * 4.2 + 4;

      // Seção: Metodologia e Separação Plenária vs Campo
      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [["PLENÁRIA OFICIAL (MINISTROS VOTANTES)", "PESQUISA PÚBLICA DE CAMPO"]],
        body: [[
          `Total de Ministros: ${totalPlenaria}\nMédia da Gestão: ${mediaPlenaria} / 10\nColeta em cabines e totens oficiais via token transacional único.`,
          `Total de Entrevistas: ${totalPublica}\nAmostra: Ministros, obreiros e membros de congregações no estado.\nColeta auditada com entrevistadores identificados por código.`
        ]],
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
      });
      currentY = (doc as any).lastAutoTable.finalY + 6;

      // Seção: Temas Recorrentes
      if (currentY > pageHeight - 50) {
        doc.addPage();
        currentY = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(COLOR_VINHO[0], COLOR_VINHO[1], COLOR_VINHO[2]);
      doc.text("2. TEMAS RECORRENTES IDENTIFICADOS", margin, currentY);
      currentY += 4;

      const temasBody = analiseIA?.temas_recorrentes?.map((t: any) => [
        t.tema,
        t.frequencia_estimada || "Observada",
        t.descricao
      ]) || [["Nenhum tema mapeado ainda", "-", "-"]];

      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [["Tema", "Frequência", "Descrição Detalhada"]],
        body: temasBody,
        headStyles: { fillColor: [128, 0, 32], textColor: [255, 255, 255], fontSize: 8 },
        columnStyles: {
          0: { cellWidth: 45, fontStyle: "bold" },
          1: { cellWidth: 25, halign: "center" },
          2: { cellWidth: "auto" }
        },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
      });
      currentY = (doc as any).lastAutoTable.finalY + 6;

      // Seção: Demandas e Oportunidades de Melhoria
      if (currentY > pageHeight - 50) {
        doc.addPage();
        currentY = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(COLOR_VINHO[0], COLOR_VINHO[1], COLOR_VINHO[2]);
      doc.text("3. OPORTUNIDADES DE MELHORIA ADMINISTRATIVA", margin, currentY);
      currentY += 4;

      const opBody = analiseIA?.oportunidades_melhoria?.map((op: any) => [
        op.area,
        op.oportunidade
      ]) || [["Geral", "Sem oportunidades registradas"]];

      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [["Área de Governança", "Oportunidade Construtiva"]],
        body: opBody,
        headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontSize: 8 },
        columnStyles: { 0: { cellWidth: 50, fontStyle: "bold" }, 1: { cellWidth: "auto" } },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
      });
      currentY = (doc as any).lastAutoTable.finalY + 6;

      // Seção: Recomendações e Nota Metodológica
      if (currentY > pageHeight - 45) {
        doc.addPage();
        currentY = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(COLOR_VINHO[0], COLOR_VINHO[1], COLOR_VINHO[2]);
      doc.text("4. RECOMENDAÇÕES INSTITUCIONAIS & CONSIDERAÇÕES", margin, currentY);
      currentY += 4;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);

      const consideracoes = analiseIA?.consideracoes_finais ||
        "Os dados atestam a maturidade institucional, o respeito aos princípios éticos convencionais e o empenho do corpo pastoral pelo avanço integrado de todos os campos no Estado do Pará.";
      const splitCons = doc.splitTextToSize(consideracoes, contentWidth);
      doc.text(splitCons, margin, currentY);
      currentY += splitCons.length * 4 + 4;

      // Nota metodológica
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.5);
      doc.setTextColor(COLOR_MUTED[0], COLOR_MUTED[1], COLOR_MUTED[2]);
      const nota = "Nota Metodológica: Relatório produzido com base nos registros efetivos da 126ª AGO 2026. Todas as manifestações foram higienizadas e anonimizadas no servidor. Os dados não extrapolam os limites amostrais coletados.";
      const splitNota = doc.splitTextToSize(nota, contentWidth);
      doc.text(splitNota, margin, currentY);
    }

    // =========================================================================
    // 2. DEMAIS RELATÓRIOS OFICIAIS (PLENÁRIA, PÚBLICA, CONSOLIDADO, ENTREVISTADORES)
    // =========================================================================
    else if (tipo === "produtividade_entrevistadores") {
      filename = `Relatorio_Produtividade_Entrevistadores_COMIEADEPA_AGO2026.pdf`;
      addHeader("Relatório de Produtividade dos Entrevistadores");
      addIndicadoresCard();

      const prodBody = entrevistadores.map((e) => [
        e.nome_completo,
        e.codigo_visivel,
        e.ativo ? "Ativo" : "Inativo",
        String(e.total_entrevistas)
      ]);

      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [["Nome do Entrevistador", "Código", "Status", "Entrevistas Concluídas"]],
        body: prodBody,
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.5 },
        columnStyles: { 0: { cellWidth: "auto" }, 1: { cellWidth: 30, fontStyle: "bold" }, 2: { cellWidth: 25, halign: "center" }, 3: { cellWidth: 35, halign: "right", fontStyle: "bold" } },
        bodyStyles: { fontSize: 8.5 },
      });
    } else {
      // Relatórios de Plenária / Pública / Consolidado
      const titulo = tipo.includes("publica")
        ? "Relatório Oficial da Pesquisa Pública de Campo"
        : tipo.includes("consolidado")
        ? "Relatório Institucional Consolidado — AGO 2026"
        : "Relatório Oficial da Plenária Administrativa";

      filename = `Relatorio_${tipo}_COMIEADEPA_AGO2026.pdf`;
      addHeader(titulo);
      addIndicadoresCard();

      // Tabela de Amostra por Região
      const regioesMap: Record<string, { plenaria: number; publica: number }> = {};
      plenaria.forEach((r) => {
        const reg = r.regiao || "Não informada";
        if (!regioesMap[reg]) regioesMap[reg] = { plenaria: 0, publica: 0 };
        regioesMap[reg].plenaria++;
      });
      publica.forEach((p) => {
        const reg = p.t2_regiao || "Não informada";
        if (!regioesMap[reg]) regioesMap[reg] = { plenaria: 0, publica: 0 };
        regioesMap[reg].publica++;
      });

      const regBody = Object.entries(regioesMap).map(([reg, val]) => [
        reg,
        String(val.plenaria),
        String(val.publica),
        String(val.plenaria + val.publica),
      ]);

      autoTable(doc, {
        startY: currentY,
        margin: { left: margin, right: margin },
        head: [["Região Pastoral / Polo", "Pesquisa de Plenária", "Pesquisa Pública (Entrevistas)", "Total Consolidado"]],
        body: regBody.length > 0 ? regBody : [["Nenhum registro ainda", "0", "0", "0"]],
        headStyles: { fillColor: [128, 0, 32], textColor: [255, 255, 255], fontSize: 8.5 },
        columnStyles: { 0: { cellWidth: "auto" }, 1: { cellWidth: 35, halign: "center" }, 2: { cellWidth: 45, halign: "center" }, 3: { cellWidth: 35, halign: "right", fontStyle: "bold" } },
        bodyStyles: { fontSize: 8 },
      });
      currentY = (doc as any).lastAutoTable.finalY + 6;

      // Se for relatório analítico ou executivo da plenária, inclui as dificuldades citadas
      const outrasDificuldades = plenaria
        .map((r) => r.respostas_completas?.q2_dificuldade_outra_texto)
        .filter((t): t is string => Boolean(t && String(t).trim().length > 0));

      if (outrasDificuldades.length > 0 && !tipo.includes("publica")) {
        if (currentY > pageHeight - 40) {
          doc.addPage();
          currentY = 20;
        }

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(COLOR_VINHO[0], COLOR_VINHO[1], COLOR_VINHO[2]);
        doc.text("DIFICULDADES ESPECIFICADAS NA OPÇÃO 'OUTRA' (PLENÁRIA)", margin, currentY);
        currentY += 4;

        const diffBody = outrasDificuldades.slice(0, 15).map((txt, idx) => [
          String(idx + 1),
          txt
        ]);

        autoTable(doc, {
          startY: currentY,
          margin: { left: margin, right: margin },
          head: [["#", "Especificação Declarada pelo Ministro"]],
          body: diffBody,
          headStyles: { fillColor: [128, 0, 32], textColor: [255, 255, 255], fontSize: 8 },
          columnStyles: { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: "auto" } },
          bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
        });
      }
    }

    // Aplica rodapés e numeração de páginas em todo o documento
    addFooters();

    // 4. Retorna o binário PDF real com cabeçalho de download direto
    const pdfBuffer = Buffer.from(doc.output("arraybuffer"));

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": pdfBuffer.length.toString(),
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
      },
    });
  } catch (err: any) {
    console.error("Erro na geração do arquivo PDF:", err);
    return NextResponse.json({ error: "Falha interna ao gerar documento PDF." }, { status: 500 });
  }
}
