// Built from inside a Veyra Labs checkout's web folder, where build.ps1 copies this folder as site-demo.
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url)).replaceAll('\\', '/')

// The two things that would need the app's server or its files are replaced by this folder's own.
const stand: Record<string, string> = { '/components/Terminal.tsx': here('Terminal.tsx'), '/screens/os/apps/index.tsx': here('apps.ts') }
const replace: Plugin = {
  name: 'site-demo',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    const found = await this.resolve(source, importer, { ...options, skipSelf: true })
    const swap = found && Object.entries(stand).find(([end]) => found.id.replaceAll('\\', '/').endsWith(`/src${end}`))
    return swap ? swap[1] : null
  },
}

export default defineConfig({
  root: here('.'),
  base: '/desktop/',
  publicDir: false,
  plugins: [replace, react(), tailwindcss()],
  define: { __BUILT__: 0, __VERSION__: JSON.stringify('0.5.0'), __COPY__: JSON.stringify('') },
  build: { outDir: here('out'), emptyOutDir: true, license: { fileName: 'third-party-licenses.md' }, chunkSizeWarningLimit: 1000 },
})
