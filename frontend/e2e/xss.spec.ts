import { expect, test, type Page } from '@playwright/test'
import { ordemMaria } from '../src/features/ordens/exemplos'
import type { Ordem } from '../src/features/ordens/tipos'

/**
 * XSS (ADR-016): o app mostra texto que vem da planilha do HubSoft e do cadastro manual, então nome, endereço,
 * observação, plano e modelo podem chegar com marcação. Aqui a API simulada devolve uma ordem com payloads em
 * todos os campos de texto e a tela precisa mostrá-los como texto, sem criar elemento nem executar nada.
 * Todo payload grava `window.__xss`; se qualquer um rodar, o teste acusa.
 */

const payloads = {
  cliente: '<img src=x onerror="window.__xss=1">',
  logradouro: '"><svg onload="window.__xss=1">',
  bairro: "'><script>window.__xss=1</script>",
  observacao: '<script>window.__xss=1</script>',
  plano: '<b onmouseover="window.__xss=1">600 Mbps</b>',
  modelo: '</li><iframe srcdoc="<script>parent.__xss=1</script>"></iframe>',
}

const ordemComPayloads: Ordem = {
  ...ordemMaria,
  cliente: payloads.cliente,
  endereco: { ...ordemMaria.endereco, logradouro: payloads.logradouro, bairro: payloads.bairro },
  observacao: payloads.observacao,
  plano: payloads.plano,
  equipamentos: ordemMaria.equipamentos.map((e, i) => (i === 0 ? { ...e, modelo: payloads.modelo } : e)),
}

const resgateComComprovantePerigoso = {
  vinculo: 'terceiro',
  resgateLigado: true,
  minimoCentavos: 2000,
  disponivel: { quantidade: 7, valorCentavos: 3500 },
  chaves: [],
  resgates: [
    {
      id: '0192f000-0000-7000-8000-0000000000f2', valorCentavos: 2500, quantidade: 5, situacao: 'pago',
      solicitadoEm: '2026-11-05T18:00:00-03:00', concluidoEm: '2026-11-05T18:00:05-03:00',
      // oxlint-disable-next-line no-script-url -- o payload é o objeto do teste
      idFimAFim: 'E00000000202611052100abcdefghijk', comprovanteUrl: 'javascript:window.__xss=1', motivoFalha: null,
    },
  ],
}

async function simular(page: Page, papel: 'tecnico' | 'financeiro') {
  // Registrada primeiro, atende por último: tudo que não é listado abaixo responde vazio.
  await page.route('**/api/**', (rota) => rota.fulfill({ status: 204 }))
  await page.route('**/api/acesso/eu', (rota) =>
    rota.fulfill({ json: { id: '0192f000-0000-7000-8000-000000000009', nome: 'Pessoa de Teste', papel, etapa: 'completo', tem2FA: false } }),
  )
  await page.route('**/api/mapa', (rota) => rota.fulfill({ json: { estilo: 'simulado' } }))
  await page.route('**/api/ordens**', (rota) => {
    const caminho = new URL(rota.request().url()).pathname
    return caminho.startsWith('/api/ordens/') && !caminho.endsWith('/meu-resumo')
      ? rota.fulfill({ json: ordemComPayloads })
      : rota.fulfill({ json: [ordemComPayloads] })
  })
  await page.route('**/api/resgates/meu', (rota) => rota.fulfill({ json: resgateComComprovantePerigoso }))
}

/** Nada executou, nada virou elemento e o payload aparece escrito na tela. */
async function conferirQueFoiSoTexto(page: Page, dialogos: string[], textoVisivel: string) {
  await expect(page.getByText(textoVisivel, { exact: false }).filter({ visible: true }).first()).toBeVisible()
  await page.waitForTimeout(300) // dá tempo para um onerror/onload disparar, se houvesse
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
  expect(dialogos).toEqual([])
  await expect(page.locator('img[src="x"], iframe, svg[onload], [onerror], [onmouseover]')).toHaveCount(0)
  await expect(page.locator('script:not([src])')).toHaveCount(0)
}

const telas = [
  { nome: 'detalhe da ordem do técnico', papel: 'tecnico' as const, rota: `/tecnico/ordens/${ordemMaria.id}`, texto: '<img src=x onerror=' },
  { nome: 'lista de ordens do técnico', papel: 'tecnico' as const, rota: '/tecnico/ordens', texto: '<script>window.__xss=1</script>' },
  { nome: 'detalhe da ordem no painel', papel: 'financeiro' as const, rota: `/financeiro/ordens/${ordemMaria.id}`, texto: '<img src=x onerror=' },
  { nome: 'lista de ordens do financeiro', papel: 'financeiro' as const, rota: '/financeiro/ordens', texto: '<img src=x onerror=' },
]

for (const tela of telas) {
  test(`XSS: ${tela.nome} mostra marcação como texto`, async ({ page }) => {
    const dialogos: string[] = []
    page.on('dialog', (d) => {
      dialogos.push(d.message())
      void d.dismiss()
    })
    await simular(page, tela.papel)
    await page.goto(tela.rota)
    await conferirQueFoiSoTexto(page, dialogos, tela.texto)
  })
}

test('XSS: link do comprovante com javascript: não executa', async ({ page }) => {
  const dialogos: string[] = []
  page.on('dialog', (d) => {
    dialogos.push(d.message())
    void d.dismiss()
  })
  await simular(page, 'tecnico')
  await page.goto('/tecnico/resgate')
  const link = page.getByRole('link', { name: 'Ver comprovante' })
  await expect(link).toBeVisible()
  // O React 19 troca o endereço por um que só lança erro; o que não pode sobrar é o código do payload.
  expect(await link.getAttribute('href')).not.toContain('__xss')
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
  expect(dialogos).toEqual([])
})
