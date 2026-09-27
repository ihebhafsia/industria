import { apiEnvironmentSchema, parseEnvironment } from '@industria/validation'
import { MiddlewareConsumer, Module, type NestModule } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'

import { AiModule } from './ai/ai.module'
import { AlertsModule } from './alerts/alerts.module'
import { AssetsModule } from './assets/assets.module'
import { AuditModule } from './audit/audit.module'
import { AccessTokenGuard } from './auth/access-token.guard'
import { AuthModule } from './auth/auth.module'
import { AuthorizationGuard } from './authorization/authorization.guard'
import { AuthorizationModule } from './authorization/authorization.module'
import { CorrelationIdInterceptor } from './common/http/correlation-id.interceptor'
import { CorrelationIdMiddleware } from './common/http/correlation-id.middleware'
import { ProblemDetailsFilter } from './common/http/problem-details.filter'
import { DatabaseModule } from './database/database.module'
import { EnergyModule } from './energy/energy.module'
import { HealthModule } from './health/health.module'
import { IncidentsModule } from './incidents/incidents.module'
import { InspectionsModule } from './inspections/inspections.module'
import { MaintenanceModule } from './maintenance/maintenance.module'
import { OrganizationsModule } from './organizations/organizations.module'
import { SitesModule } from './sites/sites.module'
import { TelemetryModule } from './telemetry/telemetry.module'
import { ZonesModule } from './zones/zones.module'

import type { ApiEnvironment } from '@industria/validation'

@Module({
  imports: [
    ConfigModule.forRoot({
      cache: true,
      envFilePath: ['.env', '../../.env'],
      isGlobal: true,
      validate: (environment) => parseEnvironment(apiEnvironmentSchema, environment),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<ApiEnvironment>) => [
        {
          limit: config.getOrThrow('RATE_LIMIT_MAX', { infer: true }),
          ttl: config.getOrThrow('RATE_LIMIT_WINDOW_MS', { infer: true }),
        },
      ],
    }),
    DatabaseModule,
    AiModule,
    EnergyModule,
    AuditModule,
    AuthModule,
    AuthorizationModule,
    HealthModule,
    OrganizationsModule,
    SitesModule,
    ZonesModule,
    AssetsModule,
    AlertsModule,
    IncidentsModule,
    MaintenanceModule,
    InspectionsModule,
    TelemetryModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AccessTokenGuard },
    { provide: APP_GUARD, useClass: AuthorizationGuard },
    { provide: APP_INTERCEPTOR, useClass: CorrelationIdInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*')
  }
}
