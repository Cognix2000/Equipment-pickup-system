# Esquema do banco · `retirada`

Cada tabela, coluna, tipo e restrição do PostgreSQL, num lugar só. **Gerado do banco com todas as migrações aplicadas (0001 a 0012)**; a fonte da verdade são os scripts em `backend/src/Retirada.Banco/Scripts/`. O desenho e o porquê estão em [modelo-de-dados.md](../modelo-de-dados.md); o histórico de mudanças, em [MIGRATIONS.md](MIGRATIONS.md).

Convenções: dinheiro em centavos (`integer`), datas em `timestamptz` (UTC), ids em `uuid`. Tudo vive no esquema `retirada`, com a extensão PostGIS.

**Mudou uma migração? Atualize este arquivo no mesmo PR** (regere pelo banco de teste, veja o fim do arquivo).

## `auditoria_acesso`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | bigint | não |  |
| `usuario_id` | uuid | não |  |
| `acao` | text | não |  |
| `ordem_id` | uuid | sim |  |
| `em` | timestamp with time zone | não | `now()` |
| `ip` | inet | sim |  |
| `aparelho_id` | text | sim |  |

**Restrições**

- Chave estrangeira `auditoria_acesso_ordem_id_fkey`: `FOREIGN KEY (ordem_id) REFERENCES retirada.ordem(id) ON DELETE CASCADE`
- Chave estrangeira `auditoria_acesso_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES retirada.usuario(id)`
- Chave primária `auditoria_acesso_pkey`: `PRIMARY KEY (id)`

**Índices**

- `auditoria_usuario_idx`: `INDEX auditoria_usuario_idx ON auditoria_acesso USING btree (usuario_id, em)`

## `chave_de_acesso`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não |  |
| `usuario_id` | uuid | não |  |
| `credencial_id` | bytea | não |  |
| `chave_publica` | bytea | não |  |
| `contador` | bigint | não | `0` |
| `nome` | text | não |  |
| `criada_em` | timestamp with time zone | não | `now()` |
| `ultimo_uso_em` | timestamp with time zone | sim |  |

**Restrições**

- Regra (CHECK) `chave_de_acesso_contador_check`: `CHECK ((contador >= 0))`
- Regra (CHECK) `chave_de_acesso_nome_check`: `CHECK (((char_length(nome) >= 1) AND (char_length(nome) <= 60)))`
- Chave estrangeira `chave_de_acesso_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES retirada.usuario(id) ON DELETE CASCADE`
- Chave primária `chave_de_acesso_pkey`: `PRIMARY KEY (id)`
- Única `chave_de_acesso_credencial_id_key`: `UNIQUE (credencial_id)`

**Índices**

- `chave_de_acesso_usuario_idx`: `INDEX chave_de_acesso_usuario_idx ON chave_de_acesso USING btree (usuario_id)`

## `cliente`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `codigo_hubsoft` | integer | sim |  |
| `nome` | text | não |  |
| `tipo_pessoa` | character | não |  |
| `criado_em` | timestamp with time zone | não | `now()` |
| `atualizado_em` | timestamp with time zone | não | `now()` |

**Restrições**

- Regra (CHECK) `cliente_tipo_pessoa_check`: `CHECK ((tipo_pessoa = ANY (ARRAY['PF'::bpchar, 'PJ'::bpchar])))`
- Chave primária `cliente_pkey`: `PRIMARY KEY (id)`
- Única `cliente_codigo_hubsoft_key`: `UNIQUE (codigo_hubsoft)`

## `confirmacao_telefone`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `ordem_id` | uuid | não |  |
| `solicitada_por` | uuid | não |  |
| `registrada_por` | uuid | não |  |
| `decisao` | text | não |  |
| `codigo_hmac` | character | não |  |
| `registrada_em` | timestamp with time zone | não | `now()` |
| `valida_ate` | timestamp with time zone | não |  |
| `usada_em` | timestamp with time zone | sim |  |
| `evento_id` | bigint | sim |  |

**Restrições**

- Regra (CHECK) `confirmacao_pessoas_diferentes`: `CHECK ((solicitada_por <> registrada_por))`
- Regra (CHECK) `confirmacao_telefone_decisao_check`: `CHECK ((decisao = ANY (ARRAY['pode_retirar'::text, 'nao_retirar'::text])))`
- Regra (CHECK) `confirmacao_validade_futura`: `CHECK ((valida_ate > registrada_em))`
- Chave estrangeira `confirmacao_telefone_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES retirada.evento_ordem(id) ON DELETE CASCADE`
- Chave estrangeira `confirmacao_telefone_ordem_id_fkey`: `FOREIGN KEY (ordem_id) REFERENCES retirada.ordem(id) ON DELETE CASCADE`
- Chave estrangeira `confirmacao_telefone_registrada_por_fkey`: `FOREIGN KEY (registrada_por) REFERENCES retirada.usuario(id)`
- Chave estrangeira `confirmacao_telefone_solicitada_por_fkey`: `FOREIGN KEY (solicitada_por) REFERENCES retirada.usuario(id)`
- Chave primária `confirmacao_telefone_pkey`: `PRIMARY KEY (id)`

