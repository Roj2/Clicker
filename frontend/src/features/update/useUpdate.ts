import { createContext, useContext } from 'react'

export type CheckStatus = 'idle' | 'checking' | 'latest' | 'failed' | 'busy'

export interface Update {
  supported: boolean
  current: string | null
  available: string | null
  status: CheckStatus
  /** Whole minutes until GitHub answers again, when status is busy. */
  waitMinutes: number | null
  /** Checks now and answers whether a newer version was found. */
  check: () => Promise<boolean>
  download: () => Promise<void>
}

export const UpdateContext = createContext<Update>({
  supported: false,
  current: null,
  available: null,
  status: 'idle',
  waitMinutes: null,
  check: async () => false,
  download: async () => {},
})

export const useUpdate = () => useContext(UpdateContext)
