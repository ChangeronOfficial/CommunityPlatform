export default defineNuxtConfig({
  ssr: false,
  devtools: { enabled: false },
  compatibilityDate: '2026-01-01',
  app: { head: { title: 'Campus · Beiträge', htmlAttrs: { lang: 'de-CH' } } },
  vite: { server: { watch: { usePolling: true, interval: 800 } } }
})
