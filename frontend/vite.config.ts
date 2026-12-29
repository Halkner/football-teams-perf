import { execFile } from 'node:child_process'
import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/football-teams-perf/' : '/',
  plugins: [
    {
      name: 'calendar-refresh',
      configureServer(server) {
        // predev handles startup. Vite reloads the imported JSON on changes.
        const timer = setInterval(() => {
          execFile(process.execPath, ['scripts/sync.mjs'], { cwd: server.config.root },
            (error, stdout, stderr) => {
              if (error) server.config.logger.warn(stderr || error.message)
              else server.config.logger.info(stdout.trim())
            })
        }, 60 * 60 * 1000)
        server.httpServer?.once('close', () => clearInterval(timer))
      },
    },
    react(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
}))