## `convite_usuario`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `usuario_id` | uuid | não |  |
| `token_hash` | character | não |  |
| `expira_em` | timestamp with time zone | não |  |
| `usado_em` | timestamp with time zone | sim |  |
| `criado_por` | uuid | não |  |
| `criado_em` | timestamp with time zone | não | `now()` |

**Restrições**

- Chave estrangeira `convite_usuario_criado_por_fkey`: `FOREIGN KEY (criado_por) REFERENCES retirada.usuario(id)`
- Chave estrangeira `convite_usuario_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES retirada.usuario(id) ON DELETE CASCADE`
- Chave primária `convite_usuario_pkey`: `PRIMARY KEY (id)`
- Única `convite_usuario_token_hash_key`: `UNIQUE (token_hash)`

**Índices**

- `convite_usuario_idx`: `INDEX convite_usuario_idx ON convite_usuario USING btree (usuario_id)`

## `custodia`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | bigint | não |  |
| `equipamento_id` | uuid | não |  |
| `de_tipo` | text | não |  |
| `de_usuario_id` | uuid | sim |  |
| `para_tipo` | text | não |  |
| `para_usuario_id` | uuid | sim |  |
| `em` | timestamp with time zone | não | `now()` |
| `evento_id` | bigint | sim |  |

**Restrições**

- Regra (CHECK) `custodia_check`: `CHECK (((de_tipo = 'usuario'::text) = (de_usuario_id IS NOT NULL)))`
- Regra (CHECK) `custodia_check1`: `CHECK (((para_tipo = 'usuario'::text) = (para_usuario_id IS NOT NULL)))`
- Regra (CHECK) `custodia_de_tipo_check`: `CHECK ((de_tipo = ANY (ARRAY['cliente'::text, 'usuario'::text, 'loja'::text, 'estoque'::text])))`
- Regra (CHECK) `custodia_para_tipo_check`: `CHECK ((para_tipo = ANY (ARRAY['usuario'::text, 'loja'::text, 'estoque'::text])))`
- Chave estrangeira `custodia_de_usuario_id_fkey`: `FOREIGN KEY (de_usuario_id) REFERENCES retirada.usuario(id)`
- Chave estrangeira `custodia_equipamento_id_fkey`: `FOREIGN KEY (equipamento_id) REFERENCES retirada.equipamento_ordem(id) ON DELETE CASCADE`
- Chave estrangeira `custodia_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES retirada.evento_ordem(id) ON DELETE CASCADE`
- Chave estrangeira `custodia_para_usuario_id_fkey`: `FOREIGN KEY (para_usuario_id) REFERENCES retirada.usuario(id)`
- Chave primária `custodia_pkey`: `PRIMARY KEY (id)`

## `empresa_parceira`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `razao_social` | text | não |  |
| `documento_cifrado` | bytea | não |  |
| `contrato_versao` | text | não |  |
| `contrato_assinado_em` | timestamp with time zone | não |  |
| `regioes` | _text | não | `'{}'::text[]` |
| `situacao` | text | não | `'pendente'::text` |

**Restrições**

- Regra (CHECK) `empresa_parceira_situacao_check`: `CHECK ((situacao = ANY (ARRAY['pendente'::text, 'ativo'::text, 'suspenso'::text, 'revogado'::text])))`
- Chave primária `empresa_parceira_pkey`: `PRIMARY KEY (id)`

## `equipamento_ordem`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `ordem_id` | uuid | não |  |
| `id_produto_item_hubsoft` | integer | sim |  |
| `tipo` | text | não |  |
| `modelo` | text | não |  |
| `numero_serie` | text | sim |  |
| `mac` | macaddr | sim |  |
| `valor` | numeric | sim |  |
| `situacao` | text | não | `'pendente'::text` |
| `conferido_por` | uuid | sim |  |
| `conferido_em` | timestamp with time zone | sim |  |

**Restrições**

