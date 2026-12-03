import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { useAuth } from '../auth/AuthProvider.jsx'
import { RISK_ASSESSMENTS as SEED_RA, COSHH_SHEETS as SEED_COSHH, METHOD_STATEMENTS as SEED_MS } from '../data/seedLibrary.js'

// Only the local Vite dev server (`npm run dev`) may fall back to the bundled
// seed library. Every built site (UAT, production, `vite preview`) must show
// the real library or nothing: offering stale seed entries there let people
// build a RAMS from content that isn't the approved library.
const SEED_FALLBACK = import.meta.env.DEV

// Set just before we send someone back to Microsoft after a 401, so a second
// 401 shows the banner instead of looping through sign-in. Cleared once the
// library loads. (The name avoids "msal" so clearing MSAL's own keys leaves it.)
const REAUTH_FLAG = 'hutchi-rams-library-reauth'

function seedAsEntries(list) {
  return list.map(item => ({ ...item, archived: false, updatedAt: null, updatedBy: null, sourceFile: null }))
}

function readFlag() {
  try { return sessionStorage.getItem(REAUTH_FLAG) === '1' } catch { return false }
}
function writeFlag(on) {
  try {
    if (on) sessionStorage.setItem(REAUTH_FLAG, '1')
    else sessionStorage.removeItem(REAUTH_FLAG)
  } catch {
    // sessionStorage unavailable -- worst case we skip the automatic retry
  }
}

const LibraryContext = createContext(null)

// Fetches the live, admin-editable RA/COSHH/Method Statement library from
// the get-library Netlify Function.
//
// On the live site, if that fails the library stays empty, `blocked` is true
// (the pickers refuse to show) and `loadFailed` drives the red banner. A 401
// also clears the cached Microsoft account and starts a fresh sign-in, once
// per browser tab session.
//
// In local development only, a failure falls back to the bundled seed
// content so the builder stays usable with plain `vite`.
export function LibraryProvider({ children }) {
  const { getAccessToken, devMode, reauthenticate } = useAuth()
  const [state, setState] = useState(() => (SEED_FALLBACK
    ? {
        riskAssessments: seedAsEntries(SEED_RA),
        coshhSheets: seedAsEntries(SEED_COSHH),
        methodStatements: seedAsEntries(SEED_MS),
        loading: true,
        error: null,
        source: 'seed',
      }
    : {
        riskAssessments: [],
        coshhSheets: [],
        methodStatements: [],
        loading: true,
        error: null,
        source: 'none',
      }))

  const load = useCallback(async () => {
    setState(s => ({ ...s, loading: true }))
    try {
      const token = devMode ? null : await getAccessToken()
      const res = await fetch('/.netlify/functions/get-library', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (res.status === 401 && !SEED_FALLBACK && !readFlag() && reauthenticate) {
        writeFlag(true)
        setState(s => ({ ...s, loading: false, error: 'Server returned 401', source: 'error' }))
        await reauthenticate()
        return
      }
      if (!res.ok) throw new Error(`Server returned ${res.status}`)
      const body = await res.json()
      writeFlag(false)
      setState({
        riskAssessments: body.riskAssessments || [],
        coshhSheets: body.coshhSheets || [],
        methodStatements: body.methodStatements || [],
        loading: false,
        error: null,
        source: 'server',
      })
    } catch (e) {
      setState(s => (SEED_FALLBACK
        ? { ...s, loading: false, error: e.message, source: 'seed-fallback' }
        : { ...s, loading: false, error: e.message, source: 'error' }))
    }
  }, [getAccessToken, devMode, reauthenticate])

  useEffect(() => { load() }, [load])

  const findRA = useCallback(ref => state.riskAssessments.find(r => r.ref === ref), [state.riskAssessments])
  const findCOSHH = useCallback(ref => state.coshhSheets.find(r => r.ref === ref), [state.coshhSheets])
  const findMS = useCallback(ref => state.methodStatements.find(r => r.ref === ref), [state.methodStatements])

  // Pickers are usable once the server library has loaded (or, in local dev,
  // whenever the seed is standing in for it).
  const blocked = !SEED_FALLBACK && state.source !== 'server'
  const loadFailed = !SEED_FALLBACK && state.source === 'error'

  return (
    <LibraryContext.Provider value={{ ...state, blocked, loadFailed, refresh: load, findRA, findCOSHH, findMS }}>
      {children}
    </LibraryContext.Provider>
  )
}

export function useLibrary() {
  const ctx = useContext(LibraryContext)
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider')
  return ctx
}
