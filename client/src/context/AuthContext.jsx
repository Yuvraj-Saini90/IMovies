import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { setAuthToken, setUnauthorizedHandler } from '../services/api.js'
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '../services/authService.js'
import { disconnectSocket } from '../services/socket.js'

const AuthContext = createContext(null)
const SESSION_TOKEN_KEY = 'imovies_auth_token'

// sessionStorage keeps the token across page refreshes within the tab while avoiding persistent localStorage exposure;
// like any browser-accessible storage, it remains readable by scripts on the same origin.
function readStoredToken() {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY)
  } catch {
    return null
  }
}

function writeStoredToken(token) {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token)
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY)
    }
  } catch {
    // Ignore storage errors in restricted browser contexts
  }
}

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(() => {
    const initial = readStoredToken()
    setAuthToken(initial)
    return initial
  })
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(readStoredToken()))

  const clearAuthState = useCallback(() => {
    setAuthToken(null)
    writeStoredToken(null)
    setTokenState(null)
    setUser(null)
    disconnectSocket()
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAuthState()
    })
    return () => setUnauthorizedHandler(null)
  }, [clearAuthState])

  useEffect(() => {
    if (!token) {
      setLoading(false)
      return
    }

    const controller = new AbortController()
    setLoading(true)

    fetchCurrentUser(controller.signal)
      .then((data) => {
        setUser(data.user)
      })
      .catch((error) => {
        if (error?.name !== 'CanceledError' && error?.code !== 'ERR_CANCELED') {
          clearAuthState()
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [token, clearAuthState])

  const login = useCallback(async (credentials) => {
    const data = await loginUser(credentials)
    setAuthToken(data.token)
    writeStoredToken(data.token)
    setTokenState(data.token)
    setUser(data.user)
    return data
  }, [])

  const register = useCallback(async (payload) => {
    const data = await registerUser(payload)
    return data
  }, [])

  const logout = useCallback(async () => {
    try {
      if (token) {
        await logoutUser()
      }
    } catch {
      // Stateless logout proceeds by discarding local credentials even if the request fails
    } finally {
      clearAuthState()
    }
  }, [token, clearAuthState])

  const updateUserState = useCallback((nextUser) => {
    setUser(nextUser)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        isAdmin: user?.role === 'admin',
        login,
        register,
        logout,
        updateUserState,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
