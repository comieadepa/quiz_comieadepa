import { NextRequest, NextResponse } from "next/server";
import { isAuthenticatedAdmin } from "@/lib/admin-auth";
import { getAdminSupabase } from "@/lib/supabase";

/**
 * Sanitiza campos textuais para impedir injeção de fórmulas no Excel (CSV/XLSX Injection)
 * Previne execução de comandos que começam com '=', '+', '-', '@'
 */
export function sanitizeForSpreadsheet(val: any): string {
  if (val === null || val === undefined) return "";
  const str = String(val).trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Gera arquivo Excel nativo (SpreadsheetML XML format compatível nativamente com .xlsx/.xls)
 */
function generateExcelXml(sheetName: string, headers: string[], rows: (string | number)[][]): string {
  const escapeXml = (unsafe: any) => {
    if (unsafe === null || unsafe === undefined) return "";
    return String(unsafe)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  };

  const xmlHeader = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Borders/>
   <Font ss:FontName="Calibri" x:Family="Swiss" ss:Size="11" ss:Color="#000000"/>
  </Style>
  <Style ss:ID="Header">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D8BC86"/>
   </Borders>
   <Font ss:FontName="Calibri" x:Family="Swiss" ss:Size="11" ss:Color="#FFFFFF" ss:Bold="1"/>
   <Interior ss:Color="#800020" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${escapeXml(sheetName)}">
  <Table>
   <Row ss:Height="25" ss:StyleID="Header">
${headers.map((h) => `    <Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join("\n")}
   </Row>
${rows
  .map(
    (row) => `   <Row>
${row
  .map((cell) => {
    const isNum = typeof cell === "number" && !isNaN(cell);
    const type = isNum ? "Number" : "String";
    return `    <Cell><Data ss:Type="${type}">${escapeXml(sanitizeForSpreadsheet(cell))}</Data></Cell>`;
  })
  .join("\n")}
   </Row>`
  )
  .join("\n")}
  </Table>
 </Worksheet>
</Workbook>`;

  return xmlHeader;
}

/**
 * Endpoint de Geração de Relatórios Oficiais e Exportações
 */
export async function GET(request: NextRequest) {
  const isAuth = await isAuthenticatedAdmin();
  if (!isAuth) {
    return NextResponse.json({ error: "Acesso administrativo não autorizado." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get("tipo") || "executivo_plenaria";
  const formato = searchParams.get("formato") || "html_print"; // 'html_print', 'csv', 'xlsx'
  const regiaoFiltro = searchParams.get("regiao");

  try {
    const supabaseAdmin = getAdminSupabase();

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
    const analiseIA = analiseIARows?.[0] || null;

    if (regiaoFiltro && regiaoFiltro !== "todas") {
      plenaria = plenaria.filter((r) => r.regiao === regiaoFiltro);
      publica = publica.filter((r) => r.t2_regiao === regiaoFiltro);
    }

    // EXPORTAÇÃO EXCEL NATIVO (.xlsx / SpreadsheetML XML com extensão .xlsx)
    if (formato === "xlsx") {
      if (tipo === "export_plenaria") {
        const headers = [
          "ID",
          "Data/Hora",
          "Totem",
          "Regiao Pastoral",
          "Nota Gestao Administrativa",
          "Dificuldade Principal",
          "Dificuldade Especificada (Outra)",
          "Demandas Atendidas",
          "Prestacao de Contas",
          "Amparo Ministerial",
          "Frequencia de Visitas",
          "Formacao Teologica",
          "Comentarios / Observacoes Livres",
        ];
        const rows = plenaria.map((r) => {
          const outraTexto = r.respostas_completas?.q2_dificuldade_outra_texto || "";
          return [
            r.id,
            new Date(r.created_at).toLocaleString("pt-BR"),
            r.totem_id || "totem_geral",
            r.regiao,
            r.q1_gestao_nota,
            r.q2_dificuldade_igrejas,
            outraTexto,
            r.q3_demandas_regiao,
            r.q4_prestacao_contas,
            r.q5_amparo_ministerial,
            r.q6_frequencia_visitas,
            r.q7_formacao_teologica,
            r.q8_comentario_livre || "",
          ];
        });

        const xml = generateExcelXml("Plenária AGO 2026", headers, rows);
        return new NextResponse(xml, {
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": `attachment; filename="COMIEADEPA_Plenaria_${new Date().toISOString().slice(0, 10)}.xlsx"`,
          },
        });
      }

      if (tipo === "export_publica") {
        const headers = [
          "ID",
          "Data/Hora",
          "Pastor Filiado (T1)",
          "Regiao (T2)",
          "Q1 Momento Convencao",
          "Q2 Falta na Regiao",
          "Q3 Preparo ou Proximidade",
          "Q4 Parentes em Funcoes",
          "Q5 Igreja e Politica",
          "Q6 Cobranca Candidato",
          "Q7 Imagem Eclesial/Votos",
          "Q8 Espaco Chapa 2",
          "Q9 Chapa 2 Uniao ou Desconforto",
          "Q10 Liberdade para Discordar",
          "Q11 Limite de Mandatos",
          "Q12 Apoia Continuidade",
          "Q13 Recado ao Presidente",
        ];
        const rows = publica.map((p) => [
          p.id,
          new Date(p.created_at).toLocaleString("pt-BR"),
          p.t1_pastor_filiado,
          p.t2_regiao,
          p.q1_momento_convencao || "",
          p.q2_falta_regiao || "",
          p.q3_espaco_ou_proximidade || "",
          p.q4_parentes_funcoes || "",
          p.q5_igreja_politica || "",
          p.q6_cobranca_candidato || "",
          p.q7_candidato_enfraquece_imagem || "",
          p.q8_chapa2_espaco || "",
          p.q9_chapa2_uniao_desconforto || "",
          p.q10_liberdade_discordar || "",
          p.q11_limite_mandatos || "",
          p.q12_apoia_continuidade || "",
          p.q13_recado_presidente || "",
        ]);

        const xml = generateExcelXml("Pesquisa Pública AGO 2026", headers, rows);
        return new NextResponse(xml, {
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": `attachment; filename="COMIEADEPA_Pesquisa_Publica_${new Date().toISOString().slice(0, 10)}.xlsx"`,
          },
        });
      }
    }

    // EXPORTAÇÃO CSV COMPATÍVEL COM EXCEL (COM PROTEÇÃO CONTRA FORMULAS)
    if (formato === "csv") {
      let csvContent = "\uFEFF"; // BOM para compatibilidade com acentuação no Excel Windows

      if (tipo === "export_plenaria") {
        const headers = [
          "ID",
          "Data/Hora",
          "Totem",
          "Regiao Pastoral",
          "Nota Gestao Administrativa (0 a 10)",
          "Dificuldade Principal",
          "Dificuldade Especificada (Outra)",
          "Demandas Atendidas",
          "Prestacao de Contas",
          "Amparo Ministerial",
          "Frequencia de Visitas",
          "Formacao Teologica",
          "Comentarios / Observacoes Livres",
        ];
        csvContent += headers.map((h) => `"${h}"`).join(";") + "\r\n";

        plenaria.forEach((r) => {
          const outraTexto = r.respostas_completas?.q2_dificuldade_outra_texto || "";
          const row = [
            r.id,
            new Date(r.created_at).toLocaleString("pt-BR"),
            sanitizeForSpreadsheet(r.totem_id || "totem_geral"),
            sanitizeForSpreadsheet(r.regiao),
            r.q1_gestao_nota,
            sanitizeForSpreadsheet(r.q2_dificuldade_igrejas),
            sanitizeForSpreadsheet(outraTexto),
            sanitizeForSpreadsheet(r.q3_demandas_regiao),
            sanitizeForSpreadsheet(r.q4_prestacao_contas),
            sanitizeForSpreadsheet(r.q5_amparo_ministerial),
            sanitizeForSpreadsheet(r.q6_frequencia_visitas),
            sanitizeForSpreadsheet(r.q7_formacao_teologica),
            sanitizeForSpreadsheet(r.q8_comentario_livre || ""),
          ];
          csvContent += row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";") + "\r\n";
        });

        return new NextResponse(csvContent, {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="COMIEADEPA_Plenaria_${new Date().toISOString().slice(0, 10)}.csv"`,
          },
        });
      }

      if (tipo === "export_publica") {
        const headers = [
          "ID",
          "Data/Hora",
          "Pastor Filiado (T1)",
          "Regiao (T2)",
          "Q1 Momento Convencao",
          "Q2 Falta na Regiao",
          "Q3 Preparo ou Proximidade",
          "Q4 Parentes em Funcoes",
          "Q5 Igreja e Politica",
          "Q6 Cobranca Candidato",
          "Q7 Imagem Eclesial/Votos",
          "Q8 Espaco Chapa 2",
          "Q9 Chapa 2 Uniao ou Desconforto",
          "Q10 Liberdade para Discordar",
          "Q11 Limite de Mandatos",
          "Q12 Apoia Continuidade",
          "Q13 Recado ao Presidente",
        ];
        csvContent += headers.map((h) => `"${h}"`).join(";") + "\r\n";

        publica.forEach((p) => {
          const row = [
            p.id,
            new Date(p.created_at).toLocaleString("pt-BR"),
            sanitizeForSpreadsheet(p.t1_pastor_filiado),
            sanitizeForSpreadsheet(p.t2_regiao),
            sanitizeForSpreadsheet(p.q1_momento_convencao || ""),
            sanitizeForSpreadsheet(p.q2_falta_regiao || ""),
            sanitizeForSpreadsheet(p.q3_espaco_ou_proximidade || ""),
            sanitizeForSpreadsheet(p.q4_parentes_funcoes || ""),
            sanitizeForSpreadsheet(p.q5_igreja_politica || ""),
            sanitizeForSpreadsheet(p.q6_cobranca_candidato || ""),
            sanitizeForSpreadsheet(p.q7_candidato_enfraquece_imagem || ""),
            sanitizeForSpreadsheet(p.q8_chapa2_espaco || ""),
            sanitizeForSpreadsheet(p.q9_chapa2_uniao_desconforto || ""),
            sanitizeForSpreadsheet(p.q10_liberdade_discordar || ""),
            sanitizeForSpreadsheet(p.q11_limite_mandatos || ""),
            sanitizeForSpreadsheet(p.q12_apoia_continuidade || ""),
            sanitizeForSpreadsheet(p.q13_recado_presidente || ""),
          ];
          csvContent += row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";") + "\r\n";
        });

        return new NextResponse(csvContent, {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="COMIEADEPA_Pesquisa_Publica_${new Date().toISOString().slice(0, 10)}.csv"`,
          },
        });
      }
    }

    // RETORNO DE METADADOS OU DOCUMENTO JSON PARA VISUALIZAÇÃO A4
    const statusPlenaria = configs.find((c) => c.id === "plenaria")?.status || "aguardando";
    const statusPublica = configs.find((c) => c.id === "publica")?.status || "aguardando";
    const isParcial = statusPlenaria === "aberta" || statusPublica === "aberta";

    const totalPlenaria = plenaria.length;
    const somaNotas = plenaria.reduce((acc, curr) => acc + (curr.q1_gestao_nota || 0), 0);
    const mediaPlenaria = totalPlenaria > 0 ? (somaNotas / totalPlenaria).toFixed(1) : "0.0";

    return NextResponse.json({
      tipo,
      is_parcial: isParcial,
      emissao_data: new Date().toLocaleString("pt-BR"),
      totais: {
        plenaria: totalPlenaria,
        publica: publica.length,
        geral: totalPlenaria + publica.length,
        media_plenaria: mediaPlenaria,
      },
      status_operacional: {
        plenaria: statusPlenaria,
        publica: statusPublica,
      },
      analise_ia: analiseIA,
      entrevistadores_produtividade: entrevistadores.map((e) => ({
        nome: e.nome_completo,
        codigo: e.codigo_visivel,
        total: e.total_entrevistas,
        ativo: e.ativo,
      })),
    });
  } catch (err: any) {
    console.error("Erro na geração do documento:", err);
    return NextResponse.json({ error: "Erro interno ao processar relatório." }, { status: 500 });
  }
}
