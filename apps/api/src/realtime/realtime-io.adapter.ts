import { IoAdapter } from '@nestjs/platform-socket.io'

import type { INestApplicationContext } from '@nestjs/common'
import type { IncomingMessage } from 'node:http'
import type { ServerOptions } from 'socket.io'

export class RealtimeIoAdapter extends IoAdapter {
  constructor(
    application: INestApplicationContext,
    private readonly origins: readonly string[],
  ) {
    super(application)
  }

  override createIOServer(port: number, options?: ServerOptions): unknown {
    return super.createIOServer(port, {
      ...options,
      allowRequest: (
        request: IncomingMessage,
        callback: (error: string | null | undefined, success: boolean) => void,
      ) => {
        const origin = request.headers.origin
        callback(null, origin === undefined || this.origins.includes(origin))
      },
      cors: {
        credentials: true,
        origin: [...this.origins],
      },
      maxHttpBufferSize: 16 * 1_024,
      transports: ['websocket'],
    })
  }
}