- Regra (CHECK) `equipamento_ordem_check`: `CHECK (((conferido_por IS NULL) = (conferido_em IS NULL)))`
- Regra (CHECK) `equipamento_ordem_situacao_check`: `CHECK ((situacao = ANY (ARRAY['pendente'::text, 'retirado'::text, 'devolvido_na_loja'::text, 'conferido'::text, 'divergente'::text, 'extraviado'::text])))`
- Regra (CHECK) `equipamento_ordem_tipo_check`: `CHECK ((tipo = ANY (ARRAY['ONT'::text, 'ONU'::text, 'Roteador'::text, 'Repetidor Mesh'::text, 'Fonte'::text])))`
- Regra (CHECK) `equipamento_ordem_valor_check`: `CHECK ((valor >= (0)::numeric))`
- Regra (CHECK) `equipamento_serie_obrigatoria`: `CHECK (((tipo = 'Fonte'::text) OR (numero_serie IS NOT NULL)))`
- Chave estrangeira `equipamento_ordem_conferido_por_fkey`: `FOREIGN KEY (conferido_por) REFERENCES retirada.usuario(id)`
- Chave estrangeira `equipamento_ordem_ordem_id_fkey`: `FOREIGN KEY (ordem_id) REFERENCES retirada.ordem(id) ON DELETE CASCADE`
- Chave primária `equipamento_ordem_pkey`: `PRIMARY KEY (id)`
- Única `equipamento_ordem_ordem_id_numero_serie_key`: `UNIQUE (ordem_id, numero_serie)`

**Índices**

- `equipamento_serie_em_aberto_uq`: `UNIQUE INDEX equipamento_serie_em_aberto_uq ON equipamento_ordem USING btree (numero_serie) WHERE (situacao = ANY (ARRAY['pendente'::text, 'retirado'::text, 'divergente'::text]))`
- `equipamento_serie_idx`: `INDEX equipamento_serie_idx ON equipamento_ordem USING btree (numero_serie)`

## `evento_ordem`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | bigint | não |  |
| `ordem_id` | uuid | não |  |
| `seq` | integer | não |  |
| `tipo` | text | não |  |
| `status_de` | text | sim |  |
| `status_para` | text | sim |  |
| `motivo` | text | sim |  |
| `ator_id` | uuid | sim |  |
| `ator_papel` | text | sim |  |
| `ocorrido_em` | timestamp with time zone | não |  |
| `recebido_em` | timestamp with time zone | não | `now()` |
| `local` | geography | sim |  |
| `precisao_m` | real | sim |  |
| `aparelho_id` | text | sim |  |
| `chave_idempotencia` | uuid | não |  |
| `dados` | jsonb | não | `'{}'::jsonb` |

**Restrições**

- Regra (CHECK) `evento_ordem_precisao_m_check`: `CHECK ((precisao_m >= (0)::double precision))`
- Chave estrangeira `evento_ordem_ator_id_fkey`: `FOREIGN KEY (ator_id) REFERENCES retirada.usuario(id)`
- Chave estrangeira `evento_ordem_ordem_id_fkey`: `FOREIGN KEY (ordem_id) REFERENCES retirada.ordem(id) ON DELETE CASCADE`
- Chave primária `evento_ordem_pkey`: `PRIMARY KEY (id)`
- Única `evento_ordem_chave_idempotencia_key`: `UNIQUE (chave_idempotencia)`
- Única `evento_ordem_ordem_id_seq_key`: `UNIQUE (ordem_id, seq)`

**Índices**

- `evento_ordem_ordem_idx`: `INDEX evento_ordem_ordem_idx ON evento_ordem USING btree (ordem_id)`

## `evidencia`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `ordem_id` | uuid | não |  |
| `evento_id` | bigint | sim |  |
| `equipamento_id` | uuid | sim |  |
| `tipo` | text | não |  |
| `arquivo_chave` | text | não |  |
| `sha256` | character | não |  |
| `bytes` | integer | não |  |
| `mime` | text | não |  |
| `largura` | smallint | sim |  |
| `altura` | smallint | sim |  |
| `capturada_em` | timestamp with time zone | não |  |
| `recebida_em` | timestamp with time zone | não | `now()` |
| `local` | geography | sim |  |
| `precisao_m` | real | sim |  |
| `autor_id` | uuid | não |  |

**Restrições**

- Regra (CHECK) `evidencia_bytes_check`: `CHECK ((bytes > 0))`
- Regra (CHECK) `evidencia_mime_check`: `CHECK ((mime = ANY (ARRAY['image/jpeg'::text, 'image/webp'::text])))`
- Regra (CHECK) `evidencia_precisao_m_check`: `CHECK ((precisao_m >= (0)::double precision))`
- Regra (CHECK) `evidencia_tipo_check`: `CHECK ((tipo = ANY (ARRAY['equipamento'::text, 'etiqueta_serie'::text, 'comprovante_loja'::text])))`
- Chave estrangeira `evidencia_autor_id_fkey`: `FOREIGN KEY (autor_id) REFERENCES retirada.usuario(id)`
- Chave estrangeira `evidencia_equipamento_id_fkey`: `FOREIGN KEY (equipamento_id) REFERENCES retirada.equipamento_ordem(id) ON DELETE CASCADE`
- Chave estrangeira `evidencia_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES retirada.evento_ordem(id) ON DELETE CASCADE`
- Chave estrangeira `evidencia_ordem_id_fkey`: `FOREIGN KEY (ordem_id) REFERENCES retirada.ordem(id) ON DELETE CASCADE`
- Chave primária `evidencia_pkey`: `PRIMARY KEY (id)`
- Única `evidencia_arquivo_chave_key`: `UNIQUE (arquivo_chave)`

