import { resolve } from 'node:path'

import { config as loadEnvironment } from 'dotenv'
import { defineConfig } from 'vitest/config'

loadEnvironment({ path: resolve(__dirname, '../../.env'), quiet: true })
loadEnvironment({ override: true, path: resolve(__dirname, '.env'), quiet: true })
process.env.TEST_DATABASE_URL ??=
  'postgresql://industria:industria_postgres_dev@127.0.0.1:5432/industria_test'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.integration.test.ts'],
    maxWorkers: 1,
  },
})
