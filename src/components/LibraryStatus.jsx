import React from 'react'
import { useLibrary } from '../state/LibraryContext.jsx'
import { useAuth } from '../auth/AuthProvider.jsx'

export const LIBRARY_ERROR_MESSAGE = "Couldn't load the library - sign out and back in, then try again"

// App-wide red banner shown when the live library couldn't be loaded.
export function LibraryBanner() {
  const { loadFailed, loading, refresh } = useLibrary()
  const { logout } = useAuth()
  if (!loadFailed) return null
  return (
    <div className="banner error library-banner" role="alert">
      <strong>{LIBRARY_ERROR_MESSAGE}</strong>
      <span className="library-banner-actions">
        <button className="btn btn-secondary btn-sm" onClick={refresh} disabled={loading}>Try again</button>
        <button className="btn btn-secondary btn-sm" onClick={logout}>Sign out</button>
      </span>
    </div>
  )
}

// Wraps an RA / COSHH / Method Statement picker. Until the live library has
// loaded, the picker is replaced by a loading or error message, so nobody can
// pick from an incomplete or stand-in list.
export function LibraryPickerGate({ children }) {
  const { blocked, loadFailed } = useLibrary()
  if (!blocked) return children
  if (loadFailed) {
    return (
      <div className="banner error" role="alert" data-testid="library-picker-blocked">
        {LIBRARY_ERROR_MESSAGE}
      </div>
    )
  }
  return <p className="card-help" data-testid="library-picker-loading">Loading the library…</p>
}
