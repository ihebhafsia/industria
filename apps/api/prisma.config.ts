import { resolve } from 'node:path'

import { config as loadEnvironment } from 'dotenv'
import { defineConfig } from 'prisma/config'

loadEnvironment({ path: resolve(__dirname, '../../.env'), quiet: true })
loadEnvironment({ override: true, path: resolve(__dirname, '.env'), quiet: true })

const localDatabaseUrl = 'postgresql://industria:industria_postgres_dev@127.0.0.1:5432/industria'
process.env.DATABASE_URL ??= localDatabaseUrl

export default defineConfig({
  datasource: {
    url: process.env.DATABASE_URL,
  },
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  schema: 'prisma/schema.prisma',
})