## `fechamento_parceiro`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `empresa_parceira_id` | uuid | não |  |
| `mes` | date | não |  |
| `aparelhos_conferidos` | integer | não |  |
| `meta_aparelhos` | integer | sim |  |
| `valor_por_aparelho` | numeric | não |  |
| `bonus_meta` | numeric | não | `0` |
| `bonus_reversao` | numeric | não | `0` |
| `descontos` | numeric | não | `0` |
| `saldo_anterior` | numeric | não | `0` |
| `a_pagar` | numeric | sim |  |
| `a_transportar` | numeric | sim |  |
| `situacao` | text | não | `'aberto'::text` |
| `aprovado_por` | uuid | sim |  |
| `aprovado_em` | timestamp with time zone | sim |  |

**Restrições**

- Regra (CHECK) `fechamento_parceiro_aparelhos_conferidos_check`: `CHECK ((aparelhos_conferidos >= 0))`
- Regra (CHECK) `fechamento_parceiro_bonus_meta_check`: `CHECK ((bonus_meta >= (0)::numeric))`
- Regra (CHECK) `fechamento_parceiro_bonus_reversao_check`: `CHECK ((bonus_reversao >= (0)::numeric))`
- Regra (CHECK) `fechamento_parceiro_descontos_check`: `CHECK ((descontos >= (0)::numeric))`
- Regra (CHECK) `fechamento_parceiro_mes_check`: `CHECK ((mes = (date_trunc('month'::text, (mes)::timestamp with time zone))::date))`
- Regra (CHECK) `fechamento_parceiro_meta_aparelhos_check`: `CHECK ((meta_aparelhos > 0))`
- Regra (CHECK) `fechamento_parceiro_saldo_anterior_check`: `CHECK ((saldo_anterior <= (0)::numeric))`
- Regra (CHECK) `fechamento_parceiro_situacao_check`: `CHECK ((situacao = ANY (ARRAY['aberto'::text, 'aprovado'::text, 'pago'::text])))`
- Regra (CHECK) `fechamento_parceiro_valor_por_aparelho_check`: `CHECK ((valor_por_aparelho >= (0)::numeric))`
- Chave estrangeira `fechamento_parceiro_aprovado_por_fkey`: `FOREIGN KEY (aprovado_por) REFERENCES retirada.usuario(id)`
- Chave estrangeira `fechamento_parceiro_empresa_parceira_id_fkey`: `FOREIGN KEY (empresa_parceira_id) REFERENCES retirada.empresa_parceira(id)`
- Chave primária `fechamento_parceiro_pkey`: `PRIMARY KEY (id)`
- Única `fechamento_parceiro_empresa_parceira_id_mes_key`: `UNIQUE (empresa_parceira_id, mes)`

## `importacao`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `arquivo_nome` | text | não |  |
| `arquivo_sha256` | character | não |  |
| `enviado_por` | uuid | não |  |
| `enviado_em` | timestamp with time zone | não | `now()` |
| `situacao` | text | não | `'previa'::text` |
| `linhas_total` | integer | não |  |
| `linhas_importadas` | integer | não | `0` |
| `linhas_com_erro` | integer | não | `0` |
| `colunas_descartadas` | _text | não | `'{}'::text[]` |
| `relatorio` | jsonb | não | `'{}'::jsonb` |

**Restrições**

- Regra (CHECK) `importacao_linhas_com_erro_check`: `CHECK ((linhas_com_erro >= 0))`
- Regra (CHECK) `importacao_linhas_importadas_check`: `CHECK ((linhas_importadas >= 0))`
- Regra (CHECK) `importacao_linhas_total_check`: `CHECK ((linhas_total >= 0))`
- Regra (CHECK) `importacao_situacao_check`: `CHECK ((situacao = ANY (ARRAY['previa'::text, 'confirmada'::text, 'descartada'::text])))`
- Chave estrangeira `importacao_enviado_por_fkey`: `FOREIGN KEY (enviado_por) REFERENCES retirada.usuario(id)`
- Chave primária `importacao_pkey`: `PRIMARY KEY (id)`

