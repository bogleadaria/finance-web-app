// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  devtools: { enabled: true },

  modules: ["@nuxtjs/tailwindcss"],

  ssr: false, // single-page app: Firebase Auth only exists in the browser
  css: ["~/assets/css/main.css"],

  // Defaults = demo mode. Overridden automatically by NUXT_PUBLIC_* .env vars (..env / shell).
  runtimeConfig: {
    public: {
      // Local emulators in development, the real Firebase project in a production build (nuxt generate).
      // Force either with NUXT_PUBLIC_USE_EMULATOR=true|false.
      useEmulator: process.env.NODE_ENV !== 'production',
      // Must match the region of the Cloud Functions (FUNCTIONS_REGION in functions/.env)
      functionsRegion: 'us-central1',
      firebase: {
        apiKey: "",
        authDomain: "",
        projectId: "",
        storageBucket: "",
        messagingSenderId: "",
        appId: "",
        measurementId: "",
      },
    },
  },

  app: {
    head: {
      title: "BillBuddy",
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "description",
          content:
            "Keep track of your spending, bills, subscriptions and budgets with BillBuddy.",
        },
      ],
      link: [
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg?v=2" },
      ],
    },
  },

  compatibilityDate: "2024-11-01",
});
