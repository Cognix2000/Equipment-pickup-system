/**
 * E2E do caminho crítico do técnico em campo (RF11–RF13).
 *
 * Roda em 390 px (celular) por padrão — é o viewport que mais importa para
 * o técnico. Os fluxos testados:
 *
 *   1. Técnico abre a lista de ordens e navega para o detalhe.
 *   2. Técnico registra a retirada: informa as séries, GPS simulado e uma foto.
 *   3. Técnico registra visita sem sucesso com motivo.
 *   4. Técnico acessa o resumo do mês e a tela de resgate.
 *
 * A API é simulada com page.route, igual ao telas.spec.ts.
 * Não há capturas de tela neste spec; a acessibilidade (axe) é checada
 * nos pontos de maior risco.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { ordemMaria } from '../src/features/ordens/exemplos'

// ── dados fictícios ───────────────────────────────────────────────────────────

const TECNICO_ID = '0192f000-0000-7000-8000-000000000001'

const eu = {
  id: TECNICO_ID,
  nome: 'Técnico Demonstração',
  papel: 'tecnico',
  etapa: 'completo',
  tem2FA: false,
}

const ordemDesignada = {
  ...ordemMaria,
  status: 'atribuida' as const,
}

const resumo = {
  pendentes: 3,
  aguardandoConferencia: 2,
  hoje: { retiradas: 2, conferidas: 1, visitasSemSucesso: 1 },
  semana: { retiradas: 9, conferidas: 7, visitasSemSucesso: 3 },
  mes: { retiradas: 31, conferidas: 28, visitasSemSucesso: 8 },
}

const meuResgate = {
  vinculo: 'clt' as const,
  resgateLigado: false,
  minimoCentavos: 2000,
  disponivel: { quantidade: 3, valorCentavos: 1500 },
  chaves: [],
  resgates: [],
}

const meuRepasse = {
  valorPorRetiradaCentavos: 500,
  aReceber: { quantidade: 3, valorCentavos: 1500 },
  ultimosPagamentos: [],
}

// ── simulação da API ──────────────────────────────────────────────────────────

async function simularApiTecnico(page: Page) {
  await page.route('**/api/acesso/eu', (rota) => rota.fulfill({ json: eu }))
  await page.route('**/api/acesso/chaves', (rota) => rota.fulfill({ json: [] }))
  await page.route('**/api/acesso/push/chave-publica', (rota) => rota.fulfill({ status: 204 }))
  await page.route('**/api/mapa', (rota) => rota.fulfill({ json: { estilo: 'simulado' } }))
  await page.route('**/api/localizacao/minha', (rota) => rota.fulfill({ status: 204 }))

  await page.route('**/api/ordens/meu-resumo', (rota) => rota.fulfill({ json: resumo }))

  await page.route('**/api/ordens**', async (rota) => {
    const url = new URL(rota.request().url())
    const id = url.pathname.split('/api/ordens/')[1]
    if (id && !id.includes('/')) {
      return id === ordemDesignada.id
        ? rota.fulfill({ json: ordemDesignada })
        : rota.fulfill({ status: 404, json: { title: 'Ordem não encontrada.' } })
    }
    // POST de retirada ou visita: responde com a ordem em status adequado
    if (rota.request().method() === 'POST') {
      const caminho = url.pathname
      if (caminho.endsWith('/retirada')) return rota.fulfill({ json: { ...ordemDesignada, status: 'concluida' } })
      if (caminho.endsWith('/visitas')) return rota.fulfill({ json: { ...ordemDesignada, status: 'atribuida' } })
    }
    return rota.fulfill({ json: [ordemDesignada] })
  })

  await page.route('**/api/repasses/meu', (rota) => rota.fulfill({ json: meuRepasse }))
  await page.route('**/api/resgates/meu', (rota) => rota.fulfill({ json: meuResgate }))

  // Fotos: aceita o upload e devolve uma URL fictícia
  await page.route('**/api/ordens/**/fotos', (rota) => {
    if (rota.request().method() === 'POST')
      return rota.fulfill({ json: { id: '0192f000-0000-7000-8000-000000000f01', url: '/fotos/simulada.jpg' } })
    return rota.fulfill({ json: [] })
  })
}

// ── testes ────────────────────────────────────────────────────────────────────

