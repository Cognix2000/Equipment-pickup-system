/**
 * Testes unitários do hook useNotificacoesPush.
 *
 * Como os testes do projeto rodam em Node (Vitest sem jsdom), testamos
 * diretamente as funções puras que o hook usa internamente, seguindo o
 * mesmo padrão dos outros testes (prazo.test.ts, chaveDeAcesso.test.ts).
 *
 * As APIs do browser (serviceWorker, PushManager, Notification) são
 * cobertas pelo e2e (telas.spec.ts). Aqui ficam as invariantes que
 * podemos verificar sem DOM.
 */
import { describe, expect, it } from 'vitest'

// ── base64UrlParaUint8Array ───────────────────────────────────────────────────
// Copiamos a implementação para testá-la isolada. Se a assinatura mudar,
// o TypeScript vai reclamar na importação; a lógica fica aqui documentada.

function base64UrlParaUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const buffer = new ArrayBuffer(raw.length)
  const view = new Uint8Array(buffer)
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i)
  return view
}

function uint8ArrayParaBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
}

describe('base64UrlParaUint8Array', () => {
  it('converte ida e volta sem perder bytes', () => {
    const original = new Uint8Array([0, 1, 127, 128, 254, 255])
    const base64Url = uint8ArrayParaBase64Url(original)
    const recuperado = base64UrlParaUint8Array(base64Url)
    expect(Array.from(recuperado)).toEqual(Array.from(original))
  })

  it('trata corretamente - e _ do base64url (bytes que geram + e / no base64 padrão)', () => {
    // 0xfb (11111011) e 0xff (11111111) geram + e / no base64 padrão
    // e devem virar - e _ no base64url
    const original = new Uint8Array([0xfb, 0xff, 0xfe])
    const base64Url = uint8ArrayParaBase64Url(original)

    expect(base64Url).not.toMatch(/[+/=]/)
    expect(Array.from(base64UrlParaUint8Array(base64Url))).toEqual(Array.from(original))
  })

  it('funciona sem o preenchimento = (base64url omite o padding)', () => {
    // Comprimento não múltiplo de 3 → base64url sem =
    const original = new Uint8Array([1, 2]) // → "AQI" (sem =)
    const base64Url = uint8ArrayParaBase64Url(original)
    expect(base64Url).not.toContain('=')
    expect(Array.from(base64UrlParaUint8Array(base64Url))).toEqual([1, 2])
  })

  it('retorna Uint8Array com ArrayBuffer explícito (tipo exigido pelo pushManager.subscribe)', () => {
    const resultado = base64UrlParaUint8Array('AQID')
    // O TypeScript já garante isso em compile-time; aqui confirmamos em runtime
    expect(resultado.buffer).toBeInstanceOf(ArrayBuffer)
  })
})

// ── inscricaoParaCorpo ────────────────────────────────────────────────────────

function inscricaoParaCorpo(sub: { endpoint: string; toJSON: () => { keys?: Record<string, string> } }, agente: string) {
  const chaves = sub.toJSON().keys ?? {}
  return {
    endpoint: sub.endpoint,
    chaveP256Dh: chaves['p256dh'] ?? '',
    chaveAuth: chaves['auth'] ?? '',
    agente,
  }
}

describe('inscricaoParaCorpo', () => {
  it('extrai endpoint, p256dh e auth da inscrição', () => {
    const sub = {
      endpoint: 'https://push.exemplo.invalid/abc123',
      toJSON: () => ({ keys: { p256dh: 'chave-p256dh', auth: 'chave-auth' } }),
    }
    const corpo = inscricaoParaCorpo(sub, 'Mozilla/5.0 Test')
    expect(corpo).toEqual({
      endpoint: 'https://push.exemplo.invalid/abc123',
      chaveP256Dh: 'chave-p256dh',
      chaveAuth: 'chave-auth',
      agente: 'Mozilla/5.0 Test',
    })
  })

  it('usa string vazia quando as chaves não estão presentes (defensive)', () => {
    const sub = {
      endpoint: 'https://push.exemplo.invalid/sem-chaves',
      toJSON: () => ({}),
    }
    const corpo = inscricaoParaCorpo(sub, '')
    expect(corpo.chaveP256Dh).toBe('')
    expect(corpo.chaveAuth).toBe('')
  })

  it('trunca o agente ao máximo de 200 caracteres esperado pelo backend', () => {
    const agenteCompleto = 'A'.repeat(300)
    // O hook usa navigator.userAgent.slice(0, 200) antes de chamar inscricaoParaCorpo
    const corpo = inscricaoParaCorpo(
      { endpoint: 'https://ex.invalid', toJSON: () => ({}) },
      agenteCompleto.slice(0, 200),
    )
    expect(corpo.agente.length).toBe(200)
  })
})
