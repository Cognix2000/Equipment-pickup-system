# Retirada Netwise

Sistema da **Netwise** (provedor de internet FTTH) para **retirar os equipamentos de clientes inadimplentes**. Ele substitui a planilha do financeiro: a ordem entra, o técnico recolhe com GPS e fotos, o estoque confere e o financeiro dá a baixa e registra o repasse do técnico.

Tudo roda com **dados fictícios** fora da produção: nenhum dado real de cliente entra no repositório.

## O fluxo

```mermaid
flowchart LR
    A["Financeiro<br/>importa a planilha do HubSoft<br/>ou cadastra à mão"] --> B["Em carência<br/>48 h"]
    B --> C["Disponível"]
    C --> D["Gestor designa<br/>ao técnico"]
    D --> E["Técnico recolhe<br/>séries, GPS e fotos"]
    E --> F["Estoque confere<br/>item a item"]
    F --> G["Financeiro dá a baixa<br/>no HubSoft"]
    F --> H["Crédito de R$ 5,00<br/>para o técnico"]
    H --> I["Financeiro paga por fora<br/>e registra o pagamento"]
```

Fora do caminho feliz: **encerrada sem retirada** (3 visitas sem sucesso ou 10 dias sem resposta), **cancelada** e **devolvida na loja**. O histórico de cada ordem só cresce (ninguém apaga) e mostra o papel de quem fez, nunca o nome.

## O que cada pessoa faz

| Papel | Faz |
| --- | --- |
| **Financeiro** | Importa a planilha (com prévia) ou cadastra a ordem à mão, libera antes da carência, cancela, registra contato, dá a baixa no HubSoft e **registra o pagamento do repasse** |
| **Gestor** | Designa a ordem ao técnico, vê a equipe no mapa (3D), gerencia usuários por convite e tem tudo do financeiro |
| **Técnico** | No celular: lista por proximidade, rota no Google Maps ou Waze, liga e marca o resultado, registra a retirada (séries, GPS, fotos) ou a visita sem sucesso, vê quanto tem a receber |
| **Estoque** | Confere o que chegou, item a item, e registra a devolução na loja (inteira ou parcial) |

Entrada: senha. O 2FA por aplicativo e a **chave de acesso** (digital ou rosto) são opcionais e se ligam em **Minha conta**. A sessão dura 30 dias. Avisos por **notificação push** no PWA quando uma ordem é designada.

## Rodar em 2 minutos (homologação)

```bash
sh ferramentas/criar-env.sh homologacao   # cria o .env com senhas aleatórias
docker compose up --build                 # banco, migrações, dados fictícios, API, app e fotos
```

| O quê | Endereço |
| --- | --- |
| Login | http://localhost:8080/entrar |
| App do técnico | http://localhost:8080/tecnico/ordens |
| Painel do financeiro | http://localhost:8080/financeiro/ordens |
| Repasses | http://localhost:8080/financeiro/repasses |
| Equipe em campo (mapa) | http://localhost:8080/gestao/equipe |
| Gestão de usuários | http://localhost:8080/gestao/usuarios |
| Saúde da API | http://localhost:8080/health |

Os usuários fictícios (`@exemplo.invalid`) entram com a senha `Demo@Retirada2026`, que só vale para esses e-mails:

| Usuário | Papel |
| --- | --- |
| `tecnico.demo@exemplo.invalid`, `terceiro.demo@exemplo.invalid` | Técnico |
| `estoque.demo@exemplo.invalid` | Estoque |
| `financeiro.demo@exemplo.invalid` | Financeiro |
| `gestor.demo@exemplo.invalid` | Gestor |

Primeira vez na máquina? Instale as ferramentas com [docs/ambiente.md](docs/ambiente.md). Para apresentar o sistema: [docs/roteiro-de-demonstracao.md](docs/roteiro-de-demonstracao.md).

## Documentação