## `ordem`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `chave_importacao` | text | não |  |
| `protocolo` | character varying | sim |  |
| `numero_os` | integer | sim |  |
| `id_ordem_servico_hubsoft` | integer | sim |  |
| `tipo_os` | text | não |  |
| `data_programada` | timestamp with time zone | sim |  |
| `observacao` | text | sim |  |
| `id_cliente_servico_hubsoft` | integer | sim |  |
| `cliente_id` | uuid | não |  |
| `importacao_id` | uuid | sim |  |
| `logradouro` | text | não |  |
| `numero` | text | sim |  |
| `complemento` | text | sim |  |
| `bairro` | text | não |  |
| `cidade` | text | não |  |
| `uf` | character | não |  |
| `cep` | character | sim |  |
| `referencia` | text | sim |  |
| `localizacao` | geography | sim |  |
| `status` | text | não | `'nova'::text` |
| `data_rescisao` | date | sim |  |
| `aberta_por_excecao` | boolean | não | `false` |
| `justificativa_excecao` | text | sim |  |
| `carencia_ate` | timestamp with time zone | não |  |
| `responsavel_id` | uuid | sim |  |
| `agendada_dia` | date | sim |  |
| `agendada_turno` | text | sim |  |
| `visitas_sem_sucesso` | smallint | não | `0` |
| `versao` | integer | não | `1` |
| `criado_em` | timestamp with time zone | não | `now()` |
| `atualizado_em` | timestamp with time zone | não | `now()` |
| `encerrada_em` | timestamp with time zone | sim |  |
| `baixa_hubsoft_em` | timestamp with time zone | sim |  |
| `baixa_hubsoft_por` | uuid | sim |  |
| `plano` | text | sim |  |

**Restrições**

- Regra (CHECK) `ordem_agendada_turno_check`: `CHECK ((agendada_turno = ANY (ARRAY['manha'::text, 'tarde'::text])))`
- Regra (CHECK) `ordem_encerramento_coerente`: `CHECK (((status = ANY (ARRAY['conferida'::text, 'cancelada'::text, 'devolvida_na_loja'::text, 'encerrada_sem_retirada'::text])) = (encerrada_em IS NOT NULL)))`
- Regra (CHECK) `ordem_excecao_tem_justificativa`: `CHECK (((NOT aberta_por_excecao) OR (justificativa_excecao IS NOT NULL)))`
- Regra (CHECK) `ordem_protocolo_check`: `CHECK (((protocolo)::text ~ '^[0-9]{20}$'::text))`
- Regra (CHECK) `ordem_status_check`: `CHECK ((status = ANY (ARRAY['nova'::text, 'disponivel'::text, 'atribuida'::text, 'em_rota'::text, 'concluida'::text, 'conferida'::text, 'nao_concluida'::text, 'cancelada'::text, 'devolvida_na_loja'::text, 'encerrada_sem_retirada'::text])))`
- Regra (CHECK) `ordem_visitas_sem_sucesso_check`: `CHECK ((visitas_sem_sucesso >= 0))`
- Chave estrangeira `ordem_baixa_hubsoft_por_fkey`: `FOREIGN KEY (baixa_hubsoft_por) REFERENCES retirada.usuario(id)`
- Chave estrangeira `ordem_cliente_id_fkey`: `FOREIGN KEY (cliente_id) REFERENCES retirada.cliente(id)`
- Chave estrangeira `ordem_importacao_id_fkey`: `FOREIGN KEY (importacao_id) REFERENCES retirada.importacao(id)`
- Chave estrangeira `ordem_responsavel_id_fkey`: `FOREIGN KEY (responsavel_id) REFERENCES retirada.usuario(id)`
- Chave primária `ordem_pkey`: `PRIMARY KEY (id)`
- Única `ordem_chave_importacao_key`: `UNIQUE (chave_importacao)`
- Única `ordem_id_ordem_servico_hubsoft_key`: `UNIQUE (id_ordem_servico_hubsoft)`
- Única `ordem_protocolo_key`: `UNIQUE (protocolo)`

**Índices**

- `ordem_ativas_idx`: `INDEX ordem_ativas_idx ON ordem USING btree (status, bairro) WHERE (encerrada_em IS NULL)`
- `ordem_carencia_idx`: `INDEX ordem_carencia_idx ON ordem USING btree (carencia_ate) WHERE (encerrada_em IS NULL)`
- `ordem_cliente_idx`: `INDEX ordem_cliente_idx ON ordem USING btree (cliente_id)`
- `ordem_guarda_idx`: `INDEX ordem_guarda_idx ON ordem USING btree (encerrada_em) WHERE (encerrada_em IS NOT NULL)`
- `ordem_localizacao_gix`: `INDEX ordem_localizacao_gix ON ordem USING gist (localizacao)`

## `parametro`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `chave` | text | não |  |
| `valor` | jsonb | não |  |
| `descricao` | text | não |  |
| `atualizado_por` | uuid | sim |  |
| `atualizado_em` | timestamp with time zone | não | `now()` |

**Restrições**

- Chave estrangeira `parametro_atualizado_por_fk`: `FOREIGN KEY (atualizado_por) REFERENCES retirada.usuario(id)`
- Chave primária `parametro_pkey`: `PRIMARY KEY (chave)`

## `pendencia_importacao`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `importacao_id` | uuid | não |  |
| `chave_importacao` | text | não |  |
| `codigo_hubsoft` | integer | sim |  |
| `motivo` | text | não |  |
| `criada_em` | timestamp with time zone | não | `now()` |
| `resolvida_em` | timestamp with time zone | sim |  |
| `ordem_id` | uuid | sim |  |

