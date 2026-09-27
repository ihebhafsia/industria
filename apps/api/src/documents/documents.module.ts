import { Module } from '@nestjs/common'

import { DocumentStorageService } from './document-storage.service'

@Module({ exports: [DocumentStorageService], providers: [DocumentStorageService] })
export class DocumentsModule {}