| Quero | Leia |
| --- | --- |
| O mapa de tudo | [docs/README.md](docs/README.md) |
| Regras, padrões e armadilhas (também para agentes de IA) | [CLAUDE.md](CLAUDE.md) e [AGENTS.md](AGENTS.md) |
| Como as partes se ligam | [docs/arquitetura.md](docs/arquitetura.md) |
| Tabelas e regras do banco | [docs/modelo-de-dados.md](docs/modelo-de-dados.md) |
| Esquema completo, migrações e permissões do banco | [SCHEMA](docs/banco/SCHEMA.md), [MIGRATIONS](docs/banco/MIGRATIONS.md) e [PERMISSOES](docs/banco/PERMISSOES.md) |
| Por que cada decisão foi tomada | [docs/adr](docs/adr/README.md) |
| Colocar no ar, atualizar, backup | [docs/implantacao.md](docs/implantacao.md) |
| Comandos do dia a dia | [docs/comandos.md](docs/comandos.md) |
| Branch, commit, PR e definição de pronto | [CONTRIBUTING.md](CONTRIBUTING.md) |

## Tecnologia

| Parte | O que usa |
| --- | --- |
| API | C# em .NET (alvo `net10.0`, imagens Docker .NET 11), minimal APIs, EF Core, **monólito modular** (`Retirada.Acesso` e `Retirada.Ordens`) |
| Banco | PostgreSQL 16 com PostGIS; o SQL revisado é a primeira migração |
| App | PWA em React 19, TypeScript, Vite, Tailwind 4, TanStack Query, MapLibre (mapa real e 3D), componentes no padrão shadcn/ui |
| Fotos | Armazenamento compatível com S3 (SeaweedFS), sem EXIF |
| Produção | Caddy com HTTPS automático, nginx no app, imagens do GHCR, deploy por tag |
| Observabilidade | OpenTelemetry, Grafana, Loki, Tempo e Prometheus |

## Segurança e LGPD

- **Só dados fictícios** em código, teste, doc e captura. Telefones com DDD `00`, e-mails `@exemplo.invalid`.
- **A importação descarta CPF/CNPJ, e-mail, plano em texto e PPPoE** (RN04). A observação copia só campos rotulados seguros. Proteção contra fórmula no Excel (RN06).
- **A foto é guardada sem EXIF** e servida como JPEG reescrito (RN14).
- **XSS:** o React escapa o que mostra; o cookie é `HttpOnly` e `SameSite=Strict`; há CSP (em modo de observação), lint contra `dangerouslySetInnerHTML` e `eval`, e teste e2e com payloads ([ADR-016](docs/adr/0016-endurecimento-contra-xss.md)).
- **Chamadas a serviços externos** têm timeout curto e circuit breaker, como o push ([ADR-017](docs/adr/0017-sem-resgate-por-pix-e-resiliencia.md)).
- **O sistema não paga ninguém:** o financeiro paga o técnico por fora e registra o pagamento ([ADR-017](docs/adr/0017-sem-resgate-por-pix-e-resiliencia.md)).
- Terceiros veem o mínimo de dados do cliente. WhatsApp só o oficial: o sistema registra o contato, não envia mensagem.

## Testes

| Tipo | Comando | No CI |
| --- | --- | --- |
| Tudo, como o CI | `./testar.sh` (`./testar.sh rapido` no meio do trabalho) | Todo PR |
| Unidade, arquitetura e contrato da API | `cd backend && dotnet test` | Todo PR |
| Integração com o banco e a API inteira | `RETIRADA_TESTE_BANCO=... dotnet test` | Todo PR |
| Adaptador S3 das fotos contra um S3 de verdade | `RETIRADA_TESTE_S3=http://localhost:8333 dotnet test` | Todo PR |
| Telas: ponta a ponta, visual, acessibilidade e XSS | `cd frontend && npm run test:e2e` | Todo PR |
| Mutação do domínio (mínimo 80%) | `cd backend && dotnet tool restore && dotnet stryker --config-file stryker-config.json` | Antes da versão |
| Carga e estresse | `k6 run testes-carga/ordens.js` (`CENARIO=estresse`) | Antes da versão |
| Segurança | CodeQL e Dependabot; OWASP ZAP | Todo PR; antes da versão |

```bash
cd backend && dotnet test                           # domínio, arquitetura e contrato; os de banco ficam ignorados
RETIRADA_TESTE_BANCO="Host=localhost;Database=retirada_teste;Username=retirada_dono;Password=...;GSS Encryption Mode=Disable" dotnet test

cd frontend
npm test                                            # Vitest
npm run test:e2e                                    # Playwright em 390, 820 e 1280 px, com axe
npm run storybook                                   # componentes nas três larguras
```

