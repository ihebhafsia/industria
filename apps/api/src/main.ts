import 'reflect-metadata'

import { RequestMethod } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'

import { AppModule } from './app.module'
import { RealtimeIoAdapter } from './realtime/realtime-io.adapter'

import type { ApiEnvironment } from '@industria/validation'

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule)
  const config = app.get<ConfigService<ApiEnvironment>>(ConfigService)
  const host = config.get('API_HOST', '127.0.0.1', { infer: true })
  const port = config.get('API_PORT', 3001, { infer: true })
  const origins = config.get('CORS_ORIGINS', ['http://localhost:3000'], { infer: true })

  app.useWebSocketAdapter(new RealtimeIoAdapter(app, origins))

  app.use(cookieParser())
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      hsts: config.get('NODE_ENV', 'development', { infer: true }) === 'production',
    }),
  )
  app.enableCors({
    allowedHeaders: ['Authorization', 'Content-Type'],
    credentials: true,
    exposedHeaders: ['X-Correlation-Id', 'Retry-After'],
    maxAge: 600,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    origin: origins,
  })
  app.enableShutdownHooks()
  app.setGlobalPrefix('api/v1', {
    exclude: [
      { method: RequestMethod.GET, path: 'health' },
      { method: RequestMethod.GET, path: 'health/live' },
    ],
  })

  await app.listen(port, host)
}

void bootstrap()
