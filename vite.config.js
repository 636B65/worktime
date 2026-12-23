import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite'
import { licenseHtml, licenseText, packages } from './scripts/licenses.js'
import { serviceWorker } from './scripts/worker.js'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  base: './',
  build: { rolldownOptions: { input: ['index.html', 'licenses.html'] } },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __COMPONENTS__: JSON.stringify(packages.filter(p => !p.dev)),
  },
  plugins: [{
    name: 'worktime-notices',
    transformIndexHtml(html) {
      return html.includes('<!-- notices -->') ? html.replace('<!-- notices -->', () => licenseHtml()) : html
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: licenseText() })
    },
    configureServer(server) {
      server.middlewares.use('/licenses.txt', (_, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.end(licenseText())
      })
    },
  }, {
    name: 'offline-copy',
    apply: 'build',
    // Runs after every file is in place, because the worker lists their checksums.
    writeBundle({ dir }) { writeFileSync(join(dir, 'sw.js'), serviceWorker(dir)) },
  }, {
    name: 'local-development',
    apply: 'serve',
    // Allow Vite's development connection and error overlay only when serving the source tree.
    transformIndexHtml(html) {
      return html.replace("connect-src 'none'", "connect-src 'self' ws: wss:")
        .replace("; require-trusted-types-for 'script'; trusted-types worktime", '')
    },
  }],
})
