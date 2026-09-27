import { Injectable, type OnModuleInit } from '@nestjs/common'
import { argon2id, hash, verify } from 'argon2'

const argonOptions = {
  memoryCost: 19_456,
  parallelism: 1,
  timeCost: 2,
  type: argon2id,
} as const

@Injectable()
export class PasswordService implements OnModuleInit {
  private dummyHash = ''

  async onModuleInit(): Promise<void> {
    this.dummyHash = await this.hash('INDUSTRIA timing equalization value')
  }

  hash(password: string): Promise<string> {
    return hash(password, argonOptions)
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password)
    } catch {
      return false
    }
  }

  async verifyDummy(password: string): Promise<void> {
    if (this.dummyHash === '') {
      this.dummyHash = await this.hash('INDUSTRIA timing equalization value')
    }

    await this.verify(this.dummyHash, password)
  }
}
