# ADR-016 · Endurecimento contra XSS

**Status:** Aceita. Complementa a [ADR-010](0010-autenticacao.md) (cookie `HttpOnly` + `SameSite=Strict`) e a [ADR-011](0011-armazenamento-das-fotos.md) (foto reescrita e servida como `image/jpeg`).

## Contexto

Uma auditoria (dez/2026) não achou XSS explorável: o React escapa tudo que renderiza, o cookie de sessão não é legível por script, a foto só entra como JPEG reescrito (`Jpeg.Limpar`) e a planilha passa por RN04, RN06 e RN16. Mesmo assim sobraram defesas faltando, que só aparecem no dia em que alguém escorrega:

1. **Sem Content-Security-Policy** em nenhuma camada. Um XSS futuro rodaria sem freio.
2. **`comprovanteUrl`** (vem do Asaas) ia direto para o `href` do link "Ver comprovante", sem checar o esquema. O React 19 já bloqueia `javascript:`, mas a proteção estava só na biblioteca. *(Item removido na ADR-017: o resgate por PIX e o `comprovante_url` deixaram de existir.)*
3. **`innerHTML`** no pino do mapa (`MapaDeOrdens.tsx`). O conteúdo era um número do laço, sem risco, mas o padrão convida a copiar.
4. **Cabeçalhos do nginx perdidos:** o `add_header` dentro de um `location` cancela os do nível `server`, então `/` e `/assets/` não herdavam nada.
5. **Nenhum teste nem regra de lint** contra XSS.

## Decisão

- **CSP em modo `Report-Only` primeiro**, no nginx do `web` (`frontend/nginx-cabecalhos.conf`). O navegador só avisa no console o que seria bloqueado; nada quebra. Depois de uma versão limpa em produção, troca-se para `Content-Security-Policy` (passo em [implantacao.md](../implantacao.md#content-security-policy)).
  - `default-src 'self'`, `script-src 'self'` (sem `unsafe-inline` nem `unsafe-eval`), `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`.
  - `style-src 'self' 'unsafe-inline'`: o MapLibre e o Tailwind escrevem estilo inline. É o único afrouxamento.
  - Mapa real: `https://tiles.openfreemap.org` em `img-src`, `connect-src` e `font-src`; `worker-src 'self' blob:` para o worker do MapLibre e o service worker.
- **O snippet é incluído em cada `location`** que tem `add_header` próprio (`/`, `/assets/`, `= /sw.js`) e também no nível `server`. Os cabeçalhos antigos (`nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) foram para o mesmo arquivo, para ficarem em um lugar só. O Caddy continua com o HSTS e o resto; o CSP vem do nginx.
- **`comprovante_url` só é gravado se for `https://` absoluto e ter até 500 caracteres** (`Resgates.ComprovanteHttps`). Qualquer outra coisa vira `null`: a tela não mostra o link. O limite antigo cortava a URL em 500, o que podia deixar um endereço quebrado; agora descarta. *(Removido na ADR-017.)*
- **Sem `innerHTML`:** o pino do mapa é montado com `createElementNS` e `textContent`.
- **Lint (`frontend/.oxlintrc.json`):** `react/no-danger`, `no-eval`, `no-implied-eval`, `no-new-func` e `no-script-url` como erro.
- **Teste e2e** (`frontend/e2e/xss.spec.ts`): ordens com `<img onerror>`, `<script>`, `<svg onload>` e `<iframe>` em cliente, endereço, observação, plano e modelo precisam aparecer como texto, sem executar, nas telas do técnico e do painel; o `comprovanteUrl` com `javascript:` não pode executar.

## Alternativas descartadas

- **CSP já em modo bloqueio:** sem ver o navegador real (MapLibre, PWA, tiles), o risco de derrubar o mapa em produção é maior que o ganho de uma semana a mais de proteção.
- **CSP no Caddy:** o Caddy também serve a API; a política de página não faz sentido para JSON, e o nginx já entrega o `index.html`.
- **`script-src` com nonce ou hash:** o build do Vite não tem script inline, então `'self'` basta e é mais simples de manter.
- **Biblioteca de sanitização (DOMPurify):** não há HTML de usuário para renderizar. Adicionar a biblioteca criaria um caminho que hoje não existe.
- **Validar o esquema só no front:** o dado ruim ficaria no banco. Validar na gravação protege também qualquer tela futura.

## Consequências

- Um XSS futuro passa a ter dois freios a mais (CSP e lint) além do escape do React.
- Enquanto estiver em `Report-Only`, violações aparecem no console do navegador e não bloqueiam nada. É preciso olhar o console uma vez em homologação/produção, com mapa, câmera, PWA e login, antes de virar bloqueio.
- Quem adicionar um serviço externo (outro provedor de mapa, fonte, analytics como o Faro da ADR-008) precisa incluir o domínio no `nginx-cabecalhos.conf`, senão o CSP o bloqueia depois da virada.
- Comprovantes antigos já gravados com outro esquema continuam no banco; o React 19 segue bloqueando `javascript:` na tela, e o e2e cobre isso.
- Não cobre: o regex do RN06 no CSV de erros (`csvDosErros`) não pega TAB/CR no começo da célula. Risco baixo, fica para outro PR.
