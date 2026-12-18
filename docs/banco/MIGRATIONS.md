# Migrações do banco

O registro de toda mudança no banco e como aplicar com segurança. O estado final de cada tabela está em [SCHEMA.md](SCHEMA.md); o porquê, em [modelo-de-dados.md](../modelo-de-dados.md).

**Nunca edite uma migração que já rodou** (em homologação, produção ou no banco de outra pessoa). Mudança nova é migração nova.

## Registro

Aplicadas em ordem, por `Scripts/NNNN_nome.sql` (SQL embutido) chamado pela classe de `Migracoes/` (EF Core). A coluna "Data" é a da classe.

| # | Data | Migração | O que faz | Regra / ADR |
| --- | --- | --- | --- | --- |
| 0001 | 2026-10-08 | `ModeloInicial` | Modelo inteiro: ordens, clientes, telefones, equipamentos, histórico só de acréscimo, evidências, custódia, importação, parceiros, papéis do banco, gatilhos e expurgo | RN12 |
| 0002 | 2026-10-09 | `Acesso` | Senha Argon2id, bloqueio por tentativas, 2FA por aplicativo e convite de primeiro acesso | ADR-010 |
| 0003 | 2026-10-14 | `Importacao` | Motivos de pendência da importação (bloqueio temporário e serviço suspenso viram pendência) | RF03–RF05, RN02 |
| 0004 | 2026-10-28 | `ChaveDeAcesso` | Tabela `chave_de_acesso` (passkey, só a chave pública) | ADR-012 |
| 0005 | 2026-10-31 | `Repasse` | `repasse_credito` e `repasse_pagamento` | RF19 |
| 0006 | 2026-10-31 | `PosicaoTecnico` | Última posição de cada técnico, sem trajeto | LGPD |
| 0007 | 2026-11-10 | `Resgate` | Vínculo CLT/terceiro, `chave_pix`, `resgate` e `repasse_credito.resgate_id` | ADR-014 (**substituída**) |
| 0008 | 2026-11-18 | `UsuarioApagado` | Situação `apagado` (anonimização depois de revogar) | RF02, RN12 |
| 0009 | 2026-11-18 | `PlanoOrdem` | `ordem.plano` (texto normalizado) | RF03–RF05 |
| 0010 | 2026-11-24 | `PushInscricao` | Inscrições de Web Push (VAPID) | RF08 |
| 0011 | 2026-12-06 | `IndicesPerformance` | Índices pedidos pela auditoria de consultas | PR #101 |
| 0012 | 2026-12-16 | `RemoveResgatePix` | Apaga `resgate`, `chave_pix` e `repasse_credito.resgate_id`. **Para se houver linhas** nas duas tabelas. O vínculo fica | ADR-017 |

Observação: o comentário de abertura do script `0011` diz "0010_indices_performance", um erro de digitação sem efeito (migração já aplicada, não se edita).

**Irreversível:** o `Down` da `0012` lança `NotSupportedException`. Para voltar, restaure o backup ([implantacao.md](../implantacao.md#backup-automático)).

## Como aplicar com segurança

1. **Faça o backup antes** (produção): `deploy/backup.sh`. O banco e as fotos vão juntos.
2. **Confira os avisos da migração.** A `0012` pede uma checagem antes ([implantacao.md](../implantacao.md#se-vier-de-uma-versão-com-o-resgate-por-pix)).
3. **Aplique pelo migrador**, nunca à mão: o serviço `migrador` do compose roda antes da API, com o usuário `retirada_dono`, e a API só sobe se ele terminar bem. Um migrador por vez (há trava no `Migrador.cs`).
4. **Confira:** `/health` responde `Healthy` e a tela abre.
5. **Marque como aplicada** aqui e em [SCHEMA.md](SCHEMA.md) no mesmo PR da migração.

Em desenvolvimento: `docker compose up -d banco migrador` aplica tudo num banco novo; `docker compose down -v` apaga o banco para recomeçar.

## Criar uma migração nova

1. `Scripts/NNNN_nome.sql` com o próximo número. Comece com `SET search_path = retirada, public;` e termine com os `GRANT` para `retirada_app` (a coluna ou a tabela exata; sem `DELETE`).
2. `Migracoes/AAAAMMDDHHMMSS_Nome.cs`, copiando uma existente. `Up` roda o script; `Down` desfaz ou lança `NotSupportedException` se perder dado.
3. Mudança destrutiva (`DROP`, `NOT NULL` em coluna cheia)? Coloque uma **trava** no começo, como a da `0012`, que aborta se houver dado que não pode sumir.
4. Mapeie no `DbContext` do módulo, se o EF usa a tabela.
5. Atualize este registro, o [SCHEMA.md](SCHEMA.md) e o [modelo-de-dados.md](../modelo-de-dados.md).
6. Rode `RETIRADA_TESTE_BANCO=... dotnet test`: os testes aplicam as migrações num banco de teste.
