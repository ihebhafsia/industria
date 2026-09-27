'use client'

import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import type { AuthPayload, AuthUser } from '@/lib/api/contracts'

import { ApiError, requestApi } from '@/lib/api/client'

type AuthStatus = 'anonymous' | 'authenticated' | 'bootstrapping' | 'unavailable'

interface LoginCredentials {
  email: string
  password: string
}

interface AuthContextValue {
  apiRequest<T>(path: string, init?: RequestInit): Promise<T>
  error: string | null
  getAccessToken(forceRefresh?: boolean): Promise<string | null>
  login(credentials: LoginCredentials): Promise<void>
  logout(): Promise<void>
  retryBootstrap(): void
  status: AuthStatus
  user: AuthUser | null
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const accessTokenRef = useRef<string | null>(null)
  const accessTokenExpiresAtRef = useRef(0)
  const bootstrapStartedRef = useRef(false)
  const refreshPromiseRef = useRef<Promise<AuthPayload | null> | null>(null)
  const [status, setStatus] = useState<AuthStatus>('bootstrapping')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [error, setError] = useState<string | null>(null)

  const acceptSession = useCallback((payload: AuthPayload) => {
    accessTokenRef.current = payload.accessToken
    accessTokenExpiresAtRef.current = Date.now() + payload.expiresIn * 1_000
    setUser(payload.user)
    setError(null)
    setStatus('authenticated')
  }, [])

  const clearSession = useCallback(() => {
    accessTokenRef.current = null
    accessTokenExpiresAtRef.current = 0
    setUser(null)
    setError(null)
    setStatus('anonymous')
    queryClient.clear()
  }, [queryClient])

  const refreshSession = useCallback((): Promise<AuthPayload | null> => {
    if (refreshPromiseRef.current !== null) {
      return refreshPromiseRef.current
    }

    refreshPromiseRef.current = requestApi<AuthPayload>('auth/refresh', { method: 'POST' })
      .then((payload) => {
        acceptSession(payload)
        return payload
      })
      .catch((cause: unknown) => {
        accessTokenRef.current = null
        accessTokenExpiresAtRef.current = 0
        setUser(null)

        if (cause instanceof ApiError && cause.status === 401) {
          setError(null)
          setStatus('anonymous')
          return null
        }

        setError('INDUSTRIA could not reach the identity service. Check the local API and retry.')
        setStatus('unavailable')
        return null
      })
      .finally(() => {
        refreshPromiseRef.current = null
      })

    return refreshPromiseRef.current
  }, [acceptSession])

  useEffect(() => {
    if (bootstrapStartedRef.current) {
      return
    }

    bootstrapStartedRef.current = true
    void refreshSession()
  }, [refreshSession])

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      const payload = await requestApi<AuthPayload>('auth/login', {
        body: JSON.stringify(credentials),
        method: 'POST',
      })
      queryClient.clear()
      acceptSession(payload)
    },
    [acceptSession, queryClient],
  )

  const logout = useCallback(async () => {
    try {
      await requestApi<void>('auth/logout', { method: 'POST' })
    } finally {
      clearSession()
    }
  }, [clearSession])

  const apiRequest = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      let accessToken = accessTokenRef.current

      if (accessToken === null) {
        const refreshed = await refreshSession()
        accessToken = refreshed?.accessToken ?? null
      }

      if (accessToken === null) {
        throw new ApiError({
          code: 'AUTHENTICATION_REQUIRED',
          detail: 'Authentication is required.',
          status: 401,
          title: 'Unauthorized',
          type: 'about:blank',
        })
      }

      const headers = new Headers(init.headers)
      headers.set('Authorization', `Bearer ${accessToken}`)

      try {
        return await requestApi<T>(path, { ...init, headers })
      } catch (cause: unknown) {
        if (!(cause instanceof ApiError) || cause.status !== 401) {
          throw cause
        }

        accessTokenRef.current = null
        const refreshed = await refreshSession()
        if (refreshed === null) {
          throw cause
        }

        headers.set('Authorization', `Bearer ${refreshed.accessToken}`)
        return requestApi<T>(path, { ...init, headers })
      }
    },
    [refreshSession],
  )

  const getAccessToken = useCallback(
    async (forceRefresh = false): Promise<string | null> => {
      if (
        !forceRefresh &&
        accessTokenRef.current !== null &&
        accessTokenExpiresAtRef.current - Date.now() > 30_000
      ) {
        return accessTokenRef.current
      }
      accessTokenRef.current = null
      accessTokenExpiresAtRef.current = 0
      const refreshed = await refreshSession()
      return refreshed?.accessToken ?? null
    },
    [refreshSession],
  )

  const retryBootstrap = useCallback(() => {
    setError(null)
    setStatus('bootstrapping')
    void refreshSession()
  }, [refreshSession])

  const value = useMemo<AuthContextValue>(
    () => ({ apiRequest, error, getAccessToken, login, logout, retryBootstrap, status, user }),
    [apiRequest, error, getAccessToken, login, logout, retryBootstrap, status, user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)

  if (context === null) {
    throw new Error('useAuth must be used inside AuthProvider.')
  }

  return context
}
