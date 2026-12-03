import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { fetchProfile, updateProfile } from '../services/authService.js'
import { extractErrorMessage } from '../services/api.js'
import { formatDateIST } from '../utils/formatters.js'
import Loader from '../components/Loader.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'

export default function ProfilePage() {
  const { user, logout, updateUserState } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = useState(user?.name || '')
  const [email, setEmail] = useState(user?.email || '')
  const [phone, setPhone] = useState(user?.phone || '')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    fetchProfile(controller.signal)
      .then((data) => {
        if (data.user) {
          setName(data.user.name || '')
          setEmail(data.user.email || '')
          setPhone(data.user.phone || '')
          updateUserState(data.user)
        }
      })
      .catch((err) => {
        const msg = extractErrorMessage(err, 'Unable to load profile.')
        if (msg) setError(msg)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [updateUserState])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (saving) return

    setError('')
    setSuccess('')
    setSaving(true)
    try {
      const data = await updateProfile({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
      })
      if (data.user) {
        updateUserState(data.user)
        setName(data.user.name)
        setEmail(data.user.email)
        setPhone(data.user.phone)
      }
      setSuccess('Profile updated successfully.')
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to update profile.'))
    } finally {
      setSaving(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  if (loading) return <Loader message="Loading your profile..." />

  return (
    <div className="row justify-content-center">
      <div className="col-12 col-md-9 col-lg-7">
        <div className="im-card p-4 p-md-5">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div>
              <h1 className="h3 mb-1">My Profile</h1>
              <p className="im-muted small mb-0">
                Role: <strong className="text-light text-uppercase">{user?.role}</strong> • Joined{' '}
                {formatDateIST(user?.createdAt)}
              </p>
            </div>
            <div className="d-flex gap-2">
              <Link to="/bookings" className="btn btn-sm btn-outline-light">
                My Bookings
              </Link>
              <Link to="/favorites" className="btn btn-sm btn-outline-light">
                Watchlist
              </Link>
            </div>
          </div>

          <ErrorMessage message={error} />
          {success && (
            <div className="alert alert-success py-2 small" role="status">
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="mb-3">
              <label htmlFor="profile-name" className="form-label">
                Full Name
              </label>
              <input
                id="profile-name"
                type="text"
                className="form-control im-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="mb-3">
              <label htmlFor="profile-email" className="form-label">
                Email Address
              </label>
              <input
                id="profile-email"
                type="email"
                className="form-control im-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="mb-4">
              <label htmlFor="profile-phone" className="form-label">
                Phone Number
              </label>
              <input
                id="profile-phone"
                type="tel"
                className="form-control im-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>

            <div className="d-flex flex-wrap justify-content-between gap-2">
              <button type="submit" className="btn im-btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
              <button type="button" className="btn btn-outline-danger" onClick={handleLogout}>
                Logout
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
