import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { defineConfig } from 'vite'

const clientDirectory = 'dist/client'
const contentTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
}

export default defineConfig({
  publicDir: false,
  plugins: [{
    name: 'embed-sentex-client',
    resolveId(source, importer) {
      if (source === './assets' && importer?.endsWith('/worker/index.ts')) return '\0sentex-client-assets'
    },
    load(id) {
      if (id !== '\0sentex-client-assets') return
      const files = readdirSync(clientDirectory, { recursive: true, withFileTypes: true }).filter((file) => file.isFile())
      const assets = files.map((file) => {
        const path = join(file.parentPath, file.name)
        const key = '/' + relative(clientDirectory, path).replaceAll('\\', '/')
        return [key, {
          type: contentTypes[extname(path)] ?? 'application/octet-stream',
          body: readFileSync(path).toString('base64'),
        }]
      })
      return 'export default new Map(' + JSON.stringify(assets) + ')'
    },
  }],
  build: {
    ssr: 'worker/index.ts',
    outDir: 'dist/server',
    emptyOutDir: true,
    rolldownOptions: { output: { entryFileNames: 'index.js' } },
  },
})
