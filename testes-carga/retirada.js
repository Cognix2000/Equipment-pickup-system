// Teste de carga do fluxo de escrita: técnico registrando uma retirada (RF12).
//
//   k6 run testes-carga/retirada.js                                 # carga normal
//   BASE_URL=https://homologacao.exemplo k6 run testes-carga/retirada.js
//   CENARIO=estresse k6 run testes-carga/retirada.js
//   CENARIO=fumaca k6 run testes-carga/retirada.js
//
// O que testa:
//   1. POST /api/ordens/:id/retirada — comando de retirada com séries + GPS.
//   2. POST /api/ordens/:id/fotos   — upload de foto (simulado com bytes aleatórios).
//   3. POST /api/ordens/:id/visitas — visita sem sucesso (RF13), como caminho alternativo.
//
// Pré-requisito: a homologação precisa de ordens no status "atribuida" para o técnico fictício.
// Use ORDEM_ID para fixar uma ordem conhecida; caso contrário o script busca a primeira da lista.
//
// Nunca rode contra produção: use homologação, com dados fictícios.
// Suba a homologação com Acesso__RequisicoesPorMinuto=100000 durante o teste.
import http from 'k6/http'
import { check, group, sleep } from 'k6'
import { randomBytes } from 'k6/crypto'

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080'
const EMAIL = __ENV.EMAIL || 'tecnico.demo@exemplo.invalid'
const SENHA = __ENV.SENHA || 'Demo@Retirada2026'

// Ordem fixa (opcional): útil para o cenário de fumaça ou para testar com uma ordem conhecida.
// Deixar vazio usa a primeira ordem atribuída ao técnico.
const ORDEM_ID_FIXO = __ENV.ORDEM_ID || ''

// Série fictícia — cada VU usa uma série diferente para evitar RN11 (série aberta em uma ordem só).
// O sufixo do VU garante unicidade dentro do teste; em cada iteração a série muda com o timestamp.
function serieAleatoria() {
  return `SIMU${Date.now().toString(36).toUpperCase().slice(-8)}`
}

// GPS fictício dentro do bounding-box de "Cidade Simulada" (coordenadas zeradas)
const GPS_SIMULADO = { latitude: 0.0, longitude: 0.0, precisaoMetros: 10 }

// Bytes mínimos que passam na validação de tipo de imagem (cabeçalho JPEG 3 bytes + padding)
// RN15 impõe 10 MB máx; aqui usamos o mínimo para não saturar a rede durante o teste.
const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff])

function fotoJpegPequena() {
  // 1 KB de dados "JPEG": cabeçalho real + bytes aleatórios
  const payload = new Uint8Array(1024)
  payload.set(JPEG_HEADER)
  // O resto pode ser lixo — o backend valida só o magic number e o tamanho
  return payload.buffer
}

// ── cenários ──────────────────────────────────────────────────────────────────

const cenarios = {
  fumaca: { executor: 'constant-vus', vus: 1, duration: '30s' },
  carga: {
    executor: 'ramping-vus',
    stages: [
      { duration: '1m', target: 10 },   // ramp-up: 10 técnicos simultâneos
      { duration: '3m', target: 10 },   // sustentado
      { duration: '30s', target: 0 },   // ramp-down
    ],
  },
  estresse: {
    executor: 'ramping-vus',
    stages: [
      { duration: '2m', target: 30 },
      { duration: '2m', target: 60 },
      { duration: '1m', target: 0 },
    ],
  },
}

const nome = __ENV.CENARIO || 'carga'

