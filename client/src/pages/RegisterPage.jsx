import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FaEye, FaEyeSlash } from 'react-icons/fa'
import { useAuth } from '../context/AuthContext.jsx'
import { extractErrorMessage } from '../services/api.js'
import ErrorMessage from '../components/ErrorMessage.jsx'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_REGEX = /^\+?[0-9\s\-()]{7,20}$/

export default function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const validateForm = () => {
    const trimmedName = name.trim()
    const trimmedEmail = email.trim()
    const trimmedPhone = phone.trim()
    const digitCount = trimmedPhone.replace(/\D/g, '').length

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      return 'Name must be between 2 and 100 characters.'
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      return 'Please enter a valid email address.'
    }
    if (!PHONE_REGEX.test(trimmedPhone) || digitCount < 7 || digitCount > 15) {
      return 'Please enter a valid phone number (7 to 15 digits).'
    }
    if (password.length < 8 || password.length > 128 || !password.trim()) {
      return 'Password must be between 8 and 128 characters.'
    }
    if (password !== confirmPassword) {
      return 'Passwords do not match.'
    }
    return ''
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return

    const validationError = validateForm()
    if (validationError) {
      setError(validationError)
      return
    }

    setError('')
    setSubmitting(true)
    try {
      await register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
      })
      navigate('/login', {
        replace: true,
        state: { message: 'Account created successfully. Please sign in.' },
      })
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed. Please review your details.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="row justify-content-center py-3">
      <div className="col-12 col-sm-10 col-md-8 col-lg-6">
        <div className="im-card p-4 p-md-5">
          <h1 className="h3 mb-1">Create Account</h1>
          <p className="im-muted small mb-4">Join IMovies to reserve seats and manage your tickets.</p>

          <ErrorMessage message={error} />

          <form onSubmit={handleSubmit} noValidate>
            <div className="mb-3">
              <label htmlFor="reg-name" className="form-label">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                className="form-control im-input"
                placeholder="Your full name"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="row g-3 mb-3">
              <div className="col-12 col-md-6">
                <label htmlFor="reg-email" className="form-label">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  className="form-control im-input"
                  placeholder="you@example.com"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="col-12 col-md-6">
                <label htmlFor="reg-phone" className="form-label">
                  Phone Number
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  className="form-control im-input"
                  placeholder="+91 9876543210"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="mb-3">
              <label htmlFor="reg-password" className="form-label">
                Password
              </label>
              <div className="input-group">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-control im-input"
                  placeholder="Minimum 8 characters"
                  autoComplete="new-password"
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

            <div className="mb-4">
              <label htmlFor="reg-confirm-password" className="form-label">
                Confirm Password
              </label>
              <input
                id="reg-confirm-password"
                type={showPassword ? 'text' : 'password'}
                className="form-control im-input"
                placeholder="Re-enter your password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <div className="d-grid mb-3">
              <button type="submit" className="btn im-btn-primary" disabled={submitting}>
                {submitting ? 'Creating account...' : 'Create Account'}
              </button>
            </div>
          </form>

          <p className="im-muted small text-center mb-0">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  )
}
