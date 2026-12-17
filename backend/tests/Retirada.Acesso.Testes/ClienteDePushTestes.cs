using System.Diagnostics;
using System.Net;
using Microsoft.Extensions.DependencyInjection;
using Polly.CircuitBreaker;
using Polly.Timeout;
using Retirada.Acesso.Seguranca;
using Shouldly;
using Xunit;

namespace Retirada.Acesso.Testes;

/// <summary>
/// ADR-017: o serviço de push do navegador é externo. Lento ou fora do ar, não pode segurar a requisição de quem
/// designou a ordem: o timeout é curto e, depois de falhas seguidas, o circuito abre e a chamada falha na hora.
/// </summary>
public class ClienteDePushTestes
{
    private sealed class ServicoDePushFalso(Func<CancellationToken, Task<HttpResponseMessage>> responder) : HttpMessageHandler
    {
        public int Chamadas;
        public Func<CancellationToken, Task<HttpResponseMessage>> Responder { get; set; } = responder;

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Interlocked.Increment(ref Chamadas);
            return Responder(ct);
        }
    }

    private static Task<HttpResponseMessage> Status(HttpStatusCode codigo) => Task.FromResult(new HttpResponseMessage(codigo));

    /// <summary>Mesmo registro da API, com tempos curtos para o teste não esperar 30 s.</summary>
    private static HttpClient Cliente(ServicoDePushFalso servico)
    {
        var services = new ServiceCollection();
        ServicoDeNotificacoes.AddClienteDePush(services,
            timeoutPorChamada: TimeSpan.FromMilliseconds(300), minimoDeChamadas: 3,
            pausa: TimeSpan.FromMilliseconds(500), amostragem: TimeSpan.FromSeconds(10));
        services.AddHttpClient(ServicoDeNotificacoes.ClienteHttp).ConfigurePrimaryHttpMessageHandler(() => servico);
        return services.BuildServiceProvider().GetRequiredService<IHttpClientFactory>().CreateClient(ServicoDeNotificacoes.ClienteHttp);
    }

    private static Task<HttpResponseMessage> Enviar(HttpClient cliente) => cliente.PostAsync("https://push.exemplo.invalid/envio", new StringContent("{}"));

    [Fact]
    public async Task Servico_lento_estoura_o_timeout_em_vez_de_segurar_a_requisicao()
    {
        var servico = new ServicoDePushFalso(async ct =>
        {
            await Task.Delay(Timeout.Infinite, ct);
            return new HttpResponseMessage(HttpStatusCode.Created);
        });
        var relogio = Stopwatch.StartNew();

        await Should.ThrowAsync<TimeoutRejectedException>(() => Enviar(Cliente(servico)));

        relogio.Elapsed.ShouldBeLessThan(TimeSpan.FromSeconds(3)); // sem o timeout, a espera seria a do HttpClient padrão (100 s)
    }

    [Fact]
    public async Task Falhas_seguidas_abrem_o_circuito_e_a_proxima_chamada_nem_chega_ao_servico()
    {
        var servico = new ServicoDePushFalso(_ => Status(HttpStatusCode.ServiceUnavailable));
        var cliente = Cliente(servico);

        for (var i = 0; i < 3; i++) (await Enviar(cliente)).StatusCode.ShouldBe(HttpStatusCode.ServiceUnavailable);
        servico.Chamadas.ShouldBe(3);

        var relogio = Stopwatch.StartNew();
        await Should.ThrowAsync<BrokenCircuitException>(() => Enviar(cliente));

        servico.Chamadas.ShouldBe(3); // a quarta chamada falhou na hora, sem ir ao serviço
        relogio.Elapsed.ShouldBeLessThan(TimeSpan.FromMilliseconds(250));
    }

    [Fact]
    public async Task Depois_da_pausa_o_circuito_deixa_passar_uma_chamada_e_fecha_se_o_servico_voltou()
    {
        var servico = new ServicoDePushFalso(_ => Status(HttpStatusCode.ServiceUnavailable));
        var cliente = Cliente(servico);
        for (var i = 0; i < 3; i++) await Enviar(cliente);
        await Should.ThrowAsync<BrokenCircuitException>(() => Enviar(cliente));

        await Task.Delay(TimeSpan.FromMilliseconds(700)); // passou a pausa de 500 ms
        servico.Responder = _ => Status(HttpStatusCode.Created);

        (await Enviar(cliente)).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await Enviar(cliente)).StatusCode.ShouldBe(HttpStatusCode.Created); // fechado de novo
    }

    [Fact]
    public async Task Endpoint_expirado_nao_conta_como_falha_do_servico()
    {
        // 404 e 410 são aparelhos que desinstalaram o app: o serviço está bem e o código já remove a inscrição.
        var servico = new ServicoDePushFalso(_ => Status(HttpStatusCode.Gone));
        var cliente = Cliente(servico);

        for (var i = 0; i < 6; i++) (await Enviar(cliente)).StatusCode.ShouldBe(HttpStatusCode.Gone);

        servico.Chamadas.ShouldBe(6);
    }
}
