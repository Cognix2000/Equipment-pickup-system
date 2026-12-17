# Decisões técnicas (ADR)

Cada decisão de implementação, com contexto, decisão, alternativas e consequências. A mesma lista está na aba "Decisões técnicas (ADR)" do documento do projeto.

Para registrar uma decisão nova: copie `modelo.md`, use o próximo número e abra um PR `docs(adr): ...`. Decisão aceita não se edita; uma nova a substitui e marca a antiga como "Substituída por ADR-00X".

| ADR | Decisão | Status |
| --- | --- | --- |
| [001](0001-backend-dotnet.md) | Back-end em .NET 10 | Aceita |
| [002](0002-monolito-modular.md) | Monólito modular | Aceita |
| [003](0003-modelo-hibrido-dos-modulos.md) | Modelo híbrido dentro de cada módulo | Aceita |
| [004](0004-postgresql-e-migracoes.md) | PostgreSQL com PostGIS e o SQL revisado como primeira migração | Aceita |
| [005](0005-pwa-react.md) | PWA em React com o design system da Netwise | Aceita |
| [006](0006-gestao-do-codigo.md) | Gestão do código no GitHub | Aceita |
| [007](0007-estrategia-de-testes.md) | Estratégia de testes | Aceita |
| [008](0008-observabilidade.md) | Observabilidade com OpenTelemetry e Grafana | Aceita |
| [009](0009-contratos-da-api.md) | Contratos da API | Aceita |
| [010](0010-autenticacao.md) | Autenticação e autorização | Aceita |
| [011](0011-armazenamento-das-fotos.md) | Armazenamento das fotos da retirada | Aceita |
| [012](0012-chave-de-acesso.md) | Chave de acesso (passkey) no lugar do aplicativo autenticador | Aceita |
| [013](0013-backup.md) | Backup diário cifrado, com cópia fora do servidor | Aceita |
| [014](0014-resgate-por-pix.md) | Resgate do técnico terceiro por PIX, pelo Asaas | Substituída por 017 |
| [015](0015-login-flexivel.md) | Login flexível (2FA opcional) e sessão longa (30 dias) | Aceita |
| [016](0016-endurecimento-contra-xss.md) | Endurecimento contra XSS (CSP em Report-Only, sem innerHTML) | Aceita |
| [017](0017-sem-resgate-por-pix-e-resiliencia.md) | Sem resgate por PIX e resiliência (timeout e circuit breaker) nas chamadas externas | Aceita |
