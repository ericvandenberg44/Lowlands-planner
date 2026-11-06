import { build } from 'esbuild'

await build({
  entryPoints: ['src/worker.js'],
  outfile: 'test/.test-worker.js',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  alias: { '@freebuff/auth': './test/auth-stub.js' },
  logLevel: 'error',
})
