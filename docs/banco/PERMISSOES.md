# Permissões do banco

Quem pode ler, gravar e apagar o quê. É o que, em outros projetos, ficaria numa página de políticas de segurança por linha (RLS). **Este projeto não usa RLS**: o PostgreSQL só protege as *tabelas*, e quem decide qual *pessoa* vê qual *ordem* é a API (papéis `gestor`, `financeiro`, `tecnico`, `estoque`). O banco é a segunda barreira: mesmo com bug na API, ele impede o que a lei e a auditoria não aceitam (apagar histórico, mexer no passado).

Esquema das tabelas: [SCHEMA.md](SCHEMA.md). Regras gerais: [modelo-de-dados.md](../modelo-de-dados.md#regras-do-banco).

## Papéis do Postgres

| Papel | Login | Pode |
| --- | --- | --- |
| `retirada_dono` | sim | Dono do esquema. Só o migrador usa. Cria e muda tabelas |
| `retirada_api` | sim | O que a API faz. Herda de `retirada_app` |
| `retirada_app` | não | `SELECT`, `INSERT` e `UPDATE` nas tabelas. **Sem `DELETE`** |
| `retirada_expurgo` | não | O único que apaga, e só pela função `expurgar(corte)` (guarda de 5 anos). O job ainda não está agendado |

Os papéis nascem em `db/init/01-papeis.sh` e na migração `0001`.

## Exceções ao padrão da `retirada_app`

| Tabela | Regra | Por quê |
| --- | --- | --- |
| `evento_ordem`, `custodia`, `auditoria_acesso`, `evidencia`, `tentativa_contato` | **Sem `UPDATE`**, e um gatilho (`impedir_alteracao`) barra mesmo o dono | Histórico só de acréscimo (RN12). Para corrigir, grave um evento novo |
| `chave_de_acesso` | Também `DELETE` | A pessoa remove a própria chave |
| `push_inscricao` | Também `DELETE` | Desinscrever o aparelho |
| `repasse_credito` | `UPDATE` só da coluna `pagamento_id` | O crédito nasce na conferência; só se marca como pago |
| `repasse_pagamento` | Só `SELECT` e `INSERT` | Pagamento registrado não muda |
| `usuario` | `UPDATE (vinculo)` liberado de forma explícita | Vínculo CLT/terceiro, só informativo |

## Quem vê o quê (na API)

| Papel | Vê e faz |
| --- | --- |
| `gestor` | Tudo, mais a equipe no mapa (`/gestao/equipe`) e a gestão de usuários |
| `financeiro` | Ordens, importação e cadastro manual, cancelar, liberar carência, baixa no HubSoft, repasses e o Controle do mês |
| `tecnico` | **Só as ordens designadas a ele**, o que tem a receber e a própria posição |
| `estoque` | Conferência e devolução na loja |
| `sistema` | Só as rotinas automáticas (carência, dias sem resposta) |

O histórico mostra o **papel** de quem agiu, nunca o nome (LGPD). Terceiros (parceiros) veem o mínimo de dados do cliente. O código do que cada rota exige está nos módulos `Retirada.Acesso` e `Retirada.Ordens`; o contrato em `Contrato/openapi.v1.json`.

## Conferir no banco

```sql
-- o que a API pode fazer em cada tabela
SELECT table_name, privilege_type
FROM information_schema.role_table_grants
WHERE grantee = 'retirada_app' AND table_schema = 'retirada'
ORDER BY 1, 2;

-- colunas com UPDATE liberado só nelas
SELECT table_name, column_name, privilege_type
FROM information_schema.column_privileges
WHERE grantee = 'retirada_app' AND table_schema = 'retirada' AND privilege_type = 'UPDATE'
ORDER BY 1, 2;
```

## Ao criar uma tabela

Termine o script com o `GRANT` mínimo para `retirada_app`: tabela de histórico recebe só `SELECT, INSERT` (e o gatilho `impedir_alteracao`); nunca `DELETE`. Se a pessoa precisa apagar a própria linha, é uma exceção escrita aqui.
