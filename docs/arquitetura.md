# Arquitetura

Como as partes do sistema se ligam, o caminho de um pedido e o ciclo de vida da ordem. O **porquê** de cada escolha está nas [ADRs](adr/README.md); aqui está o **como**.

## Visão geral

Um servidor só, com tudo em contêineres. Da internet, só o Caddy é alcançável (portas 80 e 443). O banco e as fotos ficam na rede interna do Docker.

```mermaid
flowchart LR
    subgraph Usuarios["Quem usa"]
        Tecnico["Técnico<br/>(celular)"]
        Painel["Financeiro, gestor e estoque<br/>(navegador)"]
    end

    subgraph Servidor["Servidor (Docker)"]
        Caddy["proxy · Caddy<br/>HTTPS automático"]
        Web["web · nginx<br/>PWA React (arquivos estáticos)"]
        Api["api · .NET 10<br/>módulos Acesso e Ordens"]
        Banco[("banco · PostgreSQL 16<br/>+ PostGIS")]
        Fotos[("fotos · SeaweedFS<br/>compatível com S3")]
        Migrador["migrador<br/>aplica as migrações e sai"]
    end

    Obs["observabilidade · Grafana<br/>(OpenTelemetry, opcional)"]

    Tecnico -->|HTTPS| Caddy
    Painel -->|HTTPS| Caddy
    Caddy -->|"/api, /health"| Api
    Caddy -->|resto| Web
    Api --> Banco
    Api --> Fotos
    Migrador --> Banco
    Api -.->|logs, métricas, rastros| Obs
```

