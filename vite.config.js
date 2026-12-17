import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import chatHandler from './api/chat.js'
export default defineConfig(({ mode, command }) => {
  // `.env.production` is the tracked home of the public settings, so the pages
  // build reads it too instead of failing on a missing `.env.pages`. A local
  // `.env` / `.env.local` still wins, because it is merged last.
  const env = { ...loadEnv('production', process.cwd(), ''), ...loadEnv(mode, process.cwd(), '') }
  if (command === 'build' && (!env.VITE_SUPABASE_URL?.trim() || !env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || env.VITE_SUPABASE_URL.includes('YOUR-PROJECT'))) {
    throw new Error('Missing public Supabase configuration. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY before building. Never use a service-role key.')
  }
  for (const key of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'CHAT_ENABLED']) if (env[key] !== undefined) process.env[key] = env[key]
  // Vite inlines `import.meta.env` from its own env resolution, which never reads
  // `.env.production` under `--mode pages`. Mirror the merged public values into
  // process.env (Vite does read that) so the pages build is not shipped without
  // its Supabase configuration. An explicitly set variable still wins.
  for (const [key, value] of Object.entries(env)) if (key.startsWith('VITE_') && process.env[key] === undefined) process.env[key] = value
  return {
    base: mode === 'pages' ? '/aureatine/' : '/',
    build: {
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            if (/[\\/]node_modules[\\/]@supabase[\\/]/.test(id)) return 'supabase'
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
            return 'vendor'
          }
        }
      }
    },
    plugins: [react(), tailwindcss(), { name: 'local-chat-api', configureServer(server) { server.middlewares.use('/api/chat', (req, res) => { chatHandler(req, res).catch(() => { res.statusCode = 500; res.end('{"error":"Chat unavailable."}') }) }) } }],
    server: { host: '0.0.0.0', allowedHosts: ['.e2b.app'] }
  }
})
