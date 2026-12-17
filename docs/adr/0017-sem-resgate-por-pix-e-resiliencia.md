# ADR-017 · Sem resgate por PIX e resiliência nas chamadas externas

**Status:** Aceita. Substitui a [ADR-014](0014-resgate-por-pix.md) (resgate por PIX pelo Asaas).

## Contexto

Duas coisas se juntaram em dez/2026:

1. **A Netwise não vai usar o Asaas.** O resgate por PIX (ADR-014) nunca foi ligado em produção (`Pagamentos:Gateway=desligado`). O financeiro paga o técnico por fora, do jeito dele, seja CLT ou terceiro. Manter o código parado custava: um gateway, webhooks sem sessão e sem proteção anti-CSRF, uma rotina de conciliação, três tabelas e uma tela inteira que ninguém usa.
2. **Serviço externo lento derruba mais que serviço parado.** O parado falha na hora e o erro é tratado. O lento segura a requisição e, com muitas presas, esgota conexões e threads da API (o padrão do Circuit Breaker, popularizado pelo Hystrix da Netflix em 2012). O push (`ServicoDeNotificacoes`) usava o `HttpClient` padrão, com timeout de 100 s, e a designação de uma ordem esperava o envio terminar.

## Decisão

**Sai o resgate por PIX.**
- Removidos: o adaptador Asaas, o simulado e o desligado, a porta `IGatewayDePagamento`, os casos de resgate, chave PIX e webhooks, a rotina de conciliação, a tela `/tecnico/resgate` e a aprovação de chaves.
- Removidas as exceções de segurança que existiam só para os webhooks (sem limite de requisições e sem a checagem anti-CSRF em `/api/webhooks`).
- Migração `0012_remove_resgate_pix.sql`: apaga `chave_pix`, `resgate` e `repasse_credito.resgate_id`. **Se houver qualquer linha em `resgate` ou `chave_pix`, a migração para** em vez de apagar histórico de dinheiro. Não tem volta (`Down` lança erro); o caminho de volta é o backup.
- **O repasse fica como está:** a retirada conferida gera o crédito de R$ 5,00, o financeiro paga por fora e **registra o pagamento** no sistema, que só marca os créditos como pagos.
- **O vínculo CLT/terceiro fica, só como informação.** A "folha do mês" virou **Controle do mês** e lista todos os técnicos, para o controle interno da empresa.

**Push com resiliência** (`Microsoft.Extensions.Http.Resilience`):
- `HttpClient` próprio (`push`) com **timeout de 5 s** por chamada e **circuit breaker** (abre com 50% de falhas, mínimo de 5 chamadas em 30 s, fica aberto por 30 s). Sem retry: repetir notificaria duas vezes.
- O envio inteiro tem **orçamento de 10 s**. Circuito aberto ou timeout interrompem o envio aos outros aparelhos da pessoa, que falhariam igual.
- 404 e 410 (aparelho que desinstalou o app) **não** contam como falha do serviço: o código já remove a inscrição.

**Regra daqui para frente:** toda chamada a serviço externo nasce com `HttpClient` nomeado, timeout curto e circuit breaker, como o do push (`ServicoDeNotificacoes.AddClienteDePush`).

## Alternativas descartadas

- **Deixar o código do Asaas desligado:** é superfície de ataque e manutenção sem uso (o gateway já exigia `TokenDoWebhook` e rota sem sessão).
- **Deixar as tabelas no banco sem uso:** evitaria a migração, mas deixaria esquema morto e uma coluna (`resgate_id`) filtrada em toda consulta de repasse.
- **Remover também o vínculo CLT/terceiro:** mexe em cadastro, convite e telas de usuário, sem ganho agora. Fica para quando alguém pedir.
- **Disparar o push em segundo plano (fire-and-forget):** o `DbContext` da requisição é descartado ao responder, e não há fila. Com timeout e orçamento, a espera máxima já é pequena e o caminho continua simples.
- **Circuit breaker em tudo (S3, banco):** o volume não justifica. O S3 do SeaweedFS é interno e o banco não se resolve com circuit breaker.
- **Um circuito por serviço de push (Google, Apple, Mozilla):** o `HttpClient` é um só. Se um fornecedor cair, os outros ficam sem notificação por até 30 s, aceitável para um aviso que o técnico também vê ao abrir o app.

## Consequências

- O financeiro continua pagando fora do sistema. O técnico vê o histórico de pagamentos e quanto tem a receber, como antes.
- Menos código, menos tabelas e menos configuração: somem `PAGAMENTOS_GATEWAY`, `RESGATE_MINIMO_CENTAVOS` e `ASAAS_*` do `.env`. Quem já os tinha pode apagá-los; ficam ignorados.
- A migração 0012 só passa em banco sem resgates. Em produção o resgate nunca esteve ligado, então deve estar vazio; se não estiver, o deploy da nova versão para na migração (confira antes de lançar).
- O push que falha vira aviso no log (`Push: serviço de push indisponível`), com a designação já gravada.
- Quem adicionar outro serviço externo segue a regra acima e cria os testes com um servidor falso lento e outro que falha, como em `ClienteDePushTestes`.
