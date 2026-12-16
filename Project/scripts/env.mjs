// Shared by `npm run deploy` and `npm run dev:real`: reads Project/.env and checks the Firebase settings.
import { existsSync, readFileSync } from 'node:fs'

export function loadEnv() {
  const fromFile = existsSync('.env')
    ? Object.fromEntries(readFileSync('.env', 'utf8').split('\n').map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean)
      .map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]))
    : {}
  return { ...fromFile, ...process.env }
}

const REQUIRED = ['NUXT_PUBLIC_FIREBASE_API_KEY', 'NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN', 'NUXT_PUBLIC_FIREBASE_PROJECT_ID', 'NUXT_PUBLIC_FIREBASE_APP_ID']

/** Returns a list of problems, empty when the settings can connect to a real Firebase project. */
export function firebaseProblems(values) {
  const problems = []
  const missing = REQUIRED.filter((k) => !values[k])
  if (missing.length) problems.push(`Missing in Project/.env: ${missing.join(', ')}`)
  if (/^demo-/.test(values.NUXT_PUBLIC_FIREBASE_PROJECT_ID ?? '')) problems.push('NUXT_PUBLIC_FIREBASE_PROJECT_ID is a demo project. Use the real project id.')
  return problems
}
