-- ==============================================================================
-- MIGRATION CONSOLIDADA: LOTES 01 & 02 (GESTÃO & CONTROLE OPERACIONAL DA PLENÁRIA)
-- COMIEADEPA — AGO 2026
-- Totalmente não destrutivo. Preserva 100% dos dados históricos e respostas existentes.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TABELA DE CONTROLE E CONFIGURAÇÃO DAS PESQUISAS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.configuracao_pesquisas (
  id VARCHAR(50) PRIMARY KEY, -- 'plenaria' ou 'publica'
  titulo VARCHAR(120) NOT NULL,
  descricao TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando', 'aberta', 'encerrada')),
  aberta_em TIMESTAMP WITH TIME ZONE,
  encerrada_em TIMESTAMP WITH TIME ZONE,
  expira_em TIMESTAMP WITH TIME ZONE, -- Horário de expiração automática da votação
  duracao_minutos INTEGER DEFAULT 0,  -- 0 = encerramento manual; >0 = minutos planejados
  tolerancia_minutos INTEGER DEFAULT 2, -- Tolerância para quem já iniciou
  prorrogada_em TIMESTAMP WITH TIME ZONE,
  prorrogacoes_count INTEGER DEFAULT 0,
  configuracoes JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Registros iniciais: PLENÁRIA inicia estritamente como 'aguardando' liberação
INSERT INTO public.configuracao_pesquisas (
  id, titulo, descricao, status, duracao_minutos, tolerancia_minutos, configuracoes
)
VALUES 
  (
    'plenaria', 
    'Pesquisa de Plenária — AGO 2026', 
    'Avaliação Institucional dos Ministros da Convenção durante a Assembleia Geral Ordinária.', 
    'aguardando',
    10,
    2,
    '{"permitir_totens": true, "anonima": true, "perguntas_total": 7}'::jsonb
  ),
  (
    'publica', 
    'Pesquisa Pública de Campo', 
    'Entrevistas de campo com lideranças e comunidade eclesiástica.', 
    'aguardando', 
    0,
    2,
    '{"geolocalizacao": false, "entrevistadores_habilitados": true}'::jsonb
  )
ON CONFLICT (id) DO UPDATE SET
  updated_at = timezone('utc'::text, now());

-- ------------------------------------------------------------------------------
-- 2. TABELA PARA PESQUISA PÚBLICA (ESTRUTURA INICIAL LOTE 01)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.respostas_pesquisa_publica (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  submission_token UUID UNIQUE,
  entrevistador_id VARCHAR(100),
  entrevistador_nome VARCHAR(150),
  local_entrevista VARCHAR(150),
  cidade VARCHAR(100),
  respostas JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- ------------------------------------------------------------------------------
-- 3. HISTÓRICO DE LOGS DE OPERAÇÃO DA PLENÁRIA (AUDITORIA OPERACIONAL)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.logs_operacionais_pesquisas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  pesquisa_id VARCHAR(50) NOT NULL,
  acao VARCHAR(50) NOT NULL, -- 'abertura', 'prorrogacao', 'encerramento_manual', 'encerramento_automatico'
  duracao_minutos INTEGER,
  expira_em TIMESTAMP WITH TIME ZONE,
  detalhes JSONB DEFAULT '{}'::jsonb
);

-- ------------------------------------------------------------------------------
-- 4. SEGURANÇA E POLÍTICAS RLS TEMPORAIS
-- ------------------------------------------------------------------------------
ALTER TABLE public.configuracao_pesquisas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.respostas_pesquisa_publica ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs_operacionais_pesquisas ENABLE ROW LEVEL SECURITY;

-- 4.1 Leitura pública de status operacional da pesquisa
DROP POLICY IF EXISTS "Permitir leitura pública do status da pesquisa" ON public.configuracao_pesquisas;
CREATE POLICY "Permitir leitura pública do status da pesquisa"
  ON public.configuracao_pesquisas
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 4.2 Impedir modificações públicas no controle
REVOKE INSERT, UPDATE, DELETE ON public.configuracao_pesquisas FROM anon, authenticated;
GRANT SELECT ON public.configuracao_pesquisas TO anon, authenticated;

-- 4.3 Bloqueio de inserção direta no banco fora do período autorizado
-- Atualiza a política de INSERT da tabela oficial de plenária com validação temporal no PostgreSQL
DROP POLICY IF EXISTS "Permitir insercao anonima oficial" ON public.respostas_pesquisa_oficial;
DROP POLICY IF EXISTS "Permitir insercao anonima durante periodo aberto" ON public.respostas_pesquisa_oficial;

CREATE POLICY "Permitir insercao anonima durante periodo aberto"
  ON public.respostas_pesquisa_oficial
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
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

-- 4.4 Proteção de logs e tabela pública
REVOKE ALL ON public.logs_operacionais_pesquisas FROM anon;
REVOKE SELECT, UPDATE, DELETE ON public.respostas_pesquisa_publica FROM anon;