**Restrições**

- Regra (CHECK) `pendencia_importacao_motivo_check`: `CHECK ((motivo = ANY (ARRAY['bloqueio_temporario'::text, 'sem_rescisao'::text])))`
- Chave estrangeira `pendencia_importacao_importacao_id_fkey`: `FOREIGN KEY (importacao_id) REFERENCES retirada.importacao(id)`
- Chave estrangeira `pendencia_importacao_ordem_id_fkey`: `FOREIGN KEY (ordem_id) REFERENCES retirada.ordem(id) ON DELETE SET NULL`
- Chave primária `pendencia_importacao_pkey`: `PRIMARY KEY (id)`

**Índices**

- `pendencia_aberta_uq`: `UNIQUE INDEX pendencia_aberta_uq ON pendencia_importacao USING btree (chave_importacao) WHERE (resolvida_em IS NULL)`
- `pendencia_importacao_aberta_uq`: `UNIQUE INDEX pendencia_importacao_aberta_uq ON pendencia_importacao USING btree (chave_importacao) WHERE (resolvida_em IS NULL)`

## `posicao_tecnico`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `tecnico_id` | uuid | não |  |
| `local` | geography | não |  |
| `precisao_m` | real | sim |  |
| `registrada_em` | timestamp with time zone | não |  |
| `recebida_em` | timestamp with time zone | não | `now()` |

**Restrições**

- Regra (CHECK) `posicao_tecnico_precisao_m_check`: `CHECK ((precisao_m >= (0)::double precision))`
- Chave estrangeira `posicao_tecnico_tecnico_id_fkey`: `FOREIGN KEY (tecnico_id) REFERENCES retirada.usuario(id) ON DELETE CASCADE`
- Chave primária `posicao_tecnico_pkey`: `PRIMARY KEY (tecnico_id)`

## `push_inscricao`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não |  |
| `usuario_id` | uuid | não |  |
| `endpoint` | text | não |  |
| `chave_p256dh` | text | não |  |
| `chave_auth` | text | não |  |
| `agente` | text | sim |  |
| `inscrita_em` | timestamp with time zone | não |  |
| `atualizada_em` | timestamp with time zone | não |  |

**Restrições**

- Regra (CHECK) `push_inscricao_agente_check`: `CHECK ((char_length(agente) <= 200))`
- Regra (CHECK) `push_inscricao_chave_auth_check`: `CHECK (((char_length(chave_auth) >= 10) AND (char_length(chave_auth) <= 100)))`
- Regra (CHECK) `push_inscricao_chave_p256dh_check`: `CHECK (((char_length(chave_p256dh) >= 10) AND (char_length(chave_p256dh) <= 200)))`
- Regra (CHECK) `push_inscricao_endpoint_check`: `CHECK (((char_length(endpoint) >= 10) AND (char_length(endpoint) <= 2048)))`
- Chave estrangeira `push_inscricao_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES retirada.usuario(id)`
- Chave primária `push_inscricao_pkey`: `PRIMARY KEY (id)`

**Índices**

- `push_inscricao_endpoint_uq`: `UNIQUE INDEX push_inscricao_endpoint_uq ON push_inscricao USING btree (endpoint)`
- `push_inscricao_usuario_idx`: `INDEX push_inscricao_usuario_idx ON push_inscricao USING btree (usuario_id)`

## `repasse_credito`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não |  |
| `tecnico_id` | uuid | não |  |
| `ordem_id` | uuid | sim |  |
| `tipo` | text | não |  |
| `valor_centavos` | integer | não |  |
| `creditado_em` | timestamp with time zone | não |  |
| `pagamento_id` | uuid | sim |  |

**Restrições**

- Regra (CHECK) `repasse_credito_tipo_check`: `CHECK ((tipo = ANY (ARRAY['retirada'::text, 'bonus'::text, 'ajuste'::text])))`
- Regra (CHECK) `repasse_credito_valor_centavos_check`: `CHECK ((valor_centavos <> 0))`
- Chave estrangeira `repasse_credito_ordem_id_fkey`: `FOREIGN KEY (ordem_id) REFERENCES retirada.ordem(id) ON DELETE SET NULL`
- Chave estrangeira `repasse_credito_pagamento_id_fkey`: `FOREIGN KEY (pagamento_id) REFERENCES retirada.repasse_pagamento(id)`
- Chave estrangeira `repasse_credito_tecnico_id_fkey`: `FOREIGN KEY (tecnico_id) REFERENCES retirada.usuario(id)`
- Chave primária `repasse_credito_pkey`: `PRIMARY KEY (id)`

**Índices**

