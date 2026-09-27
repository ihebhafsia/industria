import { Module } from '@nestjs/common'

import { UsersService } from './application/users.service'
import { UsersRepository } from './database/users.repository'

@Module({
  exports: [UsersService],
  providers: [UsersRepository, UsersService],
})
export class UsersModule {}
