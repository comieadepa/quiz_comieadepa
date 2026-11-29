-- ==============================================================================
-- MIGRATION: GESTÃO DE PESQUISAS INSTITUCIONAIS COMIEADEPA (LOTE 01)
-- Não destrutivo. Preserva 100% dos dados e tabelas existentes.
-- ==============================================================================

-- 1. TABELA DE CONTROLE E ESTADO DAS PESQUISAS
CREATE TABLE IF NOT EXISTS public.configuracao_pesquisas (
  id VARCHAR(50) PRIMARY KEY, -- 'plenaria' ou 'publica'
  titulo VARCHAR(120) NOT NULL,
  descricao TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando', 'aberta', 'encerrada')),
  aberta_em TIMESTAMP WITH TIME ZONE,
  encerrada_em TIMESTAMP WITH TIME ZONE,
  duracao_minutos INTEGER DEFAULT 0,
  configuracoes JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Inserção dos registros iniciais se não existirem
INSERT INTO public.configuracao_pesquisas (id, titulo, descricao, status, configuracoes)
VALUES 
  (
    'plenaria', 
    'Pesquisa de Plenária — AGO 2026', 
    'Avaliação Institucional dos Ministros da Convenção durante a Assembleia Geral Ordinária.', 
    'aberta', 
    '{"permitir_totens": true, "anonima": true, "perguntas_total": 7}'::jsonb
  ),
  (
    'publica', 
    'Pesquisa Pública de Campo', 
    'Entrevistas de campo com lideranças e comunidade eclesiástica.', 
    'aguardando', 
    '{"geolocalizacao": false, "entrevistadores_habilitados": true}'::jsonb
  )
ON CONFLICT (id) DO NOTHING;

-- 2. TABELA FUTURA PARA PESQUISA PÚBLICA (ESTRUTURA INICIAL NÃO DESTRUTIVA)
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

-- 3. SEGURANÇA E RLS
ALTER TABLE public.configuracao_pesquisas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.respostas_pesquisa_publica ENABLE ROW LEVEL SECURITY;

-- Leitura pública de status da pesquisa
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'configuracao_pesquisas' AND policyname = 'Permitir leitura pública do status da pesquisa'
  ) THEN
    CREATE POLICY "Permitir leitura pública do status da pesquisa"
      ON public.configuracao_pesquisas
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END $$;

-- Ninguém público pode alterar o status das pesquisas (apenas backend administrativo com service_role)
REVOKE INSERT, UPDATE, DELETE ON public.configuracao_pesquisas FROM anon, authenticated;
GRANT SELECT ON public.configuracao_pesquisas TO anon, authenticated;

-- Proteção da tabela pública de entrevistas
REVOKE SELECT, UPDATE, DELETE ON public.respostas_pesquisa_publica FROM anon;