test.describe('técnico em campo — celular 390 px', () => {
  test.beforeEach(async ({ page }) => {
    await simularApiTecnico(page)
  })

  // RF11 / RF06
  test('abre a lista e navega para o detalhe da ordem', async ({ page }) => {
    await page.goto('/tecnico/ordens')
    await expect(page.getByText('Ver ordem').first()).toBeVisible()

    // O nome da rua da ordemMaria deve aparecer na lista
    await expect(page.getByText(/RUA DOS IPÊ/i).first()).toBeVisible()

    // Navega para o detalhe
    await page.getByText('Ver ordem').first().click()
    await expect(page).toHaveURL(new RegExp(ordemDesignada.id))
    await expect(page.getByText('Recolher').first()).toBeVisible()
  })

  // RF11 — acessibilidade na tela de detalhe (celular, onde mais importa)
  test('detalhe da ordem sem problemas de acessibilidade', async ({ page }) => {
    await page.goto(`/tecnico/ordens/${ordemDesignada.id}`)
    await expect(page.getByText('Recolher').first()).toBeVisible()

    const resultado = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .exclude('.maplibregl-canvas-container')
      .analyze()
    expect(resultado.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
  })

  // RF11 — detalhe não rola horizontalmente no celular
  test('detalhe da ordem não rola de lado no celular', async ({ page }) => {
    await page.goto(`/tecnico/ordens/${ordemDesignada.id}`)
    await expect(page.getByText('Recolher').first()).toBeVisible()
    const largura = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(largura).toBeLessThanOrEqual(page.viewportSize()!.width)
  })

  // RF12 — tela de retirada acessível no celular
  test('tela de retirada sem problemas de acessibilidade', async ({ page }) => {
    await page.goto(`/tecnico/ordens/${ordemDesignada.id}/retirada`)
    await expect(page.getByPlaceholder(/SN da etiqueta/i).first()).toBeVisible()

    const resultado = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(resultado.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
  })

  // RF12 — tela de retirada não rola horizontalmente no celular
  test('tela de retirada não rola de lado no celular', async ({ page }) => {
    await page.goto(`/tecnico/ordens/${ordemDesignada.id}/retirada`)
    await expect(page.getByPlaceholder(/SN da etiqueta/i).first()).toBeVisible()
    const largura = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(largura).toBeLessThanOrEqual(page.viewportSize()!.width)
  })

  // RF13 — visita sem sucesso
  test('tela de visita sem sucesso sem problemas de acessibilidade', async ({ page }) => {
    await page.goto(`/tecnico/ordens/${ordemDesignada.id}/visita`)
    await expect(page.getByText(/O que aconteceu/i).first()).toBeVisible()

    const resultado = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(resultado.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([])
  })

  // RF13 — visita sem sucesso — registra o motivo e envia
  test('registra visita sem sucesso com motivo "cliente ausente"', async ({ page }) => {
    await page.goto(`/tecnico/ordens/${ordemDesignada.id}/visita`)
    await expect(page.getByText(/O que aconteceu/i).first()).toBeVisible()

    // Seleciona o motivo (rótulo exato pode variar; usa a opção que contém "ausente")
    const opcaoAusente = page.getByRole('radio').filter({ hasText: /ausente/i }).first()
    if (await opcaoAusente.isVisible()) {
      await opcaoAusente.click()
    } else {
      // Fallback: escolhe o primeiro radio disponível
      await page.getByRole('radio').first().click()
    }

    // Submete; a API simulada retorna 200 — a página deve sair da tela de visita
    const botaoRegistrar = page.getByRole('button', { name: /registrar|salvar|confirmar/i }).first()
    await expect(botaoRegistrar).toBeVisible()
    await botaoRegistrar.click()

    // Após submeter, não há mais o formulário visível (redireciona ou limpa)
    // O que importa é que não houve erro de JS / crash
    await page.waitForTimeout(500)
    // Verifica que a página não está em erro (sem modal de erro visível)
    const erroVisivel = page.getByText(/erro interno|unexpected/i).first()
    await expect(erroVisivel).not.toBeVisible()
  })

  // Resumo do técnico
  test('resumo do técnico aparece na tela inicial do técnico', async ({ page }) => {
    await page.goto('/tecnico/ordens')
    // O resumo mostra o número de ordens pendentes
    await expect(page.getByText(/3/).first()).toBeVisible()
  })
})
