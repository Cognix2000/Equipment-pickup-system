# Glossário

Os termos do negócio e do código, como o projeto os usa. Os códigos `RFxx` e `RNxx` estão resumidos no [CLAUDE.md](../CLAUDE.md#requisitos-códigos-usados-no-código-e-nos-commits).

## Negócio

| Termo | Significado |
| --- | --- |
| **Ordem** | Um pedido de retirada de equipamento de um cliente inadimplente. É o agregado central do sistema. |
| **Planilha do HubSoft** | A única entrada de dados em lote: o financeiro importa o `.xlsx` exportado do HubSoft. Reimportar não duplica (RN01). |
| **Carência** | As 48 h em que a ordem fica "Em carência" antes de ficar disponível (RN03). O financeiro pode liberar antes ou ajustar o prazo por ordem. |
| **Designar** | O gestor entrega a ordem a um técnico (RF08). |
| **Retirada** | O técnico recolhe o equipamento no cliente e registra séries, GPS e fotos (RF12). |
| **Visita sem sucesso** | O técnico foi e não conseguiu retirar (RF13). Três delas encerram a ordem (RN09). |
| **Conferência** | O estoque confere item a item o que chegou (RF14, RN08). É ela que gera o crédito do repasse. |
| **Devolução na loja** | O cliente entrega o equipamento na loja, inteiro ou parcial (RF15). |
| **Baixa no HubSoft** | O financeiro dá baixa na ordem no HubSoft depois da conferência (RF19). |
| **Repasse** | R$ 5,00 por retirada **conferida**, devido a quem retirou. O sistema não move dinheiro (ADR-017). |
| **Crédito do repasse** | A linha em `repasse_credito` criada na conferência. |
| **Pagamento do repasse** | O registro, feito pelo financeiro, de que pagou por fora. Junta todos os créditos em aberto do técnico. |
| **Controle do mês** | A tela e o endpoint `GET /api/repasses/folha`, que listam **todos** os técnicos. É controle interno da empresa. |
| **Vínculo** | CLT ou terceiro. É só informação; não muda nenhuma regra. |
| **Parceiro (terceiro)** | Quem retira sem ser da equipe. Vê o mínimo de dados do cliente. |

## Status da ordem

Em carência → Disponível → Atribuída → Concluída → Conferida. Os desvios são Encerrada sem retirada, Cancelada e Devolvida na loja. O diagrama está em [arquitetura.md](arquitetura.md#ciclo-de-vida-da-ordem).

## Papéis

| Papel | Faz |
| --- | --- |
| `gestor` | Designa ordens, vê a equipe no mapa e gere usuários. |
| `financeiro` | Importa a planilha, libera, cancela, dá a baixa e registra o pagamento do repasse. |
| `tecnico` | Retira e vê só as ordens dele e o que tem a receber. |
| `estoque` | Confere o que chegou e registra a devolução na loja. |
| `sistema` | Só as rotinas automáticas. Não faz login. |

## Técnicos (do código)

| Termo | Significado |
| --- | --- |
| **Agregado** | `Dominio/Ordem.cs`: guarda o estado e as regras. Só muda por métodos de negócio. Veja [Modelo de domínio](arquitetura.md#modelo-de-domínio). |
| **Caso de uso** | Um arquivo em `Casos/`: o endpoint, o que ele lê e o que ele grava. |
| **`ComandoDaOrdem`** | O ponto único por onde todo comando da ordem passa (ADR-009). |
| **`Idempotency-Key`** | Cabeçalho que faz um reenvio do celular não repetir a ação. |
| **`versao`** | Contador da ordem. Duas ações ao mesmo tempo: a segunda recebe 409 (concorrência otimista). |
| **`evento_ordem`** | Histórico só de acréscimo da ordem (RN12). Mostra só o papel de quem agiu, nunca o nome. |
| **`RegraDeNegocioException`** | Lançada quando uma regra é violada. A API devolve 422 com o código `RNxx`. |
| **Rotina** | Um `BackgroundService` que roda a cada 5 min (fim da carência, dias sem resposta). |
| **Porta** | Interface para o mundo de fora, com adaptador trocável (ex.: `IArmazenamentoDeFotos`). |
