import {
  AlertEventType,
  AlertResolutionType,
  AlertScopeType,
  AlertSeverity,
  AlertStatus,
  AssetCategory,
  Criticality,
  IdentityProvider,
  ComplianceDocumentType,
  ComplianceVerificationStatus,
  DocumentSource,
  DocumentVersionStatus,
  InspectionFrequencyUnit,
  InspectionRecurrenceBasis,
  InspectionResult,
  InspectionStatus,
  InspectionTypeCategory,
  IncidentEventSource,
  IncidentEventType,
  IncidentRootCauseCategory,
  IncidentSeverity,
  IncidentStatus,
  MaintenanceEventType,
  MaintenanceScheduleType,
  MembershipStatus,
  OperationalStatus,
  PrismaClient,
  Role,
  SensorType,
  TelemetryMeasurement,
  TelemetryQuality,
  UserStatus,
  WorkOrderPriority,
  WorkOrderSource,
  WorkOrderStatus,
} from '@prisma/client'
import { argon2id, hash } from 'argon2'

import { seedEnergyDemo } from './seed-energy'

const prisma = new PrismaClient()

const ids = {
  organization: '10000000-0000-4000-8000-000000000001',
  users: {
    owner: '10000000-0000-4000-8000-000000000002',
    manager: '10000000-0000-4000-8000-000000000004',
    technician: '10000000-0000-4000-8000-000000000006',
    viewer: '10000000-0000-4000-8000-000000000008',
  },
  memberships: {
    owner: '10000000-0000-4000-8000-000000000003',
    manager: '10000000-0000-4000-8000-000000000005',
    technician: '10000000-0000-4000-8000-000000000007',
    viewer: '10000000-0000-4000-8000-000000000009',
  },
  identities: {
    owner: '11000000-0000-4000-8000-000000000001',
    manager: '11000000-0000-4000-8000-000000000002',
    technician: '11000000-0000-4000-8000-000000000003',
    viewer: '11000000-0000-4000-8000-000000000004',
  },
  site: '20000000-0000-4000-8000-000000000001',
  twinScene: '60000000-0000-4000-8000-000000000001',
  zones: {
    production: '30000000-0000-4000-8000-000000000001',
    utilities: '30000000-0000-4000-8000-000000000002',
    storage: '30000000-0000-4000-8000-000000000003',
    maintenance: '30000000-0000-4000-8000-000000000004',
  },
  assetTypes: {
    injectionMachine: '40000000-0000-4000-8000-000000000001',
    industrialRobot: '40000000-0000-4000-8000-000000000002',
    airCompressor: '40000000-0000-4000-8000-000000000003',
    hvac: '40000000-0000-4000-8000-000000000004',
    electricalCabinet: '40000000-0000-4000-8000-000000000005',
    storageTank: '40000000-0000-4000-8000-000000000006',
    automaticDoor: '40000000-0000-4000-8000-000000000007',
  },
  assets: {
    m01: '50000000-0000-4000-8000-000000000001',
    m02: '50000000-0000-4000-8000-000000000002',
    r01: '50000000-0000-4000-8000-000000000003',
    c01: '50000000-0000-4000-8000-000000000004',
    hvac01: '50000000-0000-4000-8000-000000000005',
    e01: '50000000-0000-4000-8000-000000000006',
    t01: '50000000-0000-4000-8000-000000000007',
    d01: '50000000-0000-4000-8000-000000000008',
  },
  maintenancePlans: {
    m01Calendar: '70000000-0000-4000-8000-000000000001',
    c01Runtime: '70000000-0000-4000-8000-000000000002',
    hvacCalendar: '70000000-0000-4000-8000-000000000003',
    r01Manual: '70000000-0000-4000-8000-000000000004',
  },
  workOrders: {
    m01Overdue: '71000000-0000-4000-8000-000000000001',
    c01Upcoming: '71000000-0000-4000-8000-000000000002',
    hvacCritical: '71000000-0000-4000-8000-000000000003',
    r01Completed: '71000000-0000-4000-8000-000000000004',
    c01IncidentCorrective: '71000000-0000-4000-8000-000000000005',
  },
  maintenanceEvents: {
    m01Generated: '72000000-0000-4000-8000-000000000001',
    c01Generated: '72000000-0000-4000-8000-000000000002',
    hvacGenerated: '72000000-0000-4000-8000-000000000003',
    r01Created: '72000000-0000-4000-8000-000000000004',
    r01Completed: '72000000-0000-4000-8000-000000000005',
  },
  inspectionTypes: {
    electricalAnnual: '80000000-0000-4000-8000-000000000001',
    machineSemiannual: '80000000-0000-4000-8000-000000000002',
    pressureMultiYear: '80000000-0000-4000-8000-000000000003',
  },
  inspections: {
    electricalPrevious: '81000000-0000-4000-8000-000000000001',
    electricalNext: '81000000-0000-4000-8000-000000000002',
    machinePrevious: '81000000-0000-4000-8000-000000000003',
    machineOverdue: '81000000-0000-4000-8000-000000000004',
    compressorNext: '81000000-0000-4000-8000-000000000005',
  },
  compliance: {
    document: '82000000-0000-4000-8000-000000000001',
    version: '82000000-0000-4000-8000-000000000002',
    link: '82000000-0000-4000-8000-000000000003',
  },
  alertRules: {
    c01Temperature: '90000000-0000-4000-8000-000000000001',
    c01Vibration: '90000000-0000-4000-8000-000000000002',
    c01Pressure: '90000000-0000-4000-8000-000000000003',
    e01Temperature: '90000000-0000-4000-8000-000000000004',
    hvacTemperature: '90000000-0000-4000-8000-000000000005',
    m01CycleTime: '90000000-0000-4000-8000-000000000006',
    c01Power: '90000000-0000-4000-8000-000000000007',
  },
  alerts: {
    c01TemperatureIncident: '91000000-0000-4000-8000-000000000001',
    c01VibrationIncident: '91000000-0000-4000-8000-000000000002',
  },
  incident: '92000000-0000-4000-8000-000000000001',
} as const

const demoUsers = [
  {
    allSites: true,
    displayName: 'Demo Owner',
    email: 'owner@industria.local',
    id: ids.users.owner,
    identityId: ids.identities.owner,
    membershipId: ids.memberships.owner,
    role: Role.OWNER,
  },
  {
    allSites: true,
    displayName: 'Demo Plant Manager',
    email: 'manager@industria.local',
    id: ids.users.manager,
    identityId: ids.identities.manager,
    membershipId: ids.memberships.manager,
    role: Role.PLANT_MANAGER,
  },
  {
    allSites: false,
    displayName: 'Demo Technician',
    email: 'technician@industria.local',
    id: ids.users.technician,
    identityId: ids.identities.technician,
    membershipId: ids.memberships.technician,
    role: Role.TECHNICIAN,
  },
  {
    allSites: false,
    displayName: 'Demo Viewer',
    email: 'viewer@industria.local',
    id: ids.users.viewer,
    identityId: ids.identities.viewer,
    membershipId: ids.memberships.viewer,
    role: Role.VIEWER,
  },
] as const

interface DemoSensorDefinition {
  assetCode: string
  assetId: string
  faultMaximum?: number
  label: string
  measurement: TelemetryMeasurement
  suffix: string
  type: SensorType
  unit: string
  warningMaximum?: number
}

