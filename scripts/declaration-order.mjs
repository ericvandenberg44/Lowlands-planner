// Zoekt naar een specifieke soort fout in een client-bestand: een `const`, `let`
// of `class` die pas verderop wordt gedeclareerd, maar eerder al gebruikt wordt.
// Zo'n verwijzing valt in de temporal dead zone en gooit een ReferenceError.
// Staat die code in een try/catch, dan lijkt het net of er niets aan de hand is —
// precies waardoor de offline-wachtrij ooit stil leeg leek na een herstart.
//
// Geen parser-dependency: een kleine scanner die strings, template-teksten,
// comments en regexen overslaat, maar de code binnen ${...} wél meeneemt.

const REGEX_AFTER = new Set([
  undefined,
  '(',
  ',',
  '=',
  ':',
  '[',
  '!',
  '&&',
  '||',
  '?',
  '{',
  ';',
  '=>',
  '+',
  '-',
  '*',
  '%',
  '<',
  '>',
  'return',
  'typeof',
  'case',
  'in',
  'of',
])

const KEYWORDS = new Set([
  'const',
  'let',
  'var',
  'function',
  'class',
  'return',
  'if',
  'else',
  'for',
  'of',
  'in',
  'while',
  'do',
  'switch',
  'case',
  'break',
  'continue',
  'new',
  'typeof',
  'instanceof',
  'async',
  'await',
  'try',
  'catch',
  'finally',
  'throw',
  'delete',
  'void',
  'yield',
  'super',
  'this',
  'true',
  'false',
  'null',
  'undefined',
  'default',
  'export',
  'import',
  'from',
  'extends',
  'static',
])

const isIdStart = (c) => /[A-Za-z_$]/.test(c)
const isIdPart = (c) => /[A-Za-z0-9_$]/.test(c)

function skipQuoted(src, i) {
  const quote = src[i]
  i += 1
  while (i < src.length) {
    if (src[i] === '\\') i += 2
    else if (src[i] === quote) return i + 1
    else i += 1
  }
  return i
}

function skipRegex(src, i) {
  i += 1
  let inClass = false
  while (i < src.length) {
    const c = src[i]
    if (c === '\\') {
      i += 2
      continue
    }
    if (c === '[') inClass = true
    else if (c === ']') inClass = false
    else if (c === '/' && !inClass) {
      i += 1
      while (i < src.length && /[a-z]/i.test(src[i])) i += 1
      return i
    } else if (c === '\n') return i
    i += 1
  }
  return i
}

// Alle code-tokens, met hun positie. De tekst van strings, comments en
// template-teksten levert geen tokens op; de expressies in ${...} wel.
export function scan(src) {
  const tokens = []
  const state = { prev: undefined }

  const push = (value, index) => {
    tokens.push({ value, index, kind: isIdStart(value[0]) ? 'id' : 'punct' })
    state.prev = value
  }

  // Leest code vanaf `i`; stopt bij de sluitende `}` als stopAtBrace waar is.
  const readCode = (i, stopAtBrace) => {
    let depth = 0
    while (i < src.length) {
      const c = src[i]
      if (c === '\n' || c === ' ' || c === '\t' || c === '\r') {
        i += 1
        continue
      }
      if (c === '/' && src[i + 1] === '/') {
        const end = src.indexOf('\n', i)
        i = end < 0 ? src.length : end
        continue
      }
      if (c === '/' && src[i + 1] === '*') {
        const end = src.indexOf('*/', i + 2)
        i = end < 0 ? src.length : end + 2
        continue
      }
      if (c === "'" || c === '"') {
        i = skipQuoted(src, i)
        state.prev = 'string'
        continue
      }
      if (c === '`') {
        i = readTemplate(i)
        continue
      }
      if (c === '/' && REGEX_AFTER.has(state.prev)) {
        i = skipRegex(src, i)
        state.prev = 'regex'
        continue
      }
      if (isIdStart(c)) {
        let j = i + 1
        while (j < src.length && isIdPart(src[j])) j += 1
        push(src.slice(i, j), i)
        i = j
        continue
      }
      if (c === '{') {
        push(c, i)
        depth += 1
        i += 1
        continue
      }
      if (c === '}') {
        if (stopAtBrace && depth === 0) return i + 1
        push(c, i)
        depth -= 1
        i += 1
        continue
      }
      const two = src.slice(i, i + 2)
      if (two === '=>' || two === '&&' || two === '||') {
        push(two, i)
        i += 2
        continue
      }
      push(c, i)
      i += 1
    }
    return i
  }

  // Leest een template literal, inclusief de code in ${...}.
  const readTemplate = (i) => {
    i += 1
    while (i < src.length) {
      const c = src[i]
      if (c === '\\') {
        i += 2
        continue
      }
      if (c === '`') {
        state.prev = 'string'
        return i + 1
      }
      if (c === '$' && src[i + 1] === '{') {
        state.prev = '(' // in een expressie is een `/` geen afsluitende regex
        i = readCode(i + 2, true)
        state.prev = 'string'
        continue
      }
      i += 1
    }
    return i
  }

  readCode(0, false)
  return tokens
}

