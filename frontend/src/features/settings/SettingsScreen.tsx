import { ChevronRightIcon, DevicePhoneMobileIcon, KeyIcon } from '@heroicons/react/24/outline'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { PageTitle } from '../../app/PageTitle'
import { Button } from '../../components/Button'
import { PinSheet } from '../../components/PinSheet'
import { Segmented } from '../../components/Segmented'
import { api, ApiError, type DeviceInfo } from '../../lib/api'
import { setHourCycle, useHourCycle, type HourCycle } from '../../lib/clock'
import { dayLabel, formatTime } from '../../lib/format'
import { callNative, isNative } from '../../lib/native'
import { useSession } from '../../lib/session'
import { useTheme, type ThemeMode } from '../../lib/theme'
import { ChangePinSheet } from './ChangePinSheet'

function Group({ title, children, footer }: { title: string; children: ReactNode; footer?: string }) {
  return (
    <section aria-label={title} className="mb-7">
      <h2 className="mb-2 px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">{title}</h2>
      <div className="overflow-hidden rounded-lg bg-surface">{children}</div>
      {footer && <p className="mt-2 px-1 text-[13px] text-muted">{footer}</p>}
    </section>
  )
}

const when = (iso: string) => `${dayLabel(iso)} ${formatTime(iso)}`

export function SettingsScreen() {
  const { signOut } = useSession()
  const { mode, setMode } = useTheme()
  const cycle = useHourCycle()
  const [devices, setDevices] = useState<DeviceInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<DeviceInfo | null>(null)
  const [removeOpen, setRemoveOpen] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(() => {
    api.devices().then((r) => setDevices(r.items)).catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load devices.'))
  }, [])
  useEffect(load, [load])

  const me = devices?.find((d) => d.current)
  const others = devices?.filter((d) => !d.current) ?? []

  const askRemove = (device: DeviceInfo) => {
    setRemoving(device)
    setRemoveOpen(true)
  }

  async function remove(pin: string) {
    if (!removing) return
    await api.revokeDevice(removing.id, pin)
    if (removing.current) return signOut()
    setRemoveOpen(false)
    load()
  }

  return (
    <>
      <PageTitle>Settings</PageTitle>
      {error && <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-4 py-3 text-[15px] text-danger">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-lg bg-on-soft px-4 py-3 text-[15px] text-on">{notice}</p>}

      <Group title="This device">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <span className="grid size-8 place-items-center rounded-md bg-on-soft text-on"><DevicePhoneMobileIcon className="size-[18px]" strokeWidth={2} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-medium">{me?.name ?? '…'}</p>
            {me && <p className="text-[13px] text-muted">Paired {when(me.createdAt)}</p>}
          </div>
        </div>
        <div className="border-t border-separator">
          <button type="button" disabled={!me} onClick={() => me && askRemove(me)} className="min-h-12 w-full px-4 text-left text-[16px] text-danger disabled:opacity-40">
            Unpair this device
          </button>
        </div>
      </Group>

      <Group title="Other paired devices" footer="Remove a phone or browser you no longer use. It will need a new pair code.">
        {devices === null ? (
          <p className="px-4 py-3.5 text-[15px] text-muted">Loading…</p>
        ) : others.length === 0 ? (
          <p className="px-4 py-3.5 text-[15px] text-muted">No other devices.</p>
        ) : (
          <ul>
            {others.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-4 py-3 [&+&]:border-t [&+&]:border-separator">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-medium">{d.name}</p>
                  <p className="text-[13px] text-muted">{d.lastSeenAt ? `Last used ${when(d.lastSeenAt)}` : `Paired ${when(d.createdAt)}`}</p>
                </div>
                <Button variant="danger" className="min-h-9 px-3.5 text-[14px]" onClick={() => askRemove(d)} aria-label={`Remove ${d.name}`}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
      </Group>

      <Group title="Security">
        <button type="button" onClick={() => setPinOpen(true)} className="flex min-h-12 w-full items-center gap-3 px-4 text-left">
          <span className="grid size-8 place-items-center rounded-md bg-unknown-soft text-unknown"><KeyIcon className="size-[18px]" strokeWidth={2} aria-hidden /></span>
          <span className="flex-1 text-[16px]">Change PIN</span>
          <ChevronRightIcon className="size-4 text-muted" aria-hidden />
        </button>
      </Group>

      <Group title="Appearance">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <span className="text-[16px]">Theme</span>
          <Segmented<ThemeMode> size="sm" label="Theme" value={mode} onChange={setMode} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-separator px-4 py-2.5">
          <span className="text-[16px]">Time</span>
          <Segmented<HourCycle> size="sm" label="Time format" value={cycle} onChange={setHourCycle} options={[{ value: 12, label: '12-hour' }, { value: 24, label: '24-hour' }]} />
        </div>
      </Group>

      {isNative() && (
        <Group title="App" footer="Use this if your Clicker moved to another address.">
          <button type="button" onClick={() => callNative('changeAddress').catch(() => setError('Could not open the address page.'))} className="flex min-h-12 w-full items-center px-4 text-left">
            <span className="flex-1 text-[16px]">Change address</span>
            <ChevronRightIcon className="size-4 text-muted" aria-hidden />
          </button>
        </Group>
      )}

      <Group title="About">
        <div className="flex items-center justify-between px-4 py-3.5 text-[16px]">
          <span>Version</span>
          <span className="text-muted">{import.meta.env.VITE_APP_VERSION ?? 'dev'}</span>
        </div>
      </Group>

      <PinSheet
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        title={removing?.current ? 'Unpair this device?' : `Remove ${removing?.name ?? ''}?`}
        description={removing?.current
          ? 'You can only pair it again with a code from the Pi, at home. Enter your PIN to unpair.'
          : 'It will stop working right away and need a new pair code. Enter your PIN to remove it.'}
        onSubmit={remove}
      />

      <ChangePinSheet open={pinOpen} onOpenChange={setPinOpen} onDone={() => { setPinOpen(false); setNotice('PIN changed.') }} />
    </>
  )
}
