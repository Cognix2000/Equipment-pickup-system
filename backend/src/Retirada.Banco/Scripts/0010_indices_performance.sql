-- 0010_indices_performance.sql
-- Índices identificados na auditoria de queries (dez/2026).
-- Nenhum bloqueia leitura/escrita: CREATE INDEX CONCURRENTLY não é necessário aqui
-- porque as migrações rodam antes do primeiro acesso em produção.

-- 1. evento_ordem por ordem_id
--    Usado em: histórico da ordem (ObterOrdem), ResumoDoTecnico, fotos da retirada.
--    Sem este índice, cada leitura de histórico faz seq scan em toda a tabela.
CREATE INDEX IF NOT EXISTS evento_ordem_ordem_idx
    ON retirada.evento_ordem (ordem_id);

-- 2. ordem por carencia_ate (apenas ordens abertas)
--    Usado em: ListarOrdens, que ordena por carencia_ate sem índice hoje.
--    Índice parcial: apenas ordens com encerrada_em IS NULL entram na listagem.
CREATE INDEX IF NOT EXISTS ordem_carencia_idx
    ON retirada.ordem (carencia_ate)
    WHERE encerrada_em IS NULL;

-- 3. repasse_credito por creditado_em
--    Usado em: FolhaDoMes, que filtra por intervalo de datas no creditado_em.
CREATE INDEX IF NOT EXISTS repasse_credito_creditado_idx
    ON retirada.repasse_credito (creditado_em);

-- 4. resgate por (situacao, solicitado_em)
--    Usado em: ConciliacaoDeResgates, que faz polling de resgates pendentes por prazo.
--    Índice parcial: só os status que a rotina consulta (solicitado, enviado).
CREATE INDEX IF NOT EXISTS resgate_situacao_solicitado_idx
    ON retirada.resgate (solicitado_em)
    WHERE situacao IN ('solicitado', 'enviado');
