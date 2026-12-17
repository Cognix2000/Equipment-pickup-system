-- ADR-017: o resgate por PIX (Asaas) saiu. O financeiro paga o técnico por fora e só registra o pagamento do repasse.
-- Remove a chave PIX, o resgate e a reserva de crédito (resgate_id). O vínculo CLT/terceiro fica, só como informação.
-- Trava: se algum técnico chegou a cadastrar chave ou pedir resgate, a migração para em vez de apagar histórico de dinheiro.
SET search_path = retirada, public;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM resgate) OR EXISTS (SELECT 1 FROM chave_pix) THEN
        RAISE EXCEPTION 'Há resgates ou chaves PIX gravados. Confira os dados antes de remover (ADR-017).';
    END IF;
END $$;

-- O índice repasse_credito_livre_idx depende da coluna e some junto; o repasse_credito_aberto_idx (0005) continua.
ALTER TABLE repasse_credito DROP COLUMN resgate_id;
DROP TABLE resgate;
DROP TABLE chave_pix;
