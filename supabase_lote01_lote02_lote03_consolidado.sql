-- ==============================================================================
-- MIGRATION CONSOLIDADA DEFINITIVA: LOTES 01, 02 & 03
-- COMIEADEPA — ASSEMBLEIA GERAL ORDINÁRIA (AGO 2026)
-- Preservação total de dados históricos, idempotência e integridade referencial.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TABELA DE CONTROLE E CONFIGURAÇÃO DAS PESQUISAS (PLENÁRIA & PÚBLICA)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.configuracao_pesquisas (
  id VARCHAR(50) PRIMARY KEY, -- 'plenaria' ou 'publica'
  titulo VARCHAR(120) NOT NULL,
  descricao TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando', 'aberta', 'encerrada')),
  aberta_em TIMESTAMP WITH TIME ZONE,
  encerrada_em TIMESTAMP WITH TIME ZONE,
  expira_em TIMESTAMP WITH TIME ZONE, -- Horário de encerramento programado
  duracao_minutos INTEGER DEFAULT 0,  -- 0 = encerramento manual; >0 = minutos programados
  tolerancia_minutos INTEGER DEFAULT 2, -- Tolerância de finalização para quem iniciou
  prorrogada_em TIMESTAMP WITH TIME ZONE,
  prorrogacoes_count INTEGER DEFAULT 0,
  configuracoes JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Estado inicial: ambas as pesquisas iniciam estritamente como 'aguardando' liberação
INSERT INTO public.configuracao_pesquisas (
  id, titulo, descricao, status, duracao_minutos, tolerancia_minutos, configuracoes
)
VALUES 
  (
    'plenaria', 
    'Pesquisa de Plenária — AGO 2026', 
    'Avaliação Institucional dos Ministros durante a sessão oficial da AGO.', 
    'aguardando',
    10,
    2,
    '{"permitir_totens": true, "anonima": true, "perguntas_total": 7}'::jsonb
  ),
  (
    'publica', 
    'Pesquisa Pública de Campo — AGO 2026', 
    'Entrevistas de campo com lideranças e pastores nas dependências do evento.', 
    'aguardando', 
    0,
    5,
    '{"geolocalizacao": false, "coleta_anonima": true, "perguntas_total": 13, "triagem_total": 2}'::jsonb
  )
ON CONFLICT (id) DO UPDATE SET
  updated_at = timezone('utc'::text, now());

-- ------------------------------------------------------------------------------
-- 2. TABELA DE RESPOSTAS DA PESQUISA PÚBLICA DE CAMPO (LOTE 03)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.respostas_pesquisa_publica (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  submission_token UUID UNIQUE NOT NULL,
  
  -- Triagem
  t1_pastor_filiado VARCHAR(20) NOT NULL, -- 'sim', 'nao', 'recusou'
  t2_regiao TEXT NOT NULL,                -- Região ou 'NÃO INFORMADO'
  
  -- Perguntas Objetivas
  q6_cobranca_candidato VARCHAR(30),      -- 'sim', 'nao', 'prefere_nao_dizer', 'sem_resposta'
  q8_chapa2_espaco VARCHAR(30),           -- 'sim', 'nao', 'depende', 'sem_resposta'
  q11_limite_mandatos VARCHAR(30),        -- 'sim', 'nao', 'tanto_faz', 'sem_resposta'
  q12_apoia_continuidade VARCHAR(30),     -- 'sim', 'nao', 'indeciso', 'sem_resposta'
  
  -- Perguntas Abertas (com ditado / transcrição)
  q1_momento_convencao TEXT,
  q2_falta_regiao TEXT,
  q3_espaco_ou_proximidade TEXT,
  q4_parentes_funcoes TEXT,
  q5_igreja_politica TEXT,
  q7_candidato_enfraquece_imagem TEXT,
  q9_chapa2_uniao_desconforto TEXT,
  q10_liberdade_discordar TEXT,
  q13_recado_presidente TEXT,
  
  -- Payload completo auditável
  respostas_completas JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_respostas_publica_token ON public.respostas_pesquisa_publica (submission_token);
CREATE INDEX IF NOT EXISTS idx_respostas_publica_created_at ON public.respostas_pesquisa_publica (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_respostas_publica_filiado ON public.respostas_pesquisa_publica (t1_pastor_filiado);

-- ------------------------------------------------------------------------------
-- 3. TABELA DE SESSÕES / TOKENS DE INÍCIO COM VALIDAÇÃO TEMPORAL DE TOLERÂNCIA
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sessoes_pesquisa_iniciadas (
  token UUID PRIMARY KEY,
  pesquisa_id VARCHAR(50) NOT NULL REFERENCES public.configuracao_pesquisas(id) ON DELETE CASCADE,
  iniciada_em TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  valida_ate TIMESTAMP WITH TIME ZONE NOT NULL,
  usada BOOLEAN DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_sessoes_valida_ate ON public.sessoes_pesquisa_iniciadas (valida_ate);

-- ------------------------------------------------------------------------------
-- 4. TABELA DE LOGS OPERACIONAIS E AUDITORIA
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.logs_operacionais_pesquisas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  pesquisa_id VARCHAR(50) NOT NULL REFERENCES public.configuracao_pesquisas(id) ON DELETE CASCADE,
  acao VARCHAR(50) NOT NULL, -- 'abertura', 'prorrogacao', 'encerramento_manual', 'encerramento_automatico'
  duracao_minutos INTEGER,
  expira_em TIMESTAMP WITH TIME ZONE,
  detalhes JSONB DEFAULT '{}'::jsonb,
  executado_por VARCHAR(100) DEFAULT 'painel_gestao'
);

CREATE INDEX IF NOT EXISTS idx_logs_pesquisa_id ON public.logs_operacionais_pesquisas (pesquisa_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 5. BLINDAGEM DE ROW LEVEL SECURITY (RLS) E PRIVILÉGIOS SQL
-- ------------------------------------------------------------------------------

-- Habilita RLS em todas as tabelas
ALTER TABLE public.configuracao_pesquisas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.respostas_pesquisa_oficial ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.respostas_pesquisa_publica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessoes_pesquisa_iniciadas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs_operacionais_pesquisas ENABLE ROW LEVEL SECURITY;

-- 5.1 Permissões SQL Estritas
REVOKE ALL ON public.configuracao_pesquisas FROM anon, authenticated;
GRANT SELECT ON public.configuracao_pesquisas TO anon, authenticated;

REVOKE ALL ON public.logs_operacionais_pesquisas FROM anon, authenticated;
REVOKE ALL ON public.sessoes_pesquisa_iniciadas FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.sessoes_pesquisa_iniciadas TO anon, authenticated;

REVOKE ALL ON public.respostas_pesquisa_publica FROM anon, authenticated;
GRANT INSERT ON public.respostas_pesquisa_publica TO anon, authenticated;

REVOKE ALL ON public.respostas_pesquisa_oficial FROM anon, authenticated;
GRANT INSERT ON public.respostas_pesquisa_oficial TO anon, authenticated;

-- 5.2 Leitura Pública Apenas do Status Operacional das Pesquisas
DROP POLICY IF EXISTS "Permitir leitura pública do status da pesquisa" ON public.configuracao_pesquisas;
DROP POLICY IF EXISTS "Leitura pública status da plenaria" ON public.configuracao_pesquisas;

CREATE POLICY "Permitir leitura pública do status das pesquisas"
  ON public.configuracao_pesquisas
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 5.3 Validação de Sessões de Início (Tolerância Controlada pelo Servidor)
DROP POLICY IF EXISTS "Permitir gerenciar sessoes ativas" ON public.sessoes_pesquisa_iniciadas;
CREATE POLICY "Permitir gerenciar sessoes ativas"
  ON public.sessoes_pesquisa_iniciadas
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- 5.4 Eliminar TODAS as políticas antigas/permissivas da tabela da Plenária
DROP POLICY IF EXISTS "Insercao publica autorizada com validacao" ON public.respostas_pesquisa_oficial;
DROP POLICY IF EXISTS "Permitir insercao anonima oficial" ON public.respostas_pesquisa_oficial;
DROP POLICY IF EXISTS "Permitir insercao anonima durante periodo aberto" ON public.respostas_pesquisa_oficial;
DROP POLICY IF EXISTS "Permitir submissão anônima oficial" ON public.respostas_pesquisa_oficial;
DROP POLICY IF EXISTS "Permitir submissao controlada plenaria" ON public.respostas_pesquisa_oficial;

-- 5.5 POLÍTICA DEFINITIVA PARA PLENÁRIA: Bloqueio Temporal Estrito + Validação de Tolerância
CREATE POLICY "Insercao controlada plenaria com tolerancia estrita"
  ON public.respostas_pesquisa_oficial
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    -- Região e nota devem ser válidas
    regiao IS NOT NULL AND char_length(trim(regiao)) > 0 AND
    q1_gestao_nota >= 0 AND q1_gestao_nota <= 10 AND
    submission_token IS NOT NULL AND
    -- Bloqueio temporal rigoroso: status deve estar aberta E dentro do horário + tolerância
    EXISTS (
      SELECT 1 FROM public.configuracao_pesquisas
      WHERE id = 'plenaria'
        AND status = 'aberta'
        AND (
          expira_em IS NULL 
          OR now() <= (expira_em + (COALESCE(tolerancia_minutos, 2) || ' minutes')::interval)
        )
    )
  );

-- 5.6 POLÍTICA DEFINITIVA PARA PESQUISA PÚBLICA DE CAMPO: Bloqueio Temporal Independente
DROP POLICY IF EXISTS "Insercao controlada pesquisa publica" ON public.respostas_pesquisa_publica;

CREATE POLICY "Insercao controlada pesquisa publica"
  ON public.respostas_pesquisa_publica
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    t1_pastor_filiado IS NOT NULL AND
    submission_token IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM public.configuracao_pesquisas
      WHERE id = 'publica'
        AND status = 'aberta'
        AND (
          expira_em IS NULL 
          OR now() <= (expira_em + (COALESCE(tolerancia_minutos, 5) || ' minutes')::interval)
        )
    )
  );
