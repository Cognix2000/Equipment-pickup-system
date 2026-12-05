# ADR-016 · Connection pool do PostgreSQL

**Status:** Aceita

## Contexto

O projeto usa Npgsql via EF Core (`AddDbContext`) sem configuração explícita de pool.
O Npgsql mantém um pool automático por connection string com os seguintes padrões:

- Mínimo de conexões: 0
- Máximo de conexões: 100
- Tempo de vida de uma conexão ociosa: 300 s

Para o volume atual da Netwise (técnicos em campo, gestor, financeiro e estoque — dezenas de usuários simultâneos no pico) esse padrão é adequado e não exige ajuste.

O tema foi registrado após os testes de carga k6 (ADR-007) mostrarem até 60 VUs simultâneos no cenário de estresse, o que pode abrir ~120 conexões se ambos os DbContexts (`OrdensDbContext` e `AcessoDbContext`) usarem o pool ao mesmo tempo — ainda dentro do limite padrão de 100 por string, mas próximo do teto em banco compartilhado.

## Decisão

Manter o pool padrão do Npgsql por enquanto, sem `Maximum Pool Size` nem `AddNpgsqlDataSource` customizado.

Revisar quando **qualquer uma** destas condições ocorrer:

1. Os logs do PostgreSQL mostrarem `sorry, too many clients already` ou `remaining connection slots are reserved`.
2. O Grafana/OpenTelemetry mostrar latência crescente em `db.client.connections.wait_time`.
3. O número de usuários técnicos simultâneos ultrapassar ~30 (a partir daí o teto padrão de 100 começa a pressionar).
4. O projeto migrar para múltiplas réplicas da API (cada réplica tem pool próprio; 3 réplicas × 100 = 300 conexões no PostgreSQL).

## Quando e como ajustar

### Ajuste simples — via connection string

Adicionar no `appsettings.json` (ou variável de ambiente):

```
"Retirada": "Host=...;Database=...;Minimum Pool Size=2;Maximum Pool Size=20"
```

`Minimum Pool Size=2` mantém conexões quentes e reduz latência no primeiro request após ociosidade.
`Maximum Pool Size=20` é um teto conservador para o servidor atual (PostgreSQL compartilhado no VPS).

### Ajuste avançado — `AddNpgsqlDataSource` com multiplexing

Para alto volume com muitas queries curtas (não é o caso hoje):

```csharp
// Program.cs, antes de AddModuloX
builder.Services.AddNpgsqlDataSource(
    builder.Configuration.GetConnectionString("Retirada")!,
    b => b.EnableMultiplexing()); // reutiliza a mesma conexão TCP para queries simultâneas

// Em cada módulo, substituir AddDbContext por:
services.AddDbContext<OrdensDbContext>(o =>
    o.UseNpgsql(sp.GetRequiredService<NpgsqlDataSource>(),
        npgsql => npgsql.UseNetTopologySuite()));
```

Multiplexing exige que as queries sejam curtas e sem estado de sessão (sem `SET`, sem transações longas) — adequado para leitura, mas requer teste cuidadoso nos casos de uso transacionais (`ComandoDaOrdem`).

## Alternativas descartadas

- **PgBouncer (proxy de pool externo):** adiciona um serviço a operar e monitorar; só vale em multi-réplica ou quando o PostgreSQL não aceitar mais conexões mesmo com pool reduzido. Manter como carta na manga.
- **Desligar o pool (`Pooling=false`):** sem nenhum benefício para este caso; aumenta latência e conexões abertas.

## Consequências

- Nenhuma mudança no código ou na infra agora.
- O sinal de alerta são os logs do PostgreSQL e a métrica `db.client.connections.wait_time` no Grafana (já instrumentado via OpenTelemetry, ADR-008).
- Se o Pedro escalar a API para múltiplas réplicas, revisar este ADR antes de subir a segunda réplica.
