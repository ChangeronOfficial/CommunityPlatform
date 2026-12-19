export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  app: { head: { title: 'Campus · Beiträge', htmlAttrs: { lang: 'de-CH' } } },
  runtimeConfig: {
    apiServerBase: process.env.API_SERVER_BASE || 'http://localhost:3001',
    public: {
      apiBase: ''
    }
  }
})
