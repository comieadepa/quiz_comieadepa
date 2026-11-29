"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { 
  Users, 
  BarChart3, 
  FileSpreadsheet, 
  Lock, 
  TrendingUp, 
  RefreshCw, 
  Database,
  MapPin,
  MessageSquare,
  Award,
  Filter,
  CheckCircle2,
  LogOut,
  AlertCircle,
  Menu,
  X,
  LayoutDashboard,
  Vote,
  Radio,
  FileText,
  Settings,
  QrCode,
  UserCheck,
  ChevronRight,
  Play,
  Square,
  Clock,
  ShieldCheck,
  ChevronDown,
  PlusCircle,
  AlertTriangle,
  RotateCcw,
  Loader2,
  Sparkles,
  Printer,
  Download
} from "lucide-react";
import { QRCodeCard } from "@/components/QRCodeCard";

interface OfficialSurveyResponse {
  id: string;
  created_at: string;
  totem_id: string;
  regiao: string;
  q1_gestao_nota: number;
  q2_dificuldade_igrejas: string;
  q3_demandas_regiao: string;
  q4_prestacao_contas: string;
  q5_amparo_ministerial: string;
  q6_frequencia_visitas: string;
  q7_formacao_teologica: string;
  q8_comentario_livre?: string;
  respostas_completas?: any;
}

interface GestaoResumo {
  total_geral: number;
  total_plenaria: number;
  total_publica: number;
  media_plenaria: number;
}

interface PesquisaInfo {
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

type ActiveSection = 
  | "visao_geral" 
  | "plenaria_controle" 
  | "plenaria_resultados" 
  | "plenaria_qrcode"
  | "publica_entrevistas"
  | "publica_entrevistadores"
  | "publica_resultados"
  | "publica_qrcode"
  | "documentos_relatorios"
  | "documentos_exportacoes"
  | "inteligencia_ia"
  | "configuracoes";

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [accessKey, setAccessKey] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  
  // Navegação e Layout
  const [activeSection, setActiveSection] = useState<ActiveSection>("visao_geral");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [plenariaSubmenuOpen, setPlenariaSubmenuOpen] = useState(true);
  const [publicaSubmenuOpen, setPublicaSubmenuOpen] = useState(true);
  const [documentosSubmenuOpen, setDocumentosSubmenuOpen] = useState(false);

