import { createContext, useContext } from 'react'

export type CheckStatus = 'idle' | 'checking' | 'latest' | 'failed'

export interface Update {
  supported: boolean
  current: string | null
  available: string | null
  status: CheckStatus
  /** Checks now and answers whether a newer version was found. */
  check: () => Promise<boolean>
  download: () => Promise<void>
}

export const UpdateContext = createContext<Update>({
  supported: false,
  current: null,
  available: null,
  status: 'idle',
  check: async () => false,
  download: async () => {},
})

export const useUpdate = () => useContext(UpdateContext)
