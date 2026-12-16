// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  devtools: { enabled: true },

  modules: [
    '@nuxtjs/tailwindcss',
  ],

  ssr: false, // single-page app: Firebase Auth only exists in the browser
  css: ['~/assets/css/main.css'],

  // Defaults = demo mode. Overridden automatically by NUXT_PUBLIC_* .env vars (..env / shell).
  runtimeConfig: {
    public: {
      useEmulator: true,
      firebase: {
        apiKey: '',
        authDomain: '',
        projectId: '',
        storageBucket: '',
        messagingSenderId: '',
        appId: '',
        measurementId: '',
      },
    },
  },

  app: {
    head: {
      title: 'BillBuddy · A little clarity, a lot more calm',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content: 'Keep track of your spending, bills, subscriptions and budgets with BillBuddy.'
        },
      ],
      link: [
      ],
    },
  },

  compatibilityDate: '2024-11-01',
})