- **Cabeçalhos de segurança:** o Caddy cuida de HTTPS e HSTS. O CSP e os demais cabeçalhos da página (`nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) vêm do nginx do `web`, pelo snippet `frontend/nginx-cabecalhos.conf`, incluído em cada `location` ([ADR-016](adr/0016-endurecimento-contra-xss.md)).
- **Homologação local:** não tem o Caddy. O `web` (nginx) atende em `:8080` e repassa `/api` para a API.
- **Produção:** usa as imagens prontas do GHCR, publicadas pelo workflow "Publicar imagens" ([implantacao.md](implantacao.md)).

## Backend: monólito modular

Um processo só, com módulos separados (ADR-002 e ADR-003). O host não conhece as regras: só chama `AddModuloX` e `MapModuloX`.

Os testes de arquitetura (NetArchTest, `tests/Retirada.Arquitetura.Testes`) garantem três coisas:
- o domínio não conhece banco nem web;
- os casos de uso não saem do módulo;
- um módulo só usa o contrato público do outro.

```mermaid
flowchart TB
    Host["Retirada.Api<br/>host: Program.cs, CSRF, sessão, limite de requisições, erros"]
    Acesso["Retirada.Acesso<br/>login, 2FA, chave de acesso, usuários, convites"]
    Ordens["Retirada.Ordens<br/>ordens, importação, contato, fotos, conferência, repasse, localização"]
    Comum["Retirada.Comum<br/>Entidade, RegraDeNegocioException, papéis e políticas"]
    BancoProj["Retirada.Banco<br/>migrações (Scripts/NNNN_*.sql)"]

    Host --> Acesso
    Host --> Ordens
    Host --> BancoProj
    Acesso --> Comum
    Ordens --> Comum
```

### Dentro de um módulo

| Pasta | O que tem | Exemplo |
| --- | --- | --- |
| `Dominio/` | Regras puras, sem banco nem HTTP. Uma regra violada lança `RegraDeNegocioException("RNxx", "mensagem")` | `Ordem.cs`, `PagamentoDeRepasse.cs` |
| `Casos/` | **Um caso de uso por arquivo**: o endpoint, o que ele lê e o que ele grava | `RegistrarRetirada.cs`, `MeuRepasse.cs` |
| `Infraestrutura/` | EF Core e SQL: mapeia as tabelas do esquema `retirada` | `OrdensDbContext.cs` |
| `Portas/` | Interfaces para o mundo de fora, com adaptadores trocáveis | `IArmazenamentoDeFotos` (S3 ou pasta) |
| `Rotinas/` | O que roda sozinho a cada 5 min. `Lote.ProcessarAsync` trava as linhas com `FOR UPDATE SKIP LOCKED`, então duas instâncias não pegam a mesma ordem. Eventos de rotina usam `AutorDoEvento.Sistema` | fim da carência (RN03), dias sem resposta (RN09) |
| `Importacao/` | Leitura da planilha, limpeza e prévia | — |
| `Seguranca/` (Acesso) | Senha, 2FA e WebAuthn | `HashDeSenha.cs`, `CerimoniaDaChave.cs` |

## Modelo de domínio

O projeto usa um **modelo de domínio rico** (DDD pragmático) dentro de um monólito modular. Não é Clean Architecture completa, nem event sourcing, nem CQRS formal.

**O que o projeto faz**
- **Agregado com comportamento.** `Dominio/Ordem.cs` é a raiz do agregado. Os setters são privados, a ordem nasce por fábrica (`Importar`, `CriarManual`) e muda só por métodos com nome de negócio (`Liberar`, `Designar`, `RegistrarRetirada`, `RegistrarVisitaSemSucesso`…). Ninguém altera o `Status` por fora. Por isso o modelo não é anêmico.
- **Regra no domínio, não no caso de uso.** O caso de uso orquestra (carrega, chama o agregado, grava). A regra violada lança `RegraDeNegocioException("RNxx", "mensagem")`, que a API devolve como 422.
- **Máquina de estados explícita.** Em carência → Disponível → Atribuída → Concluída → Conferida, mais os desvios (Encerrada sem retirada, Cancelada, Devolvida na loja). Veja "Ciclo de vida da ordem".
- **Ponto único de comando.** `ComandoDaOrdem.ExecutarAsync` cuida de `Idempotency-Key`, de `Versao` (concorrência otimista) e do evento, tudo na mesma transação (ADR-009).
- **Decisão registrada.** A estrutura em pastas, o CQRS leve (consulta lê direto do banco) e o descarte de Clean Architecture completa e de controller/service/repository estão no [ADR-003](adr/0003-modelo-hibrido-dos-modulos.md).
- **Fronteiras checadas.** Os testes do `NetArchTest` impedem o domínio de conhecer banco ou web e um módulo de usar o interior do outro.

**O que o projeto não faz**
- **Não é event sourcing.** O estado atual fica na tabela da ordem. `evento_ordem` é histórico só de acréscimo (RN12, protegido por trigger), usado como trilha de auditoria; o estado não é reconstruído a partir dele.
- **Não é arquitetura hexagonal estrita.** Só o armazenamento de fotos tem porta e adaptador (`IArmazenamentoDeFotos`, ADR-011). O resto usa o EF Core direto, sem repositório genérico.
- **Não é CQRS formal.** Não há modelos separados de leitura e escrita; os casos de uso só se dividem entre comando e consulta.

## O caminho de um pedido

Todo pedido passa pelo host antes de chegar ao caso de uso. A ordem dos filtros importa e está em `Program.cs`.

```mermaid
flowchart LR
    Pedido["Pedido do PWA"] --> Csrf{"Comando sem o<br/>cabeçalho X-Retirada: 1?"}
    Csrf -->|sim| R400["400"]
    Csrf -->|não| Sessao["Sessão: cookie HttpOnly<br/>confere usuário e carimbo no banco"]
    Sessao --> Limite{"Passou do limite<br/>por usuário ou IP?"}
    Limite -->|sim| R429["429"]
    Limite -->|não| Papel{"Papel e etapa<br/>do login permitem?"}
    Papel -->|não| R401["401 ou 403"]
    Papel -->|sim| Caso["Caso de uso"]
    Caso -->|regra violada| R422["422 com o código da regra"]
    Caso -->|ok| R200["200"]
```

### Um comando da ordem

Toda ação que muda a ordem passa por `ComandoDaOrdem.ExecutarAsync` (ADR-009): liberar, designar, retirar, conferir, cancelar e as outras. Não grave a ordem por fora dele.

```mermaid
sequenceDiagram
    autonumber
    participant App as PWA
    participant Caso as Casos/Conferir.cs
    participant Cmd as ComandoDaOrdem
    participant Ordem as Dominio/Ordem.cs
    participant BD as PostgreSQL

    App->>Caso: POST /api/ordens/{id}/conferencia + Idempotency-Key
    Caso->>Cmd: ExecutarAsync(ação, gravarJunto)
    Cmd->>BD: A chave já foi usada?
    alt reenvio (o celular mandou de novo)
        Cmd-->>App: 200 com a ordem como está, sem repetir
    end
    Cmd->>BD: carrega a ordem (técnico só a dele: senão 404)
    Cmd->>Ordem: aplica a regra
    Ordem-->>Cmd: gera um evento ou lança RegraDeNegocioException (422)
    rect rgba(0, 89, 189, 0.08)
        Note over Cmd,BD: uma transação só
        Cmd->>BD: grava a ordem (versao barra duas ações ao mesmo tempo: 409)
        Cmd->>BD: grava o evento em evento_ordem (só acréscimo, RN12)
        Cmd->>BD: gravarJunto (ex.: crédito do repasse na conferência)
    end
    Cmd-->>App: 200 com a ordem atualizada
```

## Ciclo de vida da ordem

```mermaid
stateDiagram-v2
    [*] --> nova: importada da planilha
    nova --> disponivel: fim da carência de 48 h (rotina)<br/>ou o financeiro libera antes (RN03)
    disponivel --> atribuida: gestor designa (RF08)
    atribuida --> concluida: técnico retira, com séries, GPS e fotos (RF12)
    atribuida --> disponivel: visita sem sucesso (RF13)
    atribuida --> encerrada_sem_retirada: 3ª visita sem sucesso (RN09)
    disponivel --> encerrada_sem_retirada: 10 dias sem resposta,<br/>com contato tentado (RN09)
    concluida --> conferida: estoque confere item a item (RN08)<br/>e o técnico ganha o repasse
    nova --> cancelada: financeiro cancela (RF09)
    disponivel --> cancelada
    atribuida --> cancelada
    disponivel --> devolvida_na_loja: cliente devolveu tudo na loja (RF15)
    encerrada_sem_retirada --> devolvida_na_loja: devolução depois de encerrar (RN13)
    conferida --> [*]
    cancelada --> [*]
    devolvida_na_loja --> [*]
```

- **Divergência na conferência** (série diferente ou item faltando): a ordem continua `concluida`, e os itens ficam marcados.
- **Devolução na loja:** vale em qualquer status aberto, enquanto houver item com o cliente. Com tudo devolvido, a ordem vira `devolvida_na_loja`; com parte, segue com o que falta recolher.
- **Baixa no HubSoft** (RF19): é uma marca à parte, não um status.

## Frontend

```mermaid
flowchart LR
    Paginas["paginas/<br/>uma tela por arquivo<br/>(tecnico, painel, estoque, acesso, conta)"]
    Features["features/<br/>consultas, comandos e schemas zod<br/>(ordens, acesso, repasses, mapa, importacao)"]
    UI["components/ui/<br/>botão, cartão, selo (padrão shadcn)"]
    Api["lib/api.ts<br/>fetch + cabeçalho anti-CSRF<br/>+ validação da resposta"]

    Paginas --> Features
    Paginas --> UI
    Features --> Api
    Api -->|"/api/..."| Backend["API"]
```

- **Dados do servidor:** TanStack Query. O cache invalida pela chave: `['ordens']`, `['repasses']`, `['acesso', …]`.
- **Toda resposta passa por um schema zod.** Se a API mudar o contrato, a tela falha com uma mensagem clara, e não mostra dado quebrado.
- **Guardas de rota** (`RotaProtegida`): só evitam abrir uma tela proibida. Quem barra de verdade é o servidor (RNF04).
- **Mapa:** MapLibre, carregado depois da lista (`lazy`). `GET /api/mapa` diz o estilo:
  - `real` em produção (`Mapa__Estilo` no compose): ruas do OpenFreeMap, grátis, sem chave e com uso comercial permitido;
  - `simulado` na homologação: a cidade fictícia em `public/dados-ficticios/`, porque as coordenadas dos dados de teste não caem em ruas de verdade.

  Sem geocodificação: a planilha do HubSoft não traz coordenada, e o Nominatim público proíbe dado pessoal e uso recorrente. A rota abre o Google Maps ou o Waze pelo endereço escrito, e a ordem ganha o pino no primeiro GPS registrado (retirada ou visita sem sucesso).

  **Modo 3D:** no mapa real (OpenFreeMap / OpenMapTiles), o técnico pode trocar para 3D pelo botão no canto do mapa. Um layer de `fill-extrusion` sobre a source `openmaptiles` eleva os prédios pela `render_height` do OpenMapTiles (ou 3 m × andares, quando só o número de andares vem). A preferência fica em `localStorage` (chave `mapa:modo3d`). A cidade simulada não tem prédios, então o botão não aparece.
- **Localização do técnico:** `useCompartilharPosicao` (em `LayoutTecnico`) usa `watchPosition` só com o app visível e manda para `POST /api/localizacao/minha` a cada 30 s, ou antes se andou 75 m. O gestor vê em `/gestao/equipe` (`GET /api/localizacao/equipe`, atualiza a cada 15 s). Estoque e financeiro não têm acesso.

## Repasse ao técnico (ADR-017)

O sistema só faz a conta e guarda o registro. O dinheiro não passa por ele: o financeiro paga o técnico por fora, do jeito dele.

```mermaid
sequenceDiagram
    participant E as Estoque
    participant A as API
    participant BD as PostgreSQL
    participant F as Financeiro
    participant T as App do técnico
    E->>A: conferir a retirada
    A->>BD: grava o crédito de R$ 5,00 (repasse_credito), um por ordem
    T->>A: GET /api/repasses/meu
    A-->>T: quanto tem a receber
    F->>F: paga o técnico por fora
    F->>A: POST /api/repasses/{tecnicoId}/pagamentos
    A->>BD: junta os créditos em aberto num repasse_pagamento (uma transação)
    T->>A: GET /api/repasses/meu
    A-->>T: aviso do pagamento registrado
```

Clique duplo não paga duas vezes: o segundo pedido não acha saldo. O **Controle do mês** (`GET /api/repasses/folha`) lista todos os técnicos, CLT ou terceiro, com o que foi conferido e o que falta registrar. O vínculo é só informação.

## Resiliência nas chamadas externas (ADR-017)

Serviço lento é pior que serviço parado: segura a requisição e esgota conexões. Por isso toda chamada a serviço externo usa um `HttpClient` nomeado com **timeout curto** e **circuit breaker**. Hoje só o push (Google, Apple, Mozilla) tem esse tipo de chamada, em `Retirada.Acesso/Seguranca/ServicoDeNotificacoes.cs`:

| Parâmetro | Valor |
| --- | --- |
| Timeout por chamada | 5 s |
| Circuito abre com | 50% de falhas, no mínimo 5 chamadas em 30 s |
| Circuito fica aberto | 30 s (as chamadas falham na hora) |
| Orçamento do envio inteiro | 10 s |
| Retry | nenhum (repetir notificaria duas vezes) |

404 e 410 do serviço de push (aparelho que desinstalou o app) não contam como falha. Os testes ficam em `tests/Retirada.Acesso.Testes/ClienteDePushTestes.cs`. O S3 das fotos é interno (SeaweedFS) e o banco não se resolve com circuit breaker, então ficam de fora.

## Onde mexer para…

| Quero… | Onde |
| --- | --- |
| Uma ação nova na ordem | O método em `Dominio/Ordem.cs`, um arquivo em `Casos/` usando `ComandoDaOrdem`, o mapeamento em `ModuloOrdens.cs`, os testes de domínio e de API, e o contrato |
| Uma consulta nova | Um arquivo em `Casos/` (SQL ou EF, sem passar pelo agregado), o mapeamento e o contrato |
| Uma tabela nova | Uma migração SQL nova ([comandos.md](comandos.md#banco)) e o [modelo-de-dados.md](modelo-de-dados.md) |
| Chamar um serviço externo novo | `AddHttpClient` nomeado com timeout e circuit breaker, como `ServicoDeNotificacoes.AddClienteDePush`, e testes com um servidor falso lento e outro que falha ([ADR-017](adr/0017-sem-resgate-por-pix-e-resiliencia.md)) |
| Um parâmetro ajustável | `ParametrosDasOrdens` em `ComandoDaOrdem.cs` e a leitura da configuração em `ModuloOrdens.cs` (ex.: `Ordens:ValorPorRetiradaCentavos`) |
| Uma tela nova | A tela em `paginas/`, a consulta em `features/`, a rota em `rotas.tsx` e o teste em `e2e/telas.spec.ts` (acessibilidade e larguras) |