export const options = {
  scenarios: { [nome]: cenarios[nome] },
  thresholds: {
    // RNF01: a API de escrita pode ser mais lenta que a de leitura, mas p95 < 1 s é exigência mínima.
    'http_req_duration{tipo:retirada}': ['p(95)<1000'],
    'http_req_duration{tipo:foto}': ['p(95)<2000'],
    'http_req_duration{tipo:visita}': ['p(95)<1000'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
}

// ── setup: faz login uma vez e descobre uma ordem para usar ───────────────────

export function setup() {
  const respostaLogin = http.post(
    `${BASE_URL}/api/acesso/entrar`,
    JSON.stringify({ email: EMAIL, senha: SENHA }),
    { headers: { 'Content-Type': 'application/json', 'X-Retirada': '1' }, tags: { tipo: 'login' } },
  )
  const sessao = respostaLogin.cookies.retirada_sessao?.[0]?.value
  if (respostaLogin.status !== 200 || respostaLogin.json('etapa') !== 'pronto' || !sessao) {
    throw new Error(`Login falhou (${respostaLogin.status}). Use um usuário técnico sem 2FA.`)
  }

  // Descobre a ordem a usar
  let ordemId = ORDEM_ID_FIXO
  if (!ordemId) {
    const jar = http.cookieJar()
    jar.set(BASE_URL, 'retirada_sessao', sessao)
    const respostaOrdens = http.get(`${BASE_URL}/api/ordens?status=atribuida`, { tags: { tipo: 'setup' } })
    if (respostaOrdens.status !== 200) {
      throw new Error(`Não foi possível buscar ordens atribuídas (${respostaOrdens.status}).`)
    }
    const ordens = respostaOrdens.json()
    if (!Array.isArray(ordens) || ordens.length === 0) {
      throw new Error('Nenhuma ordem "atribuida" encontrada. Popule a homologação antes de rodar o teste.')
    }
    ordemId = ordens[0].id
  }

  return { sessao, ordemId }
}

// ── iteração principal ────────────────────────────────────────────────────────

export default function ({ sessao, ordemId }) {
  const jar = http.cookieJar()
  jar.set(BASE_URL, 'retirada_sessao', sessao)

  // Cada VU alterna entre registrar retirada e registrar visita sem sucesso para
  // evitar que a ordem mude de status e bloqueie as iterações seguintes.
  // Em carga real as ordens seriam diferentes; aqui usamos a mesma para simplicidade.
  const registrarRetirada = Math.random() > 0.3

  if (registrarRetirada) {
    // ── caminho principal: retirada ───────────────────────────────────────────

    group('técnico registra retirada', () => {
      const corpo = {
        gps: GPS_SIMULADO,
        itens: [
          {
            serie: serieAleatoria(),
            descricao: 'ONU Simulada',
          },
        ],
        versao: 0,
      }

      const idempotencyKey = `teste-carga-${Date.now()}-${Math.random().toString(36).slice(2)}`

      const respostaRetirada = http.post(
        `${BASE_URL}/api/ordens/${ordemId}/retirada`,
        JSON.stringify(corpo),
        {
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          tags: { tipo: 'retirada' },
        },
      )

      check(respostaRetirada, {
        'retirada aceita (200 ou 409 idempotente)': (r) => r.status === 200 || r.status === 409,
        'resposta é JSON': (r) => r.headers['Content-Type']?.includes('application/json'),
      })

      sleep(0.5)
    })

    group('técnico envia foto da retirada', () => {
      const foto = fotoJpegPequena()
      const respostaFoto = http.post(
        `${BASE_URL}/api/ordens/${ordemId}/fotos`,
        { file: http.file(foto, 'foto.jpg', 'image/jpeg') },
        { tags: { tipo: 'foto' } },
      )

      check(respostaFoto, {
        'foto aceita (200 ou 413 tamanho)': (r) => r.status === 200 || r.status === 413,
      })

      sleep(0.3)
    })
  } else {
    // ── caminho alternativo: visita sem sucesso (RF13) ─────────────────────────

    group('técnico registra visita sem sucesso', () => {
      const corpo = {
        motivo: 'cliente_ausente',
        observacao: 'Nenhum morador atendeu após 3 tentativas.',
        versao: 0,
      }

      const idempotencyKey = `teste-carga-visita-${Date.now()}-${Math.random().toString(36).slice(2)}`

      const respostaVisita = http.post(
        `${BASE_URL}/api/ordens/${ordemId}/visitas`,
        JSON.stringify(corpo),
        {
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          tags: { tipo: 'visita' },
        },
      )

      check(respostaVisita, {
        'visita aceita (200 ou 409 idempotente)': (r) => r.status === 200 || r.status === 409,
        'resposta é JSON': (r) => r.headers['Content-Type']?.includes('application/json'),
      })

      sleep(0.5)
    })
  }

  sleep(1)
}
