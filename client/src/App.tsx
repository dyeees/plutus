import Sidebar from './components/Sidebar'
import Navbar from './components/Navbar'
import RecordForm from './pages/RecordForm'
import AuthPage, { type AuthForm } from './pages/AuthPage'
import Dashboard from './pages/Dashboard'
import Finances from './pages/Finances'
import Settings from './pages/Settings'
import RecordDetail from './pages/RecordDetail'
import EditRecord from './pages/EditRecord'
import Calendar from './pages/Calendar'
import './index.css'

import { useState, useEffect } from 'react'
import type { FormEvent } from 'react'
import { signup, login, getCurrentUser, logout } from './services/auth'
import { CURRENCY_CHANGED_EVENT } from './lib/currency'

type RouteParams = { returnTo?: string; record?: any }
type Route = { screen: string; params: RouteParams }

const ROUTE_STORAGE_KEY = 'plutus:route'

function persistRoute (route: Route) {
  try {
    sessionStorage.setItem(ROUTE_STORAGE_KEY, JSON.stringify(route))
  } catch {
    // Ignore storage failures (private mode, quota).
  }
}

function readStoredRoute (): Route | null {
  try {
    const raw = sessionStorage.getItem(ROUTE_STORAGE_KEY)

    if (!raw) return null

    const parsed = JSON.parse(raw)

    if (!parsed || typeof parsed.screen !== 'string') return null

    return { screen: parsed.screen, params: parsed.params || {} }
  } catch {
    return null
  }
}

function readInitialRoute (): Route {
  const state = window.history.state
  const stored = readStoredRoute()

  if (state?.screen) {
    const stateParams = (state.params || {}) as RouteParams
    const storedMatches = stored?.screen === state.screen

    return {
      screen: state.screen as string,
      params:
        Object.keys(stateParams).length > 0 || !storedMatches
          ? stateParams
          : stored!.params,
    }
  }

  return stored ?? { screen: 'dashboard', params: {} }
}


function MissingRecord ({ navigate }: { navigate: (screen: string, params?: RouteParams) => void }) {
  return (
    <div className="max-w-md mx-auto border border-black/10 bg-[#EFECE4] rounded-sm p-6 text-center space-y-3">
      <h2 className="font-serif text-lg text-[#1E2D26]">Record unavailable</h2>
      <p className="font-mono text-xs text-[#4A6358] leading-relaxed">
        This record could not be restored after a reload. Open it again from Finances.
      </p>
      <button
        onClick={() => navigate('finances')}
        className="inline-flex items-center gap-1.5 bg-[#386D59] hover:bg-[#2F5C4A] text-white text-xs font-semibold px-4 py-2 rounded-sm transition-colors"
      >
        Back to Finances
      </button>
    </div>
  )
}

