import { ChevronDownIcon, ChevronLeftIcon } from '@heroicons/react/24/outline'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { PageTitle } from '../../app/PageTitle'
import { Button } from '../../components/Button'
import { Group } from '../../components/Group'
import { reflow } from './reflow'

interface Package { name: string; version: string; license: string; text: number | null }
interface Licenses { texts: string[]; groups: { title: string; packages: Package[] }[] }

function PackageRow({ pkg, text }: { pkg: Package; text: string | null }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="[&+&]:border-t [&+&]:border-separator">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{pkg.name}</span>
          <span className="block text-[13px] text-muted">{pkg.version} · {pkg.license}</span>
        </span>
        <ChevronDownIcon className={`size-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (text === null
        ? <p className="px-4 pb-3 text-[13px] text-muted">No license text included</p>
        // Focusable so a keyboard can scroll a long text inside its box.
        : <pre tabIndex={0} role="region" aria-label={`${pkg.name} license`} className="mx-4 mb-3 max-h-72 overflow-auto rounded-md bg-bg p-3 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-muted">{reflow(text)}</pre>)}
    </li>
  )
}

export function LicensesScreen() {
  const navigate = useNavigate()
  const [data, setData] = useState<Licenses | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(() => {
    fetch('/licenses.json')
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Licenses> })
      .then(setData)
      .catch(() => setFailed(true))
  }, [])
  useEffect(load, [load])
  const retry = () => { setFailed(false); load() }

  return (
    <>
      <Button variant="plain" className="-ml-2 min-h-10 px-2 text-[16px] font-normal" onClick={() => navigate('/settings')} aria-label="Back to Settings">
        <ChevronLeftIcon className="size-5" aria-hidden />Settings
      </Button>
      <PageTitle>Open-source licenses</PageTitle>
      <p className="mb-6 px-1 text-[15px] text-muted">Clicker is built on these open-source packages. Thank you to their authors.</p>

      {failed ? (
        <div role="alert" className="rounded-lg bg-surface px-4 py-4 text-[15px]">
          <p className="mb-3">Could not load the licenses.</p>
          <Button variant="secondary" className="min-h-10 bg-bg" onClick={retry}>Try again</Button>
        </div>
      ) : data === null ? (
        <div aria-busy="true" aria-label="Loading licenses" className="space-y-px overflow-hidden rounded-lg">
          {[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse bg-surface" />)}
        </div>
      ) : (
        data.groups.map((group) => (
          <Group key={group.title} title={group.title} footer={`${group.packages.length} packages`}>
            <ul>
              {group.packages.map((pkg) => (
                <PackageRow key={`${pkg.name}@${pkg.version}`} pkg={pkg} text={pkg.text === null ? null : data.texts[pkg.text] ?? null} />
              ))}
            </ul>
          </Group>
        ))
      )}
    </>
  )
}