`RETIRADA_TESTE_BANCO` tem de apontar para um banco **de teste** com PostGIS. Os testes de banco criam registros nele.

**Capturas de referência:** na primeira execução, o Playwright cria as capturas que faltam e passa. As capturas locais (`e2e/**-snapshots/`) não vão para o commit.

## Como funciona, em detalhes

<details>
<summary><strong>Importar a planilha</strong></summary>

Em **Importar**, o financeiro envia o arquivo e vê a prévia linha a linha antes de gravar: ordens novas, atualizações, pendências, linhas com erro e colunas descartadas. Nada entra sem a confirmação.

- **Formatos:** `.xlsx`, `.xls`, `.ods`, `.csv`, `.txt`, `.json` e `.xml`, até 10 MB. O formato é reconhecido pelo conteúdo; `.sql` e PDF são recusados.
- **Colunas:** reconhecidas pelo nome, tanto as do HubSoft (`nome_razaosocial`, `tipo_ordem_servico`...) quanto as da planilha do financeiro ("Cliente", "Telefone 1"...). CPF/CNPJ, e-mail, plano, PPPoE e afins são descartados e nunca gravados (RN04).
- **Reenviar o mesmo arquivo não duplica:** a chave é o id da OS, o protocolo ou, sem os dois, uma chave provisória. Uma planilha nova só atualiza o que mudou.
- **Para testar em homologação:** `ferramentas/dados-ficticios/planilha_retiradas_ficticia.xlsx` (formato do financeiro) e `modelo_exportacao_financeiro.xlsx` (formato do HubSoft, uma linha por equipamento).

A prévia guarda só o resumo e o hash do arquivo. Na confirmação, o PWA manda o mesmo arquivo de novo, e o servidor confere o hash antes de gravar. Assim, nenhum dado pessoal fica parado entre a prévia e a confirmação.

</details>

<details>
<summary><strong>Fotos da retirada</strong></summary>

Na retirada, o técnico fotografa os equipamentos recolhidos (pelo menos uma foto) e, se a série de algum item for diferente da cadastrada, a etiqueta desse item (RN14). Cada foto é enviada assim que é tirada, então um sinal fraco só atrasa a foto que falhou, que fica com "Tentar de novo". O financeiro e o estoque veem as fotos no detalhe da ordem.

