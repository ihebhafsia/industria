'use client'

import { Button, Input } from '@industria/ui'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'

import { useAuth } from '@/features/auth/auth-provider'
import { ApiError } from '@/lib/api/client'

export function LoginForm() {
  const router = useRouter()
  const { login, status } = useAuth()
  const [email, setEmail] = useState('owner@industria.local')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (status === 'authenticated') {
      router.replace('/overview')
    }
  }, [router, status])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)

    try {
      await login({ email, password })
      router.replace('/overview')
    } catch (cause: unknown) {
      setError(
        cause instanceof ApiError && cause.status === 401
          ? 'The email or password is incorrect.'
          : 'Sign in is unavailable. Verify that the INDUSTRIA API is healthy and try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="email">
          Work email
        </label>
        <Input
          autoComplete="username"
          id="email"
          name="email"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-4">
          <label className="text-sm font-medium" htmlFor="password">
            Password
          </label>
          <span className="text-muted-foreground text-xs">Local demo access</span>
        </div>
        <Input
          autoComplete="current-password"
          id="password"
          name="password"
          onChange={(event) => setPassword(event.target.value)}
          required
          type="password"
          value={password}
        />
      </div>

      {error ? (
        <div
          className="border-status-fault-border bg-status-fault-muted text-status-fault-foreground rounded-md border px-3 py-2.5 text-sm"
          role="alert"
        >
          {error}
        </div>
      ) : null}

      <Button className="h-10 w-full" disabled={submitting} type="submit">
        {submitting ? 'Signing in…' : 'Sign in securely'}
        {!submitting ? <ArrowRight aria-hidden="true" className="size-4" /> : null}
      </Button>

      <div className="bg-muted/70 text-muted-foreground flex items-start gap-2.5 rounded-md px-3 py-3 text-xs leading-5">
        <LockKeyhole aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} />
        <p>
          Access tokens remain in browser memory. The secure session cookie is rotated by the API
          and is never exposed to application JavaScript.
        </p>
      </div>
    </form>
  )
}
