// Stops `npm run deploy` before publishing a site that cannot connect to Firebase.
import { firebaseProblems, loadEnv } from './env.mjs'

const values = loadEnv()
const problems = firebaseProblems(values)
if (values.NUXT_PUBLIC_USE_EMULATOR === 'true') problems.push('NUXT_PUBLIC_USE_EMULATOR=true would make the deployed site talk to localhost.')

if (problems.length) {
  console.error(`\nCannot deploy:\n- ${problems.join('\n- ')}\n\nCopy .env.example to .env and fill it in (see DEPLOY.md, step 2).\n`)
  process.exit(1)
}
console.log(`Config looks good for project ${values.NUXT_PUBLIC_FIREBASE_PROJECT_ID}.`)