  // Dados do Dashboard e Respostas
  const [resumo, setResumo] = useState<GestaoResumo>({
    total_geral: 0,
    total_plenaria: 0,
    total_publica: 0,
    media_plenaria: 0,
  });
  const [pesquisas, setPesquisas] = useState<PesquisaInfo[]>([]);
  const [responses, setResponses] = useState<OfficialSurveyResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedRegiao, setSelectedRegiao] = useState<string>("todas");
  const [actionLoading, setActionLoading] = useState(false);

  // Parâmetros de Controle Operacional
  const [duracaoSelecionada, setDuracaoSelecionada] = useState<number>(10);
  const [duracaoCustomizada, setDuracaoCustomizada] = useState<string>("");
  const [isCustomDuracao, setIsCustomDuracao] = useState(false);
  const [minutosProrrogar, setMinutosProrrogar] = useState<number>(5);
  const [showEncerrarModal, setShowEncerrarModal] = useState(false);

  // Cronômetro Regressivo em Tempo Real
  const [segundosRestantes, setSegundosRestantes] = useState<number>(0);

  // Gestão de Entrevistadores (Lote 04)
  const [entrevistadoresList, setEntrevistadoresList] = useState<any[]>([]);
  const [loadingEntrevistadores, setLoadingEntrevistadores] = useState(false);
  const [showNovoEntrevistadorModal, setShowNovoEntrevistadorModal] = useState(false);
  const [novoEntrevistadorNome, setNovoEntrevistadorNome] = useState("");
  const [novoEntrevistadorTelefone, setNovoEntrevistadorTelefone] = useState("");
  const [novoEntrevistadorCodigo, setNovoEntrevistadorCodigo] = useState("");
  const [salvandoEntrevistador, setSalvandoEntrevistador] = useState(false);
  const [entrevistadorErro, setEntrevistadorErro] = useState<string | null>(null);

  // Dashboards Consolidados (Lote 05)
  const [dashboardsData, setDashboardsData] = useState<any>(null);
  const [loadingDashboards, setLoadingDashboards] = useState(false);
  const [filtroRegiaoPublica, setFiltroRegiaoPublica] = useState<string>("todas");

  // Módulo Inteligência Institucional por IA (Lote 07)
  const [analiseIA, setAnaliseIA] = useState<any>(null);
  const [loadingIA, setLoadingIA] = useState(false);
  const [downloadingPdfTipo, setDownloadingPdfTipo] = useState<string | null>(null);
  const [filtroModuloIA, setFiltroModuloIA] = useState<"geral" | "plenaria" | "publica">("geral");
  const [filtroRegiaoIA, setFiltroRegiaoIA] = useState<string>("todas");
  const [iaErro, setIaErro] = useState<string | null>(null);

  // 1. Verifica sessão ativa segura via cookie HttpOnly
  const checkSession = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/auth");
      if (res.ok) {
        setIsAuthenticated(true);
      } else {
        setIsAuthenticated(false);
      }
    } catch {
      setIsAuthenticated(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  // 2. Busca dados de Gestão das Pesquisas e Respostas da Plenária
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const resGestao = await fetch("/api/admin/gestao-pesquisas");
      if (resGestao.ok) {
        const dataGestao = await resGestao.json();
        setResumo(dataGestao.resumo);
        setPesquisas(dataGestao.pesquisas);

        if (typeof dataGestao.plenaria_tempo_restante_segundos === "number") {
          setSegundosRestantes(dataGestao.plenaria_tempo_restante_segundos);
        }
      }

      const resStats = await fetch("/api/admin/stats");
      if (resStats.ok) {
        const dataStats = await resStats.json();
        setResponses(dataStats.responses || []);
      } else if (resStats.status === 401) {
        setIsAuthenticated(false);
      }

      // Busca dados analíticos dos Dashboards
      const resDash = await fetch("/api/admin/dashboards");
      if (resDash.ok) {
        const dData = await resDash.json();
        setDashboardsData(dData);
      }
    } catch (err) {
      console.error("Erro ao carregar dados administrativos:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
      // Polling de 5 segundos para sincronização operacional em tempo real
      const interval = setInterval(() => {
        fetchData();
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [isAuthenticated, fetchData]);

  // 3. Atualização local do cronômetro a cada 1 segundo
  useEffect(() => {
    if (segundosRestantes <= 0) return;
    const timer = setInterval(() => {
      setSegundosRestantes((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [segundosRestantes]);

  // Formatação MM:SS
  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  // 4. Login seguro no servidor
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: accessKey }),
      });

      if (res.ok) {
        setIsAuthenticated(true);
        setAccessKey("");
      } else {
        const errData = await res.json().catch(() => ({}));
        setAuthError(errData.error || "Chave administrativa incorreta.");
      }
    } catch {
      setAuthError("Erro na comunicação com o servidor.");
    } finally {
      setAuthLoading(false);
    }
  };

  // 5. Logout seguro
  const handleLogout = async () => {
    try {
      await fetch("/api/admin/auth", { method: "DELETE" });
    } finally {
      setIsAuthenticated(false);
      setResponses([]);
    }
  };

  // 6. Ações Operacionais da Pesquisa de Plenária
  const handleExecutarAcao = async (acao: "abrir" | "prorrogar" | "encerrar" | "resetar_aguardando") => {
    setActionLoading(true);
    try {
      let duracaoFinal = duracaoSelecionada;
      if (isCustomDuracao) {
        const parsed = parseInt(duracaoCustomizada, 10);
        duracaoFinal = !isNaN(parsed) && parsed > 0 ? parsed : 10;
      }

      const res = await fetch("/api/admin/gestao-pesquisas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao,
          pesquisaId: "plenaria",
          duracaoMinutos: duracaoFinal,
          minutosProrrogacao: minutosProrrogar,
          toleranciaMinutos: 2,
        }),
      });

      if (res.ok) {
        setShowEncerrarModal(false);
        await fetchData();
      }
    } catch (err) {
      console.error("Erro ao executar ação operacional:", err);
    } finally {
      setActionLoading(false);
    }
  };

  // 7. Funções de Gestão de Entrevistadores (Lote 04)
  const fetchEntrevistadores = useCallback(async () => {
    setLoadingEntrevistadores(true);
    try {
      const res = await fetch("/api/admin/entrevistadores");
      if (res.ok) {
        const data = await res.json();
        setEntrevistadoresList(data.entrevistadores || []);
      }
    } catch (err) {
      console.error("Erro ao buscar entrevistadores:", err);
    } finally {
      setLoadingEntrevistadores(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && activeSection === "publica_entrevistadores") {
      fetchEntrevistadores();
    }
  }, [isAuthenticated, activeSection, fetchEntrevistadores]);

  const handleSalvarEntrevistador = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoEntrevistadorNome.trim()) return;

    setSalvandoEntrevistador(true);
    setEntrevistadorErro(null);

    try {
      const res = await fetch("/api/admin/entrevistadores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome_completo: novoEntrevistadorNome.trim(),
          telefone: novoEntrevistadorTelefone.trim() || undefined,
          codigo: novoEntrevistadorCodigo.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setNovoEntrevistadorNome("");
        setNovoEntrevistadorTelefone("");
        setNovoEntrevistadorCodigo("");
        setShowNovoEntrevistadorModal(false);
        fetchEntrevistadores();
      } else {
        setEntrevistadorErro(data.error || "Erro ao cadastrar entrevistador.");
      }
    } catch {
      setEntrevistadorErro("Erro na comunicação com o servidor.");
    } finally {
      setSalvandoEntrevistador(false);
    }
  };

  const handleToggleAtivoEntrevistador = async (id: string, ativoAtual: boolean) => {
    try {
      const res = await fetch("/api/admin/entrevistadores", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ativo: !ativoAtual }),
      });
      if (res.ok) {
        fetchEntrevistadores();
      }
    } catch (err) {
      console.error("Erro ao alternar status do entrevistador:", err);
    }
  };

  // 8. Funções de Inteligência Institucional por IA (Lote 07)
  const fetchUltimaAnaliseIA = useCallback(async () => {
    try {
      const regParam = filtroRegiaoIA !== "todas" ? `&regiao=${filtroRegiaoIA}` : "";
      const res = await fetch(`/api/admin/ia?modulo=${filtroModuloIA}${regParam}`);
      if (res.ok) {
        const data = await res.json();
        setAnaliseIA(data.analise);
      }
    } catch (err) {
      console.error("Erro ao carregar análise de IA:", err);
    }
  }, [filtroModuloIA, filtroRegiaoIA]);

  useEffect(() => {
    if (isAuthenticated && activeSection === "inteligencia_ia") {
      fetchUltimaAnaliseIA();
    }
  }, [isAuthenticated, activeSection, fetchUltimaAnaliseIA]);

  const handleGerarOuAtualizarIA = async () => {
    setLoadingIA(true);
    setIaErro(null);
    try {
      const res = await fetch("/api/admin/ia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modulo: filtroModuloIA,
          regiao: filtroRegiaoIA !== "todas" ? filtroRegiaoIA : undefined,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setAnaliseIA(data.analise);
      } else {
        setIaErro(data.error || "Não foi possível gerar a análise por IA.");
      }
    } catch {
      setIaErro("Erro de comunicação com o servidor de IA.");
    } finally {
      setLoadingIA(false);
    }
  };

  const handleDownloadRealPdf = async (tipo: string, moduloParam?: string) => {
    setDownloadingPdfTipo(tipo);
    try {
      const mod = moduloParam || filtroModuloIA;
      const url = `/api/admin/relatorios/pdf?tipo=${tipo}&modulo=${mod}`;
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
      setDownloadingPdfTipo(null);
    }
  };

  // Exportação CSV segura
  const exportToCSV = () => {
    if (responses.length === 0) return;
    const headers = [
      "ID",
      "Data/Hora",
      "Totem",
      "Regiao Pastoral",
      "Q1 Nota Gestao",
      "Q2 Dificuldade",
      "Q3 Demandas Atendidas",
      "Q4 Prestacao Contas",
      "Q5 Amparo Ministerial",
      "Q6 Frequencia Visitas",
      "Q7 Formacao Teologica",
      "Q8 Comentarios",
    ];

    const rows = responses.map((r) => [
      r.id,
      new Date(r.created_at).toLocaleString("pt-BR"),
      r.totem_id || "totem_geral",
      `"${r.regiao}"`,
      r.q1_gestao_nota,
      `"${r.q2_dificuldade_igrejas}"`,
      `"${r.q3_demandas_regiao}"`,
      `"${r.q4_prestacao_contas}"`,
      `"${r.q5_amparo_ministerial}"`,
      `"${r.q6_frequencia_visitas}"`,
      `"${r.q7_formacao_teologica}"`,
      `"${(r.q8_comentario_livre || "").replace(/"/g, '""')}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [headers.join(";"), ...rows.map((e) => e.join(";"))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `comieadepa_pesquisa_plenaria_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtros de Região
  const regioesUnicas = Array.from(new Set(responses.map((r) => r.regiao))).filter(Boolean);
  const filteredResponses = selectedRegiao === "todas" ? responses : responses.filter((r) => r.regiao === selectedRegiao);

  const pPlenaria = pesquisas.find(p => p.id === "plenaria");
  const pPublica = pesquisas.find(p => p.id === "publica");

  // TELA DE LOGIN
  if (isAuthenticated === false) {
    return (
      <main className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white border border-slate-200/80 rounded-2xl shadow-xl p-6 sm:p-7">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="relative w-16 h-20 mb-3 drop-shadow-sm">
              <Image
                src="/img/brasao_oficial_comieadepa.png"
                alt="Brasão COMIEADEPA"
                fill
                className="object-contain"
              />
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              Central de Gestão
            </h1>
            <p className="text-xs text-amber-800 font-medium mt-0.5">
              Pesquisas Institucionais COMIEADEPA
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Chave de Acesso Administrativa
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={accessKey}
                  onChange={(e) => setAccessKey(e.target.value)}
                  placeholder="Informe a chave de acesso..."
                  className="w-full bg-slate-50 border border-slate-300 focus:border-[#800020] focus:bg-white rounded-xl px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 font-mono shadow-2xs"
                  required
                />
                <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>
            </div>

            {authError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#800020] hover:bg-[#6A001A] text-white font-medium text-sm shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {authLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />
                  <span>Validando Chave...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-amber-300" />
                  <span>Acessar Painel</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-5 pt-3.5 border-t border-slate-100 text-center">
            <Link
              href="/"
              className="text-xs text-slate-500 hover:text-slate-800 font-medium transition-colors"
            >
              ← Voltar para a Página Inicial
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // TELA DE CARREGAMENTO
  if (isAuthenticated === null) {
    return (
      <main className="min-h-screen bg-[#591013] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-white">
          <RefreshCw className="w-8 h-8 animate-spin text-[#E5B533]" />
          <span className="text-sm font-semibold tracking-wider">Verificando sessão segura...</span>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/80 flex flex-col antialiased text-slate-800">
      
      {/* BARRA SUPERIOR (HEADER) */}
      <header className="sticky top-0 z-40 bg-[#591013] border-b border-amber-500/20 text-white shadow-xs">
        <div className="flex items-center justify-between px-3.5 py-2 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="hidden lg:flex p-1.5 rounded-lg hover:bg-white/10 text-amber-300 transition-colors cursor-pointer"
              title="Recolher / Expandir menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="flex lg:hidden p-1.5 rounded-lg hover:bg-white/10 text-amber-300 transition-colors cursor-pointer"
              aria-label="Abrir menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <div className="flex items-center gap-2.5">
              <div className="relative w-7 h-9 shrink-0">
                <Image
                  src="/img/brasao_oficial_comieadepa.png"
                  alt="Brasão"
                  fill
                  className="object-contain"
                />
              </div>
              <div>
                <h1 className="text-sm font-bold tracking-tight text-white leading-tight">
                  COMIEADEPA
                </h1>
                <p className="text-[10px] text-amber-200/80 font-medium tracking-wide hidden sm:block">
                  Central de Gestão e Controle Operacional
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Banner de status rápido da plenária */}
            <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-1 rounded-full bg-black/25 border border-white/10 text-[11px] sm:text-xs">
              <span className="text-slate-300 font-medium hidden xs:inline">Plenária:</span>
              <span className={`font-semibold ${
                pPlenaria?.status === "aberta" ? "text-emerald-400" :
                pPlenaria?.status === "encerrada" ? "text-rose-400" : "text-amber-400"
              }`}>
                {pPlenaria?.status === "aberta" ? "Aberta" : pPlenaria?.status === "encerrada" ? "Encerrada" : "Aguardando"}
              </span>
              {pPlenaria?.status === "aberta" && segundosRestantes > 0 && (
                <span className="font-mono text-emerald-300 font-bold ml-0.5">
                  ({formatTimer(segundosRestantes)})
                </span>
              )}
            </div>

            <button
              onClick={fetchData}
              disabled={loading}
              className="p-1.5 sm:p-2 rounded-lg bg-white/10 hover:bg-white/20 text-amber-300 transition-colors cursor-pointer"
              title="Atualizar Dados"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-white text-xs font-medium transition-all border border-rose-500/30 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      {/* OVERLAY ESCURO PARA MOBILE DRAWER */}
      {mobileMenuOpen && (
        <div 
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-30 lg:hidden transition-opacity"
        />
      )}

      {/* CORPO PRINCIPAL */}
      <div className="flex flex-1 relative overflow-hidden">
        
        {/* SIDEBAR */}
        <aside
          className={`
            fixed lg:static inset-y-0 left-0 z-40 bg-[#420B0F] border-r border-[#D8BC86]/25 text-slate-100 transition-all duration-200 ease-in-out flex flex-col justify-between shadow-2xl lg:shadow-none font-sans
            ${mobileMenuOpen ? "translate-x-0 w-[240px] max-w-[85vw]" : "-translate-x-full lg:translate-x-0"}
            ${sidebarCollapsed ? "lg:w-[68px]" : "lg:w-[240px]"}
          `}
          style={{ top: "53px" }}
        >
          <nav className="p-2 space-y-0.5 overflow-y-auto">
            {/* 1. Visão Geral */}
            <button
              onClick={() => { setActiveSection("visao_geral"); setMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 min-h-[44px] lg:min-h-[36px] rounded-md text-[13px] font-medium transition-colors cursor-pointer text-left whitespace-nowrap overflow-hidden ${
                activeSection === "visao_geral"
                  ? "bg-[#6A0E17] text-amber-300 border-l-2 border-amber-400 font-medium"
                  : "text-rose-100/85 hover:bg-white/10 hover:text-white"
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0 text-amber-300" />
              {!sidebarCollapsed && <span className="truncate">Visão Geral</span>}
            </button>

            {/* 2. Plenária */}
            <div className="pt-1">
              <button
                onClick={() => setPlenariaSubmenuOpen(!plenariaSubmenuOpen)}
                className="w-full flex items-center justify-between px-3 min-h-[44px] lg:min-h-[36px] text-[13px] font-medium text-amber-200/90 hover:text-white transition-colors cursor-pointer text-left whitespace-nowrap overflow-hidden"
              >
                <div className="flex items-center gap-2.5">
                  <Vote className="w-4 h-4 text-amber-300 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Plenária</span>}
                </div>
                {!sidebarCollapsed && <ChevronDown className={`w-3.5 h-3.5 text-amber-200/70 transition-transform duration-200 ${plenariaSubmenuOpen ? "rotate-180" : ""}`} />}
              </button>

              {(plenariaSubmenuOpen || sidebarCollapsed) && (
                <div className={`space-y-0.5 ${!sidebarCollapsed ? "pl-4 mt-0.5 border-l border-white/10 ml-3.5" : ""}`}>
                  <button
                    onClick={() => { setActiveSection("plenaria_controle"); setMobileMenuOpen(false); }}
                    className={`w-full text-left px-2.5 min-h-[44px] lg:min-h-[34px] rounded-md text-[12px] font-normal transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap overflow-hidden ${
                      activeSection === "plenaria_controle" ? "bg-[#6A0E17] text-amber-300 font-medium" : "text-rose-100/75 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <Radio className="w-4 h-4 text-amber-300/80 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">Controle Operacional</span>}
                  </button>
                  <button
                    onClick={() => { setActiveSection("plenaria_resultados"); setMobileMenuOpen(false); }}
                    className={`w-full text-left px-2.5 min-h-[44px] lg:min-h-[34px] rounded-md text-[12px] font-normal transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap overflow-hidden ${
                      activeSection === "plenaria_resultados" ? "bg-[#6A0E17] text-amber-300 font-medium" : "text-rose-100/75 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <BarChart3 className="w-4 h-4 text-amber-300/80 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">Resultados</span>}
                  </button>
                  <button
                    onClick={() => { setActiveSection("plenaria_qrcode"); setMobileMenuOpen(false); }}
                    className={`w-full text-left px-2.5 min-h-[44px] lg:min-h-[34px] rounded-md text-[12px] font-normal transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap overflow-hidden ${
                      activeSection === "plenaria_qrcode" ? "bg-[#6A0E17] text-amber-300 font-medium" : "text-rose-100/75 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <QrCode className="w-4 h-4 text-amber-300/80 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">QR Code</span>}
                  </button>
                </div>
              )}
            </div>

            {/* 3. Pesquisa Pública */}
            <div className="pt-1">
              <button
                onClick={() => setPublicaSubmenuOpen(!publicaSubmenuOpen)}
                className="w-full flex items-center justify-between px-3 min-h-[44px] lg:min-h-[36px] text-[13px] font-medium text-amber-200/90 hover:text-white transition-colors cursor-pointer text-left whitespace-nowrap overflow-hidden"
              >
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-amber-300 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Pesquisa Pública</span>}
                </div>
                {!sidebarCollapsed && <ChevronDown className={`w-3.5 h-3.5 text-amber-200/70 transition-transform duration-200 ${publicaSubmenuOpen ? "rotate-180" : ""}`} />}
              </button>

              {(publicaSubmenuOpen || sidebarCollapsed) && (
                <div className={`space-y-0.5 ${!sidebarCollapsed ? "pl-4 mt-0.5 border-l border-white/10 ml-3.5" : ""}`}>
                  <button
                    onClick={() => { setActiveSection("publica_entrevistas"); setMobileMenuOpen(false); }}
                    className={`w-full text-left px-2.5 min-h-[44px] lg:min-h-[34px] rounded-md text-[12px] font-normal transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap overflow-hidden ${
                      activeSection === "publica_entrevistas" ? "bg-[#6A0E17] text-amber-300 font-medium" : "text-rose-100/75 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <FileText className="w-4 h-4 text-amber-300/80 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">Entrevistas</span>}
                  </button>
                  <button
                    onClick={() => { setActiveSection("publica_entrevistadores"); setMobileMenuOpen(false); }}
                    className={`w-full text-left px-2.5 min-h-[44px] lg:min-h-[34px] rounded-md text-[12px] font-normal transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap overflow-hidden ${
                      activeSection === "publica_entrevistadores" ? "bg-[#6A0E17] text-amber-300 font-medium" : "text-rose-100/75 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <UserCheck className="w-4 h-4 text-amber-300/80 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">Entrevistadores</span>}
                  </button>
                  <button
                    onClick={() => { setActiveSection("publica_resultados"); setMobileMenuOpen(false); }}
                    className={`w-full text-left px-2.5 min-h-[44px] lg:min-h-[34px] rounded-md text-[12px] font-normal transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap overflow-hidden ${
                      activeSection === "publica_resultados" ? "bg-[#6A0E17] text-amber-300 font-medium" : "text-rose-100/75 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <BarChart3 className="w-4 h-4 text-amber-300/80 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">Resultados</span>}
                  </button>
                  <button
                    onClick={() => { setActiveSection("publica_qrcode"); setMobileMenuOpen(false); }}
                    className={`w-full text-left px-2.5 min-h-[44px] lg:min-h-[34px] rounded-md text-[12px] font-normal transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap overflow-hidden ${
                      activeSection === "publica_qrcode" ? "bg-[#6A0E17] text-amber-300 font-medium" : "text-rose-100/75 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <QrCode className="w-4 h-4 text-amber-300/80 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">QR Code</span>}
                  </button>
                </div>
              )}
            </div>

            {/* 4. Documentos */}
            <div className="pt-1">
              <button
                onClick={() => setDocumentosSubmenuOpen(!documentosSubmenuOpen)}
                className="w-full flex items-center justify-between px-3 min-h-[44px] lg:min-h-[36px] text-[13px] font-medium text-amber-200/90 hover:text-white transition-colors cursor-pointer text-left whitespace-nowrap overflow-hidden"
              >
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="w-4 h-4 text-amber-300 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Documentos</span>}
                </div>
                {!sidebarCollapsed && <ChevronDown className={`w-3.5 h-3.5 text-amber-200/70 transition-transform duration-200 ${documentosSubmenuOpen ? "rotate-180" : ""}`} />}
              </button>

              {(documentosSubmenuOpen || sidebarCollapsed) && (
                <div className={`space-y-0.5 ${!sidebarCollapsed ? "pl-4 mt-0.5 border-l border-white/10 ml-3.5" : ""}`}>
                  <button
                    onClick={() => { setActiveSection("documentos_relatorios"); setMobileMenuOpen(false); }}
                    className={`w-full text-left px-2.5 min-h-[44px] lg:min-h-[34px] rounded-md text-[12px] font-normal transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap overflow-hidden ${
                      activeSection === "documentos_relatorios" ? "bg-[#6A0E17] text-amber-300 font-medium" : "text-rose-100/75 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <FileText className="w-4 h-4 text-amber-300/80 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">Relatórios PDF</span>}
                  </button>
                  <button
                    onClick={() => { setActiveSection("documentos_exportacoes"); setMobileMenuOpen(false); }}
                    className={`w-full text-left px-2.5 min-h-[44px] lg:min-h-[34px] rounded-md text-[12px] font-normal transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap overflow-hidden ${
                      activeSection === "documentos_exportacoes" ? "bg-[#6A0E17] text-amber-300 font-medium" : "text-rose-100/75 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <FileSpreadsheet className="w-4 h-4 text-amber-300/80 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">Exportações</span>}
                  </button>
                </div>
              )}
            </div>

            {/* 5. Inteligência por IA */}
            <div className="pt-1">
              <button
                onClick={() => { setActiveSection("inteligencia_ia"); setMobileMenuOpen(false); }}
                className={`w-full flex items-center gap-2.5 px-3 min-h-[44px] lg:min-h-[36px] rounded-md text-[13px] font-medium transition-colors cursor-pointer text-left whitespace-nowrap overflow-hidden ${
                  activeSection === "inteligencia_ia"
                    ? "bg-[#6A0E17] text-amber-300 border-l-2 border-amber-400 font-medium"
                    : "text-rose-100/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0 text-amber-300" />
                {!sidebarCollapsed && <span className="truncate">Inteligência por IA</span>}
              </button>
            </div>

            {/* 6. Configurações */}
            <div className="pt-1">
              <button
                onClick={() => { setActiveSection("configuracoes"); setMobileMenuOpen(false); }}
                className={`w-full flex items-center gap-2.5 px-3 min-h-[44px] lg:min-h-[36px] rounded-md text-[13px] font-medium transition-colors cursor-pointer text-left whitespace-nowrap overflow-hidden ${
                  activeSection === "configuracoes"
                    ? "bg-[#6A0E17] text-amber-300 border-l-2 border-amber-400 font-medium"
                    : "text-rose-100/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Settings className="w-4 h-4 shrink-0 text-amber-300" />
                {!sidebarCollapsed && <span className="truncate">Configurações</span>}
              </button>
            </div>
          </nav>

          {!sidebarCollapsed && (
            <div className="px-3 py-2 border-t border-white/10 text-[11px] text-amber-200/60 text-center select-none">
              <span>COMIEADEPA • AGO 2026</span>
            </div>
          )}
        </aside>

        {/* CONTEÚDO PRINCIPAL */}
        <main className="flex-1 overflow-y-auto p-3.5 sm:p-5 lg:p-6 space-y-5">
          
          {/* SEÇÃO 1: VISÃO GERAL */}
          {activeSection === "visao_geral" && (
            <div className="space-y-6 max-w-7xl mx-auto">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  Visão Geral das Pesquisas
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  Acompanhamento consolidado e controle da AGO 2026
                </p>
              </div>

              {/* CARDS COM DADOS REAIS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-xl p-4 sm:p-5 bg-white border border-slate-200/70 shadow-2xs flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total de Participações</span>
                    <h3 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">{resumo.total_geral}</h3>
                    <p className="text-[11px] text-emerald-600 font-semibold mt-1">Plenária + Pesquisa Pública</p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50 text-amber-700">
                    <Database className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-white rounded-xl p-4 sm:p-5 bg-white border border-slate-200/70 shadow-2xs flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Pesquisa de Plenária</span>
                    <h3 className="text-2xl sm:text-3xl font-black text-[#800020] mt-1">{resumo.total_plenaria}</h3>
                    <p className="text-[11px] text-slate-500 font-medium mt-1">Ministros participantes</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#800020]/10 text-[#800020]">
                    <Vote className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-white rounded-xl p-4 sm:p-5 bg-white border border-slate-200/70 shadow-2xs flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Entrevistas Públicas</span>
                    <h3 className="text-2xl sm:text-3xl font-black text-slate-700 mt-1">{resumo.total_publica}</h3>
                    <p className="text-[11px] text-slate-400 font-medium mt-1">Coletas de campo</p>
                  </div>
                  <div className="p-3 rounded-xl bg-blue-50 text-blue-700">
                    <Users className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-white rounded-xl p-4 sm:p-5 bg-white border border-slate-200/70 shadow-2xs flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Média Gestão (Plenária)</span>
                    <h3 className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1">
                      {resumo.media_plenaria > 0 ? resumo.media_plenaria : "—"}{" "}
                      <span className="text-sm font-semibold text-slate-400">/ 10</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium mt-1">Escala de 0 a 10</p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700">
                    <Award className="w-6 h-6" />
                  </div>
                </div>
              </div>

              {/* CARD DE CONTROLE RÁPIDO DA PLENÁRIA */}
              <div className="bg-gradient-to-r from-[#FFFDF9] via-[#FAF0E1] to-[#FFFDF9] rounded-2xl p-6 border-2 border-[#D8BC86] shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="space-y-2 text-center md:text-left">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#800020]/10 border border-[#800020]/20 text-[#800020] text-xs font-bold uppercase tracking-wider">
                    <Radio className="w-3.5 h-3.5 animate-pulse text-[#800020]" />
                    <span>Controle Operacional da Plenária</span>
                  </div>
                  <h3 className="text-xl font-black text-[#800020]">
                    Status: <span className="uppercase">{pPlenaria?.status || "aguardando"}</span>
                  </h3>
                  <p className="text-xs text-[#8C6D47]">
                    {pPlenaria?.status === "aberta" && segundosRestantes > 0
                      ? `Coleta autorizada. Encerramento automático em ${formatTimer(segundosRestantes)}.`
                      : pPlenaria?.status === "aberta"
                      ? "Coleta autorizada por tempo indeterminado (encerramento manual)."
                      : pPlenaria?.status === "encerrada"
                      ? "Votação encerrada pela mesa diretora."
                      : "Aguardando liberação oficial da Presidência."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={() => setActiveSection("plenaria_controle")}
                    className="px-5 py-2.5 rounded-xl bg-[#800020] hover:bg-[#6b0814] text-white text-xs font-bold uppercase tracking-wider shadow-md transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <Radio className="w-4 h-4 text-[#E5B533]" />
                    <span>Abrir Mesa de Controle</span>
                  </button>
                </div>
              </div>

              {/* INDICADORES EM TEMPO REAL: PARTICIPAÇÕES POR HORA & REGIÕES */}
              {dashboardsData?.resumo_geral && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Participações por Hora */}
                  <div className="bg-white rounded-xl p-4 sm:p-6 bg-white border border-slate-200/70 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-black text-slate-800 uppercase tracking-wider">
                        Participações por Horário
                      </h4>
                      <span className="text-[11px] font-semibold text-slate-400">Tempo Real</span>
                    </div>

                    {dashboardsData.resumo_geral.participacoes_por_hora.length === 0 ? (
                      <p className="text-xs text-slate-400 py-6 text-center">Nenhuma participação registrada nas últimas horas.</p>
                    ) : (
                      <div className="space-y-2">
                        {dashboardsData.resumo_geral.participacoes_por_hora.map((h: any) => (
                          <div key={h.hora} className="flex items-center gap-3 text-xs">
                            <span className="w-12 font-mono font-bold text-slate-600">{h.hora}</span>
                            <div className="flex-1 h-3 bg-slate-100 rounded-full overflow-hidden flex">
                              <div
                                style={{ width: `${Math.min(100, (h.plenaria / Math.max(1, h.total)) * 100)}%` }}
                                className="bg-[#800020]"
                                title={`Plenária: ${h.plenaria}`}
                              />
                              <div
                                style={{ width: `${Math.min(100, (h.publica / Math.max(1, h.total)) * 100)}%` }}
                                className="bg-blue-600"
                                title={`Pública: ${h.publica}`}
                              />
                            </div>
                            <span className="w-8 text-right font-black text-slate-800">{h.total}</span>
                          </div>
                        ))}
                        <div className="flex items-center justify-end gap-4 text-[10px] text-slate-500 pt-2">
                          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#800020]" /> Plenária</span>
                          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-blue-600" /> Pública</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Regiões Alcançadas */}
                  <div className="bg-white rounded-xl p-4 sm:p-6 bg-white border border-slate-200/70 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-black text-slate-800 uppercase tracking-wider">
                        Alcance por Região
                      </h4>
                      <span className="text-[11px] font-semibold text-slate-400">Total Consolidado</span>
                    </div>

                    {dashboardsData.resumo_geral.regioes_alcancadas.length === 0 ? (
                      <p className="text-xs text-slate-400 py-6 text-center">Nenhuma região computada ainda.</p>
                    ) : (
                      <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                        {dashboardsData.resumo_geral.regioes_alcancadas.slice(0, 8).map((r: any) => (
                          <div key={r.regiao} className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 border border-slate-100">
                            <span className="font-bold text-slate-800 truncate max-w-[200px]">{r.regiao}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-slate-500">Plenária: {r.plenaria} | Pública: {r.publica}</span>
                              <span className="px-2 py-0.5 rounded-md bg-[#800020]/10 text-[#800020] font-black">{r.total}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SEÇÃO 2: CONTROLE OPERACIONAL DA PLENÁRIA (LOTE 02) */}
          {activeSection === "plenaria_controle" && (
            <div className="space-y-6 max-w-4xl mx-auto">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  Mesa de Controle da Plenária
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  Controle de liberação, duração, prorrogação e encerramento da pesquisa oficial
                </p>
              </div>

              {/* CARD PRINCIPAL DO CRONÔMETRO E STATUS */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-[#D8BC86] shadow-md space-y-6">
                
                {/* Header de Status */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-6 border-b border-slate-100">
                  <div className="text-center sm:text-left">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Situação Operacional</span>
                    <div className="flex items-center gap-3 mt-1">
                      <span className={`px-4 py-1 rounded-full text-sm font-black uppercase tracking-wider ${
                        pPlenaria?.status === "aberta" ? "bg-emerald-100 text-emerald-800 border border-emerald-300" :
                        pPlenaria?.status === "encerrada" ? "bg-rose-100 text-rose-800 border border-rose-300" : "bg-amber-100 text-amber-800 border border-amber-300"
                      }`}>
                        {pPlenaria?.status === "aberta" ? "● Aberta para Votação" :
                         pPlenaria?.status === "encerrada" ? "■ Encerrada" : "⏳ Aguardando Liberação"}
                      </span>
                    </div>
                  </div>

                  {/* Contador de Respostas Recebidas */}
                  <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-[#FAF0E1] border border-[#DFC392]">
                    <Vote className="w-5 h-5 text-[#800020]" />
                    <div>
                      <span className="text-[10px] text-[#8C6D47] font-bold uppercase block">Respostas Recebidas</span>
                      <span className="text-lg font-black text-[#800020]">{resumo.total_plenaria}</span>
                    </div>
                  </div>
                </div>

                {/* VISOR DO CRONÔMETRO REGRESSIVO */}
                <div className="flex flex-col items-center justify-center p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#FFFDF9] to-[#F5EAD7] border border-[#DFC392] text-center">
                  <span className="text-xs font-black text-[#8C6D47] uppercase tracking-wider mb-1">
                    {pPlenaria?.status === "aberta" ? "Tempo Restante Oficial" : "Cronômetro de Votação"}
                  </span>

                  <div className="text-5xl sm:text-7xl font-mono font-black text-[#800020] tracking-tight drop-shadow-sm my-2">
                    {pPlenaria?.status === "aberta" && pPlenaria?.expira_em ? (
                      formatTimer(segundosRestantes)
                    ) : pPlenaria?.status === "aberta" && !pPlenaria?.expira_em ? (
                      "MANUAL"
                    ) : (
                      "00:00"
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold mt-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {pPlenaria?.status === "aberta" && pPlenaria?.expira_em
                        ? `Tolerância de ${pPlenaria.tolerancia_minutos || 2} min para submissões em andamento`
                        : "Referência: Horário Oficial do Servidor"}
                    </span>
                  </div>
                </div>

                {/* BLOCO DE AÇÕES: QUANDO STATUS FOR 'AGUARDANDO' */}
                {pPlenaria?.status === "aguardando" && (
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="block text-xs font-black text-[#800020] uppercase tracking-wider mb-2">
                        Selecione a Duração da Pesquisa:
                      </label>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {[5, 10, 15, 20].map((mins) => (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => { setDuracaoSelecionada(mins); setIsCustomDuracao(false); }}
                            className={`py-2.5 px-3 rounded-xl border-2 font-bold text-xs transition-all cursor-pointer ${
                              duracaoSelecionada === mins && !isCustomDuracao
                                ? "border-[#800020] bg-[#800020] text-white shadow-sm"
                                : "border-slate-200 bg-white hover:border-slate-300 text-slate-700"
                            }`}
                          >
                            {mins} Minutos
                          </button>
                        ))}

                        <button
                          type="button"
                          onClick={() => { setDuracaoSelecionada(0); setIsCustomDuracao(false); }}
                          className={`py-2.5 px-3 rounded-xl border-2 font-bold text-xs transition-all cursor-pointer ${
                            duracaoSelecionada === 0 && !isCustomDuracao
                              ? "border-[#800020] bg-[#800020] text-white shadow-sm"
                              : "border-slate-200 bg-white hover:border-slate-300 text-slate-700"
                          }`}
                        >
                          Manual (Sem tempo)
                        </button>
                      </div>

                      {/* Opção Personalizada */}
                      <div className="mt-3 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setIsCustomDuracao(true)}
                          className={`text-xs font-bold transition-colors ${
                            isCustomDuracao ? "text-[#800020] underline" : "text-slate-500 hover:text-slate-700"
                          }`}
                        >
                          Definir duração personalizada:
                        </button>
                        {isCustomDuracao && (
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="1"
                              max="120"
                              placeholder="Minutos"
                              value={duracaoCustomizada}
                              onChange={(e) => setDuracaoCustomizada(e.target.value)}
                              className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold outline-none focus:border-[#800020]"
                            />
                            <span className="text-xs text-slate-500 font-semibold">minutos</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Botão de Liberação Oficial */}
                    <div className="pt-4">
                      <button
                        onClick={() => handleExecutarAcao("abrir")}
                        disabled={actionLoading}
                        className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-700 to-emerald-800 hover:from-emerald-700 hover:to-emerald-900 text-white font-black tracking-wider text-sm sm:text-base uppercase shadow-lg shadow-emerald-700/30 transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
                      >
                        <Play className="w-5 h-5 fill-white" />
                        <span>LIBERAR PESQUISA DE PLENÁRIA</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* BLOCO DE AÇÕES: QUANDO STATUS FOR 'ABERTA' */}
                {pPlenaria?.status === "aberta" && (
                  <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Prorrogar Tempo */}
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3">
                        <div>
                          <h4 className="text-xs font-bold text-slate-800 uppercase">Prorrogar Votação</h4>
                          <p className="text-[11px] text-slate-500">Adiciona minutos ao cronômetro oficial</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={minutosProrrogar}
                            onChange={(e) => setMinutosProrrogar(Number(e.target.value))}
                            className="bg-white px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold outline-none cursor-pointer text-slate-800"
                          >
                            <option value={2}>+ 2 Minutos</option>
                            <option value={5}>+ 5 Minutos</option>
                            <option value={10}>+ 10 Minutos</option>
                            <option value={15}>+ 15 Minutos</option>
                          </select>

                          <button
                            onClick={() => handleExecutarAcao("prorrogar")}
                            disabled={actionLoading}
                            className="flex-1 py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>Prorrogar</span>
                          </button>
                        </div>
                      </div>

                      {/* Encerrar Pesquisa */}
                      <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col justify-between gap-3">
                        <div>
                          <h4 className="text-xs font-bold text-rose-900 uppercase">Encerrar Pesquisa</h4>
                          <p className="text-[11px] text-rose-700">Bloqueia novas submissões imediatamente</p>
                        </div>

                        <button
                          onClick={() => setShowEncerrarModal(true)}
                          disabled={actionLoading}
                          className="w-full py-2.5 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Square className="w-4 h-4 fill-white" />
                          <span>Encerrar Agora</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* BLOCO DE AÇÕES: QUANDO STATUS FOR 'ENCERRADA' */}
                {pPlenaria?.status === "encerrada" && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="text-center sm:text-left">
                      <h4 className="text-xs font-bold text-slate-900 uppercase">Coleta Encerrada</h4>
                      <p className="text-xs text-slate-500">
                        O formulário público está bloqueado para novas respostas.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleExecutarAcao("resetar_aguardando")}
                        disabled={actionLoading}
                        className="px-4 py-2 rounded-xl border border-slate-300 hover:bg-white text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Voltar a Aguardando</span>
                      </button>

                      <button
                        onClick={() => handleExecutarAcao("abrir")}
                        disabled={actionLoading}
                        className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        <span>Reabrir Pesquisa</span>
                      </button>
                    </div>
                  </div>
                )}

              </div>
            </div>
          )}

          {/* MODAL DE CONFIRMAÇÃO PARA ENCERRAR */}
          {showEncerrarModal && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border-2 border-rose-200 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div className="text-center">
                  <h3 className="text-lg font-bold text-slate-900">Confirmar Encerramento?</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Ao confirmar, a pesquisa será bloqueada em todos os celulares e totens. Nenhuma nova resposta poderá ser registrada.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    onClick={() => setShowEncerrarModal(false)}
                    className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() => handleExecutarAcao("encerrar")}
                    disabled={actionLoading}
                    className="py-2.5 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold uppercase tracking-wider"
                  >
                    Sim, Encerrar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SEÇÃO 3: PLENÁRIA - RESULTADOS DETALHADOS */}
          {activeSection === "plenaria_resultados" && (
            <div className="space-y-6 max-w-7xl mx-auto">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                    Resultados da Plenária
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 font-medium">
                    {filteredResponses.length} resposta(s) registrada(s) na tabela oficial
                  </p>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-300 text-xs shadow-sm">
                    <Filter className="w-3.5 h-3.5 text-slate-500" />
                    <select
                      value={selectedRegiao}
                      onChange={(e) => setSelectedRegiao(e.target.value)}
                      className="bg-transparent font-semibold outline-none cursor-pointer text-slate-700"
                    >
                      <option value="todas">Todas as Regiões</option>
                      {regioesUnicas.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    onClick={exportToCSV}
                    disabled={responses.length === 0}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Exportar CSV</span>
                  </button>
                </div>
              </div>

              {/* Tabela Oficial de Respostas */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto max-w-full touch-pan-x">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                        <th className="py-3 px-4">Data / Hora</th>
                        <th className="py-3 px-4">Região</th>
                        <th className="py-3 px-4 text-center">Nota Q1</th>
                        <th className="py-3 px-4">Q2 Dificuldade</th>
                        <th className="py-3 px-4">Q3 Demandas</th>
                        <th className="py-3 px-4">Q4 Prestação</th>
                        <th className="py-3 px-4">Q5 Amparo</th>
                        <th className="py-3 px-4">Comentário Q8</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredResponses.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                            Nenhuma resposta registrada nesta seleção.
                          </td>
                        </tr>
                      ) : (
                        filteredResponses.map((r) => (
                          <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                              {new Date(r.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                              {r.regiao}
                            </td>
                            <td className="py-3 px-4 text-center font-black">
                              <span className={`inline-block px-2 py-0.5 rounded-full text-xs ${
                                r.q1_gestao_nota >= 8 ? "bg-emerald-100 text-emerald-800" :
                                r.q1_gestao_nota >= 5 ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"
                              }`}>
                                {r.q1_gestao_nota}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-700 capitalize">
                              <div>
                                <span>{r.q2_dificuldade_igrejas.replace(/_/g, " ")}</span>
                                {r.respostas_completas?.q2_dificuldade_outra_texto && (
                                  <span className="block text-[10px] text-amber-800 font-medium font-sans">
                                    "{r.respostas_completas.q2_dificuldade_outra_texto}"
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-700 capitalize">
                              {r.q3_demandas_regiao}
                            </td>
                            <td className="py-3 px-4 text-slate-700 capitalize">
                              {r.q4_prestacao_contas}
                            </td>
                            <td className="py-3 px-4 text-slate-700 capitalize">
                              {r.q5_amparo_ministerial}
                            </td>
                            <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={r.q8_comentario_livre}>
                              {r.q8_comentario_livre || <span className="text-slate-300 italic">—</span>}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* GRÁFICOS E INDICADORES DETALHADOS DA PLENÁRIA (LOTE 05) */}
              {dashboardsData?.plenaria_analytics && (
                <div className="space-y-6 pt-4">
                  {/* Distribuição das Notas Q1 (0 a 10) */}
                  <div className="bg-white rounded-xl p-4 sm:p-6 bg-white border border-slate-200/70 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                        Distribuição da Avaliação Administrativa (Q1: 0 a 10)
                      </h4>
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                        Média Geral: {dashboardsData.plenaria_analytics.media_gestao} / 10
                      </span>
                    </div>

                    <div className="grid grid-cols-11 gap-1 sm:gap-2 pt-2">
                      {Object.entries(dashboardsData.plenaria_analytics.distribuicao_notas).map(([notaStr, qtd]: any) => {
                        const total = dashboardsData.plenaria_analytics.total;
                        const pct = total > 0 ? Math.round((qtd / total) * 100) : 0;
                        const notaNum = parseInt(notaStr, 10);
                        const cor = notaNum >= 8 ? "bg-emerald-600" : notaNum >= 5 ? "bg-amber-500" : "bg-rose-500";
                        return (
                          <div key={notaStr} className="flex flex-col items-center gap-1.5">
                            <span className="text-[10px] font-bold text-slate-500">{qtd}</span>
                            <div className="w-full h-24 bg-slate-100 rounded-lg overflow-hidden flex flex-col justify-end p-0.5">
                              <div
                                style={{ height: `${Math.max(4, pct)}%` }}
                                className={`${cor} rounded transition-all duration-500`}
                              />
                            </div>
                            <span className="text-xs font-black text-slate-800">{notaStr}</span>
                            <span className="text-[9px] text-slate-400 font-medium">{pct}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Gráficos das 6 Perguntas Objetivas */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Q2 */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <h5 className="text-xs font-black text-slate-800 uppercase">Q2. Dificuldade das Igrejas</h5>
                      <div className="space-y-2">
                        {dashboardsData.plenaria_analytics.perguntas.q2_dificuldade.map((item: any) => (
                          <div key={item.rotulo} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="capitalize text-slate-700">{item.rotulo.replace(/_/g, " ")}</span>
                              <span className="text-slate-900">{item.quantidade} ({item.percentual}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div style={{ width: `${item.percentual}%` }} className="h-full bg-[#800020] rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Q3 */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <h5 className="text-xs font-black text-slate-800 uppercase">Q3. Demandas da Região</h5>
                      <div className="space-y-2">
                        {dashboardsData.plenaria_analytics.perguntas.q3_demandas.map((item: any) => (
                          <div key={item.rotulo} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="capitalize text-slate-700">{item.rotulo.replace(/_/g, " ")}</span>
                              <span className="text-slate-900">{item.quantidade} ({item.percentual}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div style={{ width: `${item.percentual}%` }} className="h-full bg-blue-600 rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Q4 */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <h5 className="text-xs font-black text-slate-800 uppercase">Q4. Prestação de Contas</h5>
                      <div className="space-y-2">
                        {dashboardsData.plenaria_analytics.perguntas.q4_prestacao.map((item: any) => (
                          <div key={item.rotulo} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="capitalize text-slate-700">{item.rotulo.replace(/_/g, " ")}</span>
                              <span className="text-slate-900">{item.quantidade} ({item.percentual}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div style={{ width: `${item.percentual}%` }} className="h-full bg-amber-600 rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Q5 */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <h5 className="text-xs font-black text-slate-800 uppercase">Q5. Amparo Ministerial</h5>
                      <div className="space-y-2">
                        {dashboardsData.plenaria_analytics.perguntas.q5_amparo.map((item: any) => (
                          <div key={item.rotulo} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="capitalize text-slate-700">{item.rotulo.replace(/_/g, " ")}</span>
                              <span className="text-slate-900">{item.quantidade} ({item.percentual}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div style={{ width: `${item.percentual}%` }} className="h-full bg-emerald-600 rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Q6 */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <h5 className="text-xs font-black text-slate-800 uppercase">Q6. Frequência de Visitas</h5>
                      <div className="space-y-2">
                        {dashboardsData.plenaria_analytics.perguntas.q6_visitas.map((item: any) => (
                          <div key={item.rotulo} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="capitalize text-slate-700">{item.rotulo.replace(/_/g, " ")}</span>
                              <span className="text-slate-900">{item.quantidade} ({item.percentual}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div style={{ width: `${item.percentual}%` }} className="h-full bg-indigo-600 rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Q7 */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <h5 className="text-xs font-black text-slate-800 uppercase">Q7. Formação Teológica</h5>
                      <div className="space-y-2">
                        {dashboardsData.plenaria_analytics.perguntas.q7_teologica.map((item: any) => (
                          <div key={item.rotulo} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="capitalize text-slate-700">{item.rotulo.replace(/_/g, " ")}</span>
                              <span className="text-slate-900">{item.quantidade} ({item.percentual}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div style={{ width: `${item.percentual}%` }} className="h-full bg-teal-600 rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Dificuldades Especificadas na Opção 'Outra' (Q2) */}
                  {dashboardsData?.plenaria_analytics?.outras_dificuldades && dashboardsData.plenaria_analytics.outras_dificuldades.length > 0 && (
                    <div className="bg-white rounded-xl p-4 sm:p-6 bg-white border border-slate-200/70 shadow-2xs space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                          Dificuldades Regionais Especificadas na Opção "Outra" (Q2)
                        </h4>
                        <span className="text-xs text-slate-500 font-semibold">
                          {dashboardsData.plenaria_analytics.outras_dificuldades.length} especificação(ões) registrada(s)
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {dashboardsData.plenaria_analytics.outras_dificuldades.map((item: any) => (
                          <div key={item.id} className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/70 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold text-[#800020]">
                              <span>Região: {item.regiao}</span>
                              <span className="text-[10px] text-slate-400 font-mono font-normal">
                                {new Date(item.data).toLocaleDateString("pt-BR")}
                              </span>
                            </div>
                            <p className="text-xs text-slate-800 leading-relaxed font-medium">
                              "{item.texto}"
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Mural de Sugestões e Comentários (Q8) */}
                  <div className="bg-white rounded-xl p-4 sm:p-6 bg-white border border-slate-200/70 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                        Mural de Sugestões e Observações Livres (Q8)
                      </h4>
                      <span className="text-xs text-slate-500 font-semibold">
                        {dashboardsData.plenaria_analytics.mural_comentarios.length} comentário(s)
                      </span>
                    </div>

                    {dashboardsData.plenaria_analytics.mural_comentarios.length === 0 ? (
                      <p className="text-xs text-slate-400 py-6 text-center">Nenhum comentário livre registrado.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
                        {dashboardsData.plenaria_analytics.mural_comentarios.map((c: any) => (
                          <div key={c.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-[#800020]">{c.regiao}</span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                Nota: {c.nota} • {new Date(c.data).toLocaleDateString("pt-BR")}
                              </span>
                            </div>
                            <p className="text-slate-700 leading-relaxed font-sans italic">"{c.comentario}"</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SEÇÃO 4: PLENÁRIA - QR CODE */}
          {activeSection === "plenaria_qrcode" && (
            <QRCodeCard
              title="QR Code Oficial da Plenária"
              subtitle="Acesso direto ao formulário institucional dos ministros votantes na AGO 2026"
              url="https://comieadepapesquisa.vercel.app/pesquisa"
              badgeText="Plenária Oficial"
              filenamePrefix="Plenaria_Oficial"
            />
          )}

          {/* SEÇÕES DE PESQUISA PÚBLICA */}
          {activeSection === "publica_entrevistas" && (
            <div className="space-y-6 max-w-4xl mx-auto">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                    Pesquisa Pública de Campo
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 font-medium">
                    Questionário independente com 2 etapas de triagem e 13 perguntas de campo
                  </p>
                </div>

                <a
                  href="/pesquisa-publica"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 bg-[#800020] text-white font-bold text-xs rounded-xl hover:bg-[#600018] shadow-sm flex items-center gap-2"
                >
                  <Users className="w-4 h-4 text-[#FFD666]" />
                  <span>Abrir Coleta de Entrevistas</span>
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 uppercase">Status Operacional</span>
                    <div className="mt-2 flex items-center gap-2">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                        pPublica?.status === "aberta" ? "bg-emerald-100 text-emerald-800" : pPublica?.status === "encerrada" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"
                      }`}>
                        <span className={`w-2 h-2 rounded-full ${pPublica?.status === "aberta" ? "bg-emerald-600 animate-pulse" : pPublica?.status === "encerrada" ? "bg-rose-600" : "bg-amber-600"}`} />
                        {pPublica?.status === "aberta" ? "Coleta Aberta" : pPublica?.status === "encerrada" ? "Encerrada" : "Aguardando Liberação"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
                    {pPublica?.status !== "aberta" ? (
                      <button
                        onClick={async () => {
                          setActionLoading(true);
                          try {
                            await fetch("/api/admin/gestao-pesquisas", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ acao: "abrir", pesquisaId: "publica", duracaoMinutos: 0, toleranciaMinutos: 5 })
                            });
                            await fetchData();
                          } finally {
                            setActionLoading(false);
                          }
                        }}
                        disabled={actionLoading}
                        className="w-full py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        <span>Abrir Coleta de Campo</span>
                      </button>
                    ) : (
                      <button
                        onClick={async () => {
                          setActionLoading(true);
                          try {
                            await fetch("/api/admin/gestao-pesquisas", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ acao: "encerrar", pesquisaId: "publica" })
                            });
                            await fetchData();
                          } finally {
                            setActionLoading(false);
                          }
                        }}
                        disabled={actionLoading}
                        className="w-full py-2 px-3 bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Square className="w-3.5 h-3.5 fill-white" />
                        <span>Encerrar Coleta</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <span className="text-[11px] font-bold text-slate-400 uppercase">Total de Entrevistas</span>
                  <div className="mt-2 text-2xl font-black text-[#800020]">
                    {resumo.total_publica}
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <span className="text-[11px] font-bold text-slate-400 uppercase">Rota Pública</span>
                  <div className="mt-2 text-xs font-mono font-bold text-blue-700 truncate">
                    /pesquisa-publica
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl p-4 sm:p-6 bg-white border border-slate-200/70 shadow-2xs space-y-3">
                <h4 className="text-sm font-bold text-slate-800">Diretrizes da Coleta de Campo</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  • <strong>Abordagem:</strong> "Bom dia, pastor! Estamos ouvindo os ministros aqui na Convenção, é rapidinho e ninguém se identifica. O senhor pode ajudar?"<br />
                  • <strong>Ditado por Voz:</strong> Os entrevistadores podem utilizar o botão "Ditar Resposta" ou o microfone nativo do teclado do smartphone para transcrever as declarações abertas com fidelidade e agilidade.<br />
                  • <strong>Registro de Recusa:</strong> Qualquer ministro pode recusar perguntas específicas com o botão de registro sem inventar conteúdo.
                </p>
              </div>
            </div>
          )}

          {/* SEÇÃO PÚBLICA - QR CODE PÚBLICO */}
          {activeSection === "publica_qrcode" && (
            <QRCodeCard
              title="QR Code da Pesquisa Pública"
              subtitle="Aponte a câmera do celular para abrir o questionário de campo no navegador"
              url="https://comieadepapesquisa.vercel.app/pesquisa-publica"
              badgeText="Pesquisa Pública de Campo"
              filenamePrefix="Pesquisa_Publica"
            />
          )}

          {/* SEÇÃO PÚBLICA - GESTÃO DE ENTREVISTADORES (LOTE 04) */}
          {activeSection === "publica_entrevistadores" && (
            <div className="space-y-6 max-w-5xl mx-auto">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                    Equipe de Entrevistadores de Campo
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 font-medium">
                    {entrevistadoresList.length} entrevistador(es) credenciado(s) com códigos individuais protegidos
                  </p>
                </div>

                <button
                  onClick={() => setShowNovoEntrevistadorModal(true)}
                  className="px-4 py-2.5 bg-[#800020] text-white font-bold text-xs rounded-xl hover:bg-[#600018] shadow-sm flex items-center gap-2 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 text-[#FFD666]" />
                  <span>Cadastrar Novo Entrevistador</span>
                </button>
              </div>

              {/* LISTAGEM DE ENTREVISTADORES */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                {loadingEntrevistadores ? (
                  <div className="p-8 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#800020]" />
                    <span>Carregando equipe de entrevistadores...</span>
                  </div>
                ) : entrevistadoresList.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 text-xs">
                    Nenhum entrevistador credenciado ainda. Clique no botão acima para adicionar membros da equipe.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-w-full touch-pan-x">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase tracking-wider">
                          <th className="py-3 px-4">Nome do Entrevistador</th>
                          <th className="py-3 px-4">Código Individual</th>
                          <th className="py-3 px-4">Telefone</th>
                          <th className="py-3 px-4 text-center">Status</th>
                          <th className="py-3 px-4 text-center">Entrevistas</th>
                          <th className="py-3 px-4">Última Coleta</th>
                          <th className="py-3 px-4 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {entrevistadoresList.map((ent) => (
                          <tr key={ent.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4 font-bold text-slate-800">
                              {ent.nome_completo}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold text-[#800020]">
                              {ent.codigo_visivel}
                            </td>
                            <td className="py-3 px-4 text-slate-500">
                              {ent.telefone || "—"}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                ent.ativo ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                              }`}>
                                {ent.ativo ? "Ativo" : "Revogado"}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center font-bold text-slate-900">
                              {ent.total_entrevistas}
                            </td>
                            <td className="py-3 px-4 text-slate-500">
                              {ent.ultima_entrevista_em
                                ? new Date(ent.ultima_entrevista_em).toLocaleString("pt-BR")
                                : "Nenhuma ainda"}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                onClick={() => handleToggleAtivoEntrevistador(ent.id, ent.ativo)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                  ent.ativo
                                    ? "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200"
                                    : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
                                }`}
                              >
                                {ent.ativo ? "Revogar Acesso" : "Reativar"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODAL DE NOVO ENTREVISTADOR */}
          {showNovoEntrevistadorModal && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900">Cadastrar Entrevistador</h3>
                  <button
                    onClick={() => setShowNovoEntrevistadorModal(false)}
                    className="text-slate-400 hover:text-slate-600 text-sm font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <form onSubmit={handleSalvarEntrevistador} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Nome Completo *
                    </label>
                    <input
                      type="text"
                      required
                      value={novoEntrevistadorNome}
                      onChange={(e) => setNovoEntrevistadorNome(e.target.value)}
                      placeholder="Ex: Pastor João Carlos"
                      className="w-full p-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#800020]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Telefone / WhatsApp (Opcional)
                    </label>
                    <input
                      type="text"
                      value={novoEntrevistadorTelefone}
                      onChange={(e) => setNovoEntrevistadorTelefone(e.target.value)}
                      placeholder="Ex: (91) 98765-4321"
                      className="w-full p-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#800020]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Código Individual de Acesso (Opcional - deixe vazio para gerar automático)
                    </label>
                    <input
                      type="text"
                      value={novoEntrevistadorCodigo}
                      onChange={(e) => setNovoEntrevistadorCodigo(e.target.value.toUpperCase())}
                      placeholder="Ex: ENT-01"
                      className="w-full p-2.5 text-xs font-mono font-bold uppercase bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#800020]"
                    />
                  </div>

                  {entrevistadorErro && (
                    <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs">
                      {entrevistadorErro}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowNovoEntrevistadorModal(false)}
                      className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={salvandoEntrevistador || !novoEntrevistadorNome.trim()}
                      className="py-2.5 px-4 rounded-xl bg-[#800020] hover:bg-[#600018] text-white text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                    >
                      {salvandoEntrevistador ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                      Salvar Entrevistador
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* DASHBOARD DA PESQUISA PÚBLICA (LOTE 05) */}
          {activeSection === "publica_resultados" && (
            <div className="space-y-6 max-w-7xl mx-auto">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                    Dashboard da Pesquisa Pública de Campo
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 font-medium">
                    Indicadores das entrevistas, triagem, perguntas objetivas e relatos de campo
                  </p>
                </div>

                <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-300 text-xs shadow-sm">
                  <span className="text-slate-500 font-bold">Total:</span>
                  <span className="font-black text-[#800020]">{dashboardsData?.publica_analytics?.total || 0} Entrevistas</span>
                </div>
              </div>

              {dashboardsData?.publica_analytics ? (
                <div className="space-y-6">
                  {/* Cards Resumo */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                      <span className="text-[11px] font-bold text-slate-400 uppercase">Entrevistas Coletadas</span>
                      <h3 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                        {dashboardsData.publica_analytics.total}
                      </h3>
                      <p className="text-[11px] text-emerald-600 font-semibold mt-1">Validadas no servidor</p>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                      <span className="text-[11px] font-bold text-slate-400 uppercase">Pastores Filiados</span>
                      <h3 className="text-2xl sm:text-3xl font-black text-blue-700 mt-1">
                        {dashboardsData.publica_analytics.triagem_filiado.find((t: any) => t.rotulo === "sim")?.percentual || 0}%
                      </h3>
                      <p className="text-[11px] text-slate-500 font-medium mt-1">Triagem T1 confirmada</p>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                      <span className="text-[11px] font-bold text-slate-400 uppercase">Recusas / Sem Resposta</span>
                      <h3 className="text-2xl sm:text-3xl font-black text-amber-700 mt-1">
                        {dashboardsData.publica_analytics.total_recusas}
                      </h3>
                      <p className="text-[11px] text-slate-500 font-medium mt-1">Respeito à vontade do ministro</p>
                    </div>
                  </div>

                  {/* 4 Perguntas Objetivas de Campo */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Q6: Cobrança de Candidato */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <h5 className="text-xs font-black text-slate-800 uppercase">
                        Q6. Sentiu cobrança para apoiar candidato?
                      </h5>
                      <div className="space-y-2">
                        {dashboardsData.publica_analytics.perguntas_objetivas.q6_cobranca.map((item: any) => (
                          <div key={item.rotulo} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="capitalize text-slate-700">{item.rotulo.replace(/_/g, " ")}</span>
                              <span className="text-slate-900">{item.quantidade} ({item.percentual}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div style={{ width: `${item.percentual}%` }} className="h-full bg-rose-600 rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Q8: Chapa 2 Espaço */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <h5 className="text-xs font-black text-slate-800 uppercase">
                        Q8. Importante abrir espaço para nomes da Chapa 2?
                      </h5>
                      <div className="space-y-2">
                        {dashboardsData.publica_analytics.perguntas_objetivas.q8_chapa2.map((item: any) => (
                          <div key={item.rotulo} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="capitalize text-slate-700">{item.rotulo.replace(/_/g, " ")}</span>
                              <span className="text-slate-900">{item.quantidade} ({item.percentual}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div style={{ width: `${item.percentual}%` }} className="h-full bg-blue-600 rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Q11: Limite de Mandatos */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <h5 className="text-xs font-black text-slate-800 uppercase">
                        Q11. Deveria ter limite de mandatos para presidente?
                      </h5>
                      <div className="space-y-2">
                        {dashboardsData.publica_analytics.perguntas_objetivas.q11_mandatos.map((item: any) => (
                          <div key={item.rotulo} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="capitalize text-slate-700">{item.rotulo.replace(/_/g, " ")}</span>
                              <span className="text-slate-900">{item.quantidade} ({item.percentual}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div style={{ width: `${item.percentual}%` }} className="h-full bg-amber-600 rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Q12: Continuidade da Gestão */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <h5 className="text-xs font-black text-slate-800 uppercase">
                        Q12. Apoiaria a continuidade da gestão atual?
                      </h5>
                      <div className="space-y-2">
                        {dashboardsData.publica_analytics.perguntas_objetivas.q12_continuidade.map((item: any) => (
                          <div key={item.rotulo} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="capitalize text-slate-700">{item.rotulo.replace(/_/g, " ")}</span>
                              <span className="text-slate-900">{item.quantidade} ({item.percentual}%)</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div style={{ width: `${item.percentual}%` }} className="h-full bg-emerald-600 rounded-full" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Respostas Abertas Agrupadas por Pergunta */}
                  <div className="bg-white rounded-xl p-4 sm:p-6 bg-white border border-slate-200/70 shadow-2xs space-y-4">
                    <h4 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                      Relatos e Respostas Abertas dos Ministros
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {/* Q13: Recado ao Presidente */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <span className="text-xs font-bold text-[#800020] uppercase block">
                          Q13. Recado ao Presidente ({dashboardsData.publica_analytics.respostas_abertas.q13.length})
                        </span>
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                          {dashboardsData.publica_analytics.respostas_abertas.q13.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">Nenhum recado registrado.</p>
                          ) : (
                            dashboardsData.publica_analytics.respostas_abertas.q13.map((r: any, idx: number) => (
                              <div key={idx} className="p-2 rounded bg-white border border-slate-100 text-xs">
                                <span className="text-[10px] text-slate-400 font-semibold block">{r.regiao}</span>
                                <p className="text-slate-700 italic">"{r.texto}"</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Q1: Momento da Convenção */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <span className="text-xs font-bold text-slate-800 uppercase block">
                          Q1. Momento da Convenção ({dashboardsData.publica_analytics.respostas_abertas.q1.length})
                        </span>
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                          {dashboardsData.publica_analytics.respostas_abertas.q1.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">Nenhum relato registrado.</p>
                          ) : (
                            dashboardsData.publica_analytics.respostas_abertas.q1.map((r: any, idx: number) => (
                              <div key={idx} className="p-2 rounded bg-white border border-slate-100 text-xs">
                                <span className="text-[10px] text-slate-400 font-semibold block">{r.regiao}</span>
                                <p className="text-slate-700 italic">"{r.texto}"</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Q2: O que está faltando pela sua região */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <span className="text-xs font-bold text-slate-800 uppercase block">
                          Q2. Faltando pela Região ({dashboardsData.publica_analytics.respostas_abertas.q2.length})
                        </span>
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                          {dashboardsData.publica_analytics.respostas_abertas.q2.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">Nenhum relato registrado.</p>
                          ) : (
                            dashboardsData.publica_analytics.respostas_abertas.q2.map((r: any, idx: number) => (
                              <div key={idx} className="p-2 rounded bg-white border border-slate-100 text-xs">
                                <span className="text-[10px] text-slate-400 font-semibold block">{r.regiao}</span>
                                <p className="text-slate-700 italic">"{r.texto}"</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Q3: Preparo vs Proximidade da Liderança */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <span className="text-xs font-bold text-slate-800 uppercase block">
                          Q3. Preparo vs Proximidade ({dashboardsData.publica_analytics.respostas_abertas.q3.length})
                        </span>
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                          {dashboardsData.publica_analytics.respostas_abertas.q3.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">Nenhum relato registrado.</p>
                          ) : (
                            dashboardsData.publica_analytics.respostas_abertas.q3.map((r: any, idx: number) => (
                              <div key={idx} className="p-2 rounded bg-white border border-slate-100 text-xs">
                                <span className="text-[10px] text-slate-400 font-semibold block">{r.regiao}</span>
                                <p className="text-slate-700 italic">"{r.texto}"</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Q4: Parentes em funções */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <span className="text-xs font-bold text-slate-800 uppercase block">
                          Q4. Parentes em Funções ({dashboardsData.publica_analytics.respostas_abertas.q4.length})
                        </span>
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                          {dashboardsData.publica_analytics.respostas_abertas.q4.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">Nenhum relato registrado.</p>
                          ) : (
                            dashboardsData.publica_analytics.respostas_abertas.q4.map((r: any, idx: number) => (
                              <div key={idx} className="p-2 rounded bg-white border border-slate-100 text-xs">
                                <span className="text-[10px] text-slate-400 font-semibold block">{r.regiao}</span>
                                <p className="text-slate-700 italic">"{r.texto}"</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Q5: Igreja com a política */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <span className="text-xs font-bold text-slate-800 uppercase block">
                          Q5. Igreja e Política ({dashboardsData.publica_analytics.respostas_abertas.q5.length})
                        </span>
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                          {dashboardsData.publica_analytics.respostas_abertas.q5.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">Nenhum relato registrado.</p>
                          ) : (
                            dashboardsData.publica_analytics.respostas_abertas.q5.map((r: any, idx: number) => (
                              <div key={idx} className="p-2 rounded bg-white border border-slate-100 text-xs">
                                <span className="text-[10px] text-slate-400 font-semibold block">{r.regiao}</span>
                                <p className="text-slate-700 italic">"{r.texto}"</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Q7: Votos não vêm / Imagem */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <span className="text-xs font-bold text-slate-800 uppercase block">
                          Q7. Imagem Eclesial/Votos ({dashboardsData.publica_analytics.respostas_abertas.q7.length})
                        </span>
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                          {dashboardsData.publica_analytics.respostas_abertas.q7.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">Nenhum relato registrado.</p>
                          ) : (
                            dashboardsData.publica_analytics.respostas_abertas.q7.map((r: any, idx: number) => (
                              <div key={idx} className="p-2 rounded bg-white border border-slate-100 text-xs">
                                <span className="text-[10px] text-slate-400 font-semibold block">{r.regiao}</span>
                                <p className="text-slate-700 italic">"{r.texto}"</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Q9: Chapa 2 união ou desconforto */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <span className="text-xs font-bold text-slate-800 uppercase block">
                          Q9. Chapa 2: União ou Desconforto ({dashboardsData.publica_analytics.respostas_abertas.q9.length})
                        </span>
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                          {dashboardsData.publica_analytics.respostas_abertas.q9.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">Nenhum relato registrado.</p>
                          ) : (
                            dashboardsData.publica_analytics.respostas_abertas.q9.map((r: any, idx: number) => (
                              <div key={idx} className="p-2 rounded bg-white border border-slate-100 text-xs">
                                <span className="text-[10px] text-slate-400 font-semibold block">{r.regiao}</span>
                                <p className="text-slate-700 italic">"{r.texto}"</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Q10: Liberdade para discordar */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <span className="text-xs font-bold text-slate-800 uppercase block">
                          Q10. Liberdade para Discordar ({dashboardsData.publica_analytics.respostas_abertas.q10.length})
                        </span>
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                          {dashboardsData.publica_analytics.respostas_abertas.q10.length === 0 ? (
                            <p className="text-[11px] text-slate-400 italic">Nenhum relato registrado.</p>
                          ) : (
                            dashboardsData.publica_analytics.respostas_abertas.q10.map((r: any, idx: number) => (
                              <div key={idx} className="p-2 rounded bg-white border border-slate-100 text-xs">
                                <span className="text-[10px] text-slate-400 font-semibold block">{r.regiao}</span>
                                <p className="text-slate-700 italic">"{r.texto}"</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white p-12 text-center text-slate-400 rounded-2xl border border-slate-200">
                  Carregando dados consolidados da pesquisa pública...
                </div>
              )}
            </div>
          )}

          {/* SEÇÃO DOCUMENTOS - RELATÓRIOS PDF (LOTE 06) */}
          {activeSection === "documentos_relatorios" && (
            <div className="space-y-6 max-w-4xl mx-auto">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  Relatórios Oficiais em PDF (Formato A4)
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  Documentos diagramados com brasão oficial, identidade institucional em vinho e dourado, prontos para impressão e arquivamento
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Relatório Executivo da Plenária */}
                <div className="bg-white rounded-xl p-4 sm:p-5 bg-white border border-slate-200/70 shadow-2xs space-y-3 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-[#800020] uppercase bg-[#800020]/10 px-2 py-0.5 rounded">
                      Plenária • Executivo
                    </span>
                    <h3 className="text-sm font-black text-slate-900 mt-2">Relatório Executivo da Plenária</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Síntese da avaliação administrativa (0-10), média geral, histograma de notas e totais de votação.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <a
                      href="/admin/relatorio-print?tipo=executivo_plenaria"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-bold text-center block transition-all shadow-2xs"
                    >
                      Visualizar / Imprimir
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDownloadRealPdf("executivo_plenaria")}
                      disabled={downloadingPdfTipo === "executivo_plenaria"}
                      className="py-2 px-2.5 rounded-xl bg-[#800020] hover:bg-[#600018] text-white text-[11px] font-bold text-center transition-all shadow-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingPdfTipo === "executivo_plenaria" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>Baixar PDF</span>
                    </button>
                  </div>
                </div>

                {/* 2. Relatório Analítico Completo da Plenária */}
                <div className="bg-white rounded-xl p-4 sm:p-5 bg-white border border-slate-200/70 shadow-2xs space-y-3 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-[#800020] uppercase bg-[#800020]/10 px-2 py-0.5 rounded">
                      Plenária • Completo
                    </span>
                    <h3 className="text-sm font-black text-slate-900 mt-2">Relatório Analítico Completo</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Análise detalhada de todas as 7 perguntas objetivas com quantidades e percentuais por alternativa.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <a
                      href="/admin/relatorio-print?tipo=analitico_plenaria"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-bold text-center block transition-all shadow-2xs"
                    >
                      Visualizar / Imprimir
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDownloadRealPdf("analitico_plenaria")}
                      disabled={downloadingPdfTipo === "analitico_plenaria"}
                      className="py-2 px-2.5 rounded-xl bg-[#800020] hover:bg-[#600018] text-white text-[11px] font-bold text-center transition-all shadow-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingPdfTipo === "analitico_plenaria" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>Baixar PDF</span>
                    </button>
                  </div>
                </div>

                {/* 3. Relatório Executivo da Pesquisa Pública */}
                <div className="bg-white rounded-xl p-4 sm:p-5 bg-white border border-slate-200/70 shadow-2xs space-y-3 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-blue-700 uppercase bg-blue-50 px-2 py-0.5 rounded">
                      Pública • Executivo
                    </span>
                    <h3 className="text-sm font-black text-slate-900 mt-2">Relatório Executivo de Campo</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Painel das entrevistas, triagem de pastores filiados e indicadores das 4 perguntas objetivas.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <a
                      href="/admin/relatorio-print?tipo=executivo_publica"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-bold text-center block transition-all shadow-2xs"
                    >
                      Visualizar / Imprimir
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDownloadRealPdf("executivo_publica")}
                      disabled={downloadingPdfTipo === "executivo_publica"}
                      className="py-2 px-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-[11px] font-bold text-center transition-all shadow-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingPdfTipo === "executivo_publica" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>Baixar PDF</span>
                    </button>
                  </div>
                </div>

                {/* 4. Relatório Analítico da Pesquisa Pública */}
                <div className="bg-white rounded-xl p-4 sm:p-5 bg-white border border-slate-200/70 shadow-2xs space-y-3 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-blue-700 uppercase bg-blue-50 px-2 py-0.5 rounded">
                      Pública • Completo
                    </span>
                    <h3 className="text-sm font-black text-slate-900 mt-2">Relatório Analítico de Campo</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Compilado das perguntas objetivas e agrupamento temático dos relatos abertos coletados.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <a
                      href="/admin/relatorio-print?tipo=analitico_publica"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-bold text-center block transition-all shadow-2xs"
                    >
                      Visualizar / Imprimir
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDownloadRealPdf("analitico_publica")}
                      disabled={downloadingPdfTipo === "analitico_publica"}
                      className="py-2 px-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-[11px] font-bold text-center transition-all shadow-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingPdfTipo === "analitico_publica" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>Baixar PDF</span>
                    </button>
                  </div>
                </div>

                {/* 5. Relatório Institucional Consolidado */}
                <div className="bg-white rounded-xl p-4 sm:p-5 bg-white border border-slate-200/70 shadow-2xs space-y-3 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-emerald-700 uppercase bg-emerald-50 px-2 py-0.5 rounded">
                      Geral • Integrado
                    </span>
                    <h3 className="text-sm font-black text-slate-900 mt-2">Relatório Institucional Consolidado</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Documento unificado mantendo os resultados das duas pesquisas devidamente separados e auditados.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <a
                      href="/admin/relatorio-print?tipo=consolidado_institucional"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-bold text-center block transition-all shadow-2xs"
                    >
                      Visualizar / Imprimir
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDownloadRealPdf("consolidado_institucional")}
                      disabled={downloadingPdfTipo === "consolidado_institucional"}
                      className="py-2 px-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold text-center transition-all shadow-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingPdfTipo === "consolidado_institucional" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>Baixar PDF</span>
                    </button>
                  </div>
                </div>

                {/* 6. Produtividade dos Entrevistadores */}
                <div className="bg-white rounded-xl p-4 sm:p-5 bg-white border border-slate-200/70 shadow-2xs space-y-3 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-slate-700 uppercase bg-slate-100 px-2 py-0.5 rounded">
                      Operacional
                    </span>
                    <h3 className="text-sm font-black text-slate-900 mt-2">Produtividade dos Entrevistadores</h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Estatísticas de volume de entrevistas por membro credenciado, sem expor identidade de entrevistados.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <a
                      href="/admin/relatorio-print?tipo=produtividade_entrevistadores"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-[11px] font-bold text-center block transition-all shadow-2xs"
                    >
                      Visualizar / Imprimir
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDownloadRealPdf("produtividade_entrevistadores")}
                      disabled={downloadingPdfTipo === "produtividade_entrevistadores"}
                      className="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold text-center transition-all shadow-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {downloadingPdfTipo === "produtividade_entrevistadores" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>Baixar PDF</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SEÇÃO DOCUMENTOS - EXPORTAÇÕES (LOTE 06) */}
          {activeSection === "documentos_exportacoes" && (
            <div className="space-y-6 max-w-4xl mx-auto">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  Exportação de Dados Brutos
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  Exportações com sanitização contra fórmulas maliciosas, compatíveis com Microsoft Excel e Power BI
                </p>
              </div>

              <div className="bg-white rounded-xl p-4 sm:p-6 bg-white border border-slate-200/70 shadow-2xs space-y-4">
                {/* Plenária */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl border border-slate-200 bg-slate-50 gap-3">
                  <div className="flex items-center gap-3">
                    <FileSpreadsheet className="w-8 h-8 text-emerald-700 shrink-0" />
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Pesquisa de Plenária (AGO 2026)</h4>
                      <p className="text-xs text-slate-500">
                        {responses.length} registro(s) oficiais com notas, alternativas e comentários
                      </p>
                    </div>
                  </div>

                  <a
                    href="/api/admin/relatorios?tipo=export_plenaria&formato=csv"
                    download
                    className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Baixar CSV / Excel (.csv)</span>
                  </a>
                </div>

                {/* Pesquisa Pública */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl border border-slate-200 bg-slate-50 gap-3">
                  <div className="flex items-center gap-3">
                    <FileSpreadsheet className="w-8 h-8 text-blue-700 shrink-0" />
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Pesquisa Pública de Campo</h4>
                      <p className="text-xs text-slate-500">
                        {dashboardsData?.publica_analytics?.total || 0} entrevista(s) de campo com transcrições
                      </p>
                    </div>
                  </div>

                  <a
                    href="/api/admin/relatorios?tipo=export_publica&formato=csv"
                    download
                    className="px-4 py-2.5 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Baixar CSV / Excel (.csv)</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* SEÇÃO INTELIGÊNCIA INSTITUCIONAL POR IA (LOTE 07) */}
          {activeSection === "inteligencia_ia" && (
            <div className="space-y-6 max-w-5xl mx-auto">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-6 h-6 text-[#800020]" />
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                      Inteligência Institucional por IA
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                    Análise qualitativa neutra e agrupamento temático dos relatos da Plenária e de Campo
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Seletor de Escopo */}
                  <select
                    value={filtroModuloIA}
                    onChange={(e: any) => setFiltroModuloIA(e.target.value)}
                    className="p-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer"
                  >
                    <option value="geral">Visão Geral (Plenária + Campo)</option>
                    <option value="plenaria">Apenas Plenária</option>
                    <option value="publica">Apenas Pesquisa Pública</option>
                  </select>

                  <button
                    onClick={handleGerarOuAtualizarIA}
                    disabled={loadingIA}
                    className="px-4 py-2 bg-[#800020] hover:bg-[#600018] text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {loadingIA ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Processando Análise...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-[#FFD666]" />
                        <span>{analiseIA ? "Atualizar Análise" : "Gerar Análise com IA"}</span>
                      </>
                    )}
                  </button>

                  {/* Ações de Impressão e Download direto de PDF usando a análise armazenada sem nova chamada */}
                  <a
                    href={`/admin/relatorio-print?tipo=inteligencia_ia&modulo=${filtroModuloIA}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    title="Abrir visualização de impressão A4"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#800020]" />
                    <span>Imprimir Relatório</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleDownloadRealPdf("inteligencia_ia", filtroModuloIA)}
                    disabled={downloadingPdfTipo === "inteligencia_ia"}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-900 text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    title="Baixar arquivo PDF real diretamente"
                  >
                    {downloadingPdfTipo === "inteligencia_ia" ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Gerando PDF...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar PDF</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {iaErro && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{iaErro}</span>
                </div>
              )}

              {/* AVISO DE NEUTRALIDADE E AUDITORIA */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
                <span>
                  <strong>Aviso Institucional:</strong> Conteúdo assistido por inteligência artificial, sujeito à revisão humana. Respostas sanitizadas e anonimizadas.
                </span>
                {analiseIA && (
                  <span className="text-[10px] text-slate-400 font-mono">
                    Analisados: {analiseIA.quantidade_respostas} relatos • {new Date(analiseIA.created_at).toLocaleDateString("pt-BR")}
                  </span>
                )}
              </div>

              {!analiseIA ? (
                <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-sm space-y-3">
                  <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
                    <Sparkles className="w-8 h-8 text-[#800020]" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">Nenhuma análise processada ainda</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Clique no botão acima para consolidar temas recorrentes, convergências, críticas e oportunidades de melhoria a partir dos relatos abertos.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* SÍNTESE EXECUTIVA */}
                  <div className="bg-white rounded-xl p-4 sm:p-6 bg-white border border-slate-200/70 shadow-2xs space-y-2">
                    <span className="text-xs font-black uppercase text-[#800020] tracking-wider block">
                      Síntese Executiva Institucional
                    </span>
                    <p className="text-sm text-slate-800 leading-relaxed font-sans">
                      {analiseIA.sintese_executiva}
                    </p>
                  </div>

                  {/* TEMAS RECORRENTES & OPORTUNIDADES DE MELHORIA */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Temas Recorrentes */}
                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <span className="text-xs font-black uppercase text-slate-900 tracking-wider block">
                        Temas Recorrentes Identificados
                      </span>
                      <div className="space-y-2 text-xs">
                        {analiseIA.temas_recorrentes?.map((t: any, i: number) => (
                          <div key={i} className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                            <div className="flex justify-between items-center font-bold">
                              <span className="text-slate-800">{t.tema}</span>
                              <span className="px-2 py-0.5 rounded text-[10px] bg-[#800020]/10 text-[#800020]">
                                {t.frequencia_estimada}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 leading-snug">{t.descricao}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Oportunidades de Melhoria */}
                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                      <span className="text-xs font-black uppercase text-slate-900 tracking-wider block">
                        Oportunidades de Melhoria Administrativa
                      </span>
                      <div className="space-y-2 text-xs">
                        {analiseIA.oportunidades_melhoria?.map((op: any, i: number) => (
                          <div key={i} className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-100 space-y-1">
                            <span className="font-bold text-emerald-900 block text-[11px]">{op.area}</span>
                            <p className="text-[11px] text-emerald-800 leading-snug">{op.oportunidade}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* CONVERGÊNCIAS E DIVERGÊNCIAS */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                    <span className="text-xs font-black uppercase text-slate-900 tracking-wider block">
                      Pontos de Convergência e Divergência
                    </span>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {analiseIA.convergencias_divergencias?.map((cd: any, i: number) => (
                        <div key={i} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                          <span className="font-bold text-slate-900 block border-b border-slate-200 pb-1">
                            {cd.topico}
                          </span>
                          <div className="text-[11px] space-y-1">
                            <p><strong className="text-emerald-700">Convergência:</strong> {cd.convergencia}</p>
                            <p><strong className="text-rose-700">Divergência:</strong> {cd.divergencia}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SEÇÃO CONFIGURAÇÕES */}
          {activeSection === "configuracoes" && (
            <div className="space-y-6 max-w-3xl mx-auto">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  Configurações da Central
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  Parâmetros operacionais e segurança da plataforma
                </p>
              </div>

              <div className="bg-white rounded-xl p-4 sm:p-6 bg-white border border-slate-200/70 shadow-2xs space-y-4">
                <div className="space-y-2 pb-4 border-b border-slate-100">
                  <h4 className="text-sm font-bold text-slate-900">Autenticação e Sessão</h4>
                  <p className="text-xs text-slate-500">
                    O acesso a esta Central é protegido por cookie seguro <code className="text-slate-800 font-mono">HttpOnly</code>, validado exclusivamente pelo backend Next.js.
                  </p>
                </div>

                <div className="space-y-2 pb-4 border-b border-slate-100">
                  <h4 className="text-sm font-bold text-slate-900">Conexão com Banco de Dados</h4>
                  <p className="text-xs text-slate-500">
                    Supabase PostgreSQL configurado via <code className="text-slate-800 font-mono">service_role</code> isolado no servidor.
                  </p>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={handleLogout}
                    className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Encerrar Sessão Administrativa</span>
                  </button>
                </div>
              </div>
            </div>
          )}

        </main>
      </div>

    </div>
  );
}
