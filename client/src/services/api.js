import axios from 'axios'

export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '')

let authToken = null
let unauthorizedHandler = null
let isHandlingUnauthorized = false

export function setAuthToken(token) {
  authToken = token || null
}

export function getAuthToken() {
  return authToken
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

export function extractErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (axios.isCancel(error)) {
    return null
  }
  if (!error?.response) {
    return 'Unable to reach the server. Please check your connection and try again.'
  }
  return error.response.data?.message || fallback
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  if (authToken) {
    config.headers.Authorization = `Bearer ${authToken}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const requestUrl = error?.config?.url || ''
    const isAuthAttempt =
      requestUrl.includes('/api/auth/login') ||
      requestUrl.includes('/api/auth/register') ||
      requestUrl.includes('/api/auth/logout')

    if (status === 401 && !isAuthAttempt && authToken && !isHandlingUnauthorized) {
      isHandlingUnauthorized = true
      try {
        unauthorizedHandler?.()
      } finally {
        setTimeout(() => {
          isHandlingUnauthorized = false
        }, 100)
      }
    }

    return Promise.reject(error)
  }
)

export default api
