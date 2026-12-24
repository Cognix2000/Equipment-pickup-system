# Operação · o que fazer quando algo quebra em produção

Guia de plantão: os erros mais prováveis, ordenados pelo que mais quebra e mais dói. Cada item traz **sintoma, causa provável e o primeiro comando**. Detalhes de instalação, backup e atualização estão em [implantacao.md](implantacao.md); comandos do dia a dia, em [comandos.md](comandos.md).

**Regras de ouro**

1. **Leia o log antes de reiniciar.** Reiniciar apaga a pista.
2. **Backup antes de qualquer correção que mexa em dados.**
3. **Mude uma coisa por vez** e confira `/health` depois de cada uma.
4. O SSH público é fechado: entre pela **VPN WireGuard**.

## Os comandos para ter à mão

Na pasta do projeto no servidor (`~/retirada`):

```bash
C="docker compose -f docker-compose.yml -f docker-compose.producao.yml"
$C ps                                    # quem está de pé
$C logs api --tail 200                   # o que a API disse
$C logs migrador                         # a última migração
df -h && docker system df                # disco
curl -s https://pedro.devioslab.com.br/health   # deve responder Healthy
sh deploy/atualizar.sh                   # aplica a VERSAO= do .env
sh deploy/limpar-disco.sh                # libera disco
```

## 1. O sistema não abre

| Sintoma | Causa provável | Primeiro passo |
| --- | --- | --- |
| Site fora, certificado inválido | Caddy não renovou, ou a porta 80/443 está bloqueada | `$C logs caddy --tail 100` |
| 502 ou 504 | API caiu ou travou | `$C ps` e `$C logs api --tail 200` |
| API em loop de reinício | Migração falhou, ou falta variável no `.env` | `$C logs migrador` |
| `/health` fora do ar | Banco indisponível, ou disco cheio | `$C logs banco` e `df -h` |

## 2. Disco cheio (o risco mais real)

O servidor já chegou a 84%. Disco cheio derruba o Postgres, o SeaweedFS e o `docker pull`.

- Diagnóstico: `df -h` e `docker system df`.
- Liberar: `sh deploy/limpar-disco.sh`. Ele também roda sozinho todo dia às 03:30.
- Suspeitos: logs do Docker, imagens antigas, backups do `.env` e o volume `fotos`.

## 3. Deploy e migração

- **A migração para:** a `0012` aborta de propósito se houver linha em `resgate` ou `chave_pix`. É a trava funcionando: confira os dados, não force ([implantacao.md](implantacao.md#se-vier-de-uma-versão-com-o-resgate-por-pix)).
- **`denied` ao puxar imagem:** login do GHCR. O token precisa de `read:packages`.
- **Tag sem imagem:** o billing do Actions está esgotado, então a imagem é buildada e enviada à mão ao GHCR (`retirada-api` e `retirada-web`). Sem isso o deploy não acha nada.
- **Tag recusada:** só vale `vX.Y.Z`, e a produção nunca recebe `main`.
- **Voltar a versão:** troque `VERSAO=` no `.env` e rode `sh deploy/atualizar.sh`. Se a migração já apagou tabela, só o backup resolve: a `0012` não tem `Down`.

### Antes de criar uma tag nova

A tag `v0.4.0` já estava publicada quando se tentou criar outra igual. Confira sempre:

```bash
git fetch --tags
git tag --sort=-v:refname | head -5      # últimas versões
git ls-remote --tags origin vX.Y.Z       # o número já existe no GitHub?
grep '^VERSAO=' ~/retirada/.env          # o que a produção roda agora
```

- **Nunca reaponte nem apague uma tag que já está no GitHub.** O deploy e as imagens podem estar ligados a ela. Use o próximo número.
- A chave do servidor é **somente leitura** de propósito. Crie a tag e o release no GitHub (Releases → novo release → tag apontando para `main`) ou na máquina de desenvolvimento.
- O servidor deve ficar só com `deploy/atualizar.sh`: sem editar arquivos nele, para o `git pull` não conflitar. Alteração local, como em `ferramentas/criar-env.sh`, trava a atualização; use `git stash` ou descarte com `git checkout -- <arquivo>`.

## 4. Erros que o usuário vê

| Código ou sintoma | O que é |
| --- | --- |
| **409** ao salvar | Concorrência otimista (`versao`): duas pessoas mexeram na mesma ordem. Normal, é só tentar de novo |
| **422** com `RNxx` | Regra de negócio, e o código diz qual. Raramente é bug |
| **429** | Limite de requisições, ou conta bloqueada por tentativas de login |
| 2FA "código inválido" | Relógio do celular errado, ou o código já foi usado (vale uma vez) |
| Foto não sobe | SeaweedFS fora ou sem disco; no celular, sinal fraco ("Tentar de novo") |
| Lista vazia para o técnico | A ordem não foi designada a ele, ou a permissão falhou |

## 5. Rotinas e dados

- **Ordem não sai da carência:** a rotina de 5 min parou. `$C logs api | grep -i rotina` e confira se `Ordens__Rotinas__Ativas` não ficou `false`.
- **Importação falha:** planilha acima de 10 MB, formato recusado (`.sql`, PDF) ou colunas não reconhecidas. A prévia mostra as pendências.
- **Ordens duplicadas:** reimportar não duplica (RN01). Se duplicou, a chave da planilha mudou.

## 6. Push (notificações)

O envio tem timeout de 5 s e circuit breaker ([ADR-017](adr/0017-sem-resgate-por-pix-e-resiliencia.md)). Com o serviço do fabricante lento, o circuito abre e o log traz um aviso de circuito aberto. O sistema continua funcionando e só as notificações param, voltando sozinhas depois de cerca de 30 s. **Não é incidente.**

## 7. O que conferir que pode não estar pronto

- **Backup:** o script existe, mas a chave do age, o `BACKUP_*` e o cron podem estar pendentes ([implantacao.md](implantacao.md#backup-automático)). Sem backup não há como voltar de um erro de dados: **confirme antes de qualquer outra coisa.**
- **CSP em Report-Only:** hoje ele só relata. Virar para bloqueio sem olhar o console pode quebrar o mapa ou as fontes ([implantacao.md](implantacao.md#content-security-policy)).
- **Disco:** confira o `df -h` depois de cada deploy.

## Depois do incidente

Anote o que aconteceu, a causa e o conserto. Se a causa foi uma decisão técnica, vire uma [ADR](adr/README.md); se for um passo novo de servidor, atualize [implantacao.md](implantacao.md) e este arquivo no mesmo PR.
