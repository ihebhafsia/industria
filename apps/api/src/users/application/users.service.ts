import { Inject, Injectable, UnauthorizedException } from '@nestjs/common'

import { UsersRepository } from '../database/users.repository'

@Injectable()
export class UsersService {
  constructor(@Inject(UsersRepository) private readonly users: UsersRepository) {}

  async getCurrent(id: string) {
    const user = await this.users.findById(id)

    if (user === null || user.status !== 'ACTIVE') {
      throw new UnauthorizedException({
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Authentication is required.',
      })
    }

    return user
  }
}
