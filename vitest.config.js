import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  root,
  test: {
    projects: [
      {
        root,
        test: {
          name: 'node',
          include: ['src/**/*.{test,spec}.ts'],
          environment: 'node',
          // Lets specs stub the #imports that auth0-nuxt's own files use.
          server: { deps: { inline: ['@auth0/auth0-nuxt'] } },
        },
      },
    ],
  },
})