function App() {
  const [authenticated, setAuthenticated] = useState(false)
  const [isCheckingSession, setIsCheckingSession] = useState(true)
  const [user, setUser] = useState<{name: string, email: string} | null>(null)
  const [settingsResetToken, setSettingsResetToken] = useState(0)
  const [, setCurrencyVersion] = useState(0)

  useEffect(() => {
    function handleCurrencyChanged() {
      setCurrencyVersion(version => version + 1)
    }

    window.addEventListener(CURRENCY_CHANGED_EVENT, handleCurrencyChanged)
    return () => window.removeEventListener(CURRENCY_CHANGED_EVENT, handleCurrencyChanged)
  }, [])
  useEffect(() => {
    async function checkSession() {
      try {
        const currentUser = await getCurrentUser()

        if (currentUser) {
          setUser({
            name: currentUser.name,
            email: currentUser.email,
          })
          setAuthenticated(true)
        }
      } catch (error) {
        console.error('Session check failed:', error)
      } finally {
        setIsCheckingSession(false)
      }
    }

    checkSession()
  }, [])

  useEffect(() => {
    function handlePopState(event: PopStateEvent) {
      const screen = event.state?.screen || 'dashboard'
      const params = event.state?.params || {}
      setCurrentScreen(screen)
      setScreenParams(params)
      persistRoute({ screen, params })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  const [currentScreen, setCurrentScreen] = useState(() => readInitialRoute().screen)
  const [screenParams, setScreenParams] = useState<RouteParams>(() => readInitialRoute().params)

  useEffect(() => {
    persistRoute({ screen: currentScreen, params: screenParams })
    window.history.replaceState(
      { screen: currentScreen, params: screenParams },
      '',
      window.location.pathname
    )
  }, [])

  const [busy, setBusy] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>, form: AuthForm, isSignUp: boolean) {
    event.preventDefault()
    setServerError(null)

    if (isSignUp && form.password !== form.confirm) {
      setServerError('Passwords do not match.')
      return
    }
    setBusy(true)

    try {
      if (isSignUp) {
        await signup({
          name: form.name ?? '',
          email: form.email ?? '',
          password: form.password ?? '',
        })
        alert('Account created successfully! You can now sign in.')
      } else {
        const result = await login({
          email: form.email ?? '',
          password: form.password ?? '',
        })

        setUser({
          name: result.user.name,
          email: result.user.email,
        })
        
        setCurrentScreen('dashboard')
        setScreenParams({})
        persistRoute({ screen: 'dashboard', params: {} })
        window.history.replaceState(
          { screen: 'dashboard', params: {} },
          '', window.location.pathname
        )
        setAuthenticated(true)
      }
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : 'Authentication failed.'
      )
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    setIsLoggingOut(true)
    try {
      await logout()
      setAuthenticated(false)
      setUser(null)
      setCurrentScreen('overview')
      setServerError(null)
    } catch (error) {
      console.error('Logout failed:', error)
    } finally {
      setIsLoggingOut(false)
    }
  }

  const handleAccountDeleted = () => {
    setAuthenticated(false)
    setUser(null)
    setCurrentScreen('overview')
    setServerError(null)
  }

  if (isCheckingSession) {
    return <div className="min-h-screen flex items-center justify-center">
      Loading Plutus...
    </div>
  }

  if (!authenticated) {
    return (
      <AuthPage
        onSubmit={handleAuthSubmit}
        serverError={serverError}
        busy={busy}
      />
    )
  }

  const activeTab = ['edit-record', 'record-detail'].includes(currentScreen)
    ? 'finances'
    : currentScreen

  function navigate(screen: string, params: RouteParams = {}) {
    const nextParams: RouteParams = screen === 'add-record'
      ? {
          returnTo: currentScreen === 'add-record'
            ? screenParams.returnTo
            : currentScreen,
        }
      : params

    setScreenParams(nextParams)
    window.history.pushState(
      { screen, params: nextParams },
      '',
      window.location.pathname
    )
    persistRoute({ screen, params: nextParams })

    if (screen === 'settings') {
      setSettingsResetToken(token => token + 1)
    }

    setCurrentScreen(screen)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row font-sans selection:bg-[#C8860A]/20 selection:text-[#1E2D26]">
      <Sidebar
        activeTab={activeTab}
        currentScreen={currentScreen}
        navigate={navigate}
        user={user}
        signOut={signOut}
        isLoggingOut={isLoggingOut}
      />

      {/* ──── Main Content ────*/}
      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        <Navbar
          currentScreen={currentScreen}
          activeTab={activeTab}
          navigate={navigate}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl w-full mx-auto pb-24 md:pb-12">
          {currentScreen === 'dashboard' && <Dashboard navigate={navigate} />}
          {currentScreen === 'finances' && <Finances navigate={navigate} />}
          {currentScreen === 'calendar' && <Calendar navigate={navigate} />}

          {currentScreen === 'record-detail' && (
            screenParams.record ? (
              <RecordDetail
                record={screenParams.record}
                navigate={navigate}
                returnTo={screenParams.returnTo}
              />
            ) : (
              <MissingRecord navigate={navigate} />
            )
          )}

          {currentScreen === 'settings' && (
            <Settings
              user={user}
              signOut={signOut}
              isLoggingOut={isLoggingOut}
              onUserUpdated={next => setUser(next)}
              onAccountDeleted={handleAccountDeleted}
              resetToken={settingsResetToken}
            />
          )}

          {currentScreen === 'add-record' && (
            <RecordForm onCancel={() => navigate(screenParams.returnTo || 'dashboard')}/>
          )}

          {currentScreen === 'edit-record' && (
            screenParams.record ? (
              <EditRecord
                record={screenParams.record}
                onCancel={() => navigate('record-detail', { record: screenParams.record })}
                onSaved={(updatedRecord) => navigate('record-detail', { record: updatedRecord })}
              />
            ) : (
              <MissingRecord navigate={navigate} />
            )
          )}
        </main>
      </div>
    </div>
  )
}

export default App