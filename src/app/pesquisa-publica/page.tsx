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
  ClipboardList,
  Info,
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
        console.error("Erro na verificação de sessão/status:", err);
      } finally {
        setAuthChecking(false);
      }
    };

    checkSessionAndStatus();
  }, []);

  // 2. Configura Speech Recognition no cliente se disponível
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.lang = "pt-BR";

        recognition.onresult = (event: any) => {
          let finalTranscript = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
              finalTranscript += event.results[i][0].transcript + " ";
            }
          }
          if (finalTranscript.trim()) {
            handleVoiceAppend(finalTranscript.trim());
          }
        };

        recognition.onerror = () => {
          setIsListening(false);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;

        return () => {
          try {
            recognition.stop();
          } catch {
            // Ignora erro caso já esteja parado
          }
          setIsListening(false);
        };
      }
    }
  }, [currentStage]);

  const toggleVoiceRecording = () => {
    if (!recognitionRef.current) {
      alert("O seu navegador não possui suporte ao recurso de voz nativo. Use o teclado.");
      return;
    }

    if (isListening) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignora caso já tenha sido encerrado
      }
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch (e) {
        console.error(e);
        setIsListening(false);
      }
    }
  };

  const handleVoiceAppend = (text: any) => {
    if (currentStage >= 2 && currentStage <= 14) {
      const qIndex = currentStage - 2;
      const question = PUBLIC_SURVEY_QUESTIONS[qIndex];
      if (question) {
        setAnswers((prev) => {
          const old = prev[question.id] || "";
          // Adiciona ou substitui com base no contexto
          return {
            ...prev,
            [question.id]: old ? `${old} ${text}`.trim() : text.trim(),
          };
        });
      }
    }
  };

  // Login do Entrevistador
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoLogin.trim()) return;

    setLoginLoading(true);
    setLoginError(null);

    try {
      const res = await fetch("/api/entrevistador/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo: codigoLogin.trim().toUpperCase() }),
      });

      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Código de entrevistador inválido ou inativo.");
        return;
      }

      setEntrevistador(data.entrevistador);
      setCodigoLogin("");
    } catch (err: any) {
      setLoginError("Erro de comunicação com o servidor.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/entrevistador/auth", { method: "DELETE" });
      setEntrevistador(null);
      setCurrentStage(-1);
    } catch (err) {
      console.error("Erro ao encerrar sessão:", err);
    }
  };

  // Dados da etapa atual
  const totalStages = 2 + PUBLIC_SURVEY_QUESTIONS.length; // 2 triagens + 13 perguntas = 15 etapas
  const progressPercent = currentStage < 0 ? 0 : Math.round(((currentStage + 1) / totalStages) * 100);

  const getCurrentQuestion = (): {
    tipo: "triagem" | "pergunta";
    subtitulo: string;
    pergunta: string;
    formato: "unica_escolha" | "texto" | "aberta";
    opcoes?: { rotulo: string; valor: string }[];
    dicaDitado?: boolean;
    permiteRecusa?: boolean;
    campoChave: string;
    numero?: number;
  } | null => {
    if (currentStage === 0) {
      return {
        tipo: "triagem",
        subtitulo: "Triagem Obrigatória 01 / 02",
        pergunta: "O entrevistado é ministro / pastor?",
        formato: "unica_escolha",
        opcoes: [
          { rotulo: "Sim, é pastor / ministro filiado", valor: "SIM" },
          { rotulo: "Não é pastor filiado", valor: "NAO" },
        ],
        campoChave: "t1_pastor_filiado",
      };
    }

    if (currentStage === 1) {
      return {
        tipo: "triagem",
        subtitulo: "Triagem Obrigatória 02 / 02",
        pergunta: "A qual região pastoral ou município pertence o ministro?",
        formato: "texto",
        campoChave: "t2_regiao",
      };
    }

    if (currentStage >= 2 && currentStage < totalStages) {
      const qIndex = currentStage - 2;
      const q = PUBLIC_SURVEY_QUESTIONS[qIndex];
      return {
        tipo: "pergunta",
        subtitulo: q.subtitulo || `Questão ${q.numero} de ${PUBLIC_SURVEY_QUESTIONS.length}`,
        pergunta: q.pergunta,
        formato: q.formato,
        opcoes: q.opcoes,
        dicaDitado: q.dicaDitado,
        permiteRecusa: q.permiteRecusa,
        campoChave: q.id,
        numero: q.numero,
      };
    }

    return null;
  };

  const currentQuestion = getCurrentQuestion();

  // Manipulador de valor atual
  const getCurrentAnswer = (): string => {
    if (!currentQuestion) return "";
    if (currentStage === 0) return triagemFiliado;
    if (currentStage === 1) return triagemRegiao;
    return answers[currentQuestion.campoChave] || "";
  };

  const setAnswerValue = (val: string) => {
    if (!currentQuestion) return;
    if (currentStage === 0) {
      setTriagemFiliado(val);
    } else if (currentStage === 1) {
      setTriagemRegiao(val);
    } else {
      setAnswers((prev) => ({
        ...prev,
        [currentQuestion.campoChave]: val,
      }));
    }
  };

  // Navegação
  const handleNext = () => {
    if (!currentQuestion) return;
    const currentVal = getCurrentAnswer().trim();

    // Validação da etapa
    if (!currentVal) {
      if (currentStage === 0) {
        setSubmitError("Selecione se o entrevistado é pastor filiado.");
      } else if (currentStage === 1) {
        setSubmitError("Informe a região pastoral do entrevistado.");
      } else {
        setSubmitError("Preencha a resposta ou selecione 'Não quis responder' para avançar.");
      }
      return;
    }

    setSubmitError(null);

    // Se concluiu a última pergunta
    if (currentStage === totalStages - 1) {
      handleSubmitSurvey();
    } else {
      setCurrentStage((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    setSubmitError(null);
    if (currentStage > -1) {
      setCurrentStage((prev) => prev - 1);
    }
  };

  // Submissão ao Backend
  const handleSubmitSurvey = async () => {
    if (!entrevistador) {
      setSubmitError("Sessão do entrevistador expirada. Faça login novamente.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const payload = {
        entrevistador_id: entrevistador.id,
        submission_token: submissionToken,
        t1_pastor_filiado: triagemFiliado,
        t2_regiao: triagemRegiao,
        respostas: answers,
      };

      const res = await fetch("/api/pesquisa/publica", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        setSubmitError(data.error || "Falha ao gravar resposta da pesquisa.");
        return;
      }

      // Atualiza total de entrevistas do entrevistador localmente
      setEntrevistador((prev) =>
        prev ? { ...prev, total_entrevistas: prev.total_entrevistas + 1 } : null
      );

      setIsCompleted(true);
    } catch (err: any) {
      setSubmitError("Erro de comunicação ao enviar formulário. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Reiniciar fluxo para o mesmo entrevistador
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
      <main className="min-h-screen min-h-[100dvh] bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-slate-700">
          <Loader2 className="w-8 h-8 animate-spin text-[#1E40AF]" />
          <span className="text-sm font-semibold tracking-wide">Carregando pesquisa de campo...</span>
        </div>
      </main>
    );
  }

  // TELA DE LOGIN DO ENTREVISTADOR (MOBILE-FIRST)
  if (!entrevistador) {
    return (
      <main className="relative w-full min-h-screen min-h-[100dvh] bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6 select-none overflow-y-auto">
        <div className="relative w-full max-w-[440px] bg-white border border-slate-200/90 rounded-[24px] sm:rounded-[28px] p-6 sm:p-8 shadow-xl shadow-slate-200/50 my-auto">
          
          <div className="text-center mb-6">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-blue-50 text-[#1E40AF] border border-blue-200 flex items-center justify-center mx-auto mb-3 shadow-xs">
              <KeyRound className="w-7 h-7 sm:w-8 sm:h-8" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#3B82F6] block mb-1">
              Coleta de Dados Presencial
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
              Pesquisa de Campo
            </h1>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Informe o seu código individual de entrevistador credenciado para iniciar a coleta.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1.5 tracking-wide">
                Código de Acesso do Entrevistador:
              </label>
              <input
                type="text"
                value={codigoLogin}
                onChange={(e) => setCodigoLogin(e.target.value.toUpperCase())}
                placeholder="Ex: ENT-XXXX"
                className="w-full p-3.5 sm:p-4 bg-slate-50/70 border border-slate-300 rounded-xl text-center text-[#0F172A] font-mono font-bold text-lg sm:text-xl uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-[#1E40AF] focus:bg-white placeholder-slate-400 transition-all"
                autoFocus
              />
            </div>

            {loginError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading || !codigoLogin.trim()}
              className="w-full py-3.5 sm:py-4 bg-[#1E40AF] hover:bg-[#1D3557] text-white font-bold text-sm sm:text-base rounded-xl shadow-md shadow-blue-900/10 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Validando acesso...</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-5 h-5" />
                  <span>Acessar Pesquisa de Campo</span>
                </>
              )}
            </button>
          </form>

          {/* NOTA DE TRANSPARÊNCIA E RESPONSABILIDADE */}
          <div className="mt-6 pt-4 border-t border-slate-100 text-center space-y-2">
            <p className="text-[11px] text-slate-400 leading-snug">
              Coleta de opinião independente para fins estatísticos e diagnósticos. A participação é voluntária e anônima.
            </p>
          </div>
        </div>
      </main>
    );
  }

  // TELA DE CONCLUSÃO / NOVA ENTREVISTA
  if (isCompleted) {
    return (
      <main className="relative w-full min-h-screen min-h-[100dvh] bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6 select-none overflow-y-auto">
        <div className="relative w-full max-w-[540px] bg-white border border-slate-200/90 rounded-[24px] sm:rounded-[28px] p-6 sm:p-10 shadow-xl text-center my-auto">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center mx-auto mb-4 shadow-xs">
            <CheckCircle2 className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-600" />
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1 bg-slate-100 text-slate-700 text-xs font-semibold rounded-full border border-slate-200 mb-3">
            <span>Entrevistador: <strong>{entrevistador.nome}</strong></span>
            <span>•</span>
            <span>Total: <strong>{entrevistador.total_entrevistas}</strong></span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight mb-2">
            Entrevista Registrada com Sucesso!
          </h1>

          <p className="text-slate-600 text-sm sm:text-base mb-6 leading-relaxed max-w-lg mx-auto">
            Os dados foram salvos no servidor com total sigilo. O registro é estritamente anônimo e vinculado exclusivamente à sua produção de campo.
          </p>

          <div className="flex flex-col gap-3">
            <button
              onClick={handleNovaEntrevista}
              className="w-full py-3.5 sm:py-4 bg-[#1E40AF] hover:bg-[#1D3557] text-white font-bold text-base sm:text-lg rounded-xl shadow-md active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5 text-blue-200" />
              Iniciar Próxima Entrevista
            </button>

            <button
              onClick={handleLogout}
              className="w-full py-3 bg-slate-100 text-slate-700 font-semibold text-sm rounded-xl border border-slate-200 hover:bg-slate-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-slate-500" />
              Encerrar Sessão do Entrevistador
            </button>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100">
            <span className="text-[11px] text-slate-400">
              Pesquisa de Campo • Coleta e Análise Estatística Independente
            </span>
          </div>
        </div>
      </main>
    );
  }

  // TELA 0: ABORDAGEM AO ENTREVISTADOR (STAGE -1)
  if (currentStage === -1) {
    return (
      <main className="relative w-full min-h-screen min-h-[100dvh] bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        <div className="relative w-full max-w-[560px] bg-white border border-slate-200/90 rounded-[24px] sm:rounded-[28px] p-6 sm:p-8 shadow-xl my-auto">
          
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
            <div>
              <span className="font-bold text-[#0F172A] text-sm uppercase tracking-wide block">
                {entrevistador.nome}
              </span>
              <span className="text-xs text-slate-500">
                Código: <strong className="font-mono text-[#1E40AF]">{entrevistador.codigo_visivel}</strong> • {entrevistador.total_entrevistas} entrevista(s) concluída(s)
              </span>
            </div>
            
            <button
              onClick={handleLogout}
              title="Trocar Entrevistador"
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <div className="mb-6 bg-blue-50/70 border border-blue-200/80 rounded-2xl p-5">
            <div className="flex items-center gap-2 text-[#1E40AF] font-bold text-xs uppercase tracking-wider mb-2">
              <Volume2 className="w-4 h-4 text-[#3B82F6]" />
              Roteiro de Abordagem Sugerido
            </div>
            <blockquote className="text-slate-800 font-sans text-base sm:text-lg italic leading-snug border-l-4 border-[#1E40AF] pl-3.5 my-2">
              “Bom dia, pastor! Estamos realizando uma pesquisa rápida de campo com ministros. Ninguém se identifica e leva apenas dois minutos. O senhor pode participar?”
            </blockquote>
            <p className="text-xs text-slate-500 mt-2.5">
              Entrevista anônima. Não há gravação de dados pessoais, telefone ou localização.
            </p>
          </div>

          {submitError && (
            <div className="p-3 mb-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="space-y-3 mb-6 text-xs sm:text-sm text-slate-600">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <span><strong>Sigilo Absoluto:</strong> Nenhuma informação de identidade individual é solicitada ou gravada.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Mic className="w-5 h-5 text-[#3B82F6] shrink-0 mt-0.5" />
              <span><strong>Ditado por Voz:</strong> É possível ditar as respostas abertas usando o microfone do aparelho ou teclado.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <UserX className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
              <span><strong>Respeito à Vontade:</strong> Caso o entrevistado prefira não opinar em um item, registre a opção de recusa sem inventar conteúdo.</span>
            </div>
          </div>

          {statusPesquisa !== "aberta" ? (
            <div className="text-center p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-semibold mb-3">
              A coleta de campo está com status "{statusPesquisa === "aguardando" ? "Aguardando Liberação" : "Encerrada"}".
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
            className="w-full py-3.5 sm:py-4 bg-[#1E40AF] hover:bg-[#1D3557] text-white font-bold text-base sm:text-lg rounded-xl shadow-md active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {statusPesquisa === "aberta" ? (
              <>
                <span>Iniciar Entrevista</span>
                <ArrowRight className="w-5 h-5 text-blue-200" />
              </>
            ) : (
              <span>Aguardando Liberação da Coleta</span>
            )}
          </button>

          {/* RODAPÉ DISCRETO */}
          <div className="mt-5 pt-3 border-t border-slate-100 text-center">
            <span className="text-[11px] text-slate-400">
              Pesquisa de Campo • Finalidade exclusivamente estatística e diagnóstica
            </span>
          </div>
        </div>
      </main>
    );
  }

  // TELAS DO QUESTIONÁRIO (STAGES 0 A 14)
  const isTriagem = currentQuestion?.tipo === "triagem";
  const currentVal = getCurrentAnswer();

  return (
    <main className="relative w-full min-h-screen min-h-[100dvh] bg-[#F8FAFC] flex flex-col justify-between p-3 sm:p-6 overflow-y-auto">
      
      {/* CABEÇALHO COM TÍTULO NEUTRO E BARRA DE PROGRESSO */}
      <div className="w-full max-w-[620px] mx-auto pt-1 pb-3">
        <div className="flex items-center justify-between text-slate-700 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-100 text-[#1E40AF] border border-blue-200">
              {isTriagem ? "Triagem" : `Questão ${currentQuestion?.numero} de ${PUBLIC_SURVEY_QUESTIONS.length}`}
            </span>
            <span className="text-xs text-slate-500 hidden sm:inline font-medium">Pesquisa de Campo</span>
          </div>

          <div className="text-xs font-bold font-mono text-[#1E40AF]">
            {progressPercent}%
          </div>
        </div>

        {/* BARRA DE PROGRESSO EM TONS AZUIS */}
        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#3B82F6] to-[#1E40AF] transition-all duration-300 rounded-full"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* CARD PRINCIPAL DA PERGUNTA */}
      <div className="w-full max-w-[620px] mx-auto bg-white border border-slate-200/90 rounded-[22px] sm:rounded-[28px] p-5 sm:p-8 shadow-xl shadow-slate-200/50 flex-1 flex flex-col justify-between my-auto">
        
        <div>
          {/* TÍTULO E SUBTÍTULO */}
          <div className="mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-[#3B82F6] block mb-1">
              {currentQuestion?.subtitulo}
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] leading-snug">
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
                    className={`w-full p-3.5 sm:p-4 rounded-xl text-left font-semibold text-sm sm:text-base border transition-all flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? "bg-blue-50/80 text-[#1E40AF] border-[#1E40AF] shadow-xs ring-2 ring-blue-500/30"
                        : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
                    }`}
                  >
                    <span>{opt.rotulo}</span>
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        isSelected
                          ? "border-[#1E40AF] bg-[#1E40AF] text-white"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {currentQuestion?.formato === "texto" && (
            <div className="my-4">
              <label className="block text-xs font-bold uppercase text-slate-700 mb-2">
                Informe a região pastoral ou município:
              </label>
              <input
                type="text"
                value={currentVal}
                onChange={(e) => setAnswerValue(e.target.value)}
                placeholder="Ex: Região Metropolitana, Santarém, Marabá, etc."
                className="w-full p-3.5 sm:p-4 bg-slate-50 border border-slate-300 rounded-xl text-[#0F172A] font-medium text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-[#1E40AF] focus:bg-white placeholder-slate-400"
              />
            </div>
          )}

          {currentQuestion?.formato === "aberta" && (
            <div className="my-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold uppercase text-slate-700">
                  Relato do entrevistado (Texto ou Ditado):
                </label>

                {currentQuestion.dicaDitado && (
                  <button
                    type="button"
                    onClick={toggleVoiceRecording}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                      isListening
                        ? "bg-rose-600 text-white border-rose-700 animate-pulse"
                        : "bg-blue-50 text-[#1E40AF] border-blue-200 hover:bg-blue-100"
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    {isListening ? "Parar Transcrição" : "Iniciar Transcrição"}
                  </button>
                )}
              </div>

              <textarea
                value={currentVal}
                onChange={(e) => setAnswerValue(e.target.value)}
                rows={4}
                placeholder="Escreva a resposta com suas palavras ou dite usando o microfone..."
                className="w-full p-3.5 bg-slate-50 border border-slate-300 rounded-xl text-[#0F172A] text-sm focus:outline-none focus:ring-2 focus:ring-[#1E40AF] focus:bg-white placeholder-slate-400 leading-relaxed resize-none"
              />

              <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between">
                <span>Dica: Também é possível utilizar o microfone do teclado do celular.</span>
                <span>{currentVal.length} caracteres</span>
              </div>
            </div>
          )}

          {/* BOTÃO PARA REGISTRAR RECUSA OU NÃO QUIS RESPONDER */}
          {currentQuestion?.permiteRecusa && (
            <div className="mt-2 pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setAnswerValue("NÃO QUIS RESPONDER")}
                className="text-xs text-slate-500 hover:text-slate-800 underline font-medium cursor-pointer"
              >
                Registrar "Não quis responder / Sem resposta"
              </button>
            </div>
          )}

          {/* FEEDBACK DE ERRO */}
          {submitError && (
            <div className="mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs sm:text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        {/* BOTÕES DE NAVEGAÇÃO */}
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100 mt-4">
          <button
            type="button"
            onClick={handlePrev}
            className="px-4 py-3 bg-slate-100 text-slate-700 font-semibold text-sm rounded-xl border border-slate-200 hover:bg-slate-200 active:scale-[0.98] transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Anterior
          </button>

          <button
            type="button"
            onClick={handleNext}
            disabled={isSubmitting}
            className="flex-1 py-3.5 bg-[#1E40AF] hover:bg-[#1D3557] text-white font-bold text-sm sm:text-base rounded-xl shadow-md shadow-blue-900/10 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <span>Salvando entrevista...</span>
            ) : currentStage === totalStages - 1 ? (
              <>
                <CheckCircle2 className="w-5 h-5" />
                Finalizar Entrevista
              </>
            ) : (
              <>
                Próxima
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* RODAPÉ NEUTRO E TRANSPARENTE */}
      <div className="w-full max-w-[620px] mx-auto text-center pt-3 pb-1 text-[11px] text-slate-400">
        Pesquisa de Campo • Coleta de Opinião e Estatística Aplicada • Respostas Anônimas e Voluntárias
      </div>
    </main>
  );
}
