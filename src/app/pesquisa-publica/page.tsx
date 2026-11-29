"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PUBLIC_SURVEY_TRIAGEM,
  PUBLIC_SURVEY_QUESTIONS,
  PublicSurveyQuestion,
} from "@/data/public-survey-questions";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Check,
  MapPin,
  Mic,
  AlertCircle,
  RotateCcw,
  Sparkles,
  HelpCircle,
  Users2,
  Building2,
  ThumbsUp,
  ThumbsDown,
  Meh,
  EyeOff,
  UserX,
  Volume2,
  Calendar,
  Lock,
  LogOut,
  UserCheck,
  KeyRound,
  Loader2,
} from "lucide-react";

export default function PesquisaPublicaPage() {
  const router = useRouter();

  // Autenticação do Entrevistador
  const [entrevistador, setEntrevistador] = useState<{
    id: string;
    nome: string;
    codigo_visivel: string;
    total_entrevistas: number;
  } | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [codigoLogin, setCodigoLogin] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Fluxo de Etapas:
  // -1: Abertura ao Entrevistador (Briefing/Abordagem)
  // 0: Triagem 1 (Pastor Filiado: Sim / Não)
  // 1: Triagem 2 (Região: Texto)
  // 2 a 14: Perguntas 1 a 13
  const [currentStage, setCurrentStage] = useState<-1 | number>(-1);

  // Respostas coletadas
  const [triagemFiliado, setTriagemFiliado] = useState<string>("");
  const [triagemRegiao, setTriagemRegiao] = useState<string>("");
  const [answers, setAnswers] = useState<Record<string, string>>({});

  // Estados operacionais
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [submissionToken, setSubmissionToken] = useState<string>("");
  const [statusPesquisa, setStatusPesquisa] = useState<"aberta" | "aguardando" | "encerrada">("aberta");

  // Ditado por voz nativo (Web Speech API) quando suportado pelo navegador
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  // 1. Verifica sessão ativa do entrevistador e status da pesquisa
  useEffect(() => {
    if (typeof window !== "undefined") {
      setSubmissionToken(crypto.randomUUID());
    }

    const checkSessionAndStatus = async () => {
      try {
        setAuthChecking(true);
        const [authRes, statusRes] = await Promise.all([
          fetch("/api/entrevistador/auth", { cache: "no-store" }),
          fetch("/api/pesquisa/status?tipo=publica", { cache: "no-store" }),
        ]);

        if (authRes.ok) {
          const authData = await authRes.json();
          if (authData.authenticated && authData.entrevistador) {
            setEntrevistador(authData.entrevistador);
          }
        }

        if (statusRes.ok) {
          const statusData = await statusRes.json();
          if (statusData.status) {
            setStatusPesquisa(statusData.status);
          }
        }
      } catch (err) {
        console.error("Erro ao verificar sessão do entrevistador:", err);
      } finally {
        setAuthChecking(false);
      }
    };

    checkSessionAndStatus();
  }, []);

  // 2. Login do Entrevistador
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoLogin.trim()) return;

    setLoginLoading(true);
    setLoginError(null);

    try {
      const res = await fetch("/api/entrevistador/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo: codigoLogin.trim() }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setEntrevistador(data.entrevistador);
        setCodigoLogin("");
      } else {
        setLoginError(data.error || "Código de acesso inválido.");
      }
    } catch {
      setLoginError("Erro na comunicação com o servidor.");
    } finally {
      setLoginLoading(false);
    }
  };

  // 3. Logout do Entrevistador
  const handleLogout = async () => {
    try {
      await fetch("/api/entrevistador/auth", { method: "DELETE" });
      setEntrevistador(null);
      setCurrentStage(-1);
    } catch (err) {
      console.error("Erro ao encerrar sessão:", err);
    }
  };

  // Total de etapas do questionário principal (Triagem 1 + Triagem 2 + 13 Perguntas = 15 etapas)
  const totalStages = 2 + PUBLIC_SURVEY_QUESTIONS.length;
  const progressPercent = currentStage >= 0 ? Math.round(((currentStage + 1) / totalStages) * 100) : 0;

  // Determina a pergunta da etapa atual
  let currentQuestion: PublicSurveyQuestion | null = null;
  if (currentStage === 0) currentQuestion = PUBLIC_SURVEY_TRIAGEM[0];
  else if (currentStage === 1) currentQuestion = PUBLIC_SURVEY_TRIAGEM[1];
  else if (currentStage >= 2 && currentStage < totalStages) {
    currentQuestion = PUBLIC_SURVEY_QUESTIONS[currentStage - 2];
  }

  // Obter resposta atual
  const getCurrentAnswer = (): string => {
    if (!currentQuestion) return "";
    if (currentQuestion.id === "T1") return triagemFiliado;
    if (currentQuestion.id === "T2") return triagemRegiao;
    return answers[currentQuestion.id] || "";
  };

  const setAnswerValue = (val: string) => {
    if (!currentQuestion) return;
    if (currentQuestion.id === "T1") setTriagemFiliado(val);
    else if (currentQuestion.id === "T2") setTriagemRegiao(val);
    else {
      setAnswers((prev) => ({ ...prev, [currentQuestion!.id]: val }));
    }
    setSubmitError(null);
  };

  // Suporte a ditado por voz via Web Speech API
  const toggleVoiceRecording = () => {
    if (typeof window === "undefined") return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("O ditado nativo do navegador não é suportado neste dispositivo. Utilize o microfone do próprio teclado do seu smartphone.");
      return;
    }

    if (isListening) {
      if (recognitionRef.current) recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = "pt-BR";
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => setIsListening(false);

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        const currentText = getCurrentAnswer();
        const updated = currentText ? `${currentText} ${transcript}` : transcript;
        setAnswerValue(updated);
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (e) {
      console.error("Falha ao iniciar microfone:", e);
      setIsListening(false);
    }
  };

  // Avança para próxima pergunta ou submete
  const handleNext = async () => {
    if (currentStage === -1) {
      if (statusPesquisa !== "aberta") {
        setSubmitError("A coleta de campo da Pesquisa Pública está fechada ou aguardando liberação.");
        return;
      }
      setSubmitError(null);
      setCurrentStage(0);
      return;
    }

    if (currentStage === 0) {
      if (!triagemFiliado) {
        setSubmitError("Selecione se o entrevistado é pastor filiado à Convenção.");
        return;
      }
      setSubmitError(null);
      setCurrentStage(1);
      return;
    }

    if (currentStage === 1) {
      if (!triagemRegiao.trim()) {
        setSubmitError("Informe a região do ministro ou selecione 'Não informado'.");
        return;
      }
      setSubmitError(null);
      setCurrentStage(2);
      return;
    }

    if (currentStage < totalStages - 1) {
      setCurrentStage((prev) => prev + 1);
      setSubmitError(null);
      return;
    }

    // Submissão oficial vinculada via backend
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const token = submissionToken || crypto.randomUUID();

      const payload = {
        submission_token: token,
        t1_pastor_filiado: triagemFiliado,
        t2_regiao: triagemRegiao.trim() || "NÃO INFORMADO",
        respostas: answers,
      };

      const res = await fetch("/api/pesquisa/publica", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();

      if (!res.ok) {
        setSubmitError(resData.error || "Falha ao registrar entrevista no servidor.");
        return;
      }

      if (entrevistador && resData.total_entrevistas) {
        setEntrevistador((prev) => prev ? { ...prev, total_entrevistas: resData.total_entrevistas } : null);
      }

      setIsCompleted(true);
    } catch (err: any) {
      console.error("Exceção na submissão da pesquisa pública:", err);
      setSubmitError("Erro de comunicação com o servidor. Nenhuma resposta foi perdida.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrev = () => {
    if (currentStage > -1) {
      setCurrentStage((prev) => prev - 1);
      setSubmitError(null);
    }
  };

  // Resetar para realizar nova entrevista com a mesma sessão do entrevistador
  const handleNovaEntrevista = () => {
    setTriagemFiliado("");
    setTriagemRegiao("");
    setAnswers({});
    setCurrentStage(-1);
    setIsCompleted(false);
    setSubmitError(null);
    setSubmissionToken(crypto.randomUUID());
  };

  // TELA DE CARREGAMENTO INICIAL
  if (authChecking) {
    return (
      <main className="min-h-screen min-h-[100dvh] bg-[#591013] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-[#FFF9F0]">
          <Loader2 className="w-8 h-8 animate-spin text-[#FFD666]" />
          <span className="text-sm font-semibold tracking-wide">Carregando módulo de campo...</span>
        </div>
      </main>
    );
  }

  // TELA DE LOGIN DO ENTREVISTADOR (MOBILE-FIRST)
  if (!entrevistador) {
    return (
      <main className="relative w-full min-h-screen min-h-[100dvh] bg-[#591013] flex items-center justify-center p-4 sm:p-6 select-none overflow-y-auto">
        <div className="relative w-full max-w-[440px] bg-[#FFF9F0] border-[3px] border-[#D8BC86] rounded-[24px] sm:rounded-[30px] p-6 sm:p-8 shadow-2xl my-auto">
          
          <div className="text-center mb-6">
            <div className="w-16 h-16 rounded-full bg-[#800020] text-[#FFD666] border-2 border-[#D8BC86] flex items-center justify-center mx-auto mb-3 shadow-md">
              <KeyRound className="w-8 h-8" />
            </div>
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-[#800020] block mb-1">
              COMIEADEPA • AGO 2026
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-[#591013]">
              Acesso da Equipe de Campo
            </h1>
            <p className="text-xs text-[#6B5A5C] mt-1.5 leading-relaxed">
              Digite o seu código individual de entrevistador para iniciar a coleta de entrevistas.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-[#800020] mb-1.5">
                Código de Acesso Individual:
              </label>
              <input
                type="text"
                value={codigoLogin}
                onChange={(e) => setCodigoLogin(e.target.value.toUpperCase())}
                placeholder="Ex: ENT-XXXX"
                className="w-full p-4 bg-white border-2 border-[#D8BC86] rounded-xl text-center text-[#591013] font-mono font-bold text-xl uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-[#800020] placeholder-[#A0888B]"
                autoFocus
              />
            </div>

            {loginError && (
              <div className="p-3 bg-red-100 border border-red-300 rounded-xl text-red-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading || !codigoLogin.trim()}
              className="w-full py-4 bg-gradient-to-r from-[#800020] via-[#591013] to-[#800020] text-[#FFF9F0] font-bold text-base rounded-xl shadow-lg border border-[#D8BC86] hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Validando acesso...</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-5 h-5 text-[#FFD666]" />
                  <span>Acessar Pesquisa Pública</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-[#EAE0D0] text-center">
            <Link href="/" className="text-xs text-[#800020] font-bold hover:underline">
              ← Retornar à Tela Inicial da Plenária
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // TELA DE CONCLUSÃO / NOVA ENTREVISTA
  if (isCompleted) {
    return (
      <main className="relative w-full min-h-screen min-h-[100dvh] bg-[#591013] flex items-center justify-center p-4 sm:p-6 select-none overflow-y-auto">
        <div className="relative w-full max-w-[560px] bg-[#FFF9F0] border-[3px] sm:border-[4px] border-[#D8BC86] rounded-[24px] sm:rounded-[30px] p-6 sm:p-10 shadow-2xl text-center my-auto">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#800020] text-white border-2 border-[#C79C3B] flex items-center justify-center mx-auto mb-4 shadow-md">
            <CheckCircle2 className="w-10 h-10 sm:w-12 sm:h-12 text-[#FFD666]" />
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#F4E8D1] text-[#800020] text-xs font-bold rounded-full border border-[#D8BC86] mb-3">
            <span>Entrevistador: <strong>{entrevistador.nome}</strong></span>
            <span>•</span>
            <span>Total: <strong>{entrevistador.total_entrevistas}</strong></span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#800020] mb-2">
            Entrevista Registrada!
          </h1>

          <p className="text-[#5C3D42] text-sm sm:text-base mb-6 leading-relaxed max-w-lg mx-auto">
            A gravação foi confirmada com sucesso no servidor e vinculada ao seu código com total preservação do anonimato do ministro entrevistado.
          </p>

          <div className="flex flex-col gap-3">
            <button
              onClick={handleNovaEntrevista}
              className="w-full py-4 bg-gradient-to-r from-[#800020] via-[#591013] to-[#800020] text-[#FFF9F0] font-bold text-lg rounded-xl shadow-lg border border-[#D8BC86] hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5 text-[#FFD666]" />
              Iniciar Próxima Entrevista
            </button>

            <button
              onClick={handleLogout}
              className="w-full py-3 bg-[#EFE3C3] text-[#591013] font-semibold text-sm rounded-xl border border-[#D8BC86] hover:bg-[#E5D5AE] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sair da Conta do Entrevistador
            </button>
          </div>
        </div>
      </main>
    );
  }

  // TELA 0: ABORDAGEM AO ENTREVISTADOR (STAGE -1)
  if (currentStage === -1) {
    return (
      <main className="relative w-full min-h-screen min-h-[100dvh] bg-[#591013] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        <div className="relative w-full max-w-[560px] bg-[#FFF9F0] border-[3px] sm:border-[4px] border-[#D8BC86] rounded-[24px] sm:rounded-[30px] p-6 sm:p-10 shadow-2xl my-auto">
          
          <div className="flex items-center justify-between pb-4 border-b border-[#EAD8B8] mb-5">
            <div>
              <span className="font-extrabold text-[#800020] text-sm uppercase tracking-wide block">
                {entrevistador.nome}
              </span>
              <span className="text-xs text-[#6B5A5C]">
                Código: <strong className="font-mono">{entrevistador.codigo_visivel}</strong> • {entrevistador.total_entrevistas} entrevista(s)
              </span>
            </div>
            
            <button
              onClick={handleLogout}
              title="Trocar Entrevistador"
              className="p-2 text-[#800020] hover:bg-[#800020]/10 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <div className="mb-6 bg-[#FDF5E6] border border-[#D8BC86] rounded-2xl p-5 shadow-inner">
            <div className="flex items-center gap-2 text-[#800020] font-bold text-xs uppercase tracking-wider mb-2">
              <Volume2 className="w-4 h-4 text-[#C79C3B]" />
              Roteiro de Abordagem do Entrevistador
            </div>
            <blockquote className="text-[#3A1015] font-serif text-lg sm:text-xl italic leading-snug border-l-4 border-[#800020] pl-4 my-2">
              “Bom dia, pastor! Estamos ouvindo os ministros aqui na Convenção, é rapidinho e ninguém se identifica. O senhor pode ajudar?”
            </blockquote>
            <p className="text-xs text-[#6B5A5C] mt-3">
              Entrevista anônima, sem gravação de dados pessoais ou localização. Você pode digitar ou usar o microfone do teclado para ditar as respostas abertas.
            </p>
          </div>

          {submitError && (
            <div className="p-3 mb-4 bg-red-100 border border-red-300 rounded-xl text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="space-y-3 mb-6 text-sm text-[#4A2D30]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#20BB11] shrink-0 mt-0.5" />
              <span><strong>Anônimo:</strong> Nenhuma informação de identidade é solicitada ou armazenada.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Mic className="w-5 h-5 text-[#C79C3B] shrink-0 mt-0.5" />
              <span><strong>Ditado por Voz:</strong> Utilize o recurso de microfone do teclado do celular para capturar relatos com agilidade.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <UserX className="w-5 h-5 text-[#800020] shrink-0 mt-0.5" />
              <span><strong>Respeito à Vontade:</strong> Se o pastor não quiser responder uma pergunta específica, registre a opção de recusa sem inventar conteúdo.</span>
            </div>
          </div>

          {statusPesquisa !== "aberta" ? (
            <div className="text-center p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-semibold mb-2">
              A coleta de campo está no momento com status "{statusPesquisa === "aguardando" ? "Aguardando Liberação" : "Encerrada"}".
            </div>
          ) : null}

          <button
            onClick={() => {
              if (statusPesquisa !== "aberta") {
                setSubmitError("A coleta de campo não está aberta no momento.");
                return;
              }
              setSubmitError(null);
              setCurrentStage(0);
            }}
            disabled={statusPesquisa !== "aberta"}
            className="w-full py-4 bg-gradient-to-r from-[#800020] via-[#591013] to-[#800020] text-[#FFF9F0] font-bold text-lg rounded-xl shadow-lg border border-[#D8BC86] hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {statusPesquisa === "aberta" ? (
              <>
                <span>Iniciar Entrevista</span>
                <ArrowRight className="w-5 h-5 text-[#FFD666]" />
              </>
            ) : (
              <span>Aguardando Liberação da Coleta</span>
            )}
          </button>
        </div>
      </main>
    );
  }

  // TELAS DO QUESTIONÁRIO (STAGES 0 A 14)
  const isTriagem = currentQuestion?.tipo === "triagem";
  const currentVal = getCurrentAnswer();

  return (
    <main className="relative w-full min-h-screen min-h-[100dvh] bg-[#591013] flex flex-col justify-between p-3 sm:p-6 overflow-y-auto">
      
      {/* CABEÇALHO */}
      <div className="w-full max-w-[620px] mx-auto pt-2 pb-3">
        <div className="flex items-center justify-between text-white mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-[#FFD666] border border-[#FFD666]/30">
              {isTriagem ? "Triagem" : `Pergunta ${currentQuestion?.numero} de ${PUBLIC_SURVEY_QUESTIONS.length}`}
            </span>
            <span className="text-xs text-white/70 hidden sm:inline">{entrevistador.nome}</span>
          </div>

          <div className="text-xs font-bold text-[#FFD666]">
            {progressPercent}%
          </div>
        </div>

        {/* BARRA DE PROGRESSO */}
        <div className="w-full h-2 bg-black/30 rounded-full overflow-hidden border border-[#D8BC86]/30">
          <div
            className="h-full bg-gradient-to-r from-[#FFD666] via-[#C79C3B] to-[#FFD666] transition-all duration-300 rounded-full"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* CARD PRINCIPAL DA PERGUNTA */}
      <div className="w-full max-w-[620px] mx-auto bg-[#FFF9F0] border-[2px] sm:border-[3px] border-[#D8BC86] rounded-[22px] sm:rounded-[28px] p-5 sm:p-8 shadow-2xl flex-1 flex flex-col justify-between my-auto">
        
        <div>
          {/* TÍTULO DA PERGUNTA */}
          <div className="mb-4">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#800020] block mb-1">
              {currentQuestion?.subtitulo}
            </span>
            <h2 className="text-lg sm:text-2xl font-black text-[#591013] leading-snug">
              {currentQuestion?.pergunta}
            </h2>
          </div>

          {/* ÁREA DE RESPOSTA CONFORME O FORMATO */}
          {currentQuestion?.formato === "unica_escolha" && currentQuestion.opcoes && (
            <div className="grid grid-cols-1 gap-2.5 sm:gap-3 my-4">
              {currentQuestion.opcoes.map((opt) => {
                const isSelected = currentVal === opt.valor;
                return (
                  <button
                    key={opt.valor}
                    type="button"
                    onClick={() => setAnswerValue(opt.valor)}
                    className={`w-full p-4 rounded-xl text-left font-bold text-base sm:text-lg border transition-all flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? "bg-[#800020] text-[#FFF9F0] border-[#800020] shadow-md ring-2 ring-[#C79C3B]"
                        : "bg-white text-[#4A2D30] border-[#E0D0B8] hover:border-[#800020]/40"
                    }`}
                  >
                    <span>{opt.rotulo}</span>
                    <div
                      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                        isSelected
                          ? "border-[#FFD666] bg-[#FFD666] text-[#800020]"
                          : "border-[#C0B098] bg-transparent"
                      }`}
                    >
                      {isSelected && <Check className="w-4 h-4 stroke-[3]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {currentQuestion?.formato === "texto" && (
            <div className="my-4">
              <label className="block text-xs font-bold uppercase text-[#800020] mb-2">
                Informe a região pastoral do ministro:
              </label>
              <input
                type="text"
                value={currentVal}
                onChange={(e) => setAnswerValue(e.target.value)}
                placeholder="Ex: Região Metropolitana, Santarém, Marabá, etc."
                className="w-full p-4 bg-white border-2 border-[#D8BC86] rounded-xl text-[#3A1015] font-semibold text-base sm:text-lg focus:outline-none focus:ring-2 focus:ring-[#800020] placeholder-[#A0888B]"
              />
            </div>
          )}

          {currentQuestion?.formato === "aberta" && (
            <div className="my-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold uppercase text-[#800020]">
                  Relato do ministro (Texto ou Ditado):
                </label>

                {currentQuestion.dicaDitado && (
                  <button
                    type="button"
                    onClick={toggleVoiceRecording}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                      isListening
                        ? "bg-red-600 text-white border-red-700 animate-pulse"
                        : "bg-[#EFE3C3] text-[#800020] border-[#D8BC86] hover:bg-[#E5D5AE]"
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    {isListening ? "Ouvindo..." : "Ditar Resposta"}
                  </button>
                )}
              </div>

              <textarea
                value={currentVal}
                onChange={(e) => setAnswerValue(e.target.value)}
                rows={4}
                placeholder="Escreva a resposta do pastor com suas palavras ou dite pelo microfone do aparelho..."
                className="w-full p-3.5 bg-white border-2 border-[#D8BC86] rounded-xl text-[#3A1015] text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-[#800020] placeholder-[#A0888B] leading-relaxed resize-none"
              />

              <div className="text-[11px] text-[#7A6064] mt-1 flex items-center justify-between">
                <span>Dica: Você também pode usar a tecla de microfone do teclado do seu celular.</span>
                <span>{currentVal.length} caracteres</span>
              </div>
            </div>
          )}

          {/* BOTÃO PARA REGISTRAR RECUSA OU NÃO QUIS RESPONDER */}
          {currentQuestion?.permiteRecusa && (
            <div className="mt-2 pt-2 border-t border-[#EAE0D0] flex justify-end">
              <button
                type="button"
                onClick={() => setAnswerValue("NÃO QUIS RESPONDER")}
                className="text-xs text-[#8C3A40] hover:text-[#591013] underline font-medium cursor-pointer"
              >
                Registrar "Não quis responder / Sem resposta"
              </button>
            </div>
          )}

          {/* FEEDBACK DE ERRO */}
          {submitError && (
            <div className="mt-3 p-3 bg-red-100 border border-red-300 rounded-xl text-red-800 text-xs sm:text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        {/* BOTÕES DE NAVEGAÇÃO */}
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#EAE0D0] mt-4">
          <button
            type="button"
            onClick={handlePrev}
            className="px-4 py-3 bg-[#EFE3C3] text-[#591013] font-bold text-sm rounded-xl border border-[#D8BC86] hover:bg-[#E5D5AE] active:scale-[0.98] transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Anterior
          </button>

          <button
            type="button"
            onClick={handleNext}
            disabled={isSubmitting}
            className="flex-1 py-3.5 bg-gradient-to-r from-[#800020] via-[#591013] to-[#800020] text-[#FFF9F0] font-bold text-base rounded-xl shadow-md border border-[#D8BC86] hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <span>Salvando entrevista...</span>
            ) : currentStage === totalStages - 1 ? (
              <>
                <CheckCircle2 className="w-5 h-5 text-[#FFD666]" />
                Finalizar Entrevista
              </>
            ) : (
              <>
                Próxima
                <ArrowRight className="w-4 h-4 text-[#FFD666]" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* RODAPÉ INSTITUCIONAL */}
      <div className="w-full max-w-[620px] mx-auto text-center pt-3 text-[11px] text-[#F3E5D8]/70">
        COMIEADEPA — Pesquisa Pública de Campo AGO 2026 • Registro Anônimo e Voluntário
      </div>
    </main>
  );
}
