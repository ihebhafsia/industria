import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CorrelationIdInterceptor } from '../common/http/correlation-id.interceptor'
import { ProblemDetailsFilter } from '../common/http/problem-details.filter'

import { AssetsService } from './application/assets.service'
import { AssetsController } from './assets.controller'

describe('AssetsController identifier validation', () => {
  let app: INestApplication
  const assets = {
    getById: vi.fn(),
    list: vi.fn(),
  }

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [AssetsController],
      providers: [{ provide: AssetsService, useValue: assets }],
    }).compile()

    app = module.createNestApplication()
    app.useGlobalFilters(new ProblemDetailsFilter())
    app.useGlobalInterceptors(new CorrelationIdInterceptor())
    await app.init()
  })

  afterEach(async () => {
    vi.clearAllMocks()
    await app.close()
  })

  it('rejects malformed organization identifiers before querying a service', async () => {
    const response = await request(app.getHttpServer())
      .get('/organizations/not-a-uuid/assets/50000000-0000-4000-8000-000000000001')
      .expect(400)
      .expect('content-type', /application\/problem\+json/)
      .expect('x-correlation-id', /.+/)

    expect(response.body).toMatchObject({ code: 'HTTP_400', status: 400 })
    expect(response.body.correlationId).toBe(response.headers['x-correlation-id'])
    expect(assets.getById).not.toHaveBeenCalled()
  })

  it('rejects non-v4 asset identifiers before querying a service', async () => {
    await request(app.getHttpServer())
      .get(
        '/organizations/10000000-0000-4000-8000-000000000001/assets/00000000-0000-1000-8000-000000000001',
      )
      .expect(400)

    expect(assets.getById).not.toHaveBeenCalled()
  })
})
