import { execFileSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

function revision() {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA
  if (sha && /^[0-9a-f]{40}$/i.test(sha)) return sha
  try {
    return execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

const sha = revision()

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'safelink-revision',
      generateBundle() {
        if (sha) this.emitFile({ type: 'asset', fileName: 'revision.txt', source: sha + '\n' })
      },
    },
  ],
  define: { 'import.meta.env.VITE_REVISION': JSON.stringify(sha) },
})
