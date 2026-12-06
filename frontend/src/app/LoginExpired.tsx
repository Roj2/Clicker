import { LockClosedIcon } from '@heroicons/react/24/outline'
import { Button } from '../components/Button'
import { callNative, isNative } from '../lib/native'

const logIn = () => (isNative() ? callNative('reconnect').catch(() => window.location.reload()) : window.location.reload())

export function LoginExpired() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-8 text-center">
      <div className="grid size-16 place-items-center rounded-xl bg-surface text-muted">
        <LockClosedIcon className="size-8" aria-hidden />
      </div>
      <h1 className="text-[28px] leading-tight font-bold tracking-tight">Log in again</h1>
      <p role="alert" className="max-w-xs text-[15px] text-muted">Your login has expired. This device is still paired, so you only need the code sent to your email.</p>
      <Button className="mt-2 w-full max-w-xs" onClick={logIn}>Log in</Button>
    </div>
  )
}