- As fotos ficam num armazenamento compatível com S3: o serviço `fotos` do docker-compose (SeaweedFS), que não é publicado fora da rede do Docker. Quem entrega a foto é a API, depois de conferir a permissão ([ADR-011](docs/adr/0011-armazenamento-das-fotos.md)).
- Antes de enviar, o celular reduz a foto e tira o EXIF (GPS, modelo do aparelho); o servidor tira de novo. O GPS e a hora que valem são os da retirada.
- No desenvolvimento sem Docker, as fotos ficam numa pasta temporária (`Fotos__Pasta` muda o lugar).
- **Backup:** o volume `fotos` guarda a prova das retiradas. O `deploy/backup.sh` copia as fotos junto com o banco, as chaves e o `.env`, todo dia ([docs/implantacao.md, "Backup automático"](docs/implantacao.md#backup-automático)).

</details>

<details>
<summary><strong>Contato com o cliente</strong></summary>

Na ordem, o técnico toca em **Ligar** e, ao voltar, marca como foi: atendeu, não atendeu, caixa postal ou número não existe (RN10). Cada registro vira uma tentativa de contato e uma linha no histórico. O resultado também marca o telefone: um número dado como inexistente deixa de oferecer a ligação.

- O sistema não liga nem manda mensagem: quem contata é a pessoa, pelo celular ou pelo WhatsApp oficial. No painel, o financeiro abre a ordem e registra a ligação ou a mensagem (com o modelo enviado).
- O app só oferece ligar de segunda a sábado, das 8h às 18h (horário de Brasília). Um registro feito fora desse horário é aceito, mas fica marcado (`fora_da_janela`) para o gestor ver.
- O histórico guarda só o id do telefone, nunca o número.

</details>

<details>
<summary><strong>A ordem no painel</strong></summary>

No painel, a lista de ordens leva ao detalhe de cada uma: cliente, endereço, telefones com o que já se sabe deles (linha que atende, número inexistente, tem WhatsApp), itens, histórico e **o que fazer agora**, conforme a situação e o papel:

| Ação | Quem | Quando |
| --- | --- | --- |
| Liberar antes do fim da carência (RN03) | financeiro, gestor | ordem em carência |
| Designar a um técnico ativo (RF08) | gestor | ordem Disponível |
| Marcar baixa feita no HubSoft (RF19) | financeiro, gestor | retirada registrada, baixa pendente |
| Cancelar com motivo (RF09) | financeiro, gestor | antes da retirada |
| Registrar ligação ou WhatsApp (RN10) | financeiro, gestor | Disponível, Atribuída ou Em rota |

O estoque vê a ordem, mas sem essas ações. O servidor confere tudo de novo: a tela só esconde o que não vale.

</details>

<details>
<summary><strong>Rotinas automáticas</strong></summary>

A API roda sozinha, a cada 5 minutos, o que não depende de ninguém clicar:

- **Fim da carência (RN03):** a ordem Nova cujas 48 h venceram fica Disponível. O histórico mostra "Fim da carência, ficou disponível automaticamente".
- **Dias sem resposta (RN09):** 10 dias depois da carência, a ordem Disponível com tentativa de contato registrada e nenhuma resposta (ninguém atendeu, nenhuma mensagem respondida) encerra sem retirada e vai para a cobrança. A ordem que nunca foi contatada **não** encerra: aparece no painel do financeiro em "Sem contato no prazo", para alguém ligar ou mandar o aviso. A ordem com técnico também não encerra: quem decide é o resultado da visita. O prazo muda com `Ordens__DiasSemResposta`.

Com mais de uma instância da API, cada ordem é liberada uma vez só: a rotina trava as linhas que pega e pula as que outra ação está mudando. Para ajustar, use `Ordens__Rotinas__IntervaloMinutos` (padrão 5) ou desligue com `Ordens__Rotinas__Ativas=false`.

</details>

<details>
<summary><strong>Repasse ao técnico</strong></summary>

Cada retirada **conferida** pelo estoque gera um crédito de R$ 5,00 para quem retirou (`Ordens:ValorPorRetiradaCentavos`; mudar o valor só vale para as próximas). O técnico vê quanto tem a receber na tela dele. O financeiro **paga por fora**, do jeito dele, e registra o pagamento em **Repasses**: o sistema junta os créditos em aberto num pagamento só, com data e valor, e o técnico vê o aviso. O **Controle do mês**, na mesma tela, lista todos os técnicos, CLT ou terceiro (o vínculo é só informativo). Não há integração de pagamento ([ADR-017](docs/adr/0017-sem-resgate-por-pix-e-resiliencia.md)).

</details>

<details>
<summary><strong>Localização e mapa</strong></summary>

O técnico manda só a **última posição**, com o app aberto. Só o gestor vê a equipe, em `/gestao/equipe`. Em produção, o mapa é real (OpenFreeMap), com visual **Imersivo 3D** (prédios extrudados, botão 2D/3D); na homologação, é a cidade simulada.

</details>

<details>
<summary><strong>Chaves da sessão (fazer backup)</strong></summary>

O volume `chaves` guarda as chaves do ASP.NET Data Protection, que assinam o cookie de sessão e cifram os segredos do 2FA. Se ele se perder, todos saem da sessão e **gestor e financeiro precisam configurar o 2FA de novo** (um gestor zera o 2FA na tela de usuários). Faça backup dele junto com o banco.

</details>

<details>
<summary><strong>Desenvolver com recarga automática</strong></summary>

```bash
sh ferramentas/criar-env.sh homologacao                 # se ainda não tiver o .env
docker compose up -d banco migrador                      # banco + migrações + dados fictícios

cd backend/src/Retirada.Api
set -a && . ../../../.env && set +a                      # senhas do .env (o appsettings não guarda senha)
export ConnectionStrings__Retirada="Host=localhost;Database=retirada;Username=retirada_api;Password=$BANCO_SENHA_API;GSS Encryption Mode=Disable"
export ConnectionStrings__Migracao="Host=localhost;Database=retirada;Username=retirada_dono;Password=$BANCO_SENHA_DONO;GSS Encryption Mode=Disable"
ASPNETCORE_ENVIRONMENT=Development dotnet run --urls http://localhost:5080

cd frontend
npm install
npm run dev                                              # http://localhost:5173 (repassa /api para :5080)
```

</details>

<details>
<summary><strong>Estrutura do repositório</strong></summary>

```
backend/
  src/Retirada.Api/           host: monta os módulos; "migrar" aplica as migrações
  src/Retirada.Comum/         base do domínio (Entidade, RegraDeNegocioException)
  src/Retirada.Banco/         migrações; a primeira aplica o modelo revisado (Scripts/0001_modelo_inicial.sql)
  src/Modulos/Retirada.Ordens/
    Dominio/                  agregado Ordem, Equipamento, objetos de valor
    Casos/                    um arquivo por caso de uso: consultas (ListarOrdens, ObterOrdem) e comandos
                              (Designar, RegistrarRetirada, Conferir...), que passam todos por ComandoDaOrdem
    Infraestrutura/           EF Core mapeando o esquema "retirada"
    ModuloOrdens.cs           porta de entrada do módulo
  tests/                      unidade por módulo; Retirada.Api.Testes sobe a API inteira contra o banco;
                              arquitetura e contrato da API (Contrato/openapi.v1.json)
frontend/
  src/components/ui/          componentes no padrão shadcn/ui (Radix + Tailwind)
  src/features/               ordens, mapa, importação
  src/paginas/                técnico (celular) e painel do financeiro (web)
  e2e/                        Playwright: acessibilidade, rolagem lateral e capturas
db/
  init/                       cria o usuário de login da API (sem DELETE)
  dados-ficticios/demo.sql    as ordens dos protótipos
  testes/                     testes de comportamento do SQL (rodar à mão)
ferramentas/dados-ficticios/  gerador da planilha fictícia, mock do HubSoft e cidade simulada
testes-carga/                 k6: carga, estresse e fumaça contra homologação
docs/adr/                     decisões técnicas, com contexto e consequências
.github/                      CI, segurança, modelos de issue e PR, rótulos do kanban
```

</details>

## Produção

O servidor roda com HTTPS automático (Caddy) e as imagens prontas do GHCR. **A produção só recebe tag** (`vX.Y.Z`), com aprovação no GitHub. O passo a passo, do servidor vazio ao primeiro gestor, o backup e a limpeza do disco estão em [docs/implantacao.md](docs/implantacao.md).

Em produção não há carga fictícia: o primeiro gestor entra por convite, gerado na linha de comando.

```bash
docker compose -f docker-compose.yml -f docker-compose.producao.yml run --rm migrador convidar-gestor --nome "Nome do Gestor" --email gestor@empresa --url https://retirada.exemplo
```

O comando mostra o link (vale 48 h, uma vez só). A partir daí, o gestor cadastra os outros usuários pela tela de gestão.

## Observabilidade

A API exporta logs, métricas e rastros por OpenTelemetry quando `OTEL_EXPORTER_OTLP_ENDPOINT` está definido ([ADR-008](docs/adr/0008-observabilidade.md)). Para ver tudo no Grafana, na sua máquina:

```bash
# no .env: OTEL_ENDPOINT=http://observabilidade:4317
docker compose --profile observabilidade up --build
# Grafana em http://localhost:3000 (admin/admin), com Loki, Tempo e Prometheus já configurados
```

## Situação

A versão mais recente publicada é a **v0.3.3**, em produção. Pendente antes da `v1.0.0`:

- **Ligar o CSP em modo bloqueio**, depois de olhar o console em produção ([docs/implantacao.md](docs/implantacao.md#content-security-policy)).
- **Versionar as capturas de referência** das telas.
- **Telemetria do navegador** (Faro), prevista na [ADR-008](docs/adr/0008-observabilidade.md).
- **Login com Microsoft 365 e Google**, que depende do admin do M365 e do console do Google Cloud.
