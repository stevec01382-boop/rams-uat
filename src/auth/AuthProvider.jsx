import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react'
import { PublicClientApplication, InteractionRequiredAuthError } from '@azure/msal-browser'
import { MsalProvider, useMsal, useIsAuthenticated } from '@azure/msal-react'
import { msalConfig, loginRequest, authConfigured, ADMIN_ROLE, USER_ROLE } from './msalConfig.js'

const msalInstance = authConfigured ? new PublicClientApplication(msalConfig) : null

const AuthContext = createContext(null)

// Removes MSAL's own entries from sessionStorage (where msalConfig keeps its
// cache) so a failed or half-finished sign-in can be retried cleanly,
// without touching anything else the app stores.
function clearMsalSessionState() {
  try {
    const keys = []
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i)
      if (key && (key.toLowerCase().includes('msal') || key.includes(msalConfig.auth.clientId))) {
        keys.push(key)
      }
    }
    keys.forEach((key) => sessionStorage.removeItem(key))
  } catch {
    // sessionStorage unavailable -- nothing to clear
  }
}

function AuthGate({ children }) {
  return (
    <div className="auth-gate">
      <div className="auth-gate-card">{children}</div>
    </div>
  )
}

function InnerAuthProvider({ children }) {
  const { instance, accounts, inProgress } = useMsal()
  const isAuthenticated = useIsAuthenticated()
  const account = accounts[0]

  const roles = account?.idTokenClaims?.roles || []
  const isAdmin = roles.includes(ADMIN_ROLE)
  const isKnownUser = isAdmin || roles.includes(USER_ROLE)

  const login = useCallback(() => instance.loginRedirect(loginRequest), [instance])
  const logout = useCallback(() => instance.logoutRedirect({ account }), [instance, account])

  const getAccessToken = useCallback(async () => {
    if (!account) return null
    try {
      const result = await instance.acquireTokenSilent({ ...loginRequest, account })
      return result.accessToken
    } catch (e) {
      if (e instanceof InteractionRequiredAuthError) {
        await instance.acquireTokenRedirect(loginRequest)
      }
      return null
    }
  }, [instance, account])

  // Used when our own API rejects the token (401): forget the cached account
  // and tokens, then go back to Microsoft for a fresh sign-in.
  const reauthenticate = useCallback(async () => {
    try {
      await instance.clearCache(account ? { account } : undefined)
    } catch (e) {
      console.warn('Could not clear the cached Microsoft account', e)
    }
    instance.setActiveAccount(null)
    try {
      await instance.acquireTokenRedirect(loginRequest)
    } catch (e) {
      console.error('Could not start Microsoft sign-in', e)
    }
  }, [instance, account])

  useEffect(() => {
    if (inProgress === 'none' && !isAuthenticated) {
      instance.loginRedirect(loginRequest).catch((err) => {
        console.error('Could not start Microsoft sign-in', err)
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inProgress, isAuthenticated])

  const value = useMemo(() => ({
    isAuthenticated,
    account,
    name: account?.name || account?.username || '',
    email: account?.username || '',
    roles,
    isAdmin,
    isKnownUser,
    login,
    logout,
    getAccessToken,
    reauthenticate,
    inProgress,
    devMode: false,
  }), [isAuthenticated, account, roles, isAdmin, isKnownUser, login, logout, getAccessToken, reauthenticate, inProgress])

  if (!isAuthenticated) {
    return (
      <AuthGate>
        <p>Redirecting you to sign in with Microsoft…</p>
      </AuthGate>
    )
  }

  if (!isKnownUser) {
    return (
      <AuthGate>
        <h3>Access not set up yet</h3>
        <p>
          You're signed in as <strong>{account?.username}</strong>, but your account hasn't been
          added to the RAMS-Users or RAMS-Admins group in Entra ID yet. Ask an admin to add you,
          then reload this page.
        </p>
        <button className="btn btn-secondary" onClick={logout}>Sign out</button>
      </AuthGate>
    )
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function AuthProvider({ children }) {
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!authConfigured) return
    let cancelled = false
    msalInstance
      .initialize()
      .then(() => msalInstance.handleRedirectPromise())
      .then((result) => {
        if (result?.account) msalInstance.setActiveAccount(result.account)
        if (!cancelled) setStatus('ready')
      })
      .catch((err) => {
        console.error('Microsoft sign-in failed', err)
        if (!cancelled) {
          setError(err)
          setStatus('error')
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Fail closed: without Entra settings the app does not load at all.
  if (!authConfigured) {
    return (
      <AuthGate>
        <h3>Sign-in isn't configured</h3>
        <p>
          This site is missing its Microsoft sign-in settings, so it can't be used yet.
          Please contact IT.
        </p>
      </AuthGate>
    )
  }

  if (status === 'error') {
    const code = error?.errorCode || error?.name || 'unknown_error'
    const detail = String(error?.errorMessage || error?.message || '').split('\n')[0]
    const retry = () => {
      clearMsalSessionState()
      window.location.replace(window.location.origin)
    }
    return (
      <AuthGate>
        <h3>Sign-in didn't complete</h3>
        <p>Microsoft returned an error while signing you in. Please try again, and if it keeps happening, send IT the details below.</p>
        <p><strong>{code}</strong></p>
        {detail && <p style={{ fontSize: '0.85em', wordBreak: 'break-word' }}>{detail}</p>}
        <button className="btn btn-primary" onClick={retry}>Try again</button>
      </AuthGate>
    )
  }

  if (status !== 'ready') {
    return (
      <AuthGate>
        <p>Loading…</p>
      </AuthGate>
    )
  }

  return (
    <MsalProvider instance={msalInstance}>
      <InnerAuthProvider>{children}</InnerAuthProvider>
    </MsalProvider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
