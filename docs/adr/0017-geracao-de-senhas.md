# ADR-017 · Geração de senhas aleatórias

**Status:** Aceita (decisão preventiva — geração de senha ainda não existe no produto)

## Contexto

O sistema hoje usa o fluxo de **convite**: o usuário define a própria senha ao clicar no link.
Não existe geração automática de senha pelo sistema.

Se no futuro for necessário gerar uma senha (ex.: senha provisória para acesso de campo,
integração com sistema externo, ou recuperação de emergência), há um risco silencioso:
usar um gerador de texto que escolhe **a letra mais provável** em vez de sortear com
distribuição uniforme — o que reduz drasticamente o espaço de senhas possíveis e cria
padrões previsíveis.

Isso é especialmente crítico quando se usa LLM, autocomplete ou qualquer algoritmo
estatístico para sugerir ou gerar senhas.

## Decisão

**Toda senha gerada pelo sistema deve usar distribuição uniforme — sorteio de verdade,
sem preferência por nenhum caractere.**

Regras obrigatórias:

1. **Fonte de entropia:** sempre `RandomNumberGenerator` do .NET (`System.Security.Cryptography`).
   Nunca `Random`, `Math.random()` ou qualquer PRNG não criptográfico.

2. **Seleção de caracteres:** o índice de cada caractere da senha deve vir de bytes aleatórios
   uniformes, sem viés. Usar o padrão de rejeição (*rejection sampling*) para evitar viés de
   módulo quando o alfabeto não é potência de 2.

3. **Nunca usar LLM, autocomplete ou gerador de texto** para sugerir ou completar senhas —
   esses modelos escolhem a saída mais provável, não sorteiam com distribuição uniforme.

4. **Comprimento mínimo:** 16 caracteres com alfabeto de pelo menos 72 símbolos
   (letras maiúsculas + minúsculas + dígitos + símbolos comuns), ou 20 caracteres alfanuméricos.

## Implementação de referência (quando for necessário)

```csharp
/// <summary>
/// Gera uma senha aleatória com distribuição uniforme (sem viés de módulo).
/// Fonte: RandomNumberGenerator — criptograficamente seguro.
/// </summary>
public static string GerarSenha(int comprimento = 20)
{
    const string alfabeto =
        "abcdefghijklmnopqrstuvwxyz" +
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ" +
        "0123456789" +
        "!@#$%^&*()-_=+[]{}";

    // Rejeição de módulo: descarta bytes que causariam viés
    // quando o alfabeto não é divisor exato de 256.
    var resultado = new char[comprimento];
    var limite = (byte)(256 - 256 % alfabeto.Length); // descarta a "cauda" viesada
    var i = 0;
    while (i < comprimento)
    {
        var b = RandomNumberGenerator.GetBytes(1)[0];
        if (b < limite)
            resultado[i++] = alfabeto[b % alfabeto.Length];
        // bytes >= limite são descartados (rejection sampling)
    }
    return new string(resultado);
}
```

> **Por que rejection sampling?**
> Se o alfabeto tem 72 caracteres e o byte vai de 0 a 255 (256 valores),
> `256 % 72 = 40` — os primeiros 40 caracteres do alfabeto apareceriam com
> probabilidade `4/256` e os demais com `3/256`. Descartar os bytes acima do
> limite elimina esse viés e garante probabilidade exatamente igual para todos.

## Alternativas descartadas

- **`Guid.NewGuid().ToString()`:** não é projetado para senha; pode ter bits fixos dependendo
  da versão do GUID e tem entropia menor que parece.
- **Senha sugerida por LLM ou autocompletar:** distribui tokens pelo que é *mais provável*,
  não pelo que é *mais aleatório* — senhas geradas assim têm padrões exploráveis.
- **`Random` ou `Math.random()`:** PRNGs determinísticos; semente previsível em alguns contextos.

## Consequências

- Enquanto o fluxo de convite for o único caminho, esta decisão não muda nada no código.
- Quando for implementar qualquer geração de senha, copiar o trecho de referência acima
  — não improvisar, não usar biblioteca desconhecida, não pedir ao LLM que "complete" a senha.
- Revisar este ADR se for adotar um gerador de senhas de terceiro (ex.: biblioteca de
  geração de senhas pronunciáveis) — verificar se usa CSPRNG internamente.
