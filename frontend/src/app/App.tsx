import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { LicensesScreen } from '../features/about/LicensesScreen'
import { ActivityScreen } from '../features/activity/ActivityScreen'
import { HomeScreen } from '../features/home/HomeScreen'
import { PairScreen } from '../features/pair/PairScreen'
import { SettingsScreen } from '../features/settings/SettingsScreen'
import { SessionProvider, useSession } from '../lib/session'
import { ThemeProvider } from '../lib/theme'
import { AppShell } from './AppShell'

function RequirePaired({ children }: { children: ReactNode }) {
  return useSession().paired ? children : <Navigate to="/pair" replace />
}

function PairRoute() {
  return useSession().paired ? <Navigate to="/" replace /> : <PairScreen />
}

export function App() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <BrowserRouter>
          <Routes>
            <Route path="pair" element={<PairRoute />} />
            <Route element={<RequirePaired><AppShell /></RequirePaired>}>
              <Route index element={<HomeScreen />} />
              <Route path="activity" element={<ActivityScreen />} />
              <Route path="settings" element={<SettingsScreen />} />
              <Route path="settings/licenses" element={<LicensesScreen />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </SessionProvider>
    </ThemeProvider>
  )
}