const lineOf = (src, index) => src.slice(0, index).split('\n').length
const startsLine = (src, index) => src.slice(src.lastIndexOf('\n', index) + 1, index) === ''

// Namen die op topniveau met const/let/var/class worden gedeclareerd. Topniveau
// is hier: het keyword staat als eerste teken van zijn regel. Binnen een functie
// staat het altijd ingesprongen, en tekst in strings of comments telt niet mee.
export function topLevelBindings(src) {
  const tokens = scan(src)
  const found = []
  for (let t = 0; t < tokens.length; t += 1) {
    const token = tokens[t]
    if (token.kind !== 'id') continue
    if (!['const', 'let', 'var', 'class'].includes(token.value)) continue
    if (!startsLine(src, token.index)) continue
    const next = tokens[t + 1]
    if (!next || next.kind !== 'id' || KEYWORDS.has(next.value)) continue
    found.push({
      name: next.value,
      kind: token.value,
      index: next.index,
      line: lineOf(src, next.index),
    })
  }
  return found
}

// Verwijzingen naar die namen die eerder in het bestand staan dan de declaratie.
export function earlyReferences(src) {
  const tokens = scan(src)
  const bindings = topLevelBindings(src)
  const byName = new Map(bindings.map((b) => [b.name, b]))
  const hits = []
  let previous = undefined
  for (const token of tokens) {
    if (token.kind === 'id' && !KEYWORDS.has(token.value)) {
      const binding = byName.get(token.value)
      // Een eigenschap (`obj.naam`) is geen verwijzing naar de binding.
      const isProperty = previous === '.' || previous === '?.'
      if (binding && !isProperty && token.index < binding.index) {
        hits.push({
          name: token.value,
          declaredOnLine: binding.line,
          kind: binding.kind,
          usedOnLine: lineOf(src, token.index),
          startsLine: startsLine(src, token.index),
        })
      }
    }
    previous = token.value
  }
  return hits
}

const isMain = process.argv[1] && process.argv[1].endsWith('declaration-order.mjs')
if (isMain) {
  const { readFileSync } = await import('node:fs')
  const file = process.argv[2] || 'public/app.js'
  const src = readFileSync(file, 'utf8')
  const bindings = topLevelBindings(src)
  const hits = earlyReferences(src)
  console.log(`${file}: ${bindings.length} top-level declaraties, ${hits.length} vroege verwijzingen`)
  for (const hit of hits) {
    console.log(
      `  regel ${hit.usedOnLine} gebruikt ${hit.name} (${hit.kind}, gedeclareerd op regel ${hit.declaredOnLine})`,
    )
  }
  process.exitCode = hits.length ? 1 : 0
}
