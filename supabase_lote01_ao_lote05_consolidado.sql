-- ==============================================================================
-- MIGRATION CONSOLIDADA DEFINITIVA: LOTES 01, 02, 03, 04 & 05
-- COMIEADEPA — ASSEMBLEIA GERAL ORDINÁRIA (AGO 2026)
-- Blindagem Total: Submissão EXCLUSIVA via Backend Autorizado (service_role).
-- Revogação completa de INSERT direto para anon e authenticated no Supabase.
-- Emissão e consumo transacional de tokens de início com idempotência.
-- Preservação total de dados históricos e integridade referencial.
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
  expira_em TIMESTAMP WITH TIME ZONE,
  duracao_minutos INTEGER DEFAULT 0,
  tolerancia_minutos INTEGER DEFAULT 2,
  prorrogada_em TIMESTAMP WITH TIME ZONE,
  prorrogacoes_count INTEGER DEFAULT 0,
  configuracoes JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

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
-- 2. TABELA DE CADASTRO DE ENTREVISTADORES (CÓDIGOS PROTEGIDOS POR HASH)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.entrevistadores (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  codigo_acesso_hash VARCHAR(128) NOT NULL UNIQUE,
  codigo_visivel VARCHAR(20) NOT NULL,
  nome_completo VARCHAR(150) NOT NULL,
  telefone VARCHAR(30),
  ativo BOOLEAN DEFAULT true NOT NULL,
  total_entrevistas INTEGER DEFAULT 0 NOT NULL,
  ultima_entrevista_em TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_entrevistadores_hash ON public.entrevistadores (codigo_acesso_hash);
CREATE INDEX IF NOT EXISTS idx_entrevistadores_ativo ON public.entrevistadores (ativo);

-- ------------------------------------------------------------------------------
-- 3. TABELA OFICIAL DA PLENÁRIA (respostas_pesquisa_oficial)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.respostas_pesquisa_oficial (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  submission_token UUID UNIQUE NOT NULL,
  regiao VARCHAR(120) NOT NULL CHECK (char_length(trim(regiao)) > 0),
  totem_id VARCHAR(50) DEFAULT 'totem_geral',
  q1_gestao_nota INTEGER NOT NULL CHECK (q1_gestao_nota >= 0 AND q1_gestao_nota <= 10),
  q2_dificuldade_igrejas VARCHAR(50) NOT NULL,
  q3_demandas_regiao VARCHAR(50) NOT NULL,
  q4_prestacao_contas VARCHAR(50) NOT NULL,
  q5_amparo_ministerial VARCHAR(50) NOT NULL,
  q6_frequencia_visitas VARCHAR(50) NOT NULL,
  q7_formacao_teologica VARCHAR(50) NOT NULL,
  q8_comentario_livre TEXT,
  respostas_completas JSONB NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pesquisa_oficial_submission_token ON public.respostas_pesquisa_oficial (submission_token);
CREATE INDEX IF NOT EXISTS idx_pesquisa_oficial_created_at ON public.respostas_pesquisa_oficial (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pesquisa_oficial_regiao ON public.respostas_pesquisa_oficial (regiao);
CREATE INDEX IF NOT EXISTS idx_pesquisa_oficial_nota ON public.respostas_pesquisa_oficial (q1_gestao_nota);

-- ------------------------------------------------------------------------------
-- 4. TABELA DE RESPOSTAS DA PESQUISA PÚBLICA DE CAMPO
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.respostas_pesquisa_publica (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  submission_token UUID UNIQUE NOT NULL,
  entrevistador_id UUID REFERENCES public.entrevistadores(id) ON DELETE SET NULL,
  t1_pastor_filiado VARCHAR(20) NOT NULL,
  t2_regiao TEXT NOT NULL,
  q6_cobranca_candidato VARCHAR(30),
  q8_chapa2_espaco VARCHAR(30),
  q11_limite_mandatos VARCHAR(30),
  q12_apoia_continuidade VARCHAR(30),
  q1_momento_convencao TEXT,
  q2_falta_regiao TEXT,
  q3_espaco_ou_proximidade TEXT,
  q4_parentes_funcoes TEXT,
  q5_igreja_politica TEXT,
  q7_candidato_enfraquece_imagem TEXT,
  q9_chapa2_uniao_desconforto TEXT,
  q10_liberdade_discordar TEXT,
  q13_recado_presidente TEXT,
  respostas_completas JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_respostas_publica_token ON public.respostas_pesquisa_publica (submission_token);
CREATE INDEX IF NOT EXISTS idx_respostas_publica_entrevistador ON public.respostas_pesquisa_publica (entrevistador_id);
CREATE INDEX IF NOT EXISTS idx_respostas_publica_created_at ON public.respostas_pesquisa_publica (created_at DESC);

-- ------------------------------------------------------------------------------
-- 5. TABELA DE SESSÕES / TOKENS DE INÍCIO COM VALIDAÇÃO E CONSUMO TRANSACIONAL
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sessoes_pesquisa_iniciadas (
  token UUID PRIMARY KEY,
  pesquisa_id VARCHAR(50) NOT NULL REFERENCES public.configuracao_pesquisas(id) ON DELETE CASCADE,
  iniciada_em TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  valida_ate TIMESTAMP WITH TIME ZONE NOT NULL,
  usada BOOLEAN DEFAULT false NOT NULL,
  usada_em TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_sessoes_valida_ate ON public.sessoes_pesquisa_iniciadas (valida_ate);
CREATE INDEX IF NOT EXISTS idx_sessoes_usada ON public.sessoes_pesquisa_iniciadas (token, usada);

-- ------------------------------------------------------------------------------
-- 6. TABELA DE LOGS OPERACIONAIS E AUDITORIA
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.logs_operacionais_pesquisas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  pesquisa_id VARCHAR(50) NOT NULL REFERENCES public.configuracao_pesquisas(id) ON DELETE CASCADE,
  acao VARCHAR(50) NOT NULL,
  duracao_minutos INTEGER,
  expira_em TIMESTAMP WITH TIME ZONE,
  detalhes JSONB DEFAULT '{}'::jsonb,
  executado_por VARCHAR(100) DEFAULT 'painel_gestao'
);

CREATE INDEX IF NOT EXISTS idx_logs_pesquisa_id ON public.logs_operacionais_pesquisas (pesquisa_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 7. BLINDAGEM MÁXIMA DE SEGURANÇA (CORREÇÃO OBRIGATÓRIA LOTE 05)
-- ------------------------------------------------------------------------------

-- Habilitação obrigatória de RLS em todas as tabelas
ALTER TABLE public.configuracao_pesquisas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entrevistadores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.respostas_pesquisa_oficial ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.respostas_pesquisa_publica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessoes_pesquisa_iniciadas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs_operacionais_pesquisas ENABLE ROW LEVEL SECURITY;

-- 7.1 REVOGAÇÃO TOTAL DE ACESSO DIRETO (INSERT/SELECT/UPDATE/DELETE) PARA ANON E AUTHENTICATED
-- Nenhuma inserção ou leitura pode ser feita diretamente via cliente PostgREST/Supabase.
-- Toda e qualquer inserção ocorre EXCLUSIVAMENTE pelo backend com service_role (que ignora RLS).
REVOKE ALL ON public.respostas_pesquisa_oficial FROM anon, authenticated;
REVOKE ALL ON public.respostas_pesquisa_publica FROM anon, authenticated;
REVOKE ALL ON public.sessoes_pesquisa_iniciadas FROM anon, authenticated;
REVOKE ALL ON public.entrevistadores FROM anon, authenticated;
REVOKE ALL ON public.logs_operacionais_pesquisas FROM anon, authenticated;

-- Permite estritamente SELECT no status operacional da pesquisa para atualização pública
REVOKE ALL ON public.configuracao_pesquisas FROM anon, authenticated;
GRANT SELECT ON public.configuracao_pesquisas TO anon, authenticated;

-- 7.2 LIMPEZA DE TODAS AS POLÍTICAS PERMISSIVAS OU ANTIGAS
DROP POLICY IF EXISTS "Insercao publica autorizada com validacao" ON public.respostas_pesquisa_oficial;
DROP POLICY IF EXISTS "Permitir insercao anonima oficial" ON public.respostas_pesquisa_oficial;
DROP POLICY IF EXISTS "Permitir insercao anonima durante periodo aberto" ON public.respostas_pesquisa_oficial;
DROP POLICY IF EXISTS "Permitir submissão anônima oficial" ON public.respostas_pesquisa_oficial;
DROP POLICY IF EXISTS "Permitir submissao controlada plenaria" ON public.respostas_pesquisa_oficial;
DROP POLICY IF EXISTS "Insercao controlada plenaria com tolerancia estrita" ON public.respostas_pesquisa_oficial;

DROP POLICY IF EXISTS "Insercao controlada pesquisa publica" ON public.respostas_pesquisa_publica;
DROP POLICY IF EXISTS "Permitir gerenciar sessoes ativas" ON public.sessoes_pesquisa_iniciadas;

-- 7.3 POLÍTICA EXCLUSIVA: Leitura pública somente de metadados operacionais da pesquisa
DROP POLICY IF EXISTS "Permitir leitura pública do status da pesquisa" ON public.configuracao_pesquisas;
DROP POLICY IF EXISTS "Leitura pública status da plenaria" ON public.configuracao_pesquisas;
DROP POLICY IF EXISTS "Permitir leitura pública do status das pesquisas" ON public.configuracao_pesquisas;

CREATE POLICY "Permitir leitura pública do status das pesquisas"
  ON public.configuracao_pesquisas
  FOR SELECT
  TO anon, authenticated
  USING (true);
