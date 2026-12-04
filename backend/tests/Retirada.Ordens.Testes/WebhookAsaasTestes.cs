using System.Text.Json;
using Retirada.Ordens.Casos;
using Retirada.Ordens.Infraestrutura.Pagamentos;
using Retirada.Ordens.Portas;
using Shouldly;

namespace Retirada.Ordens.Testes;

/// <summary>
/// Contrato dos campos que o Asaas manda nos webhooks (ADR-014).
///
/// O Asaas pode alterar o shape do JSON a qualquer momento; estes testes documentam o mínimo que
/// o sistema depende — se eles quebrarem, é sinal de que o contrato mudou e o código precisa de
/// ajuste antes de ir a produção. Rodam sem banco e sem dependências externas.
///
/// Fonte: https://docs.asaas.com/reference/webhook-de-transferencias
/// </summary>
public class WebhookAsaasTestes
{
    // ── GatewayAsaas.Ler ─────────────────────────────────────────────────────────

    /// <summary>
    /// TRANSFER_DONE: o mínimo que precisamos — id, status DONE, endToEndIdentifier e transactionReceiptUrl.
    /// Qualquer campo a mais que o Asaas mande é ignorado; se tirar um desses, o teste detecta.
    /// </summary>
    [Fact]
    public void TransferDone_extrai_id_idFimAFim_comprovante_e_marca_pago()
    {
        const string json = """
            {
              "id": "tra_000111000111000111000111000a",
              "status": "DONE",
              "value": 15.0,
              "externalReference": "0192f000-0000-7000-8000-000000000001",
              "endToEndIdentifier": "E00000000202611101200abcdefghijk",
              "transactionReceiptUrl": "https://comprovante.exemplo.invalid/1"
            }
            """;

        var transferencia = JsonDocument.Parse(json).RootElement;
        var pix = GatewayAsaas.Ler(transferencia);

        pix.GatewayId.ShouldBe("tra_000111000111000111000111000a");
        pix.Situacao.ShouldBe(SituacaoNoGateway.Pago);
        pix.IdFimAFim.ShouldBe("E00000000202611101200abcdefghijk");
        pix.ComprovanteUrl.ShouldBe("https://comprovante.exemplo.invalid/1");
        pix.MotivoFalha.ShouldBeNull();
    }

    /// <summary>
    /// TRANSFER_FAILED: precisamos do status FAILED e do failReason (vai para o técnico).
    /// </summary>
    [Fact]
    public void TransferFailed_extrai_motivo_e_marca_falhou()
    {
        const string json = """
            {
              "id": "tra_000111000111000111000111000b",
              "status": "FAILED",
              "value": 5.0,
              "failReason": "Chave PIX não encontrada"
            }
            """;

        var transferencia = JsonDocument.Parse(json).RootElement;
        var pix = GatewayAsaas.Ler(transferencia);

        pix.GatewayId.ShouldBe("tra_000111000111000111000111000b");
        pix.Situacao.ShouldBe(SituacaoNoGateway.Falhou);
        pix.MotivoFalha.ShouldBe("Chave PIX não encontrada");
        pix.IdFimAFim.ShouldBeNull();
        pix.ComprovanteUrl.ShouldBeNull();
    }

    /// <summary>
    /// TRANSFER_CANCELLED: o Asaas às vezes manda status PENDING no campo status, mas o evento é CANCELLED.
    /// O código usa o evento (não o status) para decidir se falhou — Ler() só lê o objeto transfer, sem o evento.
    /// Quando status é PENDING no objeto, Ler() retorna Pendente; WebhooksDoAsaas sobrescreve para Falhou.
    /// Este teste documenta esse comportamento: status PENDING → Pendente (antes da sobrescrita do evento).
    /// </summary>
    [Fact]
    public void TransferCancelled_com_status_pending_retorna_pendente_antes_da_sobrescrita_do_evento()
    {
        const string json = """
            {
              "id": "tra_000111000111000111000111000c",
              "status": "PENDING",
              "value": 5.0
            }
            """;

        var transferencia = JsonDocument.Parse(json).RootElement;
        var pix = GatewayAsaas.Ler(transferencia);

        // O evento CANCELLED ainda não foi aplicado aqui — Ler() só lê o objeto transfer.
        // O WebhooksDoAsaas.ReceberEventoAsync sobrescreve para Falhou depois desta chamada.
        pix.Situacao.ShouldBe(SituacaoNoGateway.Pendente);
    }

    /// <summary>
    /// Ausência de id no objeto transfer → exceção (a API não funciona sem o id).
    /// </summary>
    [Fact]
    public void Transfer_sem_id_lanca_excecao()
    {
        const string json = """{ "status": "DONE", "value": 5.0 }""";
        var transferencia = JsonDocument.Parse(json).RootElement;
        Should.Throw<GatewayRecusouException>(() => GatewayAsaas.Ler(transferencia));
    }

    // ── WebhooksDoAsaas.MesmaChave ────────────────────────────────────────────────

    /// <summary>
    /// O Asaas devolve o celular às vezes com o 55, às vezes sem. E-mail é case-insensitive.
    /// MesmaChave resolve isso antes de comparar.
    /// </summary>
    [Theory]
    [InlineData("terceiro.pix@exemplo.invalid", "terceiro.pix@exemplo.invalid", true)]
    [InlineData("TERCEIRO.PIX@EXEMPLO.INVALID", "terceiro.pix@exemplo.invalid", true)]
    [InlineData("00987654321", "00987654321", true)]             // celular fictício DDD 00: match exato (normalizado)
    [InlineData("5500987654321", "00987654321", true)]          // Asaas manda com 55 prefixado, aprovada sem
    [InlineData("outro@exemplo.invalid", "terceiro.pix@exemplo.invalid", false)]
    [InlineData("00987654322", "+55 (00) 98765-4321", false)]  // dígito diferente
    public void MesmaChave_compara_normalizando(string recebida, string aprovada, bool esperado) =>
        WebhooksDoAsaas.MesmaChave(recebida, aprovada).ShouldBe(esperado);
}
