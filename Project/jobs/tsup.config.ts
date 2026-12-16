import { defineConfig } from 'tsup'
// One self-contained script: ../utils and ../app/types are bundled, firebase-admin stays external.
export default defineConfig({ entry: ['src/run.ts'], format: ['cjs'], target: 'node22', outDir: 'dist', clean: true, sourcemap: true })
