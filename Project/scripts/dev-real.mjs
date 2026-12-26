// `npm run dev:real`: your local copy of the app (hot reload, your own UI changes) connected to the REAL Firebase
// project. No emulators and no Java needed. Works on Windows, macOS and Linux.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { firebaseProblems, loadEnv } from './env.mjs'

const values = loadEnv()
const problems = firebaseProblems(values)
if (problems.length) {
  console.error(`\nCannot connect to the real Firebase project:\n- ${problems.join('\n- ')}\n`)
  console.error('Copy .env.example to .env and fill in the NUXT_PUBLIC_FIREBASE_* values.')
  console.error('Ask your teammate for them, or find them in Firebase console > Project settings > Your apps > Web app.\n')
  process.exit(1)
}

const nuxt = 'node_modules/nuxt/bin/nuxt.mjs'
if (!existsSync(nuxt)) { console.error('Dependencies are not installed. Run: npm install'); process.exit(1) }

console.log(`\n  REAL DATA: project "${values.NUXT_PUBLIC_FIREBASE_PROJECT_ID}". What you do in the app changes the real database.\n`)
const child = spawn(process.execPath, [nuxt, 'dev', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, ...values, NUXT_PUBLIC_USE_EMULATOR: 'false' },
})
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
child.on('exit', (code) => process.exit(code ?? 0))