- `repasse_credito_aberto_idx`: `INDEX repasse_credito_aberto_idx ON repasse_credito USING btree (tecnico_id) WHERE (pagamento_id IS NULL)`
- `repasse_credito_creditado_idx`: `INDEX repasse_credito_creditado_idx ON repasse_credito USING btree (creditado_em)`
- `repasse_credito_retirada_uq`: `UNIQUE INDEX repasse_credito_retirada_uq ON repasse_credito USING btree (ordem_id) WHERE (tipo = 'retirada'::text)`

## `repasse_pagamento`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não |  |
| `tecnico_id` | uuid | não |  |
| `valor_centavos` | integer | não |  |
| `quantidade` | integer | não |  |
| `observacao` | text | sim |  |
| `pago_em` | timestamp with time zone | não |  |
| `registrado_por` | uuid | não |  |

**Restrições**

- Regra (CHECK) `repasse_pagamento_observacao_check`: `CHECK ((char_length(observacao) <= 200))`
- Regra (CHECK) `repasse_pagamento_quantidade_check`: `CHECK ((quantidade > 0))`
- Regra (CHECK) `repasse_pagamento_valor_centavos_check`: `CHECK ((valor_centavos > 0))`
- Chave estrangeira `repasse_pagamento_registrado_por_fkey`: `FOREIGN KEY (registrado_por) REFERENCES retirada.usuario(id)`
- Chave estrangeira `repasse_pagamento_tecnico_id_fkey`: `FOREIGN KEY (tecnico_id) REFERENCES retirada.usuario(id)`
- Chave primária `repasse_pagamento_pkey`: `PRIMARY KEY (id)`

**Índices**

- `repasse_pagamento_tecnico_idx`: `INDEX repasse_pagamento_tecnico_idx ON repasse_pagamento USING btree (tecnico_id, pago_em DESC)`

## `reversao`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `ordem_id` | uuid | não |  |
| `parceiro_id` | uuid | não |  |
| `encaminhada_em` | timestamp with time zone | não | `now()` |
| `id_renegociacao_hubsoft` | integer | sim |  |
| `efetivada_em` | timestamp with time zone | sim |  |
| `primeira_parcela_paga_em` | timestamp with time zone | sim |  |
| `situacao` | text | não | `'encaminhada'::text` |

**Restrições**

- Regra (CHECK) `reversao_situacao_check`: `CHECK ((situacao = ANY (ARRAY['encaminhada'::text, 'efetivada'::text, 'parcela_paga'::text, 'nao_converteu'::text])))`
- Chave estrangeira `reversao_ordem_id_fkey`: `FOREIGN KEY (ordem_id) REFERENCES retirada.ordem(id) ON DELETE CASCADE`
- Chave estrangeira `reversao_parceiro_id_fkey`: `FOREIGN KEY (parceiro_id) REFERENCES retirada.usuario(id)`
- Chave primária `reversao_pkey`: `PRIMARY KEY (id)`
- Única `reversao_ordem_id_key`: `UNIQUE (ordem_id)`

## `telefone_cliente`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `cliente_id` | uuid | não |  |
| `numero_e164` | text | não |  |
| `como_veio` | text | não |  |
| `tipo` | text | não | `'desconhecido'::text` |
| `formato_valido` | boolean | não |  |
| `linha` | text | não | `'nao_verificada'::text` |
| `whatsapp` | text | não | `'nao_verificado'::text` |
| `verificado_em` | timestamp with time zone | sim |  |

**Restrições**

- Regra (CHECK) `telefone_cliente_linha_check`: `CHECK ((linha = ANY (ARRAY['nao_verificada'::text, 'atende'::text, 'inexistente'::text])))`
- Regra (CHECK) `telefone_cliente_tipo_check`: `CHECK ((tipo = ANY (ARRAY['celular'::text, 'fixo'::text, 'desconhecido'::text])))`
- Regra (CHECK) `telefone_cliente_whatsapp_check`: `CHECK ((whatsapp = ANY (ARRAY['nao_verificado'::text, 'tem'::text, 'nao_tem'::text, 'nao_entregue'::text])))`
- Chave estrangeira `telefone_cliente_cliente_id_fkey`: `FOREIGN KEY (cliente_id) REFERENCES retirada.cliente(id) ON DELETE CASCADE`
- Chave primária `telefone_cliente_pkey`: `PRIMARY KEY (id)`
- Única `telefone_cliente_cliente_id_numero_e164_key`: `UNIQUE (cliente_id, numero_e164)`

## `tentativa_contato`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `ordem_id` | uuid | não |  |
| `telefone_id` | uuid | sim |  |
| `canal` | text | não |  |
| `modelo` | text | sim |  |
| `resultado` | text | não |  |
| `feito_por` | uuid | não |  |
| `feito_em` | timestamp with time zone | não | `now()` |
| `observacao` | text | sim |  |
| `fora_da_janela` | boolean | não | `false` |

**Restrições**

