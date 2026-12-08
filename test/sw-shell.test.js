import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { posix } from 'node:path'

// De service worker bewaart de app-shell vooraf (SHELL in public/sw.js). Een
// module die app.js importeert maar die daar niet in staat, is na de eerste keer
// laden dus niet offline beschikbaar: op het terrein zonder bereik ontbreekt dan
// precies dat stukje app. packing.js overkwam dat bijna, daarom controleert deze
// test de hele importlijst in plaats van alleen de modules die iemand toevallig
// onthoudt.
function importedModules(source) {
  const list = []
  const imports = source.matchAll(/^\s*import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm)
  for (const match of imports) {
    const specifier = match[1]
    if (!specifier.startsWith('.')) continue // alleen de eigen bestanden
    // './queue.js' naast app.js hoort in de cache als '/queue.js'.
    list.push(posix.join('/', specifier))
  }
  return list
}

// De shell als paden, zoals de service worker ze in de cache zet.
function shellEntries(source) {
  const block = /const SHELL = \[([\s\S]*?)\]/.exec(source)
  assert.ok(block, 'SHELL staat in public/sw.js')
  return [...block[1].matchAll(/'([^']+)'/g)].map((match) => match[1])
}

test('elke module die app.js importeert staat in de SHELL van de service worker', () => {
  const modules = importedModules(readFileSync('public/app.js', 'utf8'))
  const shell = new Set(shellEntries(readFileSync('public/sw.js', 'utf8')))

  // Zonder deze controle zou een kapotte leesregel de test stil laten slagen.
  assert.ok(modules.length >= 10, `de importlijst van app.js is gelezen (${modules.join(', ')})`)
  assert.ok(modules.includes('/packing.js'), 'packing.js hoort bij de geïmporteerde modules')

  const missing = [...new Set(modules)].filter((path) => !shell.has(path))
  assert.deepEqual(missing, [], `niet in de SHELL van public/sw.js: ${missing.join(', ')}`)
})
