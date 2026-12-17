using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http.Resilience;
using Microsoft.Extensions.Logging;
using Polly;
using Polly.CircuitBreaker;
using Polly.Timeout;
using Retirada.Acesso.Dominio;
using Retirada.Acesso.Infraestrutura;
using Retirada.Comum;
using WebPush;

namespace Retirada.Acesso.Seguranca;

/// <summary>
/// Envia notificações Web Push (VAPID) para os dispositivos inscritos de um usuário.
/// Falhas de entrega individuais (endpoint expirado, dispositivo offline) são toleradas
/// e registradas; uma falha não cancela o envio para os outros dispositivos do mesmo usuário.
/// <para>
/// O serviço de push do navegador (Google, Apple, Mozilla) é externo e pode ficar lento. Serviço lento é pior que
/// serviço parado: segura a requisição de quem designou a ordem. Por isso a chamada tem timeout curto e um
/// circuit breaker (ADR-017): depois de falhas seguidas, o circuito abre e as chamadas falham na hora, sem esperar.
/// </para>
/// </summary>
public sealed class ServicoDeNotificacoes(
    IConfiguration config,
    AcessoDbContext db,
    IHttpClientFactory fabrica,
    ILogger<ServicoDeNotificacoes> logger) : INotificacoesPush
{
    /// <summary>Nome do HttpClient do push, com timeout e circuit breaker (veja <see cref="AddClienteDePush"/>).</summary>
    public const string ClienteHttp = "push";

    /// <summary>Tempo máximo para notificar todos os aparelhos de uma pessoa. A designação já foi gravada.</summary>
    private static readonly TimeSpan OrcamentoDoEnvio = TimeSpan.FromSeconds(10);

    private const string ChavePublicaCfg = "Push:VapidPublicKey";
    private const string ChavePrivadaCfg = "Push:VapidPrivateKey";
    private const string SubjectCfg = "Push:Subject";

    private bool Configurado =>
        !string.IsNullOrWhiteSpace(config[ChavePublicaCfg]) &&
        !string.IsNullOrWhiteSpace(config[ChavePrivadaCfg]);

    /// <summary>
    /// Registra o HttpClient do push: timeout de 5 s por chamada e circuit breaker que abre com 50% de falhas
    /// (mínimo de 5 chamadas em 30 s) e fica aberto por 30 s. Sem retry: repetir notificaria duas vezes.
    /// O circuito é um só para todos os serviços de push; se um fornecedor cair, os outros ficam sem notificação
    /// por até 30 s, o que é aceitável para um aviso que o técnico também vê ao abrir o app.
    /// </summary>
    public static IHttpResiliencePipelineBuilder AddClienteDePush(
        IServiceCollection services,
        TimeSpan? timeoutPorChamada = null, int minimoDeChamadas = 5, TimeSpan? pausa = null, TimeSpan? amostragem = null) =>
        services.AddHttpClient(ClienteHttp).AddResilienceHandler("push", construtor => construtor
            .AddTimeout(timeoutPorChamada ?? TimeSpan.FromSeconds(5))
            .AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
            {
                FailureRatio = 0.5,
                MinimumThroughput = minimoDeChamadas,
                SamplingDuration = amostragem ?? TimeSpan.FromSeconds(30),
                BreakDuration = pausa ?? TimeSpan.FromSeconds(30),
            }));

    /// <summary>
    /// Devolve a chave pública VAPID para o frontend usar no <c>pushManager.subscribe()</c>.
    /// Devolve <c>null</c> se o push não estiver configurado.
    /// </summary>
    public string? ChavePublicaVapid => Configurado ? config[ChavePublicaCfg] : null;

    /// <summary>
    /// Envia uma notificação para todos os dispositivos inscritos do usuário.
    /// Não lança exceção se o push não estiver configurado — apenas ignora.
    /// </summary>
    public async Task EnviarAsync(Guid usuarioId, string titulo, string corpo, string? url, CancellationToken ct)
    {
        if (!Configurado) return;

        var inscricoes = db.PushInscricoes
            .Where(p => p.UsuarioId == usuarioId)
            .ToList();

        if (inscricoes.Count == 0) return;

        var payload = JsonSerializer.Serialize(new { titulo, corpo, url });
        var cliente = new WebPushClient(fabrica.CreateClient(ClienteHttp));
        // O orçamento é do conjunto, não de cada aparelho: quem designou não espera mais que isso.
        using var orcamento = CancellationTokenSource.CreateLinkedTokenSource(ct);
        orcamento.CancelAfter(OrcamentoDoEnvio);
        var vapid = new VapidDetails(
            subject: config[SubjectCfg] ?? "mailto:sem-resposta@exemplo.invalid",
            publicKey: config[ChavePublicaCfg]!,
            privateKey: config[ChavePrivadaCfg]!);

        var expirados = new List<PushInscricao>();

        foreach (var inscricao in inscricoes)
        {
            if (orcamento.IsCancellationRequested) break;
            try
            {
                var assinatura = new PushSubscription(inscricao.Endpoint, inscricao.ChaveP256Dh, inscricao.ChaveAuth);
                await cliente.SendNotificationAsync(assinatura, payload, vapid, orcamento.Token);
            }
            catch (WebPushException ex) when (ex.StatusCode is System.Net.HttpStatusCode.Gone or System.Net.HttpStatusCode.NotFound)
            {
                // Endpoint expirado: remove na próxima passagem fora do loop para não modificar a coleção.
                logger.LogInformation("Push: endpoint expirado para o usuário {UsuarioId}, removendo inscrição {EndpointTrecho}.",
                    usuarioId, inscricao.Endpoint[..Math.Min(60, inscricao.Endpoint.Length)]);
                expirados.Add(inscricao);
            }
            catch (Exception ex) when (ex is BrokenCircuitException or TimeoutRejectedException or OperationCanceledException)
            {
                // Serviço de push lento ou fora: não insiste nos outros aparelhos desta pessoa (eles iriam falhar igual).
                logger.LogWarning("Push: serviço de push indisponível ({Motivo}); o envio ao usuário {UsuarioId} foi adiado.", ex.GetType().Name, usuarioId);
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Push: falha ao enviar para o usuário {UsuarioId}.", usuarioId);
            }
        }

        if (expirados.Count > 0)
        {
            db.PushInscricoes.RemoveRange(expirados);
            await db.SaveChangesAsync(ct);
        }
    }
}