- Regra (CHECK) `tentativa_contato_canal_check`: `CHECK ((canal = ANY (ARRAY['ligacao'::text, 'whatsapp'::text])))`
- Regra (CHECK) `tentativa_contato_check`: `CHECK (((canal = 'whatsapp'::text) OR (modelo IS NULL)))`
- Regra (CHECK) `tentativa_contato_modelo_check`: `CHECK ((modelo = ANY (ARRAY['aviso'::text, 'lembrete'::text, 'confirmacao'::text, 'ausente'::text])))`
- Regra (CHECK) `tentativa_contato_resultado_check`: `CHECK ((resultado = ANY (ARRAY['atendeu'::text, 'nao_atendeu'::text, 'caixa_postal'::text, 'numero_inexistente'::text, 'enviada'::text, 'sem_whatsapp'::text, 'nao_entregue'::text, 'respondeu'::text])))`
- Chave estrangeira `tentativa_contato_feito_por_fkey`: `FOREIGN KEY (feito_por) REFERENCES retirada.usuario(id)`
- Chave estrangeira `tentativa_contato_ordem_id_fkey`: `FOREIGN KEY (ordem_id) REFERENCES retirada.ordem(id) ON DELETE CASCADE`
- Chave estrangeira `tentativa_contato_telefone_id_fkey`: `FOREIGN KEY (telefone_id) REFERENCES retirada.telefone_cliente(id) ON DELETE CASCADE`
- Chave primária `tentativa_contato_pkey`: `PRIMARY KEY (id)`

**Índices**

- `tentativa_ordem_idx`: `INDEX tentativa_ordem_idx ON tentativa_contato USING btree (ordem_id, feito_em)`

## `usuario`

| Coluna | Tipo | Nulo | Padrão |
| --- | --- | --- | --- |
| `id` | uuid | não | `gen_random_uuid()` |
| `nome` | text | não |  |
| `email` | text | não |  |
| `telefone_e164` | text | sim |  |
| `papel` | text | não |  |
| `situacao` | text | não | `'pendente'::text` |
| `empresa_parceira_id` | uuid | sim |  |
| `foto_chave` | text | sim |  |
| `aprovado_por` | uuid | sim |  |
| `aprovado_em` | timestamp with time zone | sim |  |
| `criado_em` | timestamp with time zone | não | `now()` |
| `atualizado_em` | timestamp with time zone | não | `now()` |
| `senha_hash` | text | sim |  |
| `falhas_login` | smallint | não | `0` |
| `bloqueado_ate` | timestamp with time zone | sim |  |
| `totp_segredo_cifrado` | text | sim |  |
| `totp_ativado_em` | timestamp with time zone | sim |  |
| `totp_ultimo_passo` | bigint | sim |  |
| `carimbo_seguranca` | uuid | não | `gen_random_uuid()` |
| `ultimo_login_em` | timestamp with time zone | sim |  |
| `vinculo` | text | sim |  |

**Restrições**

- Regra (CHECK) `usuario_check`: `CHECK (((aprovado_por IS NULL) = (aprovado_em IS NULL)))`
- Regra (CHECK) `usuario_email_minusculo`: `CHECK ((email = lower(email)))`
- Regra (CHECK) `usuario_falhas_login_check`: `CHECK ((falhas_login >= 0))`
- Regra (CHECK) `usuario_papel_check`: `CHECK ((papel = ANY (ARRAY['admin'::text, 'financeiro'::text, 'tecnico'::text, 'parceiro'::text, 'estoque'::text])))`
- Regra (CHECK) `usuario_parceiro_tem_empresa`: `CHECK (((papel = 'parceiro'::text) = (empresa_parceira_id IS NOT NULL)))`
- Regra (CHECK) `usuario_situacao_check`: `CHECK ((situacao = ANY (ARRAY['pendente'::text, 'ativo'::text, 'suspenso'::text, 'revogado'::text, 'apagado'::text])))`
- Regra (CHECK) `usuario_vinculo_check`: `CHECK ((vinculo = ANY (ARRAY['clt'::text, 'terceiro'::text])))`
- Regra (CHECK) `usuario_vinculo_so_de_tecnico`: `CHECK (((vinculo IS NULL) OR (papel = 'tecnico'::text)))`
- Chave estrangeira `usuario_aprovado_por_fkey`: `FOREIGN KEY (aprovado_por) REFERENCES retirada.usuario(id)`
- Chave estrangeira `usuario_empresa_parceira_id_fkey`: `FOREIGN KEY (empresa_parceira_id) REFERENCES retirada.empresa_parceira(id)`
- Chave primária `usuario_pkey`: `PRIMARY KEY (id)`
- Única `usuario_email_key`: `UNIQUE (email)`

## Como regerar

Com um banco de teste migrado (`RETIRADA_TESTE_BANCO`), liste colunas em `information_schema.columns`, restrições em `pg_constraint` e índices em `pg_indexes` (esquema `retirada`). Confira também se `git diff` mostra só o que a migração nova mudou.