async function seed(): Promise<void> {
  const seedDemoUsers = process.env.NODE_ENV !== 'production'
  const demoPassword = process.env.DEMO_USER_PASSWORD ?? 'IndustriaDemo!2026'
  const passwordHashes = seedDemoUsers
    ? await Promise.all(
        demoUsers.map(() =>
          hash(demoPassword, {
            memoryCost: 19_456,
            parallelism: 1,
            timeCost: 2,
            type: argon2id,
          }),
        ),
      )
    : []
  const maintenanceNow = new Date()
  const relativeDate = (days: number) =>
    new Date(maintenanceNow.getTime() + days * 24 * 60 * 60 * 1_000)

  await prisma.$transaction(
    async (database) => {
      await database.organization.upsert({
        create: {
          id: ids.organization,
          mqttKey: 'org_industria_demo',
          name: 'INDUSTRIA Demo Manufacturing',
          slug: 'industria-demo-manufacturing',
        },
        update: {
          mqttKey: 'org_industria_demo',
          name: 'INDUSTRIA Demo Manufacturing',
          slug: 'industria-demo-manufacturing',
        },
        where: { id: ids.organization },
      })

      if (seedDemoUsers) {
        for (const [index, demoUser] of demoUsers.entries()) {
          const passwordHash = passwordHashes[index]
          if (passwordHash === undefined) {
            throw new Error('A password hash was not generated for a development demo user.')
          }

          await database.user.upsert({
            create: {
              displayName: demoUser.displayName,
              email: demoUser.email,
              id: demoUser.id,
              status: UserStatus.ACTIVE,
            },
            update: {
              displayName: demoUser.displayName,
              email: demoUser.email,
              status: UserStatus.ACTIVE,
            },
            where: { id: demoUser.id },
          })
          await database.userIdentity.upsert({
            create: {
              id: demoUser.identityId,
              passwordHash,
              provider: IdentityProvider.LOCAL,
              providerSubject: demoUser.email,
              userId: demoUser.id,
              verifiedAt: new Date(),
            },
            update: {
              passwordHash,
              providerSubject: demoUser.email,
              verifiedAt: new Date(),
            },
            where: { id: demoUser.identityId },
          })
          await database.membershipSiteScope.deleteMany({
            where: { membershipId: demoUser.membershipId, organizationId: ids.organization },
          })
          await database.membership.upsert({
            create: {
              allSites: false,
              id: demoUser.membershipId,
              organizationId: ids.organization,
              status: MembershipStatus.ACTIVE,
              userId: demoUser.id,
            },
            update: { allSites: false, status: MembershipStatus.ACTIVE },
            where: { id: demoUser.membershipId },
          })
          await database.membershipRole.deleteMany({
            where: { membershipId: demoUser.membershipId, organizationId: ids.organization },
          })
          await database.membershipRole.create({
            data: {
              membershipId: demoUser.membershipId,
              organizationId: ids.organization,
              role: demoUser.role,
            },
          })
        }
      }

      await database.site.upsert({
        create: {
          code: 'SOU-01',
          id: ids.site,
          locationName: 'Sousse, Tunisia',
          name: 'Sousse Smart Factory',
          mqttKey: 'site_sousse_factory',
          organizationId: ids.organization,
          timezone: 'Africa/Tunis',
        },
        update: {
          code: 'SOU-01',
          locationName: 'Sousse, Tunisia',
          name: 'Sousse Smart Factory',
          mqttKey: 'site_sousse_factory',
          organizationId: ids.organization,
          timezone: 'Africa/Tunis',
        },
        where: { id: ids.site },
      })

      if (seedDemoUsers) {
        for (const demoUser of demoUsers) {
          if (demoUser.allSites) {
            await database.membership.update({
              data: { allSites: true },
              where: { id: demoUser.membershipId },
            })
          } else {
            await database.membershipSiteScope.create({
              data: {
                membershipId: demoUser.membershipId,
                organizationId: ids.organization,
                siteId: ids.site,
              },
            })
          }
        }
      }

      const zones = [
        {
          code: 'PROD',
          description: 'Production machines and robotic automation.',
          id: ids.zones.production,
          name: 'Production',
        },
        {
          code: 'UTIL',
          description: 'Compressed air, climate, and electrical utilities.',
          id: ids.zones.utilities,
          name: 'Utilities',
        },
        {
          code: 'STOR',
          description: 'Material and process storage area.',
          id: ids.zones.storage,
          name: 'Storage',
        },
        {
          code: 'MAINT',
          description: 'Maintenance workshop and facility access equipment.',
          id: ids.zones.maintenance,
          name: 'Maintenance',
        },
      ] as const

      for (const zone of zones) {
        await database.zone.upsert({
          create: {
            ...zone,
            organizationId: ids.organization,
            siteId: ids.site,
          },
          update: {
            code: zone.code,
            description: zone.description,
            name: zone.name,
            organizationId: ids.organization,
            siteId: ids.site,
          },
          where: { id: zone.id },
        })
      }

      const assetTypes = [
        {
          category: AssetCategory.PRODUCTION,
          code: 'INJECTION_MACHINE',
          description: 'Plastic injection production machine.',
          id: ids.assetTypes.injectionMachine,
          name: 'Injection Machine',
        },
        {
          category: AssetCategory.PRODUCTION,
          code: 'INDUSTRIAL_ROBOT',
          description: 'Programmable industrial robot.',
          id: ids.assetTypes.industrialRobot,
          name: 'Industrial Robot',
        },
        {
          category: AssetCategory.UTILITIES,
          code: 'AIR_COMPRESSOR',
          description: 'Industrial compressed-air supply equipment.',
          id: ids.assetTypes.airCompressor,
          name: 'Air Compressor',
        },
        {
          category: AssetCategory.UTILITIES,
          code: 'HVAC',
          description: 'Heating, ventilation, and air-conditioning unit.',
          id: ids.assetTypes.hvac,
          name: 'HVAC Unit',
        },
        {
          category: AssetCategory.UTILITIES,
          code: 'ELECTRICAL_CABINET',
          description: 'Industrial electrical distribution cabinet.',
          id: ids.assetTypes.electricalCabinet,
          name: 'Electrical Cabinet',
        },
        {
          category: AssetCategory.STORAGE,
          code: 'STORAGE_TANK',
          description: 'Industrial material storage tank.',
          id: ids.assetTypes.storageTank,
          name: 'Storage Tank',
        },
        {
          category: AssetCategory.FACILITY,
          code: 'AUTOMATIC_DOOR',
          description: 'Automatic facility access door.',
          id: ids.assetTypes.automaticDoor,
          name: 'Automatic Door',
        },
      ] as const

      for (const assetType of assetTypes) {
        await database.assetType.upsert({
          create: { ...assetType, organizationId: null },
          update: { ...assetType, organizationId: null },
          where: { id: assetType.id },
        })
      }

      const assets = [
        {
          assetTypeId: ids.assetTypes.injectionMachine,
          code: 'M01',
          commissionedAt: new Date('2022-02-14T00:00:00.000Z'),
          criticality: Criticality.HIGH,
          description: 'Primary injection molding machine.',
          id: ids.assets.m01,
          manufacturer: 'INDUSTRIA Demo Equipment',
          model: 'IM-220',
          model3dId: 'asset-m01',
          mqttKey: 'asset_m01',
          name: 'Injection Machine 01',
          operationalStatus: OperationalStatus.RUNNING,
          positionX: -4,
          positionY: 0,
          positionZ: -3,
          rotationY: Math.PI / 2,
          serialNumber: 'DEMO-IM-0001',
          zoneId: ids.zones.production,
        },
        {
          assetTypeId: ids.assetTypes.injectionMachine,
          code: 'M02',
          commissionedAt: new Date('2022-05-09T00:00:00.000Z'),
          criticality: Criticality.HIGH,
          description: 'Secondary injection molding machine.',
          id: ids.assets.m02,
          manufacturer: 'INDUSTRIA Demo Equipment',
          model: 'IM-220',
          model3dId: 'asset-m02',
          mqttKey: 'asset_m02',
          name: 'Injection Machine 02',
          operationalStatus: OperationalStatus.STOPPED,
          positionX: 0,
          positionY: 0,
          positionZ: -3,
          rotationY: Math.PI / 2,
          serialNumber: 'DEMO-IM-0002',
          zoneId: ids.zones.production,
        },
        {
          assetTypeId: ids.assetTypes.industrialRobot,
          code: 'R01',
          commissionedAt: new Date('2023-01-16T00:00:00.000Z'),
          criticality: Criticality.HIGH,
          description: 'Material-handling robot between production cells.',
          id: ids.assets.r01,
          manufacturer: 'INDUSTRIA Demo Robotics',
          model: 'IR-6A',
          model3dId: 'asset-r01',
          mqttKey: 'asset_r01',
          name: 'Industrial Robot',
          operationalStatus: OperationalStatus.RUNNING,
          positionX: 4,
          positionY: 0,
          positionZ: -1,
          rotationY: Math.PI,
          serialNumber: 'DEMO-IR-0001',
          zoneId: ids.zones.production,
        },
        {
          assetTypeId: ids.assetTypes.airCompressor,
          code: 'C01',
          commissionedAt: new Date('2021-09-01T00:00:00.000Z'),
          criticality: Criticality.CRITICAL,
          description: 'Primary plant compressed-air source.',
          id: ids.assets.c01,
          manufacturer: 'INDUSTRIA Demo Utilities',
          model: 'AC-75',
          model3dId: 'asset-c01',
          mqttKey: 'asset_c01',
          name: 'Air Compressor',
          operationalStatus: OperationalStatus.RUNNING,
          positionX: -6,
          positionY: 0,
          positionZ: 5,
          rotationY: 0,
          serialNumber: 'DEMO-AC-0001',
          zoneId: ids.zones.utilities,
        },
        {
          assetTypeId: ids.assetTypes.hvac,
          code: 'HVAC01',
          commissionedAt: new Date('2021-11-15T00:00:00.000Z'),
          criticality: Criticality.MEDIUM,
          description: 'Factory climate-control unit.',
          id: ids.assets.hvac01,
          manufacturer: 'INDUSTRIA Demo Utilities',
          model: 'AHU-40',
          model3dId: 'asset-hvac01',
          mqttKey: 'asset_hvac01',
          name: 'HVAC Unit',
          operationalStatus: OperationalStatus.RUNNING,
          positionX: -2,
          positionY: 0,
          positionZ: 6,
          rotationY: 0,
          serialNumber: 'DEMO-HVAC-0001',
          zoneId: ids.zones.utilities,
        },
        {
          assetTypeId: ids.assetTypes.electricalCabinet,
          code: 'E01',
          commissionedAt: new Date('2021-08-12T00:00:00.000Z'),
          criticality: Criticality.CRITICAL,
          description: 'Main low-voltage electrical cabinet.',
          id: ids.assets.e01,
          manufacturer: 'INDUSTRIA Demo Electrical',
          model: 'LV-MDB',
          model3dId: 'asset-e01',
          mqttKey: 'asset_e01',
          name: 'Electrical Cabinet',
          operationalStatus: OperationalStatus.WARNING,
          positionX: 2,
          positionY: 0,
          positionZ: 6,
          rotationY: -Math.PI / 2,
          serialNumber: 'DEMO-LV-0001',
          zoneId: ids.zones.utilities,
        },
        {
          assetTypeId: ids.assetTypes.storageTank,
          code: 'T01',
          commissionedAt: new Date('2022-07-04T00:00:00.000Z'),
          criticality: Criticality.MEDIUM,
          description: 'Raw material storage tank.',
          id: ids.assets.t01,
          manufacturer: 'INDUSTRIA Demo Process',
          model: 'ST-20',
          model3dId: 'asset-t01',
          mqttKey: 'asset_t01',
          name: 'Storage Tank',
          operationalStatus: OperationalStatus.RUNNING,
          positionX: 7,
          positionY: 0,
          positionZ: 4,
          rotationY: 0,
          serialNumber: 'DEMO-ST-0001',
          zoneId: ids.zones.storage,
        },
        {
          assetTypeId: ids.assetTypes.automaticDoor,
          code: 'D01',
          commissionedAt: new Date('2023-03-27T00:00:00.000Z'),
          criticality: Criticality.LOW,
          description: 'Automatic access door beside the maintenance area.',
          id: ids.assets.d01,
          manufacturer: 'INDUSTRIA Demo Access',
          model: 'AD-300',
          model3dId: 'asset-d01',
          mqttKey: 'asset_d01',
          name: 'Automatic Door',
          operationalStatus: OperationalStatus.STOPPED,
          positionX: 2,
          positionY: 0,
          positionZ: 10,
          rotationY: 0,
          serialNumber: 'DEMO-AD-0001',
          zoneId: ids.zones.maintenance,
        },
      ] as const

      const twinScene = await database.twinScene.upsert({
        create: {
          id: ids.twinScene,
          name: 'Sousse Smart Factory procedural layout',
          organizationId: ids.organization,
          siteId: ids.site,
        },
        update: { name: 'Sousse Smart Factory procedural layout' },
        where: { organizationId_siteId: { organizationId: ids.organization, siteId: ids.site } },
      })

      for (const asset of assets) {
        const { model3dId, positionX, positionY, positionZ, rotationY, ...assetRecord } = asset

        await database.asset.upsert({
          create: {
            ...assetRecord,
            organizationId: ids.organization,
            siteId: ids.site,
          },
          update: {
            ...assetRecord,
            archiveReason: null,
            archivedAt: null,
            organizationId: ids.organization,
            siteId: ids.site,
          },
          where: { id: asset.id },
        })

        await database.twinAssetBinding.upsert({
          create: {
            assetId: asset.id,
            model3dId,
            organizationId: ids.organization,
            positionX,
            positionY,
            positionZ,
            rotationX: 0,
            rotationY,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            sceneId: twinScene.id,
            siteId: ids.site,
          },
          update: {
            model3dId,
            positionX,
            positionY,
            positionZ,
            rotationX: 0,
            rotationY,
            rotationZ: 0,
            scaleX: 1,
            scaleY: 1,
            scaleZ: 1,
            sceneId: twinScene.id,
          },
          where: {
            organizationId_siteId_assetId: {
              assetId: asset.id,
              organizationId: ids.organization,
              siteId: ids.site,
            },
          },
        })
      }

      const sensorDefinitions: DemoSensorDefinition[] = []
      const addSensors = (
        assetCode: string,
        assetId: string,
        definitions: readonly Omit<DemoSensorDefinition, 'assetCode' | 'assetId'>[],
      ): void => {
        sensorDefinitions.push(
          ...definitions.map((definition) => ({ ...definition, assetCode, assetId })),
        )
      }

      const productionSensors = [
        {
          label: 'Cycle time',
          measurement: TelemetryMeasurement.CYCLE_TIME,
          suffix: 'cycle_time',
          type: SensorType.CYCLE_TIME,
          unit: 's',
        },
        {
          faultMaximum: 120,
          label: 'Barrel temperature',
          measurement: TelemetryMeasurement.TEMPERATURE,
          suffix: 'temperature',
          type: SensorType.TEMPERATURE,
          unit: 'Cel',
          warningMaximum: 95,
        },
        {
          label: 'Active power',
          measurement: TelemetryMeasurement.POWER,
          suffix: 'power',
          type: SensorType.POWER,
          unit: 'kW',
        },
        {
          label: 'Accumulated runtime',
          measurement: TelemetryMeasurement.RUNTIME,
          suffix: 'runtime',
          type: SensorType.RUNTIME,
          unit: 's',
        },
        {
          label: 'Machine state',
          measurement: TelemetryMeasurement.MACHINE_STATE,
          suffix: 'machine_state',
          type: SensorType.MACHINE_STATE,
          unit: 'state',
        },
      ] as const
      addSensors('M01', ids.assets.m01, productionSensors)
      addSensors('M02', ids.assets.m02, productionSensors)
      addSensors('C01', ids.assets.c01, [
        {
          faultMaximum: 105,
          label: 'Discharge temperature',
          measurement: TelemetryMeasurement.TEMPERATURE,
          suffix: 'temperature',
          type: SensorType.TEMPERATURE,
          unit: 'Cel',
          warningMaximum: 90,
        },
        {
          label: 'Discharge pressure',
          measurement: TelemetryMeasurement.PRESSURE,
          suffix: 'pressure',
          type: SensorType.PRESSURE,
          unit: 'kPa',
        },
        {
          faultMaximum: 8,
          label: 'Motor vibration',
          measurement: TelemetryMeasurement.VIBRATION,
          suffix: 'vibration',
          type: SensorType.VIBRATION,
          unit: 'mm/s',
          warningMaximum: 5,
        },
        {
          label: 'Motor speed',
          measurement: TelemetryMeasurement.RPM,
          suffix: 'rpm',
          type: SensorType.RPM,
          unit: 'r/min',
        },
        {
          label: 'Active power',
          measurement: TelemetryMeasurement.POWER,
          suffix: 'power',
          type: SensorType.POWER,
          unit: 'kW',
        },
        {
          label: 'Accumulated runtime',
          measurement: TelemetryMeasurement.RUNTIME,
          suffix: 'runtime',
          type: SensorType.RUNTIME,
          unit: 's',
        },
      ])
      addSensors('HVAC01', ids.assets.hvac01, [
        {
          label: 'Inlet temperature',
          measurement: TelemetryMeasurement.INLET_TEMPERATURE,
          suffix: 'inlet_temperature',
          type: SensorType.TEMPERATURE,
          unit: 'Cel',
        },
        {
          label: 'Outlet temperature',
          measurement: TelemetryMeasurement.OUTLET_TEMPERATURE,
          suffix: 'outlet_temperature',
          type: SensorType.TEMPERATURE,
          unit: 'Cel',
        },
        {
          label: 'Fan speed',
          measurement: TelemetryMeasurement.FAN_SPEED,
          suffix: 'fan_speed',
          type: SensorType.FAN_SPEED,
          unit: '%',
        },
        {
          label: 'Duct pressure',
          measurement: TelemetryMeasurement.PRESSURE,
          suffix: 'pressure',
          type: SensorType.PRESSURE,
          unit: 'kPa',
        },
        {
          label: 'Active power',
          measurement: TelemetryMeasurement.POWER,
          suffix: 'power',
          type: SensorType.POWER,
          unit: 'kW',
        },
      ])
      addSensors('T01', ids.assets.t01, [
        {
          label: 'Tank level',
          measurement: TelemetryMeasurement.LEVEL,
          suffix: 'level',
          type: SensorType.LEVEL,
          unit: '%',
        },
        {
          label: 'Product temperature',
          measurement: TelemetryMeasurement.TEMPERATURE,
          suffix: 'temperature',
          type: SensorType.TEMPERATURE,
          unit: 'Cel',
        },
        {
          label: 'Head pressure',
          measurement: TelemetryMeasurement.PRESSURE,
          suffix: 'pressure',
          type: SensorType.PRESSURE,
          unit: 'kPa',
        },
      ])
      addSensors('E01', ids.assets.e01, [
        {
          label: 'Line voltage',
          measurement: TelemetryMeasurement.VOLTAGE,
          suffix: 'voltage',
          type: SensorType.VOLTAGE,
          unit: 'V',
        },
        {
          label: 'Line current',
          measurement: TelemetryMeasurement.CURRENT,
          suffix: 'current',
          type: SensorType.CURRENT,
          unit: 'A',
        },
        {
          label: 'Active power',
          measurement: TelemetryMeasurement.POWER,
          suffix: 'power',
          type: SensorType.POWER,
          unit: 'kW',
        },
        {
          faultMaximum: 85,
          label: 'Cabinet temperature',
          measurement: TelemetryMeasurement.TEMPERATURE,
          suffix: 'temperature',
          type: SensorType.TEMPERATURE,
          unit: 'Cel',
          warningMaximum: 60,
        },
      ])
      addSensors('C01', ids.assets.c01, [
        {
          label: 'Compressor state',
          measurement: TelemetryMeasurement.MACHINE_STATE,
          suffix: 'machine_state',
          type: SensorType.MACHINE_STATE,
          unit: 'state',
        },
      ])

      for (const [index, sensor] of sensorDefinitions.entries()) {
        const id = `90000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`
        const code = `${sensor.assetCode}_${sensor.suffix}`.toUpperCase()
        const mqttKey = `sensor_${sensor.assetCode.toLowerCase()}_${sensor.suffix}`
        await database.sensor.upsert({
          create: {
            acceptedSourceId: 'demo-simulator-01',
            acceptedSourceKind: 'simulator',
            assetId: sensor.assetId,
            canonicalUnit: sensor.unit,
            code,
            expectedIntervalSeconds: 1,
            faultMaximum: sensor.faultMaximum,
            id,
            measurement: sensor.measurement,
            mqttKey,
            name: sensor.label,
            organizationId: ids.organization,
            siteId: ids.site,
            staleAfterSeconds: 10,
            type: sensor.type,
            warningMaximum: sensor.warningMaximum,
          },
          update: {
            acceptedSourceId: 'demo-simulator-01',
            acceptedSourceKind: 'simulator',
            active: true,
            canonicalUnit: sensor.unit,
            code,
            expectedIntervalSeconds: 1,
            faultMaximum: sensor.faultMaximum ?? null,
            measurement: sensor.measurement,
            mqttKey,
            name: sensor.label,
            staleAfterSeconds: 10,
            type: sensor.type,
            warningMaximum: sensor.warningMaximum ?? null,
          },
          where: { id },
        })
      }

      const alertRules = [
        {
          assetId: ids.assets.c01,
          description: 'Compressor discharge temperature remains above 85 degrees Celsius.',
          durationSeconds: 60,
          id: ids.alertRules.c01Temperature,
          metric: 'temperature',
          name: 'C01 high temperature',
          operator: 'GT',
          severity: AlertSeverity.HIGH,
          unit: 'Cel',
          value: 85,
        },
        {
          assetId: ids.assets.c01,
          description: 'Compressor vibration remains above 7 mm/s RMS.',
          durationSeconds: 90,
          id: ids.alertRules.c01Vibration,
          metric: 'vibration',
          name: 'C01 vibration degradation',
          operator: 'GT',
          severity: AlertSeverity.CRITICAL,
          unit: 'mm/s',
          value: 7,
        },
        {
          assetId: ids.assets.c01,
          description: 'Compressor pressure remains below the configured 5 bar equivalent.',
          durationSeconds: 30,
          id: ids.alertRules.c01Pressure,
          metric: 'pressure',
          name: 'C01 low pressure',
          operator: 'LT',
          severity: AlertSeverity.WARNING,
          unit: 'kPa',
          value: 500,
        },
        {
          assetId: ids.assets.e01,
          description: 'Electrical cabinet internal temperature remains above 60 degrees Celsius.',
          durationSeconds: 120,
          id: ids.alertRules.e01Temperature,
          metric: 'temperature',
          name: 'E01 cabinet temperature',
          operator: 'GT',
          severity: AlertSeverity.HIGH,
          unit: 'Cel',
          value: 60,
        },
        {
          assetId: ids.assets.hvac01,
          description: 'HVAC outlet temperature exceeds the configured comfort/process limit.',
          durationSeconds: 0,
          id: ids.alertRules.hvacTemperature,
          metric: 'outlet_temperature',
          name: 'HVAC01 outlet temperature limit',
          operator: 'GT',
          severity: AlertSeverity.WARNING,
          unit: 'Cel',
          value: 28,
        },
        {
          assetId: ids.assets.m01,
          description: 'Production cycle time remains above the configured baseline.',
          durationSeconds: 60,
          id: ids.alertRules.m01CycleTime,
          metric: 'cycle_time',
          name: 'M01 cycle time above baseline',
          operator: 'GT',
          severity: AlertSeverity.WARNING,
          unit: 's',
          value: 38,
        },
        {
          assetId: ids.assets.c01,
          description: 'Compressor demand remains above the sustained energy threshold.',
          durationSeconds: 120,
          id: ids.alertRules.c01Power,
          metric: 'power',
          name: 'C01 sustained power spike',
          operator: 'GT',
          severity: AlertSeverity.HIGH,
          unit: 'kW',
          value: 30,
        },
      ] as const

      for (const rule of alertRules) {
        const conditions = {
          conditions: [
            { metric: rule.metric, operator: rule.operator, unit: rule.unit, value: rule.value },
          ],
          logic: 'AND',
        }
        await database.alertRule.upsert({
          create: {
            assetId: rule.assetId,
            autoResolve: true,
            conditions,
            cooldownSeconds: 300,
            createdByUserId: seedDemoUsers ? ids.users.owner : null,
            description: rule.description,
            durationSeconds: rule.durationSeconds,
            enabled: true,
            id: rule.id,
            metric: rule.metric,
            name: rule.name,
            organizationId: ids.organization,
            recoveryDurationSeconds: 60,
            scopeType: AlertScopeType.ASSET,
            severity: rule.severity,
            siteId: ids.site,
          },
          update: {
            assetId: rule.assetId,
            conditions,
            description: rule.description,
            durationSeconds: rule.durationSeconds,
            enabled: true,
            metric: rule.metric,
            name: rule.name,
            severity: rule.severity,
          },
          where: { id: rule.id },
        })
        await database.alertRuleMetric.upsert({
          create: {
            metric: rule.metric,
            organizationId: ids.organization,
            ruleId: rule.id,
            siteId: ids.site,
          },
          update: {},
          where: {
            organizationId_siteId_ruleId_metric: {
              metric: rule.metric,
              organizationId: ids.organization,
              ruleId: rule.id,
              siteId: ids.site,
            },
          },
        })
      }

      const inspectionChecklist = [
        {
          completed: false,
          id: '83000000-0000-4000-8000-000000000001',
          label: 'Verify isolation and safe access',
          note: null,
          required: true,
        },
        {
          completed: false,
          id: '83000000-0000-4000-8000-000000000002',
          label: 'Record measured condition and observations',
          note: null,
          required: true,
        },
      ]
      const inspectionTypes = [
        {
          category: InspectionTypeCategory.VERIFICATION,
          code: 'ELEC-ANNUAL',
          description: 'Configurable annual verification for electrical distribution equipment.',
          dueSoonDays: 30,
          evidenceRequired: true,
          frequencyUnit: InspectionFrequencyUnit.YEAR,
          frequencyValue: 1,
          id: ids.inspectionTypes.electricalAnnual,
          name: 'Annual electrical verification',
          recurrenceBasis: InspectionRecurrenceBasis.PREVIOUS_DUE_DATE,
          warningDays: 60,
        },
        {
          category: InspectionTypeCategory.PERIODIC_CONTROL,
          code: 'MACHINE-SEMIANNUAL',
          description: 'Configurable semiannual machinery control.',
          dueSoonDays: 21,
          evidenceRequired: false,
          frequencyUnit: InspectionFrequencyUnit.MONTH,
          frequencyValue: 6,
          id: ids.inspectionTypes.machineSemiannual,
          name: 'Semiannual machine control',
          recurrenceBasis: InspectionRecurrenceBasis.COMPLETION_DATE,
          warningDays: 45,
        },
        {
          category: InspectionTypeCategory.REQUALIFICATION,
          code: 'PRESSURE-2Y',
          description: 'Configurable multi-year pressure-equipment requalification.',
          dueSoonDays: 45,
          evidenceRequired: true,
          frequencyUnit: InspectionFrequencyUnit.YEAR,
          frequencyValue: 2,
          id: ids.inspectionTypes.pressureMultiYear,
          name: 'Pressure equipment requalification',
          recurrenceBasis: InspectionRecurrenceBasis.PREVIOUS_DUE_DATE,
          warningDays: 120,
        },
      ] as const

      for (const type of inspectionTypes) {
        await database.inspectionType.upsert({
          create: {
            ...type,
            checklistTemplate: inspectionChecklist,
            organizationId: ids.organization,
          },
          update: {
            ...type,
            checklistTemplate: inspectionChecklist,
          },
          where: { id: type.id },
        })
      }

      const scheduledInspections = [
        {
          assetId: ids.assets.e01,
          dueAt: relativeDate(18),
          id: ids.inspections.electricalNext,
          inspectionTypeId: ids.inspectionTypes.electricalAnnual,
        },
        {
          assetId: ids.assets.m01,
          dueAt: relativeDate(-10),
          id: ids.inspections.machineOverdue,
          inspectionTypeId: ids.inspectionTypes.machineSemiannual,
        },
        {
          assetId: ids.assets.c01,
          dueAt: relativeDate(160),
          id: ids.inspections.compressorNext,
          inspectionTypeId: ids.inspectionTypes.pressureMultiYear,
        },
      ] as const

      for (const inspection of scheduledInspections) {
        const type = inspectionTypes.find(({ id }) => id === inspection.inspectionTypeId)
        if (!type) throw new Error('Inspection seed type is missing.')
        await database.inspection.upsert({
          create: {
            ...inspection,
            checklist: inspectionChecklist,
            createdByMembershipId: seedDemoUsers ? ids.memberships.manager : null,
            definitionSnapshot: {
              category: type.category,
              code: type.code,
              dueSoonDays: type.dueSoonDays,
              evidenceRequired: type.evidenceRequired,
              frequencyUnit: type.frequencyUnit,
              frequencyValue: type.frequencyValue,
              name: type.name,
              recurrenceBasis: type.recurrenceBasis,
              version: 1,
              warningDays: type.warningDays,
            },
            inspectionTypeVersion: 1,
            organizationId: ids.organization,
            siteId: ids.site,
            status: InspectionStatus.SCHEDULED,
          },
          update: {
            checklist: inspectionChecklist,
            dueAt: inspection.dueAt,
            status: InspectionStatus.SCHEDULED,
          },
          where: { id: inspection.id },
        })
      }

      if (seedDemoUsers) {
        const completedChecklist = inspectionChecklist.map((item) => ({ ...item, completed: true }))
        const completedInspections = [
          {
            assetId: ids.assets.e01,
            completedAt: relativeDate(-347),
            dueAt: relativeDate(-347),
            id: ids.inspections.electricalPrevious,
            inspectionTypeId: ids.inspectionTypes.electricalAnnual,
            observations: 'Verification completed with no blocking finding.',
            result: InspectionResult.COMPLIANT,
          },
          {
            assetId: ids.assets.m01,
            completedAt: relativeDate(-190),
            dueAt: relativeDate(-190),
            id: ids.inspections.machinePrevious,
            inspectionTypeId: ids.inspectionTypes.machineSemiannual,
            observations: 'Guard label should be renewed at the next planned intervention.',
            result: InspectionResult.COMPLIANT_WITH_OBSERVATION,
          },
        ] as const

        for (const inspection of completedInspections) {
          const type = inspectionTypes.find(({ id }) => id === inspection.inspectionTypeId)
          if (!type) throw new Error('Inspection seed type is missing.')
          await database.inspection.upsert({
            create: {
              ...inspection,
              checklist: completedChecklist,
              createdByMembershipId: ids.memberships.manager,
              definitionSnapshot: {
                category: type.category,
                code: type.code,
                dueSoonDays: type.dueSoonDays,
                evidenceRequired: type.evidenceRequired,
                frequencyUnit: type.frequencyUnit,
                frequencyValue: type.frequencyValue,
                name: type.name,
                recurrenceBasis: type.recurrenceBasis,
                version: 1,
                warningDays: type.warningDays,
              },
              inspectionTypeVersion: 1,
              inspectorMembershipId: ids.memberships.manager,
              organizationId: ids.organization,
              siteId: ids.site,
              status: InspectionStatus.COMPLETED,
            },
            update: {
              checklist: completedChecklist,
              completedAt: inspection.completedAt,
              inspectorMembershipId: ids.memberships.manager,
              observations: inspection.observations,
              result: inspection.result,
              status: InspectionStatus.COMPLETED,
            },
            where: { id: inspection.id },
          })
        }

        await database.document.upsert({
          create: {
            id: ids.compliance.document,
            organizationId: ids.organization,
            title: 'Electrical verification certificate',
          },
          update: { title: 'Electrical verification certificate' },
          where: { id: ids.compliance.document },
        })
        await database.documentVersion.upsert({
          create: {
            availableAt: relativeDate(-347),
            documentId: ids.compliance.document,
            externalUrl: 'https://example.invalid/industria-demo/electrical-verification',
            id: ids.compliance.version,
            organizationId: ids.organization,
            source: DocumentSource.EXTERNAL_REFERENCE,
            status: DocumentVersionStatus.AVAILABLE,
            uploadedByMembershipId: ids.memberships.manager,
            versionNumber: 1,
          },
          update: {
            availableAt: relativeDate(-347),
            externalUrl: 'https://example.invalid/industria-demo/electrical-verification',
            status: DocumentVersionStatus.AVAILABLE,
          },
          where: { id: ids.compliance.version },
        })
        await database.complianceDocument.upsert({
          create: {
            assetId: ids.assets.e01,
            documentType: ComplianceDocumentType.CERTIFICATE,
            documentVersionId: ids.compliance.version,
            effectiveAt: relativeDate(-347),
            expiresAt: relativeDate(18),
            id: ids.compliance.link,
            inspectionId: ids.inspections.electricalPrevious,
            issuedAt: relativeDate(-347),
            issuer: 'Demo accredited inspection body',
            organizationId: ids.organization,
            referenceNumber: 'DEMO-ELEC-2026-001',
            siteId: ids.site,
            verificationStatus: ComplianceVerificationStatus.VERIFIED,
          },
          update: {
            expiresAt: relativeDate(18),
            verificationStatus: ComplianceVerificationStatus.VERIFIED,
          },
          where: { id: ids.compliance.link },
        })
      }

      const planChecklist = [
        {
          completed: false,
          completedAt: null,
          id: '73000000-0000-4000-8000-000000000001',
          label: 'Apply lockout/tagout procedure',
          required: true,
        },
        {
          completed: false,
          completedAt: null,
          id: '73000000-0000-4000-8000-000000000002',
          label: 'Record condition after service',
          required: true,
        },
      ]
      const maintenancePlans = [
        {
          assetId: ids.assets.m01,
          calendarIntervalUnit: 'MONTH' as const,
          calendarIntervalValue: 6,
          checklistTemplate: planChecklist,
          defaultPriority: WorkOrderPriority.HIGH,
          description: 'Six-month inspection, lubrication, and safety verification.',
          id: ids.maintenancePlans.m01Calendar,
          leadTimeDays: 14,
          name: 'Six-month preventive service',
          nextDueAt: relativeDate(-7),
          scheduleType: MaintenanceScheduleType.CALENDAR,
        },
        {
          assetId: ids.assets.c01,
          checklistTemplate: planChecklist,
          currentRuntimeHours: 1_900,
          defaultPriority: WorkOrderPriority.HIGH,
          description: 'Service compressor every 2,000 operating hours.',
          id: ids.maintenancePlans.c01Runtime,
          leadTimeDays: 0,
          name: '2,000-hour compressor service',
          nextDueRuntimeHours: 2_000,
          runtimeIntervalHours: 2_000,
          runtimeLeadHours: 200,
          scheduleType: MaintenanceScheduleType.RUNTIME,
        },
        {
          assetId: ids.assets.hvac01,
          calendarIntervalUnit: 'MONTH' as const,
          calendarIntervalValue: 6,
          checklistTemplate: planChecklist,
          defaultPriority: WorkOrderPriority.CRITICAL,
          description: 'Inspect filters, belts, drains, and airflow.',
          id: ids.maintenancePlans.hvacCalendar,
          leadTimeDays: 21,
          name: 'HVAC semiannual inspection',
          nextDueAt: relativeDate(10),
          scheduleType: MaintenanceScheduleType.CALENDAR,
        },
        {
          assetId: ids.assets.r01,
          checklistTemplate: planChecklist,
          defaultPriority: WorkOrderPriority.MEDIUM,
          description: 'Technician-triggered robot maintenance procedure.',
          id: ids.maintenancePlans.r01Manual,
          leadTimeDays: 0,
          name: 'Robot manual service procedure',
          scheduleType: MaintenanceScheduleType.MANUAL,
        },
      ] as const

      for (const plan of maintenancePlans) {
        await database.maintenancePlan.upsert({
          create: {
            ...plan,
            defaultAssigneeMembershipId: seedDemoUsers ? ids.memberships.technician : null,
            organizationId: ids.organization,
            scheduleTimezone: 'Africa/Tunis',
            siteId: ids.site,
          },
          update: {
            ...plan,
            defaultAssigneeMembershipId: seedDemoUsers ? ids.memberships.technician : null,
            scheduleTimezone: 'Africa/Tunis',
          },
          where: { id: plan.id },
        })
      }

      const workOrders = [
        {
          assetId: ids.assets.m01,
          checklist: planChecklist,
          dueAt: relativeDate(-7),
          id: ids.workOrders.m01Overdue,
          maintenancePlanId: ids.maintenancePlans.m01Calendar,
          number: `WO-${maintenanceNow.getUTCFullYear()}-0001`,
          planVersion: 1,
          priority: WorkOrderPriority.HIGH,
          status: WorkOrderStatus.OPEN,
          title: 'Six-month preventive service — M01',
        },
        {
          assetId: ids.assets.c01,
          checklist: planChecklist,
          dueRuntimeHours: 2_000,
          id: ids.workOrders.c01Upcoming,
          maintenancePlanId: ids.maintenancePlans.c01Runtime,
          number: `WO-${maintenanceNow.getUTCFullYear()}-0002`,
          planVersion: 1,
          priority: WorkOrderPriority.HIGH,
          status: WorkOrderStatus.PLANNED,
          title: '2,000-hour compressor service — C01',
        },
        {
          assetId: ids.assets.hvac01,
          checklist: planChecklist,
          dueAt: relativeDate(10),
          id: ids.workOrders.hvacCritical,
          maintenancePlanId: ids.maintenancePlans.hvacCalendar,
          number: `WO-${maintenanceNow.getUTCFullYear()}-0003`,
          planVersion: 1,
          priority: WorkOrderPriority.CRITICAL,
          status: WorkOrderStatus.OPEN,
          title: 'HVAC semiannual inspection — HVAC01',
        },
      ] as const

      for (const workOrder of workOrders) {
        await database.workOrder.upsert({
          create: {
            ...workOrder,
            assignedMembershipId: seedDemoUsers ? ids.memberships.technician : null,
            createdByMembershipId: seedDemoUsers ? ids.memberships.manager : null,
            organizationId: ids.organization,
            planSnapshot: {
              maintenancePlanId: workOrder.maintenancePlanId,
              scheduleTimezone: 'Africa/Tunis',
            },
            siteId: ids.site,
            source: WorkOrderSource.PLAN,
          },
          update: {
            ...workOrder,
            assignedMembershipId: seedDemoUsers ? ids.memberships.technician : null,
            createdByMembershipId: seedDemoUsers ? ids.memberships.manager : null,
            completionSummary: null,
            completedAt: null,
            completedByMembershipId: null,
            planSnapshot: {
              maintenancePlanId: workOrder.maintenancePlanId,
              scheduleTimezone: 'Africa/Tunis',
            },
          },
          where: { id: workOrder.id },
        })
      }

      if (seedDemoUsers) {
        const completedAt = relativeDate(-2)
        await database.workOrder.upsert({
          create: {
            assetId: ids.assets.r01,
            assignedMembershipId: seedDemoUsers ? ids.memberships.technician : null,
            checklist: planChecklist.map((item) => ({
              ...item,
              completed: true,
              completedAt: completedAt.toISOString(),
            })),
            completedAt,
            completedByMembershipId: ids.memberships.technician,
            completionSummary: 'Robot inspection completed; lubrication and safety checks passed.',
            createdByMembershipId: seedDemoUsers ? ids.memberships.manager : null,
            id: ids.workOrders.r01Completed,
            number: `WO-${maintenanceNow.getUTCFullYear()}-0004`,
            organizationId: ids.organization,
            priority: WorkOrderPriority.MEDIUM,
            siteId: ids.site,
            source: WorkOrderSource.MANUAL,
            status: WorkOrderStatus.COMPLETED,
            title: 'Robot post-shift inspection',
          },
          update: {
            assignedMembershipId: seedDemoUsers ? ids.memberships.technician : null,
            checklist: planChecklist.map((item) => ({
              ...item,
              completed: true,
              completedAt: completedAt.toISOString(),
            })),
            completedAt,
            completedByMembershipId: ids.memberships.technician,
            completionSummary: 'Robot inspection completed; lubrication and safety checks passed.',
            status: WorkOrderStatus.COMPLETED,
          },
          where: { id: ids.workOrders.r01Completed },
        })

        const events = [
          {
            assetId: ids.assets.m01,
            id: ids.maintenanceEvents.m01Generated,
            type: MaintenanceEventType.GENERATED,
            workOrderId: ids.workOrders.m01Overdue,
          },
          {
            assetId: ids.assets.c01,
            id: ids.maintenanceEvents.c01Generated,
            type: MaintenanceEventType.GENERATED,
            workOrderId: ids.workOrders.c01Upcoming,
          },
          {
            assetId: ids.assets.hvac01,
            id: ids.maintenanceEvents.hvacGenerated,
            type: MaintenanceEventType.GENERATED,
            workOrderId: ids.workOrders.hvacCritical,
          },
          {
            assetId: ids.assets.r01,
            id: ids.maintenanceEvents.r01Created,
            type: MaintenanceEventType.CREATED,
            workOrderId: ids.workOrders.r01Completed,
          },
        ] as const

        for (const event of events) {
          await database.maintenanceEvent.upsert({
            create: {
              ...event,
              actorMembershipId: seedDemoUsers ? ids.memberships.manager : null,
              organizationId: ids.organization,
              siteId: ids.site,
            },
            update: {},
            where: { id: event.id },
          })
        }
        await database.maintenanceEvent.upsert({
          create: {
            actorMembershipId: seedDemoUsers ? ids.memberships.technician : null,
            assetId: ids.assets.r01,
            fromStatus: WorkOrderStatus.IN_PROGRESS,
            id: ids.maintenanceEvents.r01Completed,
            occurredAt: completedAt,
            organizationId: ids.organization,
            siteId: ids.site,
            toStatus: WorkOrderStatus.COMPLETED,
            type: MaintenanceEventType.COMPLETED,
            workOrderId: ids.workOrders.r01Completed,
          },
          update: {},
          where: { id: ids.maintenanceEvents.r01Completed },
        })
      }
      const workOrderYear = maintenanceNow.getUTCFullYear()
      const [currentWorkOrderCounter, existingWorkOrderNumbers] = await Promise.all([
        database.workOrderCounter.findUnique({
          where: {
            organizationId_siteId_year: {
              organizationId: ids.organization,
              siteId: ids.site,
              year: workOrderYear,
            },
          },
        }),
        database.workOrder.findMany({
          select: { number: true },
          where: {
            number: { startsWith: `WO-${workOrderYear}-` },
            organizationId: ids.organization,
            siteId: ids.site,
          },
        }),
      ])
      const highestAllocatedWorkOrderNumber = existingWorkOrderNumbers.reduce(
        (highest, workOrder) => {
          const sequence = Number.parseInt(workOrder.number.slice(-4), 10)
          return Number.isSafeInteger(sequence) && sequence < 9_000
            ? Math.max(highest, sequence)
            : highest
        },
        4,
      )
      const nextWorkOrderNumber = Math.max(
        5,
        highestAllocatedWorkOrderNumber + 1,
        currentWorkOrderCounter?.nextNumber ?? 0,
      )
      await database.workOrderCounter.upsert({
        create: {
          nextNumber: nextWorkOrderNumber,
          organizationId: ids.organization,
          siteId: ids.site,
          year: workOrderYear,
        },
        update: { nextNumber: nextWorkOrderNumber },
        where: {
          organizationId_siteId_year: {
            organizationId: ids.organization,
            siteId: ids.site,
            year: workOrderYear,
          },
        },
      })

      if (seedDemoUsers) {
        const scenarioStart = new Date(maintenanceNow.getTime() - 3 * 60 * 60 * 1_000)
        const at = (minutes: number) => new Date(scenarioStart.getTime() + minutes * 60 * 1_000)
        const detectedAt = at(15)
        const acknowledgedAt = at(22)
        const mitigationStartedAt = at(50)
        const mitigatedAt = at(65)
        const resolvedAt = at(85)
        const incidentReference = `INC-${maintenanceNow.getUTCFullYear()}-00001`

        const scenarioAlerts = [
          {
            id: ids.alerts.c01TemperatureIncident,
            message: 'C01 discharge temperature exceeded the sustained high-temperature threshold.',
            ruleId: ids.alertRules.c01Temperature,
            severity: AlertSeverity.HIGH,
            title: 'C01 discharge temperature high',
            triggerMetric: 'temperature',
            triggerUnit: 'Cel',
            triggerValue: 94.2,
          },
          {
            id: ids.alerts.c01VibrationIncident,
            message: 'C01 motor vibration crossed the critical mechanical threshold.',
            ruleId: ids.alertRules.c01Vibration,
            severity: AlertSeverity.CRITICAL,
            title: 'C01 critical vibration',
            triggerMetric: 'vibration',
            triggerUnit: 'mm/s',
            triggerValue: 9.1,
          },
        ] as const

        for (const alert of scenarioAlerts) {
          const thresholdSnapshot = {
            conditions: [
              {
                metric: alert.triggerMetric,
                operator: 'GT',
                unit: alert.triggerUnit,
                value: alert.triggerMetric === 'temperature' ? 85 : 7,
              },
            ],
            logic: 'AND',
          }
          await database.alert.upsert({
            create: {
              acknowledgedAt,
              acknowledgedByUserId: ids.users.technician,
              assetId: ids.assets.c01,
              createdAt: detectedAt,
              id: alert.id,
              message: alert.message,
              organizationId: ids.organization,
              resolutionNote:
                'Condition cleared after compressor isolation, coupling alignment, and verification run.',
              resolutionType: AlertResolutionType.MANUAL,
              resolvedAt: mitigatedAt,
              resolvedByUserId: ids.users.technician,
              ruleId: alert.ruleId,
              severity: alert.severity,
              siteId: ids.site,
              status: AlertStatus.RESOLVED,
              thresholdSnapshot,
              title: alert.title,
              triggeredAt: detectedAt,
              triggerMetric: alert.triggerMetric,
              triggerUnit: alert.triggerUnit,
              triggerValue: alert.triggerValue,
              version: 3,
            },
            update: {
              acknowledgedAt,
              acknowledgedByUserId: ids.users.technician,
              message: alert.message,
              resolutionNote:
                'Condition cleared after compressor isolation, coupling alignment, and verification run.',
              resolutionType: AlertResolutionType.MANUAL,
              resolvedAt: mitigatedAt,
              resolvedByUserId: ids.users.technician,
              severity: alert.severity,
              status: AlertStatus.RESOLVED,
              thresholdSnapshot,
              title: alert.title,
              triggeredAt: detectedAt,
              triggerMetric: alert.triggerMetric,
              triggerUnit: alert.triggerUnit,
              triggerValue: alert.triggerValue,
              version: 3,
            },
            where: { id: alert.id },
          })
        }

        const alertEvents = scenarioAlerts.flatMap((alert, alertIndex) => [
          {
            alertId: alert.id,
            id: `91100000-0000-4000-8000-${String(alertIndex * 3 + 1).padStart(12, '0')}`,
            message: alert.message,
            occurredAt: detectedAt,
            type: AlertEventType.TRIGGERED,
            value: alert.triggerValue,
          },
          {
            alertId: alert.id,
            id: `91100000-0000-4000-8000-${String(alertIndex * 3 + 2).padStart(12, '0')}`,
            message: 'Alert acknowledged during incident triage.',
            occurredAt: acknowledgedAt,
            type: AlertEventType.ACKNOWLEDGED,
            value: null,
          },
          {
            alertId: alert.id,
            id: `91100000-0000-4000-8000-${String(alertIndex * 3 + 3).padStart(12, '0')}`,
            message: 'Alert resolved after mitigation verification.',
            occurredAt: mitigatedAt,
            type: AlertEventType.RESOLVED,
            value: null,
          },
        ])
        for (const event of alertEvents) {
          await database.alertEvent.upsert({
            create: {
              actorUserId: event.type === AlertEventType.TRIGGERED ? null : ids.users.technician,
              alertId: event.alertId,
              assetId: ids.assets.c01,
              id: event.id,
              message: event.message,
              metadata: {},
              occurredAt: event.occurredAt,
              organizationId: ids.organization,
              siteId: ids.site,
              type: event.type,
              value: event.value,
            },
            update: {
              occurredAt: event.occurredAt,
              value: event.value,
            },
            where: { id: event.id },
          })
        }

        await database.workOrder.upsert({
          create: {
            assetId: ids.assets.c01,
            assignedMembershipId: ids.memberships.technician,
            checklist: [
              {
                completed: true,
                completedAt: at(61).toISOString(),
                id: 'isolate',
                label: 'Isolate compressor and verify zero energy',
                required: true,
              },
              {
                completed: true,
                completedAt: at(63).toISOString(),
                id: 'align',
                label: 'Realign motor coupling and verify bearings',
                required: true,
              },
            ],
            completedAt: at(68),
            completedByMembershipId: ids.memberships.technician,
            completionSummary:
              'Coupling realigned, fasteners torqued, and verification run returned vibration to baseline.',
            createdAt: at(45),
            createdByMembershipId: ids.memberships.manager,
            description: `Corrective work originating from ${incidentReference}.`,
            id: ids.workOrders.c01IncidentCorrective,
            number: `WO-${maintenanceNow.getUTCFullYear()}-9001`,
            organizationId: ids.organization,
            priority: WorkOrderPriority.CRITICAL,
            siteId: ids.site,
            source: WorkOrderSource.MANUAL,
            status: WorkOrderStatus.COMPLETED,
            title: 'C01 coupling alignment and bearing verification',
            version: 4,
          },
          update: {
            assignedMembershipId: ids.memberships.technician,
            completedAt: at(68),
            completedByMembershipId: ids.memberships.technician,
            completionSummary:
              'Coupling realigned, fasteners torqued, and verification run returned vibration to baseline.',
            description: `Corrective work originating from ${incidentReference}.`,
            number: `WO-${maintenanceNow.getUTCFullYear()}-9001`,
            priority: WorkOrderPriority.CRITICAL,
            status: WorkOrderStatus.COMPLETED,
            title: 'C01 coupling alignment and bearing verification',
            version: 4,
          },
          where: { id: ids.workOrders.c01IncidentCorrective },
        })

        await database.incident.upsert({
          create: {
            acknowledgedAt,
            assignedToUserId: ids.users.technician,
            createdAt: detectedAt,
            createdByUserId: ids.users.manager,
            description:
              'Rising discharge temperature and critical vibration indicated a mechanical coupling fault on C01.',
            detectedAt,
            id: ids.incident,
            mitigatedAt,
            mitigationStartedAt,
            organizationId: ids.organization,
            primaryAssetId: ids.assets.c01,
            reference: incidentReference,
            resolutionSummary:
              'C01 returned to service after coupling alignment, bearing verification, and a stable monitored run.',
            resolvedAt,
            rootCauseCategory: IncidentRootCauseCategory.MECHANICAL,
            rootCauseSummary:
              'Motor-compressor coupling misalignment increased vibration and thermal load; no sensor or control fault was found.',
            severity: IncidentSeverity.CRITICAL,
            siteId: ids.site,
            startedAt: scenarioStart,
            status: IncidentStatus.RESOLVED,
            title: 'C01 vibration and discharge temperature excursion',
            version: 9,
          },
          update: {
            acknowledgedAt,
            assignedToUserId: ids.users.technician,
            description:
              'Rising discharge temperature and critical vibration indicated a mechanical coupling fault on C01.',
            detectedAt,
            mitigatedAt,
            mitigationStartedAt,
            primaryAssetId: ids.assets.c01,
            reference: incidentReference,
            resolutionSummary:
              'C01 returned to service after coupling alignment, bearing verification, and a stable monitored run.',
            resolvedAt,
            rootCauseCategory: IncidentRootCauseCategory.MECHANICAL,
            rootCauseSummary:
              'Motor-compressor coupling misalignment increased vibration and thermal load; no sensor or control fault was found.',
            severity: IncidentSeverity.CRITICAL,
            startedAt: scenarioStart,
            status: IncidentStatus.RESOLVED,
            title: 'C01 vibration and discharge temperature excursion',
            version: 9,
          },
          where: { id: ids.incident },
        })

        await database.incidentAsset.upsert({
          create: {
            assetId: ids.assets.c01,
            attachedAt: detectedAt,
            attachedByUserId: ids.users.manager,
            incidentId: ids.incident,
            organizationId: ids.organization,
            siteId: ids.site,
          },
          update: { attachedAt: detectedAt, attachedByUserId: ids.users.manager },
          where: {
            organizationId_incidentId_assetId: {
              assetId: ids.assets.c01,
              incidentId: ids.incident,
              organizationId: ids.organization,
            },
          },
        })
        for (const alert of scenarioAlerts) {
          await database.incidentAlert.upsert({
            create: {
              alertId: alert.id,
              assetId: ids.assets.c01,
              attachedAt: detectedAt,
              attachedByUserId: ids.users.manager,
              incidentId: ids.incident,
              organizationId: ids.organization,
              siteId: ids.site,
            },
            update: { attachedAt: detectedAt, attachedByUserId: ids.users.manager },
            where: {
              organizationId_incidentId_alertId: {
                alertId: alert.id,
                incidentId: ids.incident,
                organizationId: ids.organization,
              },
            },
          })
        }
        await database.incidentWorkOrder.upsert({
          create: {
            assetId: ids.assets.c01,
            incidentId: ids.incident,
            linkedAt: at(45),
            linkedByUserId: ids.users.manager,
            organizationId: ids.organization,
            siteId: ids.site,
            workOrderId: ids.workOrders.c01IncidentCorrective,
          },
          update: { linkedAt: at(45), linkedByUserId: ids.users.manager },
          where: {
            organizationId_incidentId_workOrderId: {
              incidentId: ids.incident,
              organizationId: ids.organization,
              workOrderId: ids.workOrders.c01IncidentCorrective,
            },
          },
        })

        const incidentEvents = [
          {
            at: detectedAt,
            message: `${incidentReference} created from correlated C01 alerts.`,
            metadata: { kind: 'creation', sourceAlertId: ids.alerts.c01VibrationIncident },
            source: IncidentEventSource.USER,
            type: IncidentEventType.INCIDENT_CREATED,
          },
          {
            at: detectedAt,
            message: 'Primary asset C01 attached.',
            metadata: { assetId: ids.assets.c01, kind: 'asset' },
            source: IncidentEventSource.USER,
            type: IncidentEventType.ASSET_ATTACHED,
          },
          {
            at: detectedAt,
            message: 'Critical vibration alert triggered at 9.1 mm/s.',
            metadata: { alertId: ids.alerts.c01VibrationIncident, kind: 'alert' },
            source: IncidentEventSource.SYSTEM,
            type: IncidentEventType.ALERT_TRIGGERED,
          },
          {
            at: detectedAt,
            message: 'Temperature and vibration alerts attached as immutable evidence.',
            metadata: { alertId: ids.alerts.c01TemperatureIncident, kind: 'alert' },
            source: IncidentEventSource.USER,
            type: IncidentEventType.ALERT_ATTACHED,
          },
          {
            at: acknowledgedAt,
            message: 'Incident acknowledged by Demo Technician.',
            metadata: { kind: 'comment' },
            source: IncidentEventSource.USER,
            type: IncidentEventType.INCIDENT_ACKNOWLEDGED,
          },
          {
            at: at(23),
            message: 'Demo Technician assigned as incident responder.',
            metadata: { kind: 'assignment', userId: ids.users.technician },
            source: IncidentEventSource.USER,
            type: IncidentEventType.TECHNICIAN_ASSIGNED,
          },
          {
            at: at(25),
            message: 'Status changed from OPEN to INVESTIGATING.',
            metadata: { fromStatus: 'OPEN', kind: 'status-change', toStatus: 'INVESTIGATING' },
            source: IncidentEventSource.USER,
            type: IncidentEventType.STATUS_CHANGED,
          },
          {
            at: at(28),
            message: 'Vibration peaked while discharge temperature continued rising.',
            metadata: {
              assetId: ids.assets.c01,
              kind: 'telemetry-anomaly',
              measurement: 'vibration',
              unit: 'mm/s',
              value: 9.1,
            },
            source: IncidentEventSource.SYSTEM,
            type: IncidentEventType.TELEMETRY_ANOMALY,
          },
          {
            at: at(28),
            message: 'C01 entered a fault state during the excursion.',
            metadata: {
              assetId: ids.assets.c01,
              fromStatus: 'RUNNING',
              kind: 'asset-status',
              toStatus: 'FAULT',
            },
            source: IncidentEventSource.SYSTEM,
            type: IncidentEventType.ASSET_STATUS_CHANGED,
          },
          {
            at: at(45),
            message: `WO-${maintenanceNow.getUTCFullYear()}-9001 created from incident.`,
            metadata: { kind: 'work-order', workOrderId: ids.workOrders.c01IncidentCorrective },
            source: IncidentEventSource.USER,
            type: IncidentEventType.WORK_ORDER_CREATED,
          },
          {
            at: mitigationStartedAt,
            message: 'C01 isolated; coupling inspection and alignment started.',
            metadata: { kind: 'mitigation' },
            source: IncidentEventSource.USER,
            type: IncidentEventType.MITIGATION_STARTED,
          },
          {
            at: mitigatedAt,
            message: 'Coupling aligned and verification run returned vibration below 4 mm/s.',
            metadata: { kind: 'mitigation' },
            source: IncidentEventSource.USER,
            type: IncidentEventType.MITIGATION_COMPLETED,
          },
          {
            at: mitigatedAt,
            message: 'Status changed from INVESTIGATING to MITIGATED.',
            metadata: { fromStatus: 'INVESTIGATING', kind: 'status-change', toStatus: 'MITIGATED' },
            source: IncidentEventSource.USER,
            type: IncidentEventType.STATUS_CHANGED,
          },
          {
            at: at(72),
            message: 'Mechanical coupling misalignment confirmed as root cause.',
            metadata: { category: 'MECHANICAL', kind: 'root-cause' },
            source: IncidentEventSource.USER,
            type: IncidentEventType.ROOT_CAUSE_IDENTIFIED,
          },
          {
            at: at(80),
            message: 'C01 returned to a stable running state during verification.',
            metadata: {
              assetId: ids.assets.c01,
              fromStatus: 'STOPPED',
              kind: 'asset-status',
              toStatus: 'RUNNING',
            },
            source: IncidentEventSource.SYSTEM,
            type: IncidentEventType.ASSET_STATUS_CHANGED,
          },
          {
            at: resolvedAt,
            message: 'Status changed from MITIGATED to RESOLVED.',
            metadata: { fromStatus: 'MITIGATED', kind: 'status-change', toStatus: 'RESOLVED' },
            source: IncidentEventSource.USER,
            type: IncidentEventType.STATUS_CHANGED,
          },
          {
            at: resolvedAt,
            message: 'C01 returned to service after a stable monitored verification run.',
            metadata: { kind: 'resolution' },
            source: IncidentEventSource.USER,
            type: IncidentEventType.INCIDENT_RESOLVED,
          },
        ] as const
        for (const [index, event] of incidentEvents.entries()) {
          const id = `93000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`
          await database.incidentEvent.upsert({
            create: {
              actorUserId:
                event.source === IncidentEventSource.SYSTEM ? null : ids.users.technician,
              effectiveAt: event.at,
              id,
              incidentId: ids.incident,
              message: event.message,
              metadata: event.metadata,
              organizationId: ids.organization,
              recordedAt: new Date(event.at.getTime() + (index + 1) * 1_000),
              siteId: ids.site,
              source: event.source,
              type: event.type,
            },
            update: {
              effectiveAt: event.at,
              message: event.message,
              metadata: event.metadata,
              recordedAt: new Date(event.at.getTime() + (index + 1) * 1_000),
              source: event.source,
              type: event.type,
            },
            where: { id },
          })
        }

        const sensors = await database.sensor.findMany({
          select: { canonicalUnit: true, id: true, measurement: true },
          where: {
            assetId: ids.assets.c01,
            code: { in: ['C01_TEMPERATURE', 'C01_VIBRATION', 'C01_PRESSURE', 'C01_MACHINE_STATE'] },
            organizationId: ids.organization,
            siteId: ids.site,
          },
        })
        const valuesByMeasurement: Record<string, readonly (number | string)[]> = {
          machine_state: [
            'running',
            'running',
            'fault',
            'fault',
            'stopped',
            'running',
            'running',
            'running',
          ],
          pressure: [650, 630, 485, 452, 500, 545, 610, 635],
          temperature: [72, 78, 88, 94.2, 91, 83, 77, 74],
          vibration: [2.1, 3.4, 7.4, 9.1, 8.2, 5.5, 3.6, 2.7],
        }
        const offsets = [-10, 5, 15, 28, 45, 65, 80, 90]
        await database.telemetryReading.deleteMany({
          where: {
            organizationId: ids.organization,
            siteId: ids.site,
            sourceEpochId: 'phase13-c01-resolved',
          },
        })
        const readings = sensors.flatMap((sensor, sensorIndex) =>
          offsets.map((offset, pointIndex) => {
            const value = valuesByMeasurement[sensor.measurement.toLowerCase()]?.[pointIndex] ?? 0
            const sequence = sensorIndex * offsets.length + pointIndex + 1
            const sourceTimestamp = at(offset)
            return {
              assetId: ids.assets.c01,
              canonicalUnit: sensor.canonicalUnit,
              contentHash: String(sequence).padStart(64, '0'),
              id: `95000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
              isLate: false,
              measurement: sensor.measurement,
              messageId: `94000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
              numericValue: typeof value === 'number' ? value : null,
              organizationId: ids.organization,
              quality: TelemetryQuality.GOOD,
              receivedAt: new Date(sourceTimestamp.getTime() + 200),
              schemaVersion: 1,
              sensorId: sensor.id,
              sequence: BigInt(sequence),
              siteId: ids.site,
              sourceEpochId: 'phase13-c01-resolved',
              sourceId: 'phase13-demo-seed',
              sourceKind: 'seed',
              sourceScenario: 'C01_RESOLVED_INCIDENT',
              sourceTimestamp,
              sourceUnit: sensor.canonicalUnit,
              textValue: typeof value === 'string' ? value : null,
            }
          }),
        )
        await database.telemetryReading.createMany({ data: readings })
        await seedEnergyDemo(database, {
          now: maintenanceNow,
          organizationId: ids.organization,
          siteId: ids.site,
          timezone: 'Africa/Tunis',
        })
        await database.incidentCounter.upsert({
          create: {
            nextNumber: 2,
            organizationId: ids.organization,
            year: maintenanceNow.getUTCFullYear(),
          },
          update: {},
          where: {
            organizationId_year: {
              organizationId: ids.organization,
              year: maintenanceNow.getUTCFullYear(),
            },
          },
        })
      }
    },
    { maxWait: 10_000, timeout: 120_000 },
  )

  const [organizations, sites, zones, assets, users] = await Promise.all([
    prisma.organization.count({ where: { id: ids.organization } }),
    prisma.site.count({ where: { organizationId: ids.organization } }),
    prisma.zone.count({ where: { organizationId: ids.organization, siteId: ids.site } }),
    prisma.asset.count({ where: { organizationId: ids.organization, siteId: ids.site } }),
    prisma.user.count({ where: { id: { in: demoUsers.map(({ id }) => id) } } }),
  ])

  console.info(
    `Seeded INDUSTRIA demo: ${organizations} organization(s), ${sites} site(s), ${zones} zone(s), ${assets} asset(s), ${users} development user(s).`,
  )
}

seed()
  .catch((error: unknown) => {
    console.error('Failed to seed INDUSTRIA demo data.', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
