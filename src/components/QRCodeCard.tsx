"use client";

import { useState, useEffect, useRef } from "react";
import QRCode from "qrcode";
import { Copy, Check, ExternalLink, Download, QrCode as QrCodeIcon, Loader2 } from "lucide-react";

interface QRCodeCardProps {
  title: string;
  subtitle: string;
  url: string;
  badgeText: string;
  filenamePrefix: string;
}

export function QRCodeCard({
  title,
  subtitle,
  url,
  badgeText,
  filenamePrefix,
}: QRCodeCardProps) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Geração 100% local do QR Code com resolução alta
  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    QRCode.toDataURL(url, {
      width: 600, // Alta resolução (600x600) para download e impressão nítida
      margin: 2,
      color: {
        dark: "#1E293B", // Slate-800 escuro para contraste e escaneamento perfeito
        light: "#FFFFFF",
      },
      errorCorrectionLevel: "H", // Nível alto de correção de erro (High)
    })
      .then((res) => {
        if (isMounted) {
          setDataUrl(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error("Erro ao gerar QR Code local:", err);
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [url]);

  const handleCopy = async () => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error("Falha ao copiar:", err);
    }
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `QRCode_${filenamePrefix}_COMIEADEPA_AGO2026.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-6 max-w-xl mx-auto text-center">
      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#800020]/10 text-[#800020] text-xs font-bold mb-2">
          <QrCodeIcon className="w-3.5 h-3.5" />
          <span>{badgeText}</span>
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight font-serif">
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
          {subtitle}
        </p>
      </div>

      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-md flex flex-col items-center gap-5">
        {/* Container do QR Code */}
        <div className="p-3 sm:p-4 bg-slate-50 border-2 border-slate-200 rounded-2xl shadow-inner flex items-center justify-center">
          {loading ? (
            <div className="w-56 h-56 sm:w-64 sm:h-64 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-[#800020]" />
              <span className="text-xs font-medium">Gerando QR Code...</span>
            </div>
          ) : dataUrl ? (
            <img
              src={dataUrl}
              alt={`QR Code para ${url}`}
              className="w-56 h-56 sm:w-64 sm:h-64 rounded-xl object-contain shadow-xs bg-white"
            />
          ) : (
            <div className="w-56 h-56 flex items-center justify-center text-xs text-rose-500">
              Falha ao renderizar QR Code.
            </div>
          )}
        </div>

        {/* Exibição do Endereço Público Completo */}
        <div className="w-full space-y-1.5">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Endereço Público Completo
          </span>
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
            <p className="text-xs sm:text-sm font-mono font-bold text-[#800020] break-all select-all">
              {url}
            </p>
          </div>
        </div>

        {/* Barra de Ações Padronizada: Copiar, Abrir, Baixar PNG */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full pt-1">
          {/* Botão Copiar Link */}
          <button
            type="button"
            onClick={handleCopy}
            className={`w-full py-2.5 px-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
              copied
                ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50 active:scale-95"
            }`}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" />
                <span>Link copiado!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-slate-500" />
                <span>Copiar link</span>
              </>
            )}
          </button>

          {/* Botão Abrir Pesquisa */}
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
          >
            <ExternalLink className="w-4 h-4 text-[#800020]" />
            <span>Abrir pesquisa</span>
          </a>

          {/* Botão Baixar QR Code em PNG de Alta Resolução */}
          <button
            type="button"
            onClick={handleDownload}
            disabled={!dataUrl || loading}
            className="w-full py-2.5 px-3 rounded-xl bg-[#800020] hover:bg-[#600018] text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 active:scale-95"
            title="Download em PNG (600x600 px)"
          >
            <Download className="w-4 h-4 text-[#FFD666]" />
            <span>Baixar PNG</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-400">
          QR Code gerado localmente em alta resolução (600×600 px), pronto para projeção em telão, crachás ou totens.
        </p>
      </div>
    </div>
  );
}
