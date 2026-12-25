import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import tailwindcss from '@tailwindcss/vite'
import process from 'node:process'

export default defineConfig({
  site: 'https://deniskhairutdinov.github.io',
  base: process.env.GITHUB_ACTIONS === 'true' ? '/max-creator' : '/',
  integrations: [react()],
  vite: { plugins: [tailwindcss()] },
})
