import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { FaEye, FaEyeSlash } from 'react-icons/fa'
import { useAuth } from '../context/AuthContext.jsx'
import { extractErrorMessage } from '../services/api.js'
import ErrorMessage from '../components/ErrorMessage.jsx'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const infoMessage = location.state?.message || ''
  const redirectTarget = location.state?.from
    ? `${location.state.from.pathname}${location.state.from.search || ''}`
    : null

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setError('Email and password are required.')
      return
    }

    setError('')
    setSubmitting(true)
    try {
      const data = await login({ email: trimmedEmail, password })
      if (data.user?.role === 'admin') {
        navigate(redirectTarget && redirectTarget.startsWith('/admin') ? redirectTarget : '/admin', {
          replace: true,
        })
      } else {
        navigate(redirectTarget || '/', { replace: true })
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to log in. Please check your credentials.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="row justify-content-center py-3">
      <div className="col-12 col-sm-10 col-md-7 col-lg-5">
        <div className="im-card p-4 p-md-5">
          <h1 className="h3 mb-1">Welcome Back</h1>
          <p className="im-muted small mb-4">Sign in to book tickets, manage reservations, and save favorites.</p>

          {infoMessage && (
            <div className="alert alert-success py-2 small" role="status">
              {infoMessage}
            </div>
          )}

          <ErrorMessage message={error} />

          <form onSubmit={handleSubmit} noValidate>
            <div className="mb-3">
              <label htmlFor="login-email" className="form-label">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                className="form-control im-input"
                placeholder="you@example.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="mb-4">
              <label htmlFor="login-password" className="form-label">
                Password
              </label>
              <div className="input-group">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-control im-input"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div className="d-grid mb-3">
              <button type="submit" className="btn im-btn-primary" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </div>
          </form>

          <p className="im-muted small text-center mb-0">
            New to IMovies? <Link to="/register">Create an account</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
